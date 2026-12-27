"""Publish Bruno results to Xray test runs (Xray Server/DC, REST v1.0).

For each case in evidence/manifest.json (written by render_evidence.py):
  1. upload the evidence PNG and every file in bruno/reports/ to the test run's Evidence
  2. set the test run status from the verdict (PASS or FAIL only; others are skipped)
  3. read the run back and check the status and the evidence file names

Dry run by default (prints the plan, sends nothing). Add --apply to send.

Usage (from the ticket folder):
  python3 <kb>/skills/api-test-from-ticket/tools/xray_publish.py --exec CDE-101826 [--apply]

Auth: the Jira PAT the mcp-atlassian MCP already uses (~/.kiro/settings/mcp.json,
JIRA_URL + JIRA_PERSONAL_TOKEN). Overrides: ~/.config/xray/.env, then shell env
JIRA_BASE_URL / JIRA_PAT. The token is read here and never printed.

Test run id: looked up with GET /rest/raven/1.0/api/testrun?testExecIssueKey=&testIssueKey=,
or taken from evidence/map.csv column test_run_id when present.
"""
from __future__ import annotations

import argparse
import base64
import csv
import json
import mimetypes
import os
import re
import ssl
import sys
import urllib.parse
import urllib.request
from pathlib import Path

SECRET = re.compile(r"eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*|Bearer (?!\*)[A-Za-z0-9._-]{8,}")
STATUSES = {"PASS": "PASS", "FAIL": "FAIL"}


def mcp_atlassian_env() -> dict:
    """JIRA_URL / JIRA_PERSONAL_TOKEN from the mcp-atlassian entry in ~/.kiro/settings/mcp.json
    (the same PAT the Jira MCP uses). The file is JSON with // comments."""
    f = Path.home() / ".kiro" / "settings" / "mcp.json"
    if not f.exists():
        return {}
    text = re.sub(r'("(?:\\.|[^"\\])*")|//[^\n]*', lambda m: m.group(1) or "", f.read_text(encoding="utf-8"))
    text = re.sub(r",(\s*[}\]])", r"\1", text)
    try:
        servers = json.loads(text).get("mcpServers", {})
    except ValueError:
        return {}
    env = (servers.get("mcp-atlassian") or {}).get("env", {})
    return {"JIRA_BASE_URL": env.get("JIRA_URL", ""), "JIRA_PAT": env.get("JIRA_PERSONAL_TOKEN", "")}


def load_auth() -> tuple[str, str]:
    """Order: shell env, ~/.config/xray/.env, then the mcp-atlassian config. Never printed."""
    cfg = mcp_atlassian_env()
    f = Path.home() / ".config" / "xray" / ".env"
    if f.exists():
        if f.stat().st_mode & 0o077:
            sys.exit(f"{f} is readable by others. Run: chmod 600 {f}")
        for line in f.read_text().splitlines():
            if "=" in line and not line.lstrip().startswith("#"):
                k, v = line.split("=", 1)
                cfg[k.strip()] = v.strip().strip('"').strip("'")
    base = os.environ.get("JIRA_BASE_URL") or cfg.get("JIRA_BASE_URL", "")
    pat = os.environ.get("JIRA_PAT") or cfg.get("JIRA_PAT", "")
    if not base or not pat:
        sys.exit("No Jira PAT found: set JIRA_PERSONAL_TOKEN in the mcp-atlassian entry of ~/.kiro/settings/mcp.json.")
    return base.rstrip("/"), pat


def ssl_ctx() -> ssl.SSLContext:
    # python.org macOS Python ships without CA certs; keep verification on.
    try:
        import certifi
        return ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        return ssl.create_default_context(cafile="/etc/ssl/cert.pem") if Path("/etc/ssl/cert.pem").exists() \
            else ssl.create_default_context()


class Xray:
    def __init__(self, base: str, pat: str):
        self.base, self.pat, self.ctx = base, pat, ssl_ctx()

    def call(self, method: str, path: str, body=None):
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(self.base + path, data=data, method=method, headers={
            "Authorization": "Bearer " + self.pat, "Accept": "application/json", "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, context=self.ctx, timeout=120) as r:
                raw = r.read().decode() or "null"
                return r.status, json.loads(raw) if raw.strip()[:1] in "{[n" else raw
        except urllib.error.HTTPError as e:
            return e.code, e.read().decode()[:500]

    def run_id(self, exec_key: str, test_key: str) -> str:
        q = urllib.parse.urlencode({"testExecIssueKey": exec_key, "testIssueKey": test_key})
        code, body = self.call("GET", "/rest/raven/1.0/api/testrun?" + q)
        if code != 200 or not isinstance(body, dict) or "id" not in body:
            sys.exit(f"[{test_key}] test run not found in {exec_key}: HTTP {code} {str(body)[:200]}")
        return str(body["id"])


def files_to_upload(png: str | None, reports: Path) -> list[Path]:
    out = [Path(png)] if png else []
    out += sorted(p for p in reports.iterdir() if p.is_file() and not p.name.startswith(".")) if reports.is_dir() else []
    return out


def check_no_secret(paths: list[Path]) -> None:
    for p in paths:
        if p.suffix.lower() in (".json", ".html", ".xml", ".txt", ".md"):
            hits = SECRET.findall(p.read_text(encoding="utf-8", errors="ignore"))
            if hits:
                sys.exit(f"STOP: {p} contains {len(hits)} unmasked token(s). Not uploading. Mask it first.")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--exec", required=True, help="Test Execution key, e.g. CDE-101826")
    ap.add_argument("--manifest", default="evidence/manifest.json", type=Path)
    ap.add_argument("--map", default="evidence/map.csv", type=Path)
    ap.add_argument("--reports", default="bruno/reports", type=Path)
    ap.add_argument("--no-reports", action="store_true", help="upload only the PNG")
    ap.add_argument("--apply", action="store_true", help="send to Jira (default: dry run)")
    ap.add_argument("--check", action="store_true", help="read-only: find each test run and show its status")
    ap.add_argument("--status", default="", help="owner override of the run status for --cases, e.g. EXECUTING. "
                    "Never PASS for a case whose verdict is not PASS")
    ap.add_argument("--cases", default="", help="comma list of cases or test keys to publish, e.g. TC-05,TC-06 (default: all)")
    a = ap.parse_args()

    manifest = json.loads(a.manifest.read_text(encoding="utf-8"))
    if a.cases:
        want = {c.strip() for c in a.cases.split(",") if c.strip()}
        manifest = [m for m in manifest if m["case"] in want or m["test_key"] in want]
    run_ids = {}
    if a.map.exists():
        text = a.map.read_text(encoding="utf-8")
        for r in csv.DictReader(text.splitlines(), delimiter=";" if ";" in text.splitlines()[0] else ","):
            if (r.get("test_run_id") or "").strip():
                run_ids[r["test_key"].strip()] = r["test_run_id"].strip()

    xr = Xray(*load_auth()) if (a.apply or a.check) else None
    if a.check:
        for item in manifest:
            key = item["test_key"]
            rid = run_ids.get(key) or xr.run_id(a.exec, key)
            code, run = xr.call("GET", f"/rest/raven/1.0/api/testrun/{rid}")
            ev = [e.get("fileName") or e.get("filename") for e in (run.get("evidences") or [])] if isinstance(run, dict) else []
            print(f"[{key}] run {rid}: HTTP {code}, status {run.get('status') if isinstance(run, dict) else str(run)[:150]}, evidence {ev}")
        return
    summary = []
    for item in manifest:
        key, v = item["test_key"], item["verdict"]
        status = STATUSES.get(v)
        if a.status:
            if a.status.upper() == "PASS" and v != "PASS":
                sys.exit(f"[{key}] refused: --status PASS but the run verdict is {v}")
            status = a.status.upper()
        if not status or not item.get("png"):
            print(f"[{key}] {item['case']} verdict {v}: skipped, nothing sent")
            summary.append((item["case"], key, v, "-", "skipped"))
            continue
        files = files_to_upload(item.get("png"), Path("/nonexistent") if a.no_reports else a.reports)
        check_no_secret(files)
        names = [p.name for p in files]
        if not a.apply:
            print(f"[{key}] {item['case']} DRY RUN: status -> {status}; evidence -> {', '.join(names)}")
            summary.append((item["case"], key, v, status, "dry run"))
            continue
        rid = run_ids.get(key) or xr.run_id(a.exec, key)
        for p in files:
            ctype = mimetypes.guess_type(p.name)[0] or "application/octet-stream"
            code, body = xr.call("POST", f"/rest/raven/1.0/api/testrun/{rid}/attachment", {
                "data": base64.b64encode(p.read_bytes()).decode(), "filename": p.name, "contentType": ctype})
            if code not in (200, 201):
                sys.exit(f"[{key}] upload {p.name} failed: HTTP {code} {str(body)[:200]}")
        code, body = xr.call("PUT", f"/rest/raven/1.0/api/testrun/{rid}/status?status={status}")
        if code not in (200, 204):
            sys.exit(f"[{key}] status {status} failed: HTTP {code} {str(body)[:200]}")
        code, run = xr.call("GET", f"/rest/raven/1.0/api/testrun/{rid}")
        got = run.get("status") if isinstance(run, dict) else None
        ev = {e.get("fileName") or e.get("filename") for e in (run.get("evidences") or [])} if isinstance(run, dict) else set()
        missing = [n for n in names if n not in ev]
        ok = got == status and not missing
        print(f"[{key}] run {rid}: status {got}, evidence {len(names) - len(missing)}/{len(names)}" +
              ("" if ok else f" MISSING {missing}"))
        summary.append((item["case"], key, v, got, "verified" if ok else "CHECK"))
    print("\n| Case | Test | Verdict | Run status | Result |\n| --- | --- | --- | --- | --- |")
    for s in summary:
        print("| " + " | ".join(str(x) for x in s) + " |")


if __name__ == "__main__":
    main()
