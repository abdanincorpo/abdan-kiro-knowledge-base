"""Offline self-test: runs the fixed queries against a throwaway SQLite file. No real DB."""
import os
import sqlite3
import tempfile

path = os.path.join(tempfile.mkdtemp(), "t.db")
for key in ("SOURCE_DB_URL", "LOG_DB_URL", "MASTER_DB_URL"):
    os.environ[key] = f"sqlite:///{path}"  # set before import so the real .env is never used
db = sqlite3.connect(path)
db.executescript(
    """
create table retailer_mapping(id int, business_id int, store_code text, phone text, otp_verified int,
  phone_change_count int, last_phone_updated_at text, updated_at text);
insert into retailer_mapping values(1, 10, 'S1', '+6281200000099', 1, 1, '2026-12-24', '2026-12-24');
create table cita_phone_update_audit_logs(id int, user_id int, source text, old_phone_number text,
  new_phone_number text, scenario text, previous_business_id int, updated_business_id int,
  channel_used text, created_at text, device_signature text);
insert into cita_phone_update_audit_logs values(5, 7, 'CITA', '+628111', '+6281200000099', 'A', 10, 10,
  'SMS', '2026-12-24 04:30:00', 'secret');
create table cita_phone_change_rejection_logs(id int, business_id int, attempted_number text,
  rejection_reason text, stage text, user_id int, created_at text);
"""
)
db.commit()

from fastapi.testclient import TestClient  # noqa: E402

import main  # noqa: E402

c = TestClient(main.app)
r = c.get("/phone-change/retailer", params={"phone": "081200000099"}).json()
assert r["count"] == 1 and r["rows"][0]["phone_change_count"] == 1, r
a = c.get("/phone-change/audit-logs", params={"phone": "6281200000099", "since": "2026-12-24T00:00:00"}).json()
assert a["count"] == 1 and "device_signature" not in a["rows"][0], a
j = c.get("/phone-change/rejections",
          params={"phone": "081200000099", "since": "2026-12-24T00:00:00", "business_id": 10}).json()
assert j["count"] == 0, j
print("selftest OK: retailer 1, audit 1 (no device_signature), rejections 0")
