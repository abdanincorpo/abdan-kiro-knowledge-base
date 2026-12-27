"""Print the Cucumber definition of Xray tests (read-only). Usage: python3 xray_gherkin.py CDE-1 CDE-2 ..."""
import json
import sys
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path.home() / "Documents/b2b-cita-qa/abdan-kiro-knowledge-base/skills/api-test-from-ticket/tools"))
import xray_publish as x  # noqa: E402  (reuses the mcp-atlassian PAT, never prints it)

base, pat = x.load_auth()
for key in sys.argv[1:]:  # one key per call: a long keys= list returned nothing
    req = urllib.request.Request(f"{base.rstrip('/')}/rest/raven/1.0/api/test?keys={key}",
                                 headers={"Authorization": "Bearer " + pat, "Accept": "application/json"})
    data = json.load(urllib.request.urlopen(req, context=x.ssl_ctx()))
    print(f"== {key}\n{(data[0].get('definition') or '').strip() if data else '(none)'}")
