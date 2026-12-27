# Session Recap: CDE-83059 Feature Whitelist

Use this as the source when writing a skill or hooks.

## 1. Goal

Turn the ticket and PRDs into Jira-ready test cases for **`GET /api/v1/setting/feature-whitelist`** (query and latency improvement), review them, and build a runner that executes each case.

**Inputs:** `description.md` (ticket scope), `prd1.md` and `prd2.md` (background), `template.csv` (format), `CDE-83059.postman_collection.json` (request definition).

## 2. Steps done, in order

| # | Step | Output |
|---|---|---|
| 1 | Converted the markdown docs to test cases using `template.csv` | `testcases.csv` |
| 2 | Fixed template mistakes (Labels, repository path) | `testcases.csv` |
| 3 | Added status-code coverage: 200, 400, 401, 404 | `testcases.csv` |
| 4 | Wrote a test case review with an added **Information** column | `testcase-review.md` |
| 5 | **Cut scope** to the one endpoint and rewrote everything | `testcases.csv` (18 cases) |
| 6 | Reworded steps (see section 3) | `testcases.csv` |
| 7 | Built the Python runner that prints `Given ... (OK)` and `VERDICT : PASS` | `src/` |
| 8 | Aligned the runner with the Postman collection | `src/cita_qa/postman.py` |
| 9 | Searched Jira for related CDE test cases and judged them | in chat only |
| 10 | Wrote a hooks proposal for review | `hooks-proposal.md` |
| 11 | Converted the CSV to Excel | `testcases.xlsx` |

## 3. Your rules (the corrections you made)

**Template**
- Follow `template.csv` exactly: 13 columns, `;` delimiter.
- Keep the **last two Labels columns blank**. Another division fills them.
- Use a folder-style **Test Repository Path** (for example `WEB/Cita/Pentest/Chat XSS`).
- Do not add extra values such as ticket IDs to Labels or the path.

**Scope**
- Cover **only the given endpoint**. The PRDs are background.
- Cover the status codes: Success, Bad Request, 404, Unauthorized.

**Cucumber wording**
- Do not use phrases like "as the pre-optimization baseline" or "agreed response structure". Keep it simple, for example `Then the response must return HTTP 200 with the confirmation and resolution button statuses`.
- Start Given and When with an actor and an active verb: `Given User has logged in...`, `When User calls...`. No noun phrases.
- Split complicated scenarios into separate test cases (the cache leak case became two).
- Do not repeat in Pre-Condition what the Given already says.
- Write Pre-Condition as `User has...` or `User can...`, not as nouns.
- Do not use phrases like "QA environment" or "QA target". Use the Postman collection for the target.

**Working style**
- **You run the tests.** I do not call the API.
- Do not export or retrieve API keys.
- Create a markdown file for review before creating hooks.

## 4. Current state

| Item | Status |
|---|---|
| `testcases.csv` and `testcases.xlsx` | 18 cases, 13 columns, last two Labels blank |
| `testcase-review.md` | 18 cases, numbering matches the CSV. Not rechecked after the Given/When and Pre-Condition rewording, so some text may be out of date |
| `src/` runner | Compiles. Not run against the API by me |
| `hooks-proposal.md` | Five hooks drafted, none created |

## 5. Open items

**For Dev or PO**
- **TC-06:** what the endpoint returns when the master config is inactive.
- **TC-07:** which query parameters the endpoint accepts.
- **TC-09:** 404, or 200 with disabled flags, when the retailer has no territory.
- **TC-16:** cache TTL and how to clear the cache.
- Is the "MITA Whitelist in CITA" data the same data this endpoint reads?

**For you**
- Check the token from the Postman collection. It returned 401 when I tried it, and a wrong path also returned 401, not 404.
- Set the real button field names in `src/.env` (`CITA_FIELD_CONFIRMATION`, `CITA_FIELD_RESOLUTION`).
- The Example input sections in `testcases.csv` may still show the old QA host. Decide whether to switch them to the dev host.

## 6. Ideas for a skill or hooks

**Skill: "PRD to test cases"**
1. Read the ticket and the template.
2. Generate cases for the one endpoint only, with the status-code coverage.
3. Apply the Cucumber wording rules from section 3.
4. Validate against the template and write the CSV.
5. Write the review with an Information column.

**Hooks** (details in `hooks-proposal.md`)
- Check `testcases.csv` format on save.
- Remind me of the wording rules before I edit test cases.
- Remind me to stay in scope on each prompt.
- Compile-check the Python runner on save.
- Warn if `src/.env` is not git-ignored.
