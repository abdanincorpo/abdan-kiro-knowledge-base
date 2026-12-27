---
name: e2e-testing-workflow
description: Step-by-step workflow for executing one Xray Test Execution of WEB (E2E) cases on CITA, from the assessment and existing cases to a visible Playwright run, DB checks through the read-only db-evidence-api, a review report, and publishing after the owner's review. Proven on CDE-76122 / Test Execution CDE-103562 (24 Dec 2026).
---

# E2E testing workflow

One ticket, one Test Execution. Phases run in order. A **gate** means: stop, show the output,
wait for the owner. Detailed rules: `skills/e2e-evidence-playwright/SKILL.md`.

## Who and what

| Item | Path |
| --- | --- |
| Role | `role/qa-engineer.md` |
| Test case rules | `skills/qa-design-pattern/SKILL.md` |
| Execution and evidence rules | `skills/e2e-evidence-playwright/SKILL.md` |
| Publishing | `skills/api-test-from-ticket/evidence.md`, `tools/xray_publish.py` |
| Browser | `skills/playwright-cli` (headed Edge) |
| DB checks | `starter/db-evidence-api` (read-only FastAPI) |
| Evidence tools | `starter/e2e-evidence/tools` (`build_evidence.py`, `render.sh`, `xray_gherkin.py`) |
| Source (whitebox) | `knowledge-bank/cita-ct-source/<repo>` with codegraph |

## Ticket folder

```
<ticket>/                         for example CDE-76122/
  asessment.md                    Confluence assessment as markdown (scope source)
  testcase-coverage-analysis.md   existing vs new cases, with the JQL
  testcases/                      testcases-<TICKET>.csv/.xlsx, testcases-analysis-<TICKET>.md
  e2e/
    .env                          BASE_URL, PHONE, OTP_URL (chmod 600)
    build_evidence.py render.sh   copied from starter/e2e-evidence/tools
    evidence/                     screenshots, JSON, spec-*.json, <KEY>-<ENV>.png, run-<KEY>/
    execution-report-<TE>.md      the review file
```

## Phases

### 1. Scope
- Read the assessment from Confluence (MCP `confluence_get_page`), save it as markdown.
  Draw its diagrams in Mermaid; flag where a diagram and the text disagree.
- Scope comes from the assessment only. A flow it does not name (for example Login) is out of
  scope, even if Xray has cases for it.

**Gate 1:** owner confirms scope.

### 2. Existing cases and new cases
- Search Xray with the owner's JQL (`issue in TestRepositoryFolderTests(CDE,'WEB/Cita','true')`),
  narrow it by summary, and show every JQL used.
- Decide per requirement: reuse, new, or combine. Write `testcase-coverage-analysis.md`.
- Write new cases in the template with `qa-design-pattern`. Checks the team cannot run (a real
  SMS on a device, a stopped service) become DB-log checks or developer unit tests.

**Gate 2:** owner reviews the CSV.

### 3. Set up the run
- `e2e/.env` (chmod 600) with the account and OTP URL from the owner.
- DB API: `.env` with `SOURCE_DB_URL`, `MASTER_DB_URL`, `LOG_DB_URL`; start it; `/health`.
- Read the live config: `GET /config/phone-change`.
- Open the visible browser: `playwright-cli -s=live open <site>/login --browser=msedge --headed`,
  `resize 412 915`.
- Read each case's Gherkin: `python3 xray_gherkin.py <KEY> ...` (one key per request).
- Tell the owner which store and numbers will change and whether a revert is possible.

### 4. Execute every case (no publishing)
For each case:
1. Whitebox the screen and API in the source when a step or message is unclear.
2. Take the "before" DB snapshots.
3. Do the steps in the visible window; screenshot each step.
4. Save API responses from the page (`response-body <n>`) and the "after" DB snapshots.
5. Judge every Then; write `evidence/spec-<KEY>.json`; build and render the image; open it.
6. On a blocker (no account, hidden page, missing table): screenshot it, show it, ask the
   owner, and continue with the next case that does not depend on it.

Plan shared actions: one successful phone change can serve several cases. Take every
"before" first.

### 5. Review report
Write `e2e/execution-report-<TE>.md`: summary table (test, run, verdict, Jira state, proposed
action), one section per case (image, Then table with the value seen, JSON list), corrections
to anything already published, open questions for Dev or PO, and the store state after the run.

**Gate 3:** owner reviews the report and gives the status per case.

### 6. Publish (after the owner's review)
Per case, in the order the owner approves:
1. Attach the PNG to the test; append the `|DEV|` table to the description; verify the
   rendered description.
2. Copy the JSON into `evidence/run-<KEY>/`; `xray_publish.py --cases <KEY> --reports
   evidence/run-<KEY>` dry run, then `--apply` with the approved status.
3. Read back with `--check`. Update the report's "Jira now" column.

### 7. Hand over
- Short summary: published, waiting on the owner, open questions.
- Leave the browser open unless the owner asks to close it. Stop the DB API when testing is
  done (`pkill -f "uvicorn main:app --host 127.0.0.1 --port 8799"`).

## Done when
- [ ] Every case in the Test Execution has a verdict: PASS, FAIL, BLOCKED, NOT RUN or
      EXECUTING (inconclusive), each explained in the report.
- [ ] Every DB expectation was checked through the DB API, never by a direct query.
- [ ] Every published image was opened and checked first; descriptions kept the owner's text.
- [ ] Run statuses read back with `--check`.
- [ ] Store state after the run and open questions are in the report.
