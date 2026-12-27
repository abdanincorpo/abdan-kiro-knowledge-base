# Session Recap: QA Workflow for CDE-83165

Purpose: capture what was done in this session and the rules enforced along the
way, as input for a Kiro skill or hooks.

**Ticket:** CDE-83165, `[API] CITA - GET /order_history - Query/Latency Improvement`.
**Scope:** the order history list endpoint only. `/order_history/:orderId` is CDE-83058.

## 1. What was done, in order

| # | Step | Result |
| --- | --- | --- |
| 1 | Gave the inputs: `prd.md`, `prd-id.md`, `description.md` (the ticket) and `template.csv` (Xray import format). Asked to convert them to test cases. | Starting point |
| 2 | Changed course: build the **TypeScript test script first**, with one function per scenario and reliable results. | `tests/` project |
| 3 | Ran the script. Everything was skipped because `.env` was never loaded, then failures appeared. Asked **why** each one failed. | `.env` loader, failure explanations with categories |
| 4 | Asked for documentation and reporting. | Markdown and JSON reports, `docs/TEST_PLAN.md` |
| 5 | Asked for the test cases in `template.csv` format. | First CSV (26 cases) |
| 6 | Corrected the CSV: Labels column 9 = `manual`, column 11 left empty (another division fills criticality). Gherkin steps on separate lines. Asked for an Excel version. | CSV and `.xlsx` |
| 7 | Asked for an analysis markdown: a table exactly like the CSV plus explanation columns. | `testcases-analysis-CDE-83165.md` |
| 8 | Caught **over-scoping**: the cases covered the whole PRD, but the ticket is `description.md` only. | Rescoped to 12 `order_history` cases |
| 9 | Asked for four scenario types: Success, Bad Request, 404, Unauthorized. | 24 cases |
| 10 | Asked to align the script with the updated CSV. | 24 scenarios, `check:trace` |
| 11 | Asked what to do so cases are not skipped. | Brief of test data needed |
| 12 | Asked for request, headers (with Bearer token) and response in the report for every case. Asked if the AI wrote that evidence. | Evidence recorder. The script captures it; it is not AI-written |
| 13 | Told me to **focus on the CSV only and not touch the script**. Refined the Description column so it does not repeat the scenario. | Shorter Descriptions |

## 2. Rules you enforced

**Test case CSV**
- Follow `template.csv` exactly: `;` delimiter, 13 columns, Test Type `Cucumber`.
- Labels: col 7 `cita`, col 8 `performance`, col 9 `manual`, col 10 `positive` or `negative`, **col 11 empty**.
- Summary format: `[API][CITA][Success|Bad Request|404|Unauthorized] <title>`.
- Gherkin: `Given`, `When`, `Then` and `And` each on their own line. Declarative not imperative
- **Description must not repeat the scenario** (valid token, endpoint, expected status). Keep only extra context: test data, baselines, exact messages, how to test, what was observed on QA.
- Always keep an `.xlsx` that matches the CSV.

**Scope and honesty**
- Scope comes from the **ticket (`description.md`)**. The PRD is background only.
- Acceptance criteria to cover: p95 < 200 ms, no 300 s timeout, no error-rate regression, root cause documented.
- Performance cases are expected to fail before the fix. Say so.
- Explain every failure with a reason and a category, not just "got 400".

**Script and reports**
- One scenario function per CSV row, in CSV order, and the title is the CSV Summary. `npm run check:trace` proves it.
- Skipped means missing data, and the skip message says what is missing.
- Reports record the request, headers, body and response for every case. The token is masked.
- When told "don't modify the script", only the CSV and the Excel change.

## 3. Mistakes to avoid next time

- Writing cases for the wider PRD instead of the ticket.
- `source .env` in the shell: zsh strips the JSON quotes. Let the script read `.env`.
- Treating a rejected token as a passing "fast" result. Check the token first.
- Putting a real token in `.env.example`. Use a placeholder.
- Repeating scenario content in Description.

## 4. Files

| File | Role |
| --- | --- |
| `description.md`, `prd.md`, `prd-id.md`, `template.csv` | Inputs |
| `testcases-CDE-83165.csv` | Source of truth for the cases |
| `testcases-CDE-83165.xlsx` | Generated from the CSV: `node tools/buildTestcases.mjs` (in `tests/`) |
| `testcases-analysis-CDE-83165.md` | Reasoning per case. **Still lists the old 12 cases; needs updating to 24** |
| `tests/src/scenarios/orderHistory.ts` | The 24 automated scenarios |
| `tests/reports/` | Run reports with evidence (git-ignored) |
| `tests/docs/TEST_PLAN.md` | **Out of date** (still describes 7 endpoints) |

## 5. Ideas for a skill or hooks

**Skill: "ticket to test cases"**, steps:
1. Read the ticket and take the scope from it only.
2. Read `template.csv` and keep its columns.
3. Write the Success, Bad Request, 404 and Unauthorized cases using the rules above.
4. Generate the `.xlsx`, then write the analysis table.
5. Build or align the script, run `check:trace`, run against QA, and write the report.
6. Give a brief of the test data still needed.

**Hooks**
- **PostFileSave** on `testcases-*.csv`: regenerate the `.xlsx` and run `npm run check:trace`.
- **PostFileSave** on `tests/src/**/*.ts`: run `npm run typecheck`.
- **PostFileSave** on `testcases-*.csv`, check the format: 13 columns, col 9 `manual`, col 11 empty. Reminds the agent of the Description rule.
- **PreToolUse** on writes to `.env.example`: block it if the content looks like a real JWT.

Decide whether the skill should live in the workspace (`.kiro/`) or at user level.
