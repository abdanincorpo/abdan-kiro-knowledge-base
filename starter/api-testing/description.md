Context

Performance issue identified via New Relic APM on cita-backend-api-prd (account DEEP-SRCID-PMI - HMS / 2553054). This is the order history list endpoint (distinct from /order_history/:orderId covered by CDE-83058).

Observed metrics (prod, last 24h)
Metric	Value
Calls	~30.9K
avg	1,339 ms
p95	6,625 ms
max	300,038 ms (hitting hard timeout)
error %	0.03%

Frontend (RUM) confirms customer-perceived impact on the Order History / Tracking flow.
Project NFR target: p95 < 200 ms.

Problem

GET /api/v1/order_history (list) p95 is ~33x the NFR and the max of ~300s indicates requests hanging until the hard timeout. Likely an unindexed / unbounded list query or a slow downstream dependency.

Scope
Profile the transaction (DB segment time vs external calls) via New Relic distributed tracing.
Identify and fix the slow query (add index / pagination / query refactor) or the slow dependency.
Target p95 < 200 ms; eliminate 300s timeouts.
Acceptance Criteria
Root cause of latency documented (trace/segment breakdown attached).
p95 reduced to < 200 ms (or an agreed interim target if downstream-bound).
No transactions hitting the 300s timeout.
No regression in error rate.
Source

New Relic APM + Browser RUM — cita-backend-api-prd / ayo-cita-prd, 16 Sep 2026.