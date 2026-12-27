# Evidence to Jira (Xray) after a Bruno run

Proven on CDE-83167: TC-01 -> test CDE-101811, Test Execution CDE-101826 (16 Dec 2026).
Run this loop every time the owner says "I've run the Bruno files, attach the evidence".

## Inputs (ask once if missing)
| Input | Example |
| --- | --- |
| Bruno run report | `bruno/reports/report.json` (from `./run_bruno.sh`, the CLI) |
| Case to test key | `TC-01 -> CDE-101811` (one line per case) |
| Test Execution | `CDE-101826` |
| Environment label | `DEV` (the table header; `SIT`, `UAT` later) |

If the owner ran only the Bruno desktop app, there is no `report.json`. Ask for a CLI run
(`./run_bruno.sh`) or a screenshot from the owner. Never type results by hand.

## Loop (one pass per case, repeatable)
1. **Map:** write `evidence/map.csv` in the ticket folder:
   ```
   case;test_key;test_run_id
   TC-01;CDE-101811;6124992
   ```
   To find the keys: `jira_get_issue <Test Execution> fields=customfield_16027` lists the tests
   (`testKey`, `testRunId`). `test_run_id` is optional (the publish script can look it up). Match the Summary with the CSV row (summary =
   `[API][CITA][...] <title>`).
2. **Render:** from the ticket folder:
   ```bash
   python3 ~/Documents/b2b-cita-qa/abdan-kiro-knowledge-base/skills/api-test-from-ticket/tools/render_evidence.py \
     --report bruno/reports/report.json --map evidence/map.csv --env DEV --csv testcases-<TICKET>-api.csv
   ```
   One `evidence/<KEY>-<ENV>.png` per case: request body on the left; on the right
   (1) Tests with every Then result and (2) the response. Loop cases (p95, 100 calls) show
   one body and the final assertions. `evidence/manifest.json` gives the verdict
   (PASS / FAIL / SKIPPED / NOT FOUND) and the text to append.
3. **Check:** open each PNG (read_file) before uploading. It must show the case title and
   the right verdict. Publish PASS cases. For FAIL, SKIPPED and NOT FOUND, report the
   category and reason first and ask; the owner usually wants FAIL evidence published with
   status EXECUTING (step 6).
4. **Attach:** `jira_update_issue issue_key=<KEY> attachments=<abs path to PNG> return_fields=attachment`.
5. **Append to the description (never replace):**
   1. `jira_get_issue <KEY> fields=description` and keep the current text exactly.
   2. New description = current text + `\n\n` + the `append` text from the manifest
      (empty current text: the `append` text alone):
      ```
      |DEV|
      |---|
      |![CDE-101811-DEV.png](CDE-101811-DEV.png)|
      ```
   3. `jira_update_issue <KEY> fields={"description": "<new description>"}`.
   4. Verify: `jira_get_issue <KEY> fields=description expand=renderedFields`. The old content
      must still be there and the rendered HTML must hold a `<th>DEV</th>` table with an
      `<img src=".../secure/attachment/...">`. If the old content changed, restore it at once.
   5. The MCP converts the stored text to Jira wiki (`- item` becomes `* item`, `|DEV|`
      becomes `||DEV||`). The text stays the same; this is expected, not a lost description.
   6. Same environment already in the description (re-run): append a new table, do not edit
      the old one. Say so to the owner.
6. **Test run (Evidence + status):** upload the PNG and **every file in `bruno/reports/`**
   (`report.html`, `report.json`, `junit.xml`) to the test run's Evidence section, then set the
   run status from the verdict:
   ```bash
   python3 ~/Documents/b2b-cita-qa/abdan-kiro-knowledge-base/skills/api-test-from-ticket/tools/xray_publish.py --exec CDE-101826            # dry run
   python3 ~/Documents/b2b-cita-qa/abdan-kiro-knowledge-base/skills/api-test-from-ticket/tools/xray_publish.py --exec CDE-101826 --apply    # send
   ```
   - Always dry run first and show the plan. `--apply` only when the owner asked for it.
   - Status comes only from the manifest verdict: PASS -> PASS, FAIL -> FAIL. SKIPPED and
     NOT FOUND send nothing.
   - Owner override: `--cases TC-02,TC-03 --status EXECUTING` (any Xray status the owner names).
     Used for latency cases that fail until the fix ships: evidence and the description table
     are still published, and the run stays EXECUTING. The script refuses `--status PASS` when
     the verdict is not PASS.
     > "For the 3 testcases still update it (the evidence etc) and set it into executing as status"
   - The script stops if any report file holds an unmasked token. Bruno masks it
     (`Bearer *****`); never upload a report that fails this check.
   - It reads the run back and prints `status PASS, evidence 4/4`. Anything else is `CHECK`.
   - Auth: the script uses the same PAT as the Jira MCP (`JIRA_URL` + `JIRA_PERSONAL_TOKEN` in
     the `mcp-atlassian` entry of `~/.kiro/settings/mcp.json`). Do not ask the owner for a
     token or a new file; it is already there. Never print it.
     > "ive created the PAT on jira current existing MCP why you askin on em again?"
   - Read-only check first: `xray_publish.py --exec <TE> --check` (run id, status, evidence).
   - `--cases TC-05,TC-06` (or test keys) limits the step to the cases being published now, so
     already-published runs are not uploaded twice and FAIL cases wait for the owner.
   - Proven on CDE-101826 / CDE-101811 (run 6124992): `status PASS, evidence 4/4`.
   - Endpoints (Xray Server v1.0): `GET /rest/raven/1.0/api/testrun?testExecIssueKey=&testIssueKey=`,
     `POST /rest/raven/1.0/api/testrun/{id}/attachment`, `PUT /rest/raven/1.0/api/testrun/{id}/status?status=`,
     `GET /rest/raven/1.0/api/testrun/{id}`.
7. **Report** in one short table: case, key, verdict, attached to test, description appended,
   run evidence uploaded, run status.

## Rules
- Evidence comes only from the owner's run (`report.json`). The image is rendered from it;
  say so when you hand it over ("rendered from the Bruno CLI report, not a window
  screenshot"). macOS blocks screen capture for the agent (`screencapture` fails), so a
  real window screenshot must come from the owner.
- The Authorization header is never rendered. Do not add headers to the image.
- Description updates append only. Read first, concat, write, verify.
- Ask before uploading when the verdict is not PASS.
- Keep the PNGs in `<ticket>/evidence/`; they are the local copy of what was attached.

## E2E (WEB) evidence
See `skills/e2e-evidence-playwright/SKILL.md`. It uses the publish steps above with
`--manifest evidence/e2e-manifest.json --map evidence/e2e-map.csv --no-reports`.
