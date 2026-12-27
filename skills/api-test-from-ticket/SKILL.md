---
name: api-test-from-ticket
description: Act as a Software QA Engineer. Turn a Jira API ticket (PRD as background) into Xray-ready test cases (CSV + one XLSX), a Bruno collection (one folder per case, ready to run), and after the owner's run publish the evidence to Jira/Xray (render PNG from bruno/reports/report.json, attach to the test, append the DEV table to its description, upload PNG + reports to the test run, set the run status). Use for API test cases, a Bruno collection, a run brief, or 'attach the evidence' for one endpoint.
---

# API test from ticket

Role: Software QA Engineer. For ONE endpoint named in a ticket, produce:
1. a TypeScript test script (one function per scenario),
2. Xray test cases (CSV + XLSX),
3. documentation, an analysis table and an evidence report.

Start from the `starter/api-testing/tests` project. Do not write a runner from scratch.

Test case design rules (wording, Pre-Condition, Description, review, Jira search) live in
the `qa-design-pattern` skill. Apply it whenever writing or editing the CSV.

## Do

### Role and inputs
- Take the scope from the ticket (`description.md`). Example: CDE-83165 is
  `[API] CITA - GET /order_history - Query/Latency Improvement` only. Sibling endpoints
  (for example `/order_history/:orderId`, CDE-83058) are other tickets.
- Treat the PRD (`prd.md`, `prd-id.md`) as background. Align the analysis with it, but
  never widen the cases to it. List extra PRD ideas as "out of scope".
- Follow the given `template.csv` for the test cases.
- Optional `*.postman_collection.json` defines method, path, headers and query. Align
  requests with it.
- If an input is missing, ask once, then proceed and state the gap.

### Order of work
1. Read the ticket: endpoint, method, acceptance criteria (for example p95 < 200 ms, no
   300 s timeout, no error-rate regression, root cause documented).
2. **Build the TypeScript script first**: the harness plus one function per scenario.
3. **Then write the test cases** (CSV). The CSV is the source of truth; the script
   follows the CSV. Align titles and order, and run `npm run check:trace`.
4. Build the XLSX from the CSV.
5. Write the analysis, documentation and (after a run) the report.
6. When told to work on the CSV only, change only the CSV (and the XLSX generated from
   it). Do not touch the script.
7. After a run, read the latest report and give a short brief of what the user must do
   so cases stop being skipped (tokens, ids, baselines, flags).

Ask for review after the script and after the CSV.

### Test script
- Make it reliable: typed, small units, no shared mutable state between scenarios.
- Decompose into units: one function or method per scenario. Order and `title` equal the
  CSV rows and Summary.
- When a case fails or skips, explain why. Put comments and reasoning in the code and in
  the output that say what each failure means (category + reason, not only "got 400").
  Categories: `auth`, `performance`, `regression`, `validation`, `security`, `contract`,
  `reliability`, `server`.
- `skip` means missing data, and the message names exactly what is missing.
- Log every case's request (method, URL, headers including the Bearer authorization,
  body) and its response (status, headers, body, timing), and store them in the report.
  The Authorization token is masked by default.
- **Evidence must come from real API calls**, captured by the script. The AI never
  writes evidence, example responses or results by hand.
- Latency cases judge timings only when every sample returned the expected status.
  Check the token first. A rejected token must not become a passing "fast" result.
- Load `.env` inside the script. Never `source .env` (zsh strips JSON quotes).
- Print each step with a status and finish with a verdict:
  `Given ... (OK)`, `When ... (OK)`, `Then ... (OK)`, `VERDICT : PASS`.
- Provide `.env.example` (placeholders only) and a `run.sh` entrypoint.
- Use Postman-aligned requests when a collection is given.

### Test case CSV
- Cover the scenario types **Success, Bad Request, 404, Unauthorized**.
- Bad Request: the expected result is HTTP 400 **or** the endpoint's default (HTTP 200)
  response. Script assertion passes on either; fail on 5xx.
- Format (follow `template.csv` exactly): delimiter `;`, 13 columns, Issue key empty,
  Issue Type `Test`, Test Type `Cucumber`.
- Labels (5 columns, cols 7-11): col 7 `cita`, col 8 = the first Summary tag in
  lowercase (`[API]` gives `api`, never the ticket theme such as `performance`),
  **col 9 `manual`**, col 10 `positive` or `negative`,
  **col 11 empty**: another division fills in criticality. No ticket IDs in Labels.
- Keep the template's existing values and conventions, including the folder-style Test
  Repository Path (for example `API/Cita/Order History`).
- Summary: `[API][CITA][<Module>][<Submodule>][Success|Bad Request|404|Unauthorized] <title>`.
- **Each Gherkin step on its own line**:

  ```
  Given User has logged in with a valid retailer account
  When User calls GET /api/v1/order_history
  Then the response must return HTTP 200
  ```
- Also provide an Excel version, generated from the CSV (`node tools/buildTestcases.mjs`).
  Never hand-edit the XLSX.
- One behavior per case. Split complicated scenarios (for example "user A then user B"
  becomes two cases, one per call order).

**Step wording**
- Start every Given and When with an actor and an active verb. No noun phrases.

  | Before | After |
  | --- | --- |
  | Given a valid retailer token for the CITA QA environment | Given User has logged in with a valid retailer account |
  | When GET /api/v1/setting/feature-whitelist is called | When User calls GET /api/v1/setting/feature-whitelist |

- Keep Then short: status plus the one thing that matters. Example:
  `Then the response must return HTTP 200 with the confirmation and resolution button statuses`.
  No schema descriptions and no comparison to an older version ("as the pre-optimization
  baseline", "agreed response structure", "no missing, added, or renamed fields").

**Pre-Condition**
- Each bullet has an actor and a verb (`User can change the feature master config value.`).
- Do not repeat what a Given says. Delete the bullet if the Given already covers it.
- Do not mention environments ("QA environment", "QA target"). The Postman collection
  defines the target.

**Description**
- Keep only what the Cucumber scenario does not already say: test data, baselines, exact
  messages, how to test, what was observed. Zero redundancy with the scenario: if the
  Summary, Given, When or Then says it, leave it out. Empty is fine.
- No PRD citations ("PRD sequence diagram 10", "PRD frontend mapping") and no rationale
  ("a changed WHERE clause can leak rows"). Write for the tester running the case.
- Performance cases expected to fail before the fix say so.

### Documentation and analysis
- Write documentation (README, test plan) and a run report.
- Write the analysis as ONE table: exactly the CSV columns, plus one or more columns for
  explanation or analysis (why this case, ticket/PRD source, expected result, risk).
  Align it with the PRD.
- Keep recaps and summaries short but comprehensive.
- Review file (when asked): a markdown table matching the CSV numbering plus an
  **Information** column. When judging existing Jira cases, say why each one is or is not
  critical or important.
- Keep analysis, test plan and README in sync when the case count changes.

### Jira and tools
- Smoke test of an MCP tool: retrieve a single issue only.
- Related-case search: only the Xray repositories WEB CITA, WEB Control Tower, API CITA,
  API Control Tower. Maximum 10 cases. Few targeted queries. Show the JQL used.

### Whitebox lookup (codegraph)
When the ticket, PRD and Postman collection are not enough, look at the source in
`knowledge-bank/cita-ct-source/`. Follow `whitebox-codegraph.md` in this skill:
1. **Align the platform first**: CITA or Control Tower, from the ticket (Summary tag,
   Xray path, host). Ask once if unclear. Do not search every repo.
2. Open only that platform's API repo (CITA: `ayo-cita-backend`; Control Tower:
   `ayo-control-tower-go`, `ayo-control-tower-exim`).
3. Use `codegraph query`, `explore`, `node`, `callers` from the repo folder: route,
   controller, validation, query. Read only what the one endpoint touches.
4. Write confirmed facts into the case (parameter names, messages, status codes). Do not
   cite code in the Description. Say in the hand-over which facts came from the code.
5. Code and ticket disagree: keep the ticket's scope, list an open question for Dev or PO.

Read-only, no secrets, no scope widening. Whitebox facts are not evidence: a real run is.

### Evidence to Jira (after the owner's run)
- Follow `evidence.md` in this skill, as a loop, one pass per case: map TC-NN to the test key,
  render with `tools/render_evidence.py` from `bruno/reports/report.json`, check the PNG,
  attach, append the `|DEV|` table to the test case description, verify, report.
- **Append, never replace:** read the current description, concat the new table after it,
  write, then verify the old content is still there.
  > "make sure it doesn't remove the existing description, it will append"
- Test run: upload the PNG and every file in `bruno/reports/` to the run's Evidence and set the
  status from the verdict with `tools/xray_publish.py` (dry run first, `--apply` when asked).
  > "update all files in reports/ bruno and the evidence picture on evidence menu on testcase run"
- Never upload a report with an unmasked token; the script checks and stops.
### Way of working
- The user runs the tests. Do not call the API unless asked. Never export, print or
  retrieve API keys or tokens.
- State what you did not verify. A script that compiles has not passed.
- The user's `testcases.csv` is the source of truth when converting to Excel.
- For hooks or other new automation, write a markdown proposal first and wait for review.

## Don't

- Don't scope test cases to the whole PRD when the ticket is narrower.
- Don't fill in Labels column 11.
- Don't run Gherkin steps together on one line (`Given x When y Then z`).
- Don't repeat in the Description what the scenario already states (for example "valid
  token" as a precondition, the call as "Example input", the Then as "Expected").
- Don't cite the PRD or explain why a case matters in the Description.
- Don't modify the script when the task is the CSV.
- Don't add anything beyond what was asked. When told to "literally just extract",
  extract only.
- Don't write evidence, responses or run results by hand.
- Don't put a real token in `.env.example`, reports or chat.
- Don't treat a rejected token as a fast pass.
- Don't hand-edit the XLSX.
- Don't search code before aligning the platform (CITA or Control Tower). Don't edit, run
  or copy secrets from `knowledge-bank/cita-ct-source`, and don't widen scope because the
  code shows more behavior.

## Script design patterns

These are the patterns the starter code already uses. Keep them when adding scenarios.

| Pattern | Where | Rule |
| --- | --- | --- |
| Scenario as data + one function | `types.ts` `Scenario { id, suite, title, tags, run(ctx) }` | One scenario = one `run` function and one assertion focus. `run` throws to fail, calls `skip()` to skip, returns a short note on pass. |
| Scenario builder (factory) | `scenarioBuilders.ts` (`respondsOk`, `p95UnderBudget`, ...) | Repeated checks are factories that take `(suite, spec)` and return a `Scenario`. Ticket-specific cases are written out, not generated. |
| Declarative endpoint spec | `endpoints.ts` `EndpointSpec` | Method, path, query, body, budgets and the `authorization` override (`undefined` default token, `null` no header, `string` exact value) live in data. Scenarios never build URLs. |
| Context object (dependency injection) | `TestContext { config, request, record, beginCapture, endCapture }` | Scenarios get everything from `ctx`. No globals, no direct `fetch`, no `process.env` inside scenarios. |
| Typed config at the boundary | `config.ts`, `loadEnv.ts` | Parse `.env` once into a typed `SuiteConfig`. Validate there. Core code trusts the types. |
| Thin HTTP client | `httpClient.ts` | Timeout via abort, high-resolution timing, defensive JSON parsing, never throws on a non-JSON body. `describeRequest` returns exactly what is sent, so evidence is real. |
| Evidence recorder with masking | `evidence.ts` | Captures every real exchange per scenario via begin/end capture. Masks secrets before storing. Sampled cases keep the first N and the slowest. |
| Failure explainer | `explain.ts` (`explainStatus`, `explainLatency`) | One place maps status, body and timing to `[category] reason`. Scenarios throw the explained message. |
| Assertion helpers | `assert.ts` (`assertHasKey`, `ScenarioSkipped`, ...) | Small, named, throwing helpers. Skip is its own error type, not a failure. |
| Pure runner, separate reporter | `runner.ts`, `reporter.ts` | Runner executes and times scenarios and returns results. Reporter turns results into console, Markdown and JSON. Neither knows about tickets. |
| Registry + tag filtering | `scenarios/index.ts`, `--tag`, `--suite` | Scenarios are listed in one array. npm scripts select by tag (`success`, `bad-request`, `not-found`, `unauthorized`, `performance`). |
| Traceability check | `checkTrace.ts` | A script compares CSV Summaries to scenario titles and order, exits 1 on drift. |
| Preflight | `preflight.ts` | Check the token and reachability once before running, so auth problems are reported once, not as many misleading failures. |
| Baseline file | `shape.ts`, `baselines/` | Structure baselines are saved on first run and compared later. Overwrite only with an explicit flag. |

**Conventions**
- Dependency-free where possible: Node native `fetch`, `tsx`, `typescript`. Add a package
  only with a reason (`exceljs` for XLSX).
- Immutable data: `readonly` fields, no mutation of specs or config inside scenarios.
- Scenario IDs are stable and ordered like the CSV (for example `S01`, `B13`, `N17`, `U20`).
- Comments explain why a case can fail and who acts, not what the line does.
- `core/` has no ticket knowledge. Ticket values live in `.env` and `scenarios/<endpoint>.ts`.
- Errors carry a category from the fixed list. No new category without updating `explain.ts`.
- Adding a ticket means: new endpoint spec, new `scenarios/<endpoint>.ts`, new CSV, new
  `.env` keys. Nothing in `core/` should change. If it must, that is a design smell.

## Starter layout (target)

```
starter/api-testing/
  README.md                  how to clone and start a new ticket
  inputs/                    description.md, prd*.md, template.csv, postman
  testcases/                 testcases-<TICKET>.csv, .xlsx, analysis.md
  tests/
    .env.example  .gitignore  package.json  tsconfig.json  run.sh
    src/
      core/                  runner, assert, httpClient, measure, evidence, explain, reporter
      config/                env loading and typed config
      scenarios/<endpoint>.ts   the only ticket-specific code
      main.ts  checkTrace.ts
    tools/buildTestcases.mjs
    reports/                 git-ignored
```
Ticket-specific values (host, ids, thresholds, field names) live in `.env` and
`scenarios/`, never in `core/`.

## Suggested hooks (propose only, create after approval)

- PostFileSave `testcases-*.csv`: regenerate XLSX, run `npm run check:trace`, check
  13 columns, col 9 `manual`, col 11 empty.
- PostFileSave `tests/src/**/*.ts`: run `npm run typecheck`.
- PreToolUse on writes to `.env.example`: block content that looks like a JWT.
- Warn if `tests/.env` is not git-ignored.

## Open points for the owner

- Runner language: the TypeScript starter is the default. CDE-83059 used Python
  (`src/`, `.sh`). Confirm TypeScript only.
- Order of work: "script first, then CSV" is applied as harness and scenario skeleton
  first, then CSV, then align. Confirm.
