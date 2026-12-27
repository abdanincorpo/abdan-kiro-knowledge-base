# CITA Performance — Test Plan & Results Guide (CDE-83165)

## 1. Purpose

Verify the CITA performance-improvement work against its acceptance criteria:
faster response times (avg & p95) on the in-scope endpoints, **no functional
regression**, and **no 300s timeouts** — while keeping response structure and
data accuracy unchanged.

## 2. Scope

| Endpoint | Method | Source |
| --- | --- | --- |
| `/api/v1/cart` | GET | PRD in-scope |
| `/api/v1/cart` | POST | PRD in-scope |
| `/api/v1/coin/discount` | POST | PRD in-scope |
| `/api/v1/setting/check-phone` | POST | PRD in-scope |
| `/api/v1/setting/coin-toggle` | GET | PRD in-scope |
| `/api/v1/setting/config-master-category` | GET `?category=` | PRD in-scope (method verified against QA) |
| `/api/v1/order_history` | GET | description.md (CDE-83165) |

Out of scope: new features, API contract changes, UI/UX, schema redesign,
endpoints not listed above.

## 3. Test approach

- **Unit-decomposed scenarios.** Each scenario is one function with a single
  assertion focus. Per endpoint:
  - `responds with a success status` (functional)
  - `returns a JSON object body` (functional / contract)
  - `single call is under its latency budget` (performance)
  - `p95 latency is within budget` (performance, NFR)
  - `never approaches the 300s hard timeout` (reliability)
  - config-master-category adds `returns identical payload on repeated calls`
    (caching must not change the payload).
- **Measurement.** Each performance scenario issues the endpoint `N` times
  (`CITA_PERF_ITERATIONS`, default 30) after one unsampled warm-up call, then
  computes p50/p95/max with the nearest-rank method.
- **Budgets.** Default p95 budget = 200 ms (project NFR). `coin/discount` uses a
  wider interim budget per the PRD "Expected P95" column. Override per run with
  `CITA_P95_BUDGET_MS`.

## 4. How to run

```bash
cd tests
npm install
cp .env.example .env     # fill in a valid token and real fixtures
npm run typecheck
npm test                 # full suite + report
npm test -- --suite cart
npm test -- --tag performance
npm test -- --no-report  # skip writing report files
```

Exit code is non-zero if any scenario fails (CI-friendly).

## 5. Test data requirements (important)

The functional scenarios send real requests, so the fixtures in `.env` **must
belong to the authenticated token's retailer**. With placeholder data the API
correctly rejects the call and the scenario fails. Observed on QA:

| Fixture | If invalid, API returns |
| --- | --- |
| `CITA_SUPPLIER_CODE` (GET cart) | 400 "Anda tidak memiliki akses ke toko ini!" |
| `CITA_CHECK_PHONE_BODY.phone` | 400 "kesalahan pengaturan pada Toko Anda" |
| `CITA_COIN_DISCOUNT_BODY` | 400 "supplier_code and products are required" |
| `CITA_POST_CART_BODY` | 400 (invalid sku / empty payload) |

Provide a supplier the retailer can access, a registered phone, and a real
`products` array / `sku_id`. These are account-specific and must come from the
dev/QA data owner.

> Note on quoting: do **not** `source .env` in a shell before running — zsh/bash
> strip the JSON quotes and corrupt the bodies. The suite reads `.env` itself;
> just run `npm test`.

## 6. Reports

Every run writes two artifacts to `tests/reports/`:

- `test-report-<timestamp>.md` — human-readable QA report: overall verdict,
  pass/fail/skip summary, a **latency-vs-budget** table (performance evidence
  for the ticket), per-scenario detail, and a failures list.
- `test-report-<timestamp>.json` — same data machine-readable, for CI dashboards
  or before/after comparison.

Use a baseline report (before optimization) and an after report to evidence the
acceptance criteria: p95 reduction and no 300s timeouts.

## 7. Interpreting failures

Failures fall into three categories — only the first is a test bug:

1. **Harness/config** (e.g. wrong method/path) — fix in `src/endpoints.ts`.
   Resolved: config-master-category corrected from POST→GET`?category=`.
2. **Test-data mismatch** (400 "no access" / "required field") — supply valid
   `.env` fixtures for the token's retailer. Not a product defect.
3. **Performance** (`p95 ... exceeded the budget`) — the real finding. Expected
   to be red **before** the optimization ships and should flip to green after.
   These are your before/after evidence, not harness problems.

## 8. Current baseline (QA, pre-optimization)

Functional scenarios pass once valid fixtures are supplied. Performance
scenarios are over the 200 ms NFR today (p95 roughly 230–1000 ms depending on
endpoint, with cart and order_history the slowest). No scenario approached the
300 s hard timeout in sampled runs. Re-run after the backend query/caching work
to confirm the p95 scenarios turn green.
