#!/usr/bin/env bash
# Start the read-only DB evidence API on 127.0.0.1:8799 (local only).
set -euo pipefail
cd "$(dirname "$0")"
[ -f .env ] || { echo "Missing .env: cp .env.example .env && chmod 600 .env, then fill it"; exit 1; }
chmod 600 .env
[ -d .venv ] || python3 -m venv .venv
.venv/bin/pip install -q -r requirements.txt
exec .venv/bin/uvicorn main:app --host 127.0.0.1 --port "${PORT:-8799}"
