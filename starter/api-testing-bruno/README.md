# Starter: API testing with Bruno

Copy `collection/` into a new ticket folder as `bruno/`. One ticket, one endpoint, one
Bruno collection. No TypeScript, no JavaScript project, no `npm install`.

The rules are in `skills/api-test-from-ticket/SKILL.md` and
`skills/api-test-from-ticket/bruno-reference.md`. The phases are in
`workflow/api-testing-workflow/WORKFLOW.md`.

## Start a new ticket

```bash
cp -R starter/api-testing-bruno/collection <ticket-folder>/bruno
cd <ticket-folder>/bruno
cp .env.example .env          # the owner fills in the raw tokens
```

Then:
1. `bruno.json`: set the collection name to the ticket and endpoint.
2. `environments/dev.bru`: set `endpoint_path`, add one `token_<account>` line per test
   account, and the response field names, thresholds and expected values the ticket needs.
3. `.env.example` and `.env`: one `CITA_TOKEN_<ACCOUNT>` line per `token_<account>`.
4. Replace the two example cases with one folder per CSV row (see the reference).
5. Delete the example folders you do not need. Keep `00-preflight`.

## What is in `collection/`

| Path | Purpose |
| --- | --- |
| `bruno.json` | Collection definition |
| `environments/dev.bru` | Variables. Tokens are references to `.env`, never values |
| `.env.example` | Token variable names only. `.env` is git-ignored |
| `00-preflight/` | Runs first. Sets `auth_rejected` when the server answers 401 |
| `01-success-200/TC-01-...` | Example request with the skip-if-missing pre-request and a test |
| `04-unauthorized-401/TC-02-...` | Example request with no token |
| `run_bruno.sh` | `bru run -r` with HTML, JUnit and JSON reports in `reports/` |

## Run (the owner runs it)

- Bruno desktop: open the `bruno/` folder as a collection, pick the `dev` environment,
  right-click the collection, Run.
- CLI: `./run_bruno.sh` (needs `npm install -g @usebruno/cli`).

Reports can include request headers, so tokens. They stay in `reports/`, git-ignored.
