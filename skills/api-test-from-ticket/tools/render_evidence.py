"""Render Xray evidence images from a Bruno run report (reports/report.json).

One PNG per test case: request body on the left; on the right (1) the Then test results
and (2) the API response. Every value comes from the report the owner's run produced.
Nothing is typed by hand. The Authorization header is never shown.

Usage (from the ticket folder):
  python3 <kb>/skills/api-test-from-ticket/tools/render_evidence.py \
      --report bruno/reports/report.json --map evidence/map.csv --env DEV \
      --csv testcases-<TICKET>-api.csv

map.csv (semicolon or comma separated, header required):
  case;test_key
  TC-01;CDE-101811
  TC-02;CDE-101812

Writes evidence/<test_key>-<ENV>.html, .png and evidence/manifest.json. The manifest
lists, per case, the verdict (PASS / FAIL / SKIPPED / NOT FOUND), the PNG path and the
Jira wiki snippet to APPEND to the test case description.
"""
from __future__ import annotations

import argparse
import csv
import html
import json
import os
import re
import shutil
import subprocess
import time
from pathlib import Path

BROWSERS = [
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    shutil.which("google-chrome") or "", shutil.which("chromium") or "", shutil.which("msedge") or "",
]

CSS = """body{margin:0;font:13px -apple-system,Segoe UI,Arial;background:#1e1e1e;color:#ddd;width:1400px}
.top{padding:10px 16px;background:#252526;border-bottom:1px solid #333}
.m{color:#ff9f43;font-weight:700}.meta{color:#999;font-size:12px;margin-top:4px}
.wrap{display:flex}.pane{flex:1;padding:14px 16px;border-right:1px solid #333}
h3{margin:0 0 8px;font-size:13px;color:#4fc1ff;border-bottom:2px solid #4fc1ff;display:inline-block;padding-bottom:3px}
pre{background:#111;padding:12px;border-radius:4px;font:12.5px Menlo,monospace;color:#ce9178;white-space:pre-wrap;word-break:break-all;margin:0 0 14px}
.n{display:inline-block;background:#4fc1ff;color:#000;border-radius:50%;width:18px;height:18px;text-align:center;font-weight:700;margin-right:6px}
.t{padding:6px 8px;margin:4px 0;border-radius:3px;background:#1f3a1f}.t.fail{background:#4a1f1f}
.b{color:#7ed957;font-weight:700;margin-right:6px}.fail .b{color:#ff6b6b}
.sum{font-weight:700;margin:6px 0 14px}.ok{color:#7ed957}.ko{color:#ff6b6b}"""


def load_results(report: Path) -> list[dict]:
    data = json.loads(report.read_text(encoding="utf-8"))
    runs = data if isinstance(data, list) else [data]
    return [r for run in runs for r in run.get("results", [])]


def pick(results: list[dict], case: str) -> list[dict]:
    """All requests of one case folder (TC-NN-...), in run order."""
    tag = f"/{case}-"
    return [r for r in results if tag in (r.get("suitename") or r.get("path") or "")]


def judged(reqs: list[dict]) -> dict | None:
    """The request that carries the Then tests. Loop cases assert on the last iteration."""
    with_tests = [r for r in reqs if r.get("testResults")]
    return with_tests[-1] if with_tests else None


def verdict(reqs: list[dict]) -> str:
    if not reqs:
        return "NOT FOUND"
    tests = [t for r in reqs for t in r.get("testResults", [])]
    if any(r.get("status") == "skipped" for r in reqs) and not tests:
        return "SKIPPED"
    if not tests or any(r.get("error") for r in reqs):
        return "FAIL"
    return "PASS" if all(t.get("status") == "pass" for t in tests) else "FAIL"


def body_text(v) -> str:
    if v is None or v == "":
        return "(no body)"
    if isinstance(v, str):
        try:
            return json.dumps(json.loads(v), indent=2, ensure_ascii=False)
        except ValueError:
            return v
    return json.dumps(v, indent=2, ensure_ascii=False)


def page(case: str, key: str, title: str, env: str, when: str, reqs: list[dict]) -> str:
    e = html.escape
    main = judged(reqs) or reqs[-1]
    tests = [t for r in reqs for t in r.get("testResults", [])]
    passed = sum(t.get("status") == "pass" for t in tests)
    rows = "".join(
        f'<div class="t {"pass" if t.get("status") == "pass" else "fail"}"><span class="b">'
        f'{"&#10004; PASSED" if t.get("status") == "pass" else "&#10008; FAILED"}</span>{e(t.get("description", ""))}</div>'
        for t in tests)
    if len(reqs) > 3:  # loop case: same request repeated, one body is enough
        left = f'<div class="meta">{len(reqs)} calls, same request</div><pre>{e(body_text(main["request"].get("data")))}</pre>'
    elif len(reqs) > 1:  # Given + When requests
        left = "".join(f'<div class="meta">{e(r["request"]["method"])} {e(r["request"]["url"])}</div>'
                       f'<pre>{e(body_text(r["request"].get("data")))}</pre>' for r in reqs)
    else:
        left = f'<pre>{e(body_text(main["request"].get("data")))}</pre>'
    resp = main.get("response") or {}
    ok = tests and passed == len(tests)
    return f"""<!doctype html><meta charset="utf-8"><style>{CSS}</style>
<div class="top"><span class="m">{e(main["request"]["method"])}</span> {e(main["request"]["url"])}
<div class="meta">{e(key)} · {e(case)} {e(title)} · Bruno run (environment {e(env.lower())}) · {e(when)}</div></div>
<div class="wrap"><div class="pane"><h3>Request Body (JSON)</h3>{left}</div>
<div class="pane"><h3><span class="n">1</span>Tests</h3>
<div class="sum {"ok" if ok else "ko"}">{"All PASSED" if ok else "NOT ALL PASSED"} ({passed}/{len(tests)})</div>{rows}
<br><h3><span class="n">2</span>Response</h3>
<div class="meta" style="margin-bottom:6px"><span>{e(str(resp.get("status", "")))} {e(str(resp.get("statusText", "")))}</span> · {e(str(resp.get("responseTime", "")))} ms</div>
<pre>{e(body_text(resp.get("data")))}</pre></div></div>"""


def height(reqs: list[dict]) -> int:
    """Window height that fits the right pane (tests + response), so nothing is clipped."""
    main = judged(reqs) or reqs[-1]
    tests = sum(len(r.get("testResults", [])) for r in reqs)
    lines = body_text((main.get("response") or {}).get("data")).count("\n") + 1
    return max(500, 260 + 34 * tests + 17 * min(lines, 120))


def screenshot(html_path: Path, png_path: Path, h: int) -> None:
    browser = next((b for b in BROWSERS if b and Path(b).exists()), None)
    if not browser:
        raise SystemExit("No Edge/Chrome/Chromium found for the headless screenshot.")
    subprocess.run([browser, "--headless=new", "--disable-gpu", "--hide-scrollbars", f"--window-size=1400,{h}",
                    f"--screenshot={png_path}", html_path.resolve().as_uri()],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--report", default="bruno/reports/report.json", type=Path)
    ap.add_argument("--map", default="evidence/map.csv", type=Path)
    ap.add_argument("--env", default="DEV")
    ap.add_argument("--out", default="evidence", type=Path)
    ap.add_argument("--csv", type=Path, help="test case CSV; titles come from its Summary (row N = TC-N)")
    a = ap.parse_args()

    results = load_results(a.report)
    titles = {}
    if a.csv:
        crow = list(csv.reader(a.csv.read_text(encoding="utf-8").splitlines(keepends=True), delimiter=";"))[1:]
        titles = {f"TC-{i:02d}": re.sub(r"^(\[[^\]]+\])+\s*", "", r[1]) for i, r in enumerate(crow, 1) if len(r) > 1}
    when = time.strftime("%d %b %Y %H:%M", time.localtime(os.path.getmtime(a.report)))
    text = a.map.read_text(encoding="utf-8")
    rows = list(csv.DictReader(text.splitlines(), delimiter=";" if ";" in text.splitlines()[0] else ","))
    a.out.mkdir(exist_ok=True)
    manifest = []
    for row in rows:
        case, key = row["case"].strip(), row["test_key"].strip()
        reqs = pick(results, case)
        v = verdict(reqs)
        item = {"case": case, "test_key": key, "verdict": v, "png": None, "append": None}
        if reqs:
            folder = Path(reqs[0].get("suitename", "")).parent.name
            title = titles.get(case) or (folder.split("-", 2)[-1].replace("-", " ") if folder.startswith(case) else "")
            name = f"{key}-{a.env}"
            h = a.out / f"{name}.html"
            p = a.out / f"{name}.png"
            h.write_text(page(case, key, title, a.env, when, reqs), encoding="utf-8")
            screenshot(h, p, height(reqs))
            item["png"] = str(p)
            # Markdown accepted by the mcp-atlassian jira_update_issue tool (proven on CDE-101811:
            # renders a table with header ENV and the attached image). APPEND, never replace.
            item["append"] = f"|{a.env}|\n|---|\n|![{p.name}]({p.name})|"
        manifest.append(item)
        print(f"{case} {key}: {v}" + (f" -> {item['png']}" if item["png"] else ""))
    (a.out / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
