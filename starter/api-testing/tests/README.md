# CDE-83165 Test Suite — GET /order_history Query/Latency Improvement

TypeScript automation for the 24 test cases in
[`../testcases-CDE-83165.csv`](../testcases-CDE-83165.csv). Scope is the order
history **list** endpoint `GET /api/v1/order_history` only (see
`../description.md`); `/order_history/:orderId` belongs to CDE-83058.

## How the script follows the CSV

- `src/scenarios/orderHistory.ts` has one scenario function per CSV row, in CSV
  order. Each scenario `title` is the exact CSV Summary.
- `npm run check:trace` compares the two and exits 1 if a case is missing,
  extra, or out of order. Run it after editing the CSV or the script.

| CSV rows | IDs | Type | npm script |
| --- | --- | --- | --- |
| 1-12 | S01-S12 | Success | `npm run test:success` |
| 13-16 | B13-B16 | Bad Request | `npm run test:bad-request` |
| 17-19 | N17-N19 | 404 | `npm run test:404` |
| 20-24 | U20-U24 | Unauthorized | `npm run test:unauthorized` |

## Install and run

```bash
cd tests
npm install
cp .env.example .env    # set CITA_AUTH_TOKEN and the optional test data
npm run typecheck
npm run check:trace     # script == CSV
npm test                # all 24 cases + report in reports/
```

The suite reads `.env` itself. Do not `source .env` in the shell: zsh strips
the JSON quotes. Exit code is 1 when any case fails.

## Reading the results

Every run starts with a **token check**. If it says the server rejects
`CITA_AUTH_TOKEN`, get a fresh token: the cases that need a valid token will
fail with `[auth]` until you do.

- **PASS** prints a note with what was verified.
- **FAIL** prints a `[category]` and the reason:
  `[auth]` token problem, `[performance]` latency over target (expected before
  the fix), `[regression]` structure or fields changed, `[validation]` /
  `[security]` / `[contract]` the API accepted or answered something it should
  not, `[reliability]` hanging requests, `[server]` 5xx.
- **SKIP** prints what is missing: test data that only you can provide, or a
  conditional case (pagination) that does not apply yet.

Latency cases only judge timings when every sample returned HTTP 200, so an
invalid token cannot produce a false "fast" result. U22 and U23 skip when the
token in `.env` is already rejected, for the same reason.

## Test data each case needs

| Case | Needs | Without it |
| --- | --- | --- |
| All except U20, U21, U24, S05, S11 | `CITA_AUTH_TOKEN` (retailer with orders) | skipped if unset, `[auth]` fail if rejected |
| S01 | `baselines/order-history-shape.json` | first run saves it; capture it before the fix |
| S03 | `CITA_ORDER_REQUIRED_FIELDS` | skipped; prints the order keys it found |
| S04 | `CITA_ORDER_OWNER_FIELD`, `CITA_ORDER_OWNER_VALUE` | skipped; prints the order keys it found |
| S05 | `CITA_EMPTY_HISTORY_TOKEN` | skipped |
| S06, B14, B15 | `CITA_ORDER_HISTORY_PAGINATION=true` | skipped (conditional case) |
| S11 | `CITA_ROOT_CAUSE_EVIDENCE` | skipped (manual evidence check) |
| U21 | `CITA_EXPIRED_TOKEN` | skipped |

## Reports

Each run writes `reports/test-report-<timestamp>.md` and `.json` (add
`--no-report` to skip). Keep one report from before the fix and one from after
as the ticket evidence.

### HTTP evidence for every test case

For each test case the reports record every request it sent and the response:

- **Request:** method, full URL (with query), headers (including
  `authorization`), and body (or "none" for GET).
- **Response:** status, time in ms, headers, and body.
- Cases that send many requests (p95, timeout, error rate, batches) show the
  first calls and the slowest one, plus a count of requests and statuses.
- A case that sent no request says so (for example a skipped case).

The **Markdown** report has it under "HTTP request / response evidence", with
long bodies cut to 15,000 characters. The **JSON** report keeps the complete
body (`scenarios[].evidence.exchanges[].response.body`).

**Security:** the `authorization` header shows the scheme and the start and end
of the token (for example `Bearer eyJ0eXAiOiJK...(263 chars)...kGcBdI`), so you
can see which token was sent and whether `Bearer` was included, but the token
cannot be reused from the report. Cookies are hidden. Response bodies are real
QA data (the order list contains customer orders), so keep reports out of
shared places. `reports/` is git-ignored. Settings are in `.env.example`.

## Out-of-scope files

`src/scenarios/{getCart,postCart,coinDiscount,checkPhone,coinToggle,configMasterCategory}.ts`
belong to the wider PRD initiative and are not registered in
`src/scenarios/index.ts`.
