---
name: qa-design-pattern
description: The owner's QA test case design patterns for Xray/Cucumber API test cases, learned from the CDE-83059 and CDE-83165 sessions. Covers scope, template, coverage, Given/When/Then wording, Pre-Condition, Description, scenario splitting, test review, and Jira search. Use whenever writing, reviewing or editing test cases in template.csv format.
---

# QA design patterns

Each rule comes from the owner's own corrections. Quotes are the owner's words. Apply
these every time test cases are written or edited. The `api-test-from-ticket` skill
covers the end-to-end workflow and the script; this skill covers the test case design.

## 1. Scope

**Do**
- Cover only the endpoint in the ticket.
  > "the testcase coverage is only for the given endpoint"
- Take scope from the ticket (`description.md`). The PRD is background.

**Don't**
- Add cases for other endpoints the PRD mentions, or scope to the whole PRD.
  > "Please do not overscope"

## 2. Template

**Do**
- Follow `template.csv` exactly: `;` delimiter, 13 columns, Issue key empty, Issue Type
  `Test`, Test Type `Cucumber`.
  > "Please follow the given template.csv"
- Keep the template's existing values and conventions, including the folder-style Test
  Repository Path (for example `API/Cita/Order History`).
  > "could you see the template and be concern with the existing value"
- Labels (cols 7-11): col 7 `cita`, col 8 = the first Summary tag in lowercase
  (`[API]` gives `api`, `[WEB]` gives `web`), col 9 `manual`, col 10 `positive` or
  `negative`, **col 11 empty**.
  > "lookoup at the summary is [API] why you made the labels is performance? it should be api"

**Don't**
- Put the ticket's theme (for example `performance`) in col 8. Col 8 follows the Summary.
- Summary: `[API][CITA][<Module>][<Submodule>][Success|Bad Request|404|Unauthorized] <title>`.
  Module and submodule come right after the app tag (for example
  `[API][CITA][Rating][Template][Success] ...`, `[WEB][CITA][Rating Pesanan][Rating Form] ...`).
  Skip the submodule only when the feature has none.
  > "could add in the issue summary the module and or submodule name too"
- Also provide an Excel version, generated from the CSV.

**Don't**
- Fill Labels columns that the template leaves for another division (col 11).
  > "there are two labels that leaved empty because other division will review the testcases and fill thoose columns"
- Put ticket IDs in Labels or the path.

## 3. Coverage

**Do**
- Cover these outcomes for the endpoint:
  > "Success, Bad Request, 404, Unauthorized"
- Performance cases that are expected to fail before the fix say so in Description.
- Bad Request cases accept the default response too, because not every endpoint returns
  HTTP 400. Write the Then as `Then the response must return HTTP 400 or the default HTTP 200 response`
  and put `[Bad Request] ... returns 400 or the default response` in the Summary. No Description
  line is needed to explain the fallback.
  > "for every case of bad request or 400 we should add OR it will return the default response same as 200 response ... not all endpoint implement http 400 response for bad request"
- Drop the default-200 alternative when the owner knows the field is validated (for
  example a missing `session` always returns 400 with `"session" is required`). Then the
  Summary says `returns 400` and the Then says `HTTP 400`.
  > "for TC-12 it will not return 200 so remove that sentence pls"

### API or End-to-End: pick the layer per case
Ask one question: **can a user cause this through the interface?**

| Answer | Test type | Why |
| --- | --- | --- |
| No: the UI blocks it or cannot send it | API (`[API]`, `API/Cita/...`) | Only a direct call reaches the backend with that input |
| Yes: it is a user flow or something the user sees | End-to-End (`[WEB]`, `WEB/Cita/...`) | The user path is what must work |
| Both: the UI limits it and the backend must also enforce it | Both, one case each | The UI check and the backend check fail independently |

API cases (the interface cannot produce them):
- Values outside the allowed range or type, for example `star_rate` 0, 6 or `"abc"`. The
  star picker only offers 1 to 5.
  > "Star rate value out of range (it wont be able to user do it via interface so it is correct to create its as API Testing testcase"
- Missing required body fields (`session`, `invoice_number`, `star_rate`).
- Missing, invalid or expired token. Another retailer's order id.
- Latency, error rate and repeated calls.

End-to-End cases (the user does it in the app):
- The happy path per meaningful value (1 star, 5 stars, each experience option).
- What the user sees afterwards (the rating shows in Order History, the rate button is
  hidden for a rated order).
- Limits the UI enforces (comment counter, disabled submit). If the backend must enforce
  the same limit, add the API case too.

Duplicate submissions (the same record twice, for example rating an already rated order)
are API cases. The API may answer HTTP 400, or HTTP 200 and **update the existing record**.
A 200 is only correct when the record is updated, not created again. Write both outcomes:
```
Given User has logged in with a valid retailer account and has already rated an order
When User calls POST /api/v1/rating for the same order with a different star
Then the response must return HTTP 400 or HTTP 200
And on HTTP 200 the order must show the new rating values
And the order must have only one rating record
```
Put the database check in Description (`Details :- Count the ratings for the invoice
number in the database: exactly one.`).
  > "Submit for duplicate value ... the response of API will be 400 or 200. But be noted 200 AND the value of existing rating data is updated not recreated in Database"

## 4. Gherkin layout

**Do**
- Put `Given`, `When`, `Then`, `And` each on its own line. Declarative, not imperative.

```
Given User has logged in with a valid retailer account
When User calls GET /api/v1/order_history
Then the response must return HTTP 200
```

**Don't**
- Run steps together on one line (`Given x When y Then z`).

## 5. Given and When steps

**Do**
- Start with an actor and an active verb.
  > "given user blablablab there is an actor"
  > "User is able to something ... or User has logged in ..."

- Use `User` for every actor. The same person (the QA Engineer) does the admin side (for
  example editing a Control Tower config) and the retailer side.
  > "do not use administrator term, they are the same user because both of them are handled by the same actor that is QA Engineer"
**Don't**
- Use role names such as `administrator`, `admin`, `agent` or `retailer` as the actor
  (say `User has changed ...`, not `an administrator has changed ...`).
- Start with a noun phrase.
  > "Why are the conditions are using Noun?"

| Before | After |
| --- | --- |
| Given a valid retailer token for the CITA QA environment | Given User has logged in with a valid retailer account |
| When GET /api/v1/setting/feature-whitelist is called | When User calls GET /api/v1/setting/feature-whitelist |

## 6. Then steps

**Do**
- Keep the expected result short: status plus the one thing that matters.
  > "Then the response must return HTTP 200 with the confirmation and resolution button statuses"
  > or "Then the response must return HTTP 200"

**Don't**
- Compare against an older version or describe the schema.
  > "i hate sentence like this 'as the pre-optimization baseline' please make more abstract"

| Before | After |
| --- | --- |
| Then the response must return HTTP 200 with the confirmation and resolution button statuses in the agreed response structure, with no missing, added, or renamed fields | Then the response must return HTTP 200 with the confirmation and resolution button statuses |

## 7. Pre-Condition

**Do**
- Write each bullet with an actor and a verb.
  > "User is able to something ... or User has logged in ..."

**Don't**
- Write bullets as nouns.
  > "Why are the Pre-conditions are using Noun?"
- Repeat something the scenario already says.
  > "if the precondition has represented on cucumber scenario we don't need to put it on again"
- Mention environments ("QA environment", "Dev environment", "QA target"). The Postman
  collection defines the target.
  > "what ... is QA Environment and De Environment, pls remoe all of this kind of phrase"

| Before | After |
| --- | --- |
| Valid retailer token available. | (removed, the Given already says it) |
| Ability to change the master config value | User can change the feature master config value. |

## 8. Description

**Do**
- Keep only what the Cucumber scenario does not already say: test data, baselines, exact
  messages, how to run the check (sample size, what to compare), what was observed,
  "expected to fail until the fix ships".
- Before writing a line, compare it with the Summary, Given, When and Then. If the
  scenario already says it, leave it out.
- Leave the Description empty when the scenario says everything.
  > "IF IT REPRESENTED ON CUCUMBER SCENARIO THAN DO NOT REWRITE IT AS DESCRIPTION"
  > "MAKE SURE THAT THERE IS NO REDUDANCY BETWEEN CUCUMBER SCENARIO AND DESCRIPTION"

**How to check (do this for every row before delivering)**
1. Split the Description into sentences.
2. For each sentence, find the Summary, Given, When or Then line that already says it.
3. Found: delete the sentence. Not found: keep it only if a tester needs it to run the case.
4. Example input keeps only the part the When does not show (for example `?type=ID+CITA+Web`),
   never the full call again.
5. Nothing left: leave the cell empty.

- Label the extra-information section `Details :`. Never use the word `Note` (not `Note :`,
  not `Note :-`). Other section labels (`Pre-Condition :`, `Example input :`) stay.
  > "do not use 'Note' term, just remove that or maybe use 'Details :'"
**Don't**
- Repeat what the scenario states: a valid token, the endpoint, the expected status, the
  call in "Example input", the expected result in "Expected".
- Cite the PRD, a sequence diagram number or a frontend mapping, and don't explain why
  the case matters (for example "a changed WHERE clause can leak rows", "a common break
  after a query refactor"). The Description is for the tester running the case, not for a
  reader of the PRD.
  > "The PRD, Like what the fuck hell is that? Please don't implement such as over context on description"
- Add scope notes such as "List endpoint only; /order_history/:orderId belongs to
  CDE-83058". Scope belongs in the analysis, not in the test case.
- Mention environments in the Description either ("Observed on QA", "Verified on QA").
  Write "Observed:" instead.

| Before | After |
| --- | --- |
| Details :- The PRD frontend mapping shows the web client calling the detail with type=ID+CITA+Web. Compare the order detail with the call that has no type parameter. | Details :- Compare the order detail with the call that has no type parameter. |
| Example input :- GET /api/v1/order_history/abc (the When already says it) | (removed) |
| Details :- A changed index or WHERE clause is the usual way to return a different row. Compare the id in the response with the requested id. (the Then already says it) | (Description left empty) |
| Details :- The PRD frontend mapping shows the web client calling order history with type=ID+CITA+Web. Compare the list with the call that has no type parameter. | Details :- Compare the list with the call that has no type parameter. Example input :- ?type=ID+CITA+Web |
| Details :- An empty history must be a normal success response, not an error or a null body. This is a common break after a query refactor. (the Then already says "HTTP 200 with an empty list") | (Description left empty) |
| Details :- Authentication must stay enforced after the fix. Verified on QA: message Tidak ada otorisasi. | Details :- Exact message: Tidak ada otorisasi. |

## 9. Scenario structure

**Do**
- One behavior per case. Split a complicated scenario into separate cases.
  > "i think its very complicated why aren't you divide them into two different testcases"
- Example: "user A calls, then user B calls" became two cases, one per call order.

## 10. Test review

**Do**
- Write the review as a markdown file with an added **Information** column; the table
  matches the CSV numbering.
  > "create a markdown and do the testcase review, explain add a new column for information"
- When comparing with existing test cases, judge why each one is or is not critical or
  important.
  > "give me some judgement or review, why u things they are critical or important"
- Write the analysis as ONE table: exactly the CSV columns plus explanation columns.
  Align it with the PRD. Keep numbering in sync with the CSV after every change.

## 11. Jira search

**Do**
- Search only these Xray repositories: WEB CITA, WEB Control Tower, API CITA,
  API Control Tower.
- Return at most 10 cases related to the ticket.
- Keep the search efficient.
  > "Please optimize the searching MCP!"
- Show the JQL used.
  > "Give me the jql"
- Smoke test an MCP tool by retrieving a single issue only.

## 12. Way of working

**Do**
- Treat the owner's CSV as the source of truth, for example when converting to Excel.
  > "i will use my testcases.csv"
- Create a markdown file for review before making hooks.
  > "please create .md file first. I need to review it first"
- Keep summaries short but complete.
  > "make sure not too long and comprehensive"
- Leave execution to the owner.
  > "no no the executione just leave on me"
- When told to work on the CSV only, change only the CSV and the XLSX generated from it.
- When asked to "literally just extract", extract only. Add nothing.

## Pre-delivery checklist

- [ ] Only the ticket's endpoint is covered.
- [ ] Success, Bad Request, 404 and Unauthorized are all present.
- [ ] Each case is on the right layer: input the UI cannot send is API; user flows and
      what the user sees are End-to-End (section 3, "API or End-to-End").
- [ ] Duplicate-submission cases accept 400 or 200, and on 200 check the record is
      updated with a single row, not created again.
- [ ] Summary has the module (and submodule if any) right after `[CITA]`.
- [ ] Every Bad Request case says `400 or the default response` in the Summary and `HTTP 400 or the default HTTP 200 response` in the Then.
- [ ] 13 columns, `;` delimiter, col 8 matches the Summary tag (`[API]` = `api`),
      col 9 `manual`, col 11 empty.
- [ ] Each Gherkin step on its own line.
- [ ] Every Given/When starts with an actor and a verb. No noun phrases.
- [ ] The only actor is `User`. No administrator, admin, agent, operator or tester roles.
- [ ] Then is short and has no baseline or schema wording.
- [ ] Pre-Condition has no noun bullets, no repeats of Givens, no environment names.
- [ ] Description repeats nothing from the scenario (Summary, Given, When, Then), cites no
      PRD or diagram, and is empty when the scenario says it all. Checked sentence by
      sentence with the "How to check" steps in section 8.
- [ ] Description has no rationale ("why this matters"), no scope notes, no environment
      names.
- [ ] No case mixes two behaviors.
- [ ] XLSX regenerated from the CSV. Analysis and review numbering match the CSV.
