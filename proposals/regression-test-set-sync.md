# Proposal: skill `regression-test-set-sync`

Status: draft for review. Nothing is created in `skills/` until you approve.

Target path after approval: `skills/regression-test-set-sync/SKILL.md`, plus one row in
the Skills table of `main.md`.

## Purpose

Before a regression cycle, find critical test cases in an Xray repository folder that are
not in any Test Set yet. Link them to the right Test Set, make sure each Test Set has a
Test Execution for the current cycle, and update the tracking Excel.

Based on the CITA run for Epic CDE-62838, cycle `07122026`.

## Inputs (ask if missing)

| Input | Example |
| --- | --- |
| Epic that holds the Test Sets | `CDE-62838` |
| Xray repository folder | `TestRepositoryFolderTests(CDE,'WEB/Cita','true')` |
| Regression cycle date | `07122026` |
| Label filter | `critical` AND `manual` |
| Exclusions | Pentest, API, adhoc, tech debt |
| Tracking Excel | `CITA Critical Scenarios.xlsx` |
| Test Plan | `CDE-91595` |

## Steps

Each step ends with a check. Do steps 1 to 3 without asking. Any write in steps 5 to 7
needs explicit confirmation of the plan.

### 1. Get the Test Sets

- Read the Epic's issue links (`[XRAY] Tests`). Each linked Test Set is a cluster.
- Check: count of Test Sets. CDE-62838 had 66.

### 2. Find unclustered tests

```
issue in testRepositoryFolderTests(<KEY>,'<folder>','true')
AND labels = critical AND labels = manual
AND issue not in testSetTests('<set1>') AND ... (one clause per Test Set)
```

- `testSetTests()` with no argument fails on this instance. List every set.
- `"Test Sets" is EMPTY` does not work. That field is not searchable.
- Apply the exclusions. Pentest: folder `Pentest/...` or `[Pentest]` in the summary. API:
  label `api` or `[API]` in the summary. Also check for adhoc and tech-debt labels and
  summaries.
- Check: show the JQL and the count, split by "created this sprint" and "older".

### 3. Assess and report (no writes)

Show one table: test, Xray folder (`customfield_16023`), target Test Set, action.

- Match the folder to the Test Set summary. For example, `/WEB/Cita/Profile Page/Recovery
  Flow` maps to `[ID][WEB][CITA][Profile Page][Recovery Flow] Critical Scenarios`.
- Flag tests with a suspicious folder, for example `[APP]` or `android` labels in a WEB
  folder.
- Flag tests without the `manual` label. They are skipped by default.
- Stop and wait for confirmation.

### 4. Choose a Test Set for each test

- Use an existing Test Set when one fits.
- Create a new Test Set only when no existing set fits. Ask about the folder-only match.
  For example, `Voucher/Tukar Hadiah` could go to `Mission Page/Tukar Hadiah`. Do not
  decide it alone.
- New Test Set: summary `[ID][WEB][CITA][<Menu>][<Sub>] Critical Scenarios`, component
  `CITA`, label `critical`, Assignee from the user, linked to the Epic.

### 5. Link tests to the Test Set (read, merge, write)

- Read `customfield_16024` (members). Merge: union of the current members and the new
  tests. Write the full array back.
- Never write only the new keys. The write replaces the whole list.
- Check: re-read `customfield_16025` (Test Count). The `jira_update_issue` response can
  show the old count, so always re-read.

### 6. Find the Test Execution for each Test Set (the rule that went wrong)

For each Test Set, find all Test Executions linked to it. Do this before creating
anything.

- Search by the Test Set key in the summary: `issuetype = "Test Execution" AND summary ~
  "<SET-KEY>"`. Do not search only `summary ~ "<cycle>"`. That misses executions from
  older cycles (for example 19102026), and it led to 2 duplicate executions in the CITA
  run.
- Then apply this table:

| Found | Action |
| --- | --- |
| Execution In progress or New (any cycle) | Add the new tests to it |
| Execution Closed | Reopen it, then add the tests |
| No execution linked | Create a new one |
| Someone created one in this session | Reuse it. Re-search right before creating. |

- Reopen: run `jira_get_transitions`. The CITA workflow offers only `Back to On Hold`
  (Closed to On Hold).
- Add tests: read `customfield_16027`, merge, write the full list of test keys back.

### 7. Create a Test Execution (only when step 6 found none)

- Summary: `[REG][<cycle>][<SET-KEY>]<Test Set summary>`, for example
  `[REG][07122026][CDE-84765][ID][WEB][CITA][Loyalty][DTE Automation] Critical Scenarios`.
- Fields: component `CITA`, label `cita`, `customfield_16037` = `["QA"]` (environment),
  `customfield_16614` = `["<Test Plan>"]`, `customfield_16027` = the manual tests of the
  set. Assignee from the tracking sheet.
- Link: `jira_create_issue_link`, type `Tests`, inward = execution, outward = Test Set.
- Check: re-read the issue links. If the link already exists, do not create it again.
- Check: re-read `customfield_16027`, which should hold the expected test count.

### 8. Update the tracking Excel

- Edit a copy with `openpyxl`, and keep the original. Never rebuild the sheet.
- Change only the values: Manual (`G`), Test Exec (`H`), PASS (`I`), FAIL (`J`), and the
  Manual total (`G70`). Keep the formulas: `HYPERLINK`, TODO `=G-(I+J)`,
  `COUNTIF`/`SUMIF` on the Assignee, `%Progress`.
- PASS and FAIL come from the execution's `customfield_16032` (Test Execution Status,
  `statusCount` per status).
- Check: compare every cell's `style_id` with the original. Expect 0 differences.

## Field reference (CDE)

| Field | ID | On |
| --- | --- | --- |
| Xray repository folder | `customfield_16023` | Test |
| Test Set members | `customfield_16024` | Test Set |
| Test Set count | `customfield_16025` | Test Set |
| Execution tests | `customfield_16027` | Test Execution |
| Execution status counts | `customfield_16032` | Test Execution |
| Test Environments | `customfield_16037` | Test Execution |
| Test Plan | `customfield_16614` | Test Execution |

Labels: `automated`, `to-automate`, `manual`, `critical`.

## Rules

- Ask before every write to Jira, and show the plan: key, tests to add, resulting count.
- Before creating any Test Set or Test Execution, search for an existing one by key.
- Never delete issues without explicit confirmation.
- Report what each step changed, with keys.

## Open points for your review

1. Should step 6 use the newest execution of any cycle, or create a new current-cycle
   execution and leave older ones alone? The CITA run mixed both.
2. When a Test Set has two current-cycle executions (for example CDE-62803 has CDE-99834
   and CDE-99841), which one should the skill use?
3. Should a new execution hold all manual tests of the set, or only the new ones?
4. Should the skill also cover sets with manual tests but no current execution, like
   Dijamin1klik and DTE Automation? Or only sets that got new tests?
