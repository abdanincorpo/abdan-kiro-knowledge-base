---
name: api-testing-workflow
description: Step-by-step workflow for one API ticket, from ticket to Xray test cases, TypeScript test script and run report. Says which role, skills, examples and starter to use at each phase, what each phase produces, and where to stop for the owner's review.
---

# API testing workflow

One ticket, one endpoint. Phases run in order. A **gate** means: stop, show the output,
wait for the owner's review before the next phase.

## Who and what

| Item | Path |
| --- | --- |
| Role | `role/qa-engineer.md` (Software QA Engineer) |
| Test case rules | `skills/qa-design-pattern/SKILL.md` |
| Workflow and script rules | `skills/api-test-from-ticket/SKILL.md` |
| Code rules | `skills/guideline/andrej-karpathy-guideline-skill.md` |
| Template and examples | `knowledge-bank/example/testcase-template.csv`, `testcase-generated-example-*.csv` |
| Starter project | `starter/api-testing/tests` |

## Inputs (from the owner)

| File | Role | Required |
| --- | --- | --- |
| `description.md` | Ticket. The only source of scope | Yes |
| `prd.md`, `prd-id.md` | Background. Used to align the analysis | Yes |
| `template.csv` | Xray import format | Yes |
| `*.postman_collection.json` | Method, path, headers, query, target host | Optional |

If a required input is missing, ask once, then continue and state the gap.

## Ticket folder

Each ticket gets its own copy of the starter:

```
<ticket-folder>/                    for example CDE-83165/
  inputs/                           description.md, prd*.md, template.csv, postman
  testcases/
    testcases-<TICKET>.csv          source of truth
    testcases-<TICKET>.xlsx         generated from the CSV
    testcases-analysis-<TICKET>.md
  tests/                            copied from starter/api-testing/tests
```

## Phases

### 0. Set up
- Copy `starter/api-testing/tests` into the ticket folder. Put the inputs in `inputs/`.
- `npm install`, `cp .env.example .env`. The owner fills `.env`. Never read or print tokens.

**Output:** ticket folder ready.

### 1. Scope
- Read `description.md`. Write down: endpoint, method, acceptance criteria (for example
  p95 < 200 ms, no 300 s timeout, no error-rate regression, root cause documented).
- Read the PRD for background. List anything wider than the ticket as "out of scope".
- Note open questions for Dev or PO.

**Output:** a short scope note in chat (endpoint, criteria, out of scope, open questions).
**Gate 1:** owner confirms the scope.

### 2. Script skeleton
- Add the endpoint spec and `scenarios/<endpoint>.ts`. One function per planned
  scenario, grouped Success, Bad Request, 404, Unauthorized.
- Keep `core/` unchanged. Ticket values go in `.env` and `scenarios/`.
- Every scenario explains its fail and skip reasons, and records real request/response
  evidence with the token masked.
- Run `npm run typecheck`.

**Output:** compiling script.
**Gate 2:** owner reviews the scenario list.

### 3. Test cases (CSV)
- Write `testcases-<TICKET>.csv` with the `qa-design-pattern` rules. Check the
  pre-delivery checklist at the end of that skill.
- Build the XLSX from the CSV: `node tools/buildTestcases.mjs`.

**Output:** CSV + XLSX.
**Gate 3:** owner reviews the CSV.

### 4. Align script to CSV
- One scenario per CSV row, same order, `title` = CSV Summary.
- Run `npm run typecheck` and `npm run check:trace`. Both must pass.

**Output:** script that matches the CSV 1:1.

### 5. Analysis and docs
- Write `testcases-analysis-<TICKET>.md`: one table, exactly the CSV columns plus
  explanation columns (why this case, ticket/PRD source, expected result, risk).
  Align it with the PRD.
- Update `tests/README.md` and `tests/docs/TEST_PLAN.md` to the current case count.

**Output:** analysis + docs in sync with the CSV.
**Gate 4:** owner reviews the analysis.

### 6. Hand over the run
- Give the owner the commands and a brief of the test data each case needs:

  ```bash
  cd tests
  npm run typecheck
  npm run check:trace
  npm test                 # or npm run test:success | test:bad-request | test:404 | test:unauthorized
  ```
- Stop. **The owner runs the tests.** Do not call the API.

### 7. Read the report
- Read the latest file in `tests/reports/`.
- For each FAIL: category and reason. Mark which are expected (for example performance
  before the fix) and which need Dev or PO.
- For each SKIP: what data is missing and how the owner gets it.
- If the token check failed, say that first. Other results are not trustworthy until it
  passes.

**Output:** short run brief in chat.

### 8. Evidence to Jira (when the owner asks)
- Follow `skills/api-test-from-ticket/evidence.md`: map cases to test keys, render the
  PNGs from `bruno/reports/report.json`, attach, **append** the `|<ENV>|` table to each test
  description (never replace it), verify the rendered description.
- Test run: `tools/xray_publish.py --exec <TE>` (dry run), then `--apply`: PNG + every file in
  `bruno/reports/` to the run's Evidence, status from the verdict, read back and verified.
**Output:** a table of case, key, verdict, attached, appended, run evidence, run status.
### 9. Iterate
- CSV change → regenerate XLSX → `check:trace` → align script only if the owner allows.
- "CSV only" → change the CSV and XLSX, nothing else.
- Case count changed → update the analysis and docs.

## Optional steps (only when asked)

| Step | Rule |
| --- | --- |
| Test case review | Markdown table matching CSV numbering plus an **Information** column |
| Related Jira cases | Repos WEB CITA, WEB Control Tower, API CITA, API Control Tower. Max 10. Show the JQL. Judge why each is or is not critical |
| MCP smoke test | Retrieve a single issue only |
| Hooks | Write a proposal markdown in `hooks/` first. Create after approval |

## Done when

- [ ] Only the ticket's endpoint is covered, with Success, Bad Request, 404, Unauthorized.
- [ ] CSV passes the `qa-design-pattern` checklist. XLSX regenerated from it.
- [ ] `npm run typecheck` and `npm run check:trace` pass.
- [ ] Analysis, README and test plan match the CSV case count.
- [ ] No real token in `.env.example`, reports shared in chat, or any committed file.
- [ ] Run brief given after the owner's run, with every FAIL and SKIP explained.
