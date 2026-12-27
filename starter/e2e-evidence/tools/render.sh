#!/usr/bin/env bash
# Render evidence/<KEY>-<ENV>.html to evidence/<KEY>-<ENV>.png with a local server and headless Edge.
set -euo pipefail
export PATH=/Users/ahafidz/.nvm/versions/node/v20.20.2/bin:$PATH
name="$1"   # for example CDE-96940-DEV
cd "${EVIDENCE_DIR:-evidence}"
python3 -m http.server 8765 --bind 127.0.0.1 >/dev/null 2>&1 &
srv=$!
trap 'kill $srv 2>/dev/null || true' EXIT
sleep 1
playwright-cli -s=render open "http://127.0.0.1:8765/$name.html" --browser=msedge >/dev/null
playwright-cli -s=render resize 1800 1100 >/dev/null
sleep 1
playwright-cli -s=render screenshot --full-page --filename="$name.png" >/dev/null
playwright-cli -s=render close >/dev/null
ls -la "$name.png"
