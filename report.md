# Jira Activity Recap: Hafidz, Abdan

- User: Hafidz, Abdan (ahafidz@PMINTL.NET)
- Source: Jira MCP, project CDE, JQL counts
- Notes: "me" = current user. Dates are in WIB.

## 1. Headline numbers

| Metric | Count | JQL basis |
|---|---|---|
| Test cases created (Reporter = me) | **118** | `reporter = me AND issuetype = Test` |
| Test Executions created (Reporter = me) | **81** | `reporter = me AND issuetype = "Test Execution"` |
| Test Executions assigned to me | **134** | `assignee = me AND issuetype = "Test Execution"` |
| Total tickets created by me | **213** | `reporter = me` |
| Total tickets assigned to me | **178** | `assignee = me` |
| Tickets created or handled by me (union) | **292** | `reporter = me OR assignee = me` |

## 2. Test cases created by me (118)

| Breakdown | Count |
|---|---|
| In use | 59 |
| New | 44 |
| Deprecated | 14 |
| Other status | 1 |
| Created in the last 30 days | 59 |
| Created this year | 118 |

Test cases assigned to me: 21.

## 3. Test Executions

| Breakdown | Count |
|---|---|
| Created by me | 81 |
| Created by me, status Done/Closed/Resolved | 57 |
| Created by me in the last 30 days | 46 |
| Assigned to me | 134 |

## 4. Other tickets (not Test or Test Execution): 32

Tickets where I am reporter or assignee.

| Type | Status | Count |
|---|---|---|
| Team task | To Do | 8 |
| Team task | Closed | 6 |
| Team task | In progress | 2 |
| Sub-task | Completed | 6 |
| Sub-task | To Do | 3 |
| Test Plan Xray | Closed | 3 |
| Test Plan Xray | In progress | 1 |
| Test Set | In progress | 1 |
| Epic | Pending Requirement | 1 |
| Task | To Do | 1 |

Reporter split of these 32:

| Reporter | Count |
|---|---|
| Hafidz, Abdan (me) | 14 |
| Soetrisno, Nathanael (contracted) | 8 |
| Soedarmadji, Maximillian | 3 |
| Ichsan, Rifqi (contracted) | 2 |
| Rosalind, Catherine (contracted) | 2 |
| Wahyudi, Jessica (contracted) | 1 |
| Fatimah, Rafharum (contracted) | 1 |
| Susanti, Nova | 1 |

Assignee: me on 23 of the 32. The rest are assigned to other people or unassigned.

## 5. Other useful data

- Test cases whose status I changed (workflow transitions): 75. This is a rough measure of how many cases I touched.
- Of the tickets I created (213), about 55% are Test cases (118) and about 38% are Test Executions (81).

## 6. Caveat: "test cases executed by me"

There is no exact number. JQL cannot filter on who executed a test run, because "Executed By" lives in Xray test run data. Proxies used:

- 134 Test Executions assigned to me.
- 75 Test cases whose status I changed.

An exact count needs a walk through each Test Execution's runs (PASS/FAIL with executor), if the Jira MCP exposes the Xray run data.

# Technical Debt and Backend Work Recap: Hafidz, Abdan

Sources: local folders under `~/Documents` (`tech-debt`, `tech-debt-new`, `backend`, `unit-test-fixing`, `listing-api`), git history (author Hafidz, Abdan) and the workbooks and reports in those folders. Every number below was read from a file or a git command. Jira numbers are in `jira-report-abdan-hafidz.md`.

## 1. Headline numbers

| Area | Metric | Number |
|---|---|---|
| Endpoint listing and tracing | Slow/large API endpoints traced to callers (distinct, 2 APM apps) | **90** |
| | Caller rows produced (one row per caller) | **188** |
| | Endpoints marked Valid = yes (confirmed breaching 25 s / 10 MB) | **20** (24 rows) |
| | Endpoints consumer-mapped to repositories (coin + users services) | **77** (14 coin, 63 users) |
| | Endpoints mapped in request-validation audits | **92** (27 + 25 + 40 routes) |
| Repositories | Repositories used as provider/consumer in the caller mapping | **15+ internal repos**, **13 external apps** |
| | Repositories audited for request validation | **3** |
| | Repositories scanned for AI findings | **4** |
| API consuming | Rows with an external caller (app + feature) | **121** |
| | Rows with an internal caller (repository) | **64** |
| | Rows with no caller found | **3** |
| AI finding validation | Findings assigned to me and traced to code | **25** (4 repos) |
| | Final result: Verified / False Positive / still Open | **22 / 2 / 1** |
| Security audits | Findings written across 3 repos | **51** (3 Critical, 9 High, 22 Medium, 17 Low) |
| Unit tests | Failing tests fixed in ayo-businesses-v1-new | **302 to 0** |
| | Test methods written for ayo-content-v2-new | **115** |

## 2. Endpoint listing and tracing

### 2.1 Slow and large API callers (`tech-debt-new/listing-slower-api`)

Task: for each API that took more than 25 s or had a request body above 10 MB (New Relic, last 3 months), name the external and internal callers. Input workbook: `prd-slow-and-large-request-newrelic.xlsx`, sheet `Endpoints`.

| Metric | Number |
|---|---|
| Rows in `Endpoints` sheet, all assigned to me | 188 |
| Distinct endpoints (app + method + transaction) | 90 |
| `ayo-api-prd` rows / `ayo-control-tower-prd` rows | 136 / 52 |
| Rows with External Caller filled (each also has Features) | 121 |
| Rows with Internal Caller filled | 64 |
| Rows with neither | 3 |
| Valid = yes rows (distinct endpoints) | 24 (20) |
| Evidence entries written in `caller-evidence.md` (NR spans + Bitbucket code search) | about 58 |

External callers by row count: Mitra ID 22, Toko ID 14, Toko PH 14, Toko ZA 14, Toko KSA 13, Principal General 10, AYO Kasir 8, Control Tower 8, My AYO 7, CITA 5, MY HERO 4, AMO ID 1, PAGUYUBAN 1.

Internal callers by row count: ayo-cita-backend 22, ayo-api-v2 5, ayo-export-v2 4, ayo-pasgar 4, ayo-order-v2 3, ayo-product-v2 2, ayo-catalogue-v2 2, ayo-taskmanagement-v2 2, ayo-lambda-all 2, ayo-journey-builder 2, ayo-coinmanagement-v2 2, plus one each for ayo-tasksubmission-v2, ayo-businesses-v1-new, ayo-banner-v2, ayo-cashier-order-v2.

### 2.2 Endpoint to repository consumer tracing (`listing-api`)

Method: Bitbucket code search for each route, then a New Relic monthly traffic pull (Sep to Nov 2026).

| Workbook | Provider repo | Endpoints traced | Columns delivered |
|---|---|---|---|
| `endpoint_consumers.xlsx` | ayo-coinmanagement-v2 | 14 | consumers, provider, Swagger docs, controller, p95, error rate, 3-month traffic |
| `user_endpoint_consumers.xlsx` | ayo-users-v2 | 63 | consumers, provider, Swagger docs, controller, 3-month traffic and monthly average |

Scripts built for this (reusable): `trace_endpoints.py`, `trace_user.py`, `user_routes.py`, `build_xlsx.py`, `build_user_xlsx.py`, `bb.py`.

## 3. AI finding validation (`tech-debt-new/listing-ai-finding`)

Task: take AI-generated 4-Pillar findings and check each against the real repo code.

| Metric | Number |
|---|---|
| Findings assigned to me | 25, all High severity |
| Repos | ayo-api-v2 (11), ayo-cita-backend (6), ayo-users-v2 (5), ayo-product-label (3) |
| Verified (true positive, evidence added) | 22 |
| False Positive | 2 (SEC-004 ayo-api-v2, SEC-002 ayo-cita-backend: weak hash exists but the CMS router is commented out) |
| Still Open, needs confirmation | 1 (SEC-005 ayo-api-v2) |
| Traced notes written | 25 of 25 (commit hash, date and code evidence per finding) |

Context: the full validated workbook holds 4,588 findings across 117 repos (196 Verified and 38 False Positive so far). My 24 closed findings (22 Verified, 2 False Positive) are 24 of those 234.

Note: the earlier `-traced.xlsx` shows 21 Open and 4 False Positive. The later `-validated.xlsx` (14:59) is the final state used here. Please confirm that is the version you submitted.

## 4. Security and request-validation audits (`tech-debt`)

Static review of every HTTP route: input validation at the trust boundary, payload sinks, token handling. One report per repo, with commit history and attribution for each finding.

| Repo | Stack | Routes mapped | Findings | Critical | High | Medium | Low |
|---|---|---|---|---|---|---|---|
| ayo-auth-v2 | Laravel 12 | 27 | 19 | 2 | 5 | 9 | 3 |
| ayo-control-tower-exim | Go, Fiber | 25 | 16 | 0 | 2 | 7 | 7 |
| ayo-control-tower-go | Go, Fiber | 40 | 16 | 1 | 2 | 6 | 7 |
| **Total** | | **92** | **51** | **3** | **9** | **22** | **17** |

Highest-impact items: unauthenticated `DELETE remove-token/{user_id}` (ayo-auth-v2 C-01), unauthenticated phone-update and account-recovery routes (ayo-control-tower-go C-01), any S3 key importable as any module (ayo-control-tower-exim H-01). Report size: 2,485 lines, plus `Assessment.md` (175 lines) as the method document.

## 5. Unit tests: create and execute

### 5.1 Fixing the failing suite: ayo-businesses-v1-new (`unit-test-fixing`)

Branch `fix-failing-unit-tests`, 3 commits by me (2026-12-23 and 12-24), 33 files changed, 553 insertions and 298 deletions against master.

| Run | Tests | Assertions | Errors | Failures |
|---|---|---|---|---|
| Baseline (`junit.xml`) | 445 | 612 | 186 | 44 |
| First report (run 1) | 445 | n/a | 280 | 22 |
| Run 5 | 446 | 1,263 | 7 | 1 |
| Run 10 | 446 | 1,275 | 1 | 0 |
| **Run 11 (latest)** | **446** | **1,332** | **0** | **0** (1 skipped) |

- Failing tests: 302 at the first run, 230 at the baseline report, 0 at the end.
- Production code changed: 4 files. Test changes: process isolation for alias mocks, stale expectations, missing doubles, 1 new test.
- Deliverables: `failed-tests-report.md`, `fix-summary.md`, `failed-tests-assignment.xlsx` (work split per PIC), `pr-draft.md`.
- Two issues reported to the owners: a possible production regression in `RetailerSelfRegistration` (duplicate-phone check only runs for PH), and a rewrite needed for `DeactivateWithUpdateStatusUserTest`. In fix-summary these were listed as 8 tests still open; run 11 shows them passing, so confirm how they were closed.
- Full run time: 4 min 19 s.

### 5.2 Content v1 to v2 migration: ayo-content-v2-new (`backend`)

| Metric | Number |
|---|---|
| My commit | `86daad8` (2026-12-21) "add unit tests for v2 content endpoints" |
| Test files added | 15 |
| Lines added | 3,611 |
| Test methods added | 115 |
| v2 endpoints covered | 37 (General, Customer, Principal, ProductDemo controllers) |
| Route contract test | `V2RoutesTest`: 38 tests, 76 assertions |
| Known bugs flagged in tests | 2 (ProductDemo asset fallback, principal content `show` with unknown id) |

Execution check run today: `V2RoutesTest` passed (38 tests, 76 assertions, OK). I started the other 14 files and the full suite, but they did not finish within the time limit (10+ minutes), so no pass count is claimed for them.

The v1 to v2 migration commit (`f7a8c07`, 21 routes) and the v1 unit tests (`a6074c3`) were authored by vtjendik1, not by me, so they are excluded from the numbers above.

## 6. Other data you can report

- Reusable automation built: 6 tracing scripts in `listing-api`, plus `build_sheet.py`, `update_status.py` and `summarize.py` in `unit-test-fixing/test-logs`.
- Code scale reviewed in finding ARCH-001: ayo-api-v2 has 2,993 PHP files, about 416,784 lines, 556 models and 324 controllers.
- Repos cloned or snapshotted for tracing in `listing-ai-finding/repos`: ayo-api-v2, ayo-cita-backend, ayo-product-label, ayo-users-v2.
- AI Effort sheet (`AI Effort/AI-Effort.xlsx`) has 34 entries from me. It covers QA work (test cases, Bruno scripts), not the tech-debt tasks above.

## 7. Caveats

- Git counts only show commits under my name on branches that exist locally. Work not committed (the audits, tracker workbooks, caller sheets) is counted from files, not from authorship.
- `tech-debt-new/api-migration-and-unit testing` is an empty folder, and `listing-ai-finding/requirements.md` is empty. Nothing is counted from them.
- The audit commit hashes and dates (Oct to Nov 2026) are the snapshot each audit was based on, not when I did the work.
- Valid = yes (24 rows) is only a subset of the 188 rows. All 188 rows have a caller or an explicit "none identified".

