"""Read-only DB evidence API for E2E test cases.

The agent never queries the database directly. It calls these fixed endpoints on
127.0.0.1, and the JSON response is the evidence. Each endpoint runs one fixed,
parameterized SELECT inside a read-only transaction. There is no endpoint that
accepts SQL.

Connection strings come from .env (filled by the owner, never printed):
  SOURCE_DB_URL  database that holds retailer_mapping
  LOG_DB_URL     database that holds the phone update logs (falls back to SOURCE_DB_URL)
"""
from __future__ import annotations

import os
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine

load_dotenv(Path(__file__).with_name(".env"))

MAX_ROWS = 50
_engines: dict[str, Engine] = {}


def engine(name: str) -> Engine:
    """Lazily create one pooled engine per database."""
    url = os.getenv(name) or (os.getenv("SOURCE_DB_URL") if name in ("LOG_DB_URL", "MASTER_DB_URL") else None)
    if not url:
        raise HTTPException(500, f"{name} is not set in .env")
    if name not in _engines:
        _engines[name] = create_engine(url, pool_pre_ping=True, pool_size=2, max_overflow=0)
    return _engines[name]


def read(db: str, sql: str, params: dict) -> list[dict]:
    """Run one fixed SELECT in a read-only transaction and return plain rows."""
    eng = engine(db)
    with eng.connect() as conn:
        dialect = eng.dialect.name
        if dialect == "postgresql":
            conn.execute(text("SET TRANSACTION READ ONLY"))
        elif dialect == "mysql":
            conn.execute(text("SET SESSION TRANSACTION READ ONLY"))
        rows = conn.execute(text(sql), params).mappings().fetchmany(MAX_ROWS)
        conn.rollback()
    return [{k: (v.isoformat() if isinstance(v, datetime) else v) for k, v in r.items()} for r in rows]


def phone_variants(phone: str) -> list[str]:
    """0812..., 62812..., +62812... all refer to the same number."""
    digits = "".join(c for c in phone if c.isdigit())
    if digits.startswith("0"):
        digits = "62" + digits[1:]
    if not digits.startswith("62"):
        raise HTTPException(400, "phone must start with 0, 62 or +62")
    return [digits, "+" + digits, "0" + digits[2:]]


def envelope(query: str, params: dict, rows: list[dict]) -> dict:
    return {
        "checked_at": datetime.now(timezone.utc).isoformat(),
        "query": query,
        "params": params,
        "count": len(rows),
        "rows": rows,
    }


app = FastAPI(title="DB evidence API (read-only)")


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}


@app.get("/meta/tables")
def tables(
    db: str = Query("log", pattern="^(source|log)$"),
    contains: str = Query(..., pattern="^[a-z_]{3,40}$", description="part of a table name"),
) -> dict:
    """Table names only (no data) in the source or log DB, to confirm a table the case names."""
    name = "LOG_DB_URL" if db == "log" else "SOURCE_DB_URL"
    rows = read(
        name,
        "SELECT table_name AS table_name FROM information_schema.tables "
        "WHERE table_schema = DATABASE() AND table_name LIKE :p ORDER BY table_name",
        {"p": f"%{contains}%"},
    )
    return envelope("information_schema.tables by name", {"db": db, "contains": contains}, rows)


@app.get("/meta/columns")
def columns(
    db: str = Query("log", pattern="^(source|log)$"),
    table: str = Query(..., pattern="^[a-z_]{3,64}$"),
) -> dict:
    """Column names and types only (no data) of one table, to write a correct fixed query."""
    name = "LOG_DB_URL" if db == "log" else "SOURCE_DB_URL"
    rows = read(
        name,
        "SELECT column_name AS column_name, data_type AS data_type FROM information_schema.columns "
        "WHERE table_schema = DATABASE() AND table_name = :t ORDER BY ordinal_position",
        {"t": table},
    )
    return envelope("information_schema.columns by table", {"db": db, "table": table}, rows)


@app.get("/config/phone-change")
def phone_change_config() -> dict:
    """ayo_master.master_config values that drive the phone change rules (fixed names only)."""
    rows = read(
        "MASTER_DB_URL",
        "SELECT id, name, `values`, category FROM master_config WHERE name IN "
        "('phone_update_cooldown_days', 'phone_change_cooldown_days', 'phone_change_max_per_store', "
        "'error_phone_update_cooldown_message', 'phone_update') ORDER BY name",
        {},
    )
    return envelope("master_config phone change keys", {}, rows)


@app.get("/phone-change/retailer")
def retailer(phone: str = Query(..., description="current phone of the store")) -> dict:
    """retailer_mapping rows for a phone: phone_change_count before and after the change."""
    v = phone_variants(phone)
    rows = read(
        "SOURCE_DB_URL",
        "SELECT id, business_id, store_code, phone, otp_verified, phone_change_count, "
        "last_phone_updated_at, updated_at FROM retailer_mapping "
        "WHERE phone IN (:p0, :p1, :p2) ORDER BY id",
        {"p0": v[0], "p1": v[1], "p2": v[2]},
    )
    return envelope("retailer_mapping by phone", {"phone": phone}, rows)


@app.get("/phone-change/audit-logs")
def audit_logs(
    phone: str = Query(..., description="old or new phone of the change"),
    since: datetime = Query(..., description="ISO time just before the test step"),
) -> dict:
    """cita_phone_update_audit_logs rows written since the test step. Device and IP fields are left out."""
    v = phone_variants(phone)
    rows = read(
        "LOG_DB_URL",
        "SELECT id, user_id, source, old_phone_number, new_phone_number, scenario, "
        "previous_business_id, updated_business_id, channel_used, created_at, "
        "CASE WHEN device_signature IS NOT NULL AND device_signature <> '' THEN 1 ELSE 0 END AS has_device_signature "
        "FROM cita_phone_update_audit_logs "
        "WHERE (old_phone_number IN (:p0, :p1, :p2) OR new_phone_number IN (:p0, :p1, :p2)) "
        "AND created_at >= :since ORDER BY id",
        {"p0": v[0], "p1": v[1], "p2": v[2], "since": since},
    )
    return envelope("cita_phone_update_audit_logs since", {"phone": phone, "since": since.isoformat()}, rows)


@app.get("/sms/logs")
def sms_logs(
    phone: str = Query(..., description="SMS recipient, any format"),
    since: datetime = Query(..., description="ISO time just before the test step"),
) -> dict:
    """ayo_log.infobip_sms_logs rows sent to a number since the test step (all three phone formats)."""
    v = phone_variants(phone)
    rows = read(
        "LOG_DB_URL",
        "SELECT id, message_id, `to`, status_groupname, status_name, message, ref_id, created_at "
        "FROM infobip_sms_logs WHERE `to` IN (:p0, :p1, :p2) AND created_at >= :since ORDER BY id",
        {"p0": v[0], "p1": v[1], "p2": v[2], "since": since},
    )
    return envelope("infobip_sms_logs since", {"phone": phone, "since": since.isoformat()}, rows)


@app.get("/sms/logs/activity")
def sms_activity(since: datetime = Query(..., description="ISO time")) -> dict:
    """Count and newest time of infobip_sms_logs rows since a time (no numbers, no text): is the table live?"""
    rows = read(
        "LOG_DB_URL",
        "SELECT COUNT(*) AS total, MAX(created_at) AS newest FROM infobip_sms_logs WHERE created_at >= :since",
        {"since": since},
    )
    return envelope("infobip_sms_logs activity since", {"since": since.isoformat()}, rows)


@app.get("/phone-change/rejections")
def rejections(
    phone: str = Query(..., description="attempted new phone"),
    since: datetime = Query(..., description="ISO time just before the test step"),
    business_id: int | None = Query(None, description="store business_id, optional"),
) -> dict:
    """cita_phone_change_rejection_logs rows for the number or the store since the test step."""
    v = phone_variants(phone)
    rows = read(
        "LOG_DB_URL",
        "SELECT id, business_id, attempted_number, rejection_reason, stage, user_id, created_at "
        "FROM cita_phone_change_rejection_logs "
        "WHERE (attempted_number IN (:p0, :p1, :p2) OR business_id = :bid) "
        "AND created_at >= :since ORDER BY id",
        {"p0": v[0], "p1": v[1], "p2": v[2], "bid": business_id, "since": since},
    )
    params = {"phone": phone, "business_id": business_id, "since": since.isoformat()}
    return envelope("cita_phone_change_rejection_logs since", params, rows)
