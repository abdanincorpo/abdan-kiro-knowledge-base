# DB evidence API (read-only)

A small FastAPI service for the database checks in E2E test cases. The agent never runs
SQL against the database. It calls these endpoints on `127.0.0.1`, and the JSON
response is the evidence.

## Rules
- Fixed, parameterized SELECTs only. No endpoint takes SQL.
- Every query runs in a read-only transaction. Use a read-only DB user too.
- Local only: binds `127.0.0.1:8799`.
- `.env` holds the connection strings (chmod 600, git-ignored). Never print, export or commit it.
- Sensitive columns are not returned: `device_signature` only as `has_device_signature` (1/0),
  no IP address, no user agent.
- Add an endpoint only when a test case needs a new check, one fixed query per endpoint, then
  run `selftest.py` and list it here.

## Start
```bash
cp .env.example .env && chmod 600 .env   # fill SOURCE_DB_URL, MASTER_DB_URL, LOG_DB_URL
./run.sh                                 # foreground, http://127.0.0.1:8799/docs
# or in the background:
nohup .venv/bin/uvicorn main:app --host 127.0.0.1 --port 8799 > /tmp/db-evidence-api.log 2>&1 &
curl -s http://127.0.0.1:8799/health
.venv/bin/python -W ignore selftest.py   # offline, SQLite only, never the real DB
```
Restart after every change to `main.py` or `.env`.

## DEV database map (MySQL, port 3306)

| `.env` key | Host | Database | Tables |
| --- | --- | --- | --- |
| `SOURCE_DB_URL` | `dev-aurora-micro-master...rds.amazonaws.com` | `ayo_source` | `retailer_mapping` |
| `MASTER_DB_URL` | `dev-aurora-micro-master...rds.amazonaws.com` | `ayo_master` | `master_config` |
| `LOG_DB_URL` | `dev-aurora-micro-log...rds.amazonaws.com` | `ayo_log` | `cita_phone_update_audit_logs`, `infobip_sms_logs` |

Timestamps are WIB. `cita_phone_change_rejection_logs` (named in `ayo-control-tower-go`) and
`cita_phone_update_rejection_histories` (named in the test cases) do not exist on DEV.

## Endpoints

| Endpoint | Table | Use |
| --- | --- | --- |
| `GET /health` | | The service is up |
| `GET /meta/tables?db=log\|source&contains=` | `information_schema.tables` | Confirm a table name (names only) |
| `GET /meta/columns?db=log\|source&table=` | `information_schema.columns` | Column names and types (no data) |
| `GET /config/phone-change` | `ayo_master.master_config` | Live limits: max per store, cooldown days, cooldown message |
| `GET /phone-change/retailer?phone=` | `retailer_mapping` | `phone`, `otp_verified`, `phone_change_count`, `last_phone_updated_at` |
| `GET /phone-change/audit-logs?phone=&since=` | `cita_phone_update_audit_logs` | Audit rows since the step (old or new phone) |
| `GET /phone-change/rejections?phone=&since=&business_id=` | `cita_phone_change_rejection_logs` | Rejection rows (table missing on DEV) |
| `GET /sms/logs?phone=&since=` | `infobip_sms_logs` | SMS rows to a number since the step |
| `GET /sms/logs/activity?since=` | `infobip_sms_logs` | Count and newest time only: is the table live? |

`phone` accepts `08…`, `62…` or `+62…`; all three formats are matched. `since` is a WIB time
taken just before the test step, so older rows do not count.

Table and column names come from `ayo-control-tower-go`
(`src/modules/phone_update/entity/retailer_mapping.go`, `repository/phone_update_mysql.go`).

## Response (the evidence)
```json
{"checked_at": "...", "query": "...", "params": {...}, "count": 1, "rows": [...]}
```
Save each response to `<ticket>/e2e/evidence/<KEY>-<ENV>-db-<check>.json`, show it in the
evidence image, and upload it to the test run.
