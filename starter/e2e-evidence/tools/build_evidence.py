"""Write evidence/<KEY>-<ENV>.html: header, Then checks, screenshots side by side.
Usage: python3 build_evidence.py spec.json   (spec: key, title, env, lines[], checks[[text, ok]], shots[[file, caption]])"""
import html
import json
import sys

spec = json.load(open(sys.argv[1], encoding="utf-8"))
e = html.escape
checks = "".join(
    f'<div class="t {"" if ok else ("pend" if ok is None else "fail")}"><b>{"PASS" if ok else ("PENDING" if ok is None else "FAIL")}</b> {e(t)}</div>' for t, ok in spec["checks"]
)
shots = "".join(f'<div class="c"><p>{e(c)}</p><img src="{e(f)}"></div>' for f, c in spec["shots"])
def _json(f):
    try:
        return json.dumps(json.load(open("evidence/" + f, encoding="utf-8")), indent=1)
    except Exception:
        return open("evidence/" + f, encoding="utf-8").read()
jsons = "".join(f'<div class="j"><p>{e(c)}</p><pre>{e(_json(f))}</pre></div>' for f, c in spec.get("json", []))
lines = "".join(f'<div class="meta">{e(x)}</div>' for x in spec.get("lines", []))
page = f"""<!doctype html><meta charset="utf-8"><style>
body{{margin:0;padding:20px;font:14px -apple-system,Segoe UI,Arial;color:#222;width:{max(3, len(spec['shots'])) * 436 + 20}px}}
h1{{font-size:18px;margin:0 0 6px}}.meta{{color:#555;margin:2px 0}}
.checks{{margin:12px 0}}.t{{padding:5px 8px;margin:3px 0;border-radius:3px;background:#e7f6ea}}.t.fail{{background:#fde8e8}}
.t b{{color:#0a7f2e;margin-right:6px}}.t.fail b{{color:#c0392b}}.t.pend{{background:#fff4d6}}.t.pend b{{color:#b7791f}}
.row{{display:flex;gap:24px}}.c{{width:412px}}.c p{{font-weight:600;margin:0 0 6px}}.c img{{width:412px;border:1px solid #ccc;display:block}}
.jrow{{display:flex;flex-wrap:wrap;gap:16px;margin-top:16px}}.j{{width:560px}}.j p{{font-weight:600;margin:0 0 4px}}.j pre{{background:#111;color:#9cdcfe;padding:10px;border-radius:4px;font:11.5px Menlo,monospace;white-space:pre-wrap;word-break:break-all;margin:0}}
</style><h1>{e(spec['key'])} · {e(spec['title'])}</h1>{lines}<div class="checks">{checks}</div><div class="row">{shots}</div><div class="jrow">{jsons}</div>"""
out = f"evidence/{spec['key']}-{spec['env']}.html"
open(out, "w", encoding="utf-8").write(page)
print(out)
