/**
 * CDE-83165 — [API] CITA - GET /order_history - Query/Latency Improvement.
 *
 * One scenario function per row of ../../testcases-CDE-83165.csv, in the same
 * order. Each `title` is the exact CSV Summary, so `npm run check:trace` can
 * prove the script and the CSV are aligned.
 *
 *   S01-S12  Success       B13-B16  Bad Request
 *   N17-N19  404           U20-U24  Unauthorized
 *
 * How a scenario ends:
 *   - throws  -> FAIL, with a [category] and the reason (see src/explain.ts)
 *   - skip()  -> SKIPPED, with what is missing (test data, or a fix not shipped yet)
 *   - returns -> PASS, optionally with a note on what was verified
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import { skip } from "../assert.js";
import { orderHistoryConfig as cfg, testsDir } from "../config.js";
import { explainLatency, explainStatus, extractServerMessage } from "../explain.js";
import { jwtExpiry, stripBearer, tamperSignature } from "../jwt.js";
import { measureEndpoint } from "../measure.js";
import { formatStats } from "../metrics.js";
import { findOrderList, getPath, hasNoOrders, topLevelKeys } from "../orders.js";
import { compareShape, flattenShape, type Shape } from "../shape.js";
import type { EndpointSpec, LatencyStats, Scenario, TestContext, TimedResponse } from "../types.js";

const SUITE = "order-history";

/** The endpoint under test, called with the default token. */
const listSpec: EndpointSpec = {
  name: `GET ${cfg.path}`,
  method: "GET",
  path: cfg.path,
};

function withQuery(query: Record<string, string>): EndpointSpec {
  return { ...listSpec, name: `GET ${cfg.path}?${new URLSearchParams(query).toString()}`, query };
}

function withAuthorization(value: string | null, label: string): EndpointSpec {
  return { ...listSpec, name: `GET ${cfg.path} (${label})`, authorization: value };
}

// ---------------------------------------------------------------------------
// Explained assertions
// ---------------------------------------------------------------------------

function serverSaid(res: TimedResponse): string {
  const message = extractServerMessage(res.body);
  return message ? ` Server said: "${message}".` : "";
}

function preview(items: readonly string[], max = 8): string {
  return items.length <= max ? items.join(", ") : `${items.slice(0, max).join(", ")} (+${items.length - max} more)`;
}

/** Why the status differs from what the test case expects. */
function explainMismatch(expected: number, res: TimedResponse, spec: EndpointSpec): string {
  const got = res.status;
  if (expected >= 200 && expected < 300) {
    const { category, reason } = explainStatus(spec, res);
    return `[${category}] ${reason}`;
  }
  if (got >= 200 && got < 300) {
    if (expected === 401) return "[security] the API returned data without valid credentials.";
    if (expected === 404) return "[contract] the route answered instead of returning not found.";
    return "[validation] the API accepted the invalid input instead of rejecting it.";
  }
  if (got === 401 && expected !== 401) {
    return `[auth] the token was rejected before the ${expected} check could run.${serverSaid(res)} Refresh CITA_AUTH_TOKEN.`;
  }
  if (got >= 500) {
    return `[server] the request crashed the handler instead of returning ${expected}.${serverSaid(res)}`;
  }
  return `[contract] the API answers this request with ${got} instead of ${expected}.${serverSaid(res)}`;
}

function expectStatus(spec: EndpointSpec, res: TimedResponse, expected: number): void {
  if (res.timedOut) {
    throw new Error(
      `${spec.name}: no response within the client timeout; expected HTTP ${expected}. [reliability] the request hangs.`,
    );
  }
  if (res.status !== expected) {
    throw new Error(`${spec.name}: expected HTTP ${expected} but got ${res.status}. ${explainMismatch(expected, res, spec)}`);
  }
}

function expectMessage(spec: EndpointSpec, res: TimedResponse, expected: string): void {
  const actual = extractServerMessage(res.body);
  if (actual?.trim() !== expected) {
    throw new Error(
      `${spec.name}: HTTP ${res.status} is correct but the message is ${actual === null ? "missing" : `"${actual}"`}, ` +
        `expected "${expected}". [contract] the error message changed.`,
    );
  }
}

function expectAnyMessage(spec: EndpointSpec, res: TimedResponse): string {
  const actual = extractServerMessage(res.body);
  if (actual === null || actual.trim() === "") {
    throw new Error(`${spec.name}: HTTP ${res.status} has no error.message. [contract] the standard error envelope is missing.`);
  }
  return actual;
}

/**
 * Latency samples only count when every response is the order list (HTTP 200).
 * If the token is rejected, the samples time a fast 401, and a p95 "pass" on
 * those would be false evidence — so the case fails instead of judging latency.
 */
function expectAllSucceeded(spec: EndpointSpec, responses: readonly TimedResponse[]): void {
  const bad = responses.filter((r) => !r.timedOut && r.status !== 200);
  const first = bad[0];
  if (first === undefined) return;
  const statuses = [...new Set(bad.map((r) => r.status))].join(", ");
  const { category, reason } = explainStatus(spec, first);
  throw new Error(
    `${spec.name}: ${bad.length}/${responses.length} samples returned HTTP ${statuses}, so the timings are for ` +
      `error responses, not the order list. Latency was not judged. [${category}] ${reason}`,
  );
}

function expectNoTimeouts(spec: EndpointSpec, timeoutCount: number, stats: LatencyStats): void {
  if (timeoutCount > 0) {
    throw new Error(
      `${spec.name}: ${timeoutCount}/${stats.count} samples got no response within the client timeout. ` +
        `[reliability] requests still hang, like the 300,038 ms max in New Relic. ${formatStats(stats)}`,
    );
  }
}

function recordLatency(
  ctx: TestContext,
  id: string,
  label: string,
  stats: LatencyStats,
  timeoutCount: number,
  budgetMs: number,
  withinBudget: boolean,
  note: string,
): void {
  ctx.record({ scenarioId: id, endpoint: label, stats, timeoutCount, budgetMs, withinBudget, note });
}

/** Shared body of the "returns the X response quickly" cases (B16, U24). */
async function expectFastRejection(
  ctx: TestContext,
  id: string,
  spec: EndpointSpec,
  expected: number,
): Promise<string> {
  const { stats, responses, timeoutCount } = await measureEndpoint(ctx, spec, cfg.fastFailSamples);
  expectNoTimeouts(spec, timeoutCount, stats);
  const wrong = responses.find((r) => r.status !== expected);
  if (wrong) expectStatus(spec, wrong, expected); // throws with the explanation

  // The median is used because these samples are small (default 5) and a single
  // slow network round trip from the tester's machine should not fail the case.
  const budget = ctx.config.defaultP95BudgetMs;
  const fast = stats.p50Ms <= budget;
  recordLatency(ctx, id, `${spec.name} -> ${expected}`, stats, timeoutCount, budget, fast,
    fast ? `HTTP ${expected} returned fast` : `HTTP ${expected} is slow (median ${Math.round(stats.p50Ms)} ms)`);
  if (!fast) {
    throw new Error(
      `${spec.name}: HTTP ${expected} median ${Math.round(stats.p50Ms)} ms is over the ${budget} ms target. ` +
        `[performance] the request is not rejected early; the server likely runs the order query or a slow ` +
        `lookup before rejecting it. ${formatStats(stats)}`,
    );
  }
  return `HTTP ${expected} median ${Math.round(stats.p50Ms)} ms over ${stats.count} samples (target ${budget} ms).`;
}

/**
 * U22 and U23 modify a WORKING token. If the server already rejects the token
 * in .env, a 401 for the modified one proves nothing, so the case is skipped
 * rather than reported as a pass.
 */
async function skipUnlessTokenAccepted(ctx: TestContext): Promise<void> {
  const res = await ctx.request(listSpec);
  if (res.status !== 200) {
    skip(
      `CITA_AUTH_TOKEN itself is rejected (HTTP ${res.status}).${serverSaid(res)} A 401 for a modified copy ` +
        `would prove nothing. Set a working token and re-run.`,
    );
  }
}

function skipUnlessPagination(): void {
  if (!cfg.paginationEnabled) {
    skip(
      "Conditional case: pagination is not enabled. Set CITA_ORDER_HISTORY_PAGINATION=true only if the fix " +
        "adds pagination to the list (the CSV says to skip this case otherwise).",
    );
  }
}

function resolveFromTests(path: string): string {
  return isAbsolute(path) ? path : join(testsDir, path);
}

// ---------------------------------------------------------------------------
// Success
// ---------------------------------------------------------------------------

const s01: Scenario = {
  id: `${SUITE}.S01`,
  suite: SUITE,
  title: "[API][CITA][Success] GET order_history returns 200 with the order list in unchanged structure",
  tags: ["success", "functional", "requires-auth"],
  async run(ctx) {
    const res = await ctx.request(listSpec);
    expectStatus(listSpec, res, 200);
    const body = res.body as Record<string, unknown>;
    if (typeof body !== "object" || body === null || body.code !== 200 || !("data" in body)) {
      throw new Error(`${listSpec.name}: the body is not the CITA envelope { code: 200, data }. [contract] response structure changed.`);
    }

    // "Unchanged structure" needs a reference: the shape captured before the fix.
    const file = resolveFromTests(cfg.shapeBaselinePath);
    const current = flattenShape(res.body);
    if (!existsSync(file) || cfg.updateShapeBaseline) {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, JSON.stringify({ capturedAt: new Date().toISOString(), baseUrl: ctx.config.baseUrl, shape: current }, null, 2));
      return `No structure baseline existed, so this response was saved as the baseline (${file}). Capture it BEFORE the fix is deployed; runs after the fix compare against it.`;
    }

    const baseline = (JSON.parse(readFileSync(file, "utf8")) as { shape: Shape }).shape;
    const diff = compareShape(baseline, current);
    if (diff.missing.length > 0 || diff.changed.length > 0) {
      throw new Error(
        `${listSpec.name}: [regression] the response structure differs from the pre-fix baseline (${file}). ` +
          `Missing fields: ${diff.missing.length ? preview(diff.missing) : "none"}. ` +
          `Type changes: ${diff.changed.length ? preview(diff.changed) : "none"}.`,
      );
    }
    return diff.added.length > 0
      ? `Structure matches the baseline. New fields (additive, not breaking): ${preview(diff.added)}.`
      : "Structure matches the pre-fix baseline.";
  },
};

const s02: Scenario = {
  id: `${SUITE}.S02`,
  suite: SUITE,
  title: "[API][CITA][Success] GET order_history returns 200 with the type query parameter used by the frontend",
  tags: ["success", "functional", "requires-auth"],
  async run(ctx) {
    const typedSpec = withQuery({ type: cfg.frontendType });
    const plain = await ctx.request(listSpec);
    const typed = await ctx.request(typedSpec);
    expectStatus(listSpec, plain, 200);
    expectStatus(typedSpec, typed, 200);

    const a = findOrderList(plain.body);
    const b = findOrderList(typed.body);
    if (a === null && b === null && hasNoOrders(plain.body) && hasNoOrders(typed.body)) {
      return "Both calls returned no orders. Re-run with a retailer that has orders to compare the lists.";
    }
    if (a === null || b === null) {
      throw new Error(
        `${typedSpec.name}: one call has an order list and the other does not. ` +
          `[behavior] the type parameter changes the response shape.`,
      );
    }
    if (JSON.stringify(a.list) !== JSON.stringify(b.list)) {
      throw new Error(
        `${typedSpec.name}: [behavior] the order list differs from the call without the parameter ` +
          `(${a.list.length} orders without it, ${b.list.length} with it). The CSV expects the same list.`,
      );
    }
    return `Same ${b.list.length} orders with and without type=${cfg.frontendType}.`;
  },
};

const s03: Scenario = {
  id: `${SUITE}.S03`,
  suite: SUITE,
  title: "[API][CITA][Success] GET order_history preserves all order fields",
  tags: ["success", "functional", "requires-auth"],
  async run(ctx) {
    const res = await ctx.request(listSpec);
    expectStatus(listSpec, res, 200);
    const found = findOrderList(res.body);
    if (found === null || found.list.length === 0) {
      skip("This retailer has no orders, so there are no order fields to check. Use a token for a retailer with orders.");
    }
    if (cfg.requiredOrderFields.length === 0) {
      skip(
        `Set CITA_ORDER_REQUIRED_FIELDS (comma-separated) to the order, eligibility, products, ratings and coin ` +
          `discount keys. Keys on the first order (${found.path}[0]): ${preview(topLevelKeys(found.list[0]), 30)}.`,
      );
    }
    const missing: string[] = [];
    found.list.forEach((order, i) => {
      for (const field of cfg.requiredOrderFields) {
        if (getPath(order, field) === undefined) missing.push(`order[${i}].${field}`);
      }
    });
    if (missing.length > 0) {
      throw new Error(
        `${listSpec.name}: [regression] ${missing.length} required field(s) missing: ${preview(missing)}. ` +
          `One of the data sources (eligibility, products, ratings, coin discount) is no longer merged into the list.`,
      );
    }
    return `${found.list.length} orders checked; all have ${cfg.requiredOrderFields.join(", ")}.`;
  },
};

const s04: Scenario = {
  id: `${SUITE}.S04`,
  suite: SUITE,
  title: "[API][CITA][Success] GET order_history returns only the authenticated retailer orders",
  tags: ["success", "functional", "requires-auth"],
  async run(ctx) {
    const res = await ctx.request(listSpec);
    expectStatus(listSpec, res, 200);
    const found = findOrderList(res.body);
    if (found === null || found.list.length === 0) {
      skip("This retailer has no orders, so ownership cannot be checked. Use a token for a retailer with orders.");
    }
    if (cfg.ownerField === null || cfg.ownerValue === null) {
      skip(
        `Set CITA_ORDER_OWNER_FIELD (the order key that holds the retailer, e.g. a retailer code) and ` +
          `CITA_ORDER_OWNER_VALUE (this token's retailer). Keys on the first order: ${preview(topLevelKeys(found.list[0]), 30)}.`,
      );
    }
    const field = cfg.ownerField;
    const foreign = found.list
      .map((order, i) => ({ i, value: getPath(order, field) }))
      .filter((o) => String(o.value) !== cfg.ownerValue);
    if (foreign.length > 0) {
      throw new Error(
        `${listSpec.name}: [security] ${foreign.length}/${found.list.length} orders do not belong to ` +
          `${field}=${cfg.ownerValue}: ${preview(foreign.map((o) => `order[${o.i}]=${String(o.value)}`))}. ` +
          `The query change leaks other retailers' orders.`,
      );
    }
    return `All ${found.list.length} orders have ${field}=${cfg.ownerValue}. Missing orders cannot be detected from the API alone; compare the count with the database if needed.`;
  },
};

const s05: Scenario = {
  id: `${SUITE}.S05`,
  suite: SUITE,
  title: "[API][CITA][Success] GET order_history returns an empty list for a retailer with no orders",
  tags: ["success", "functional"],
  async run(ctx) {
    if (cfg.emptyHistoryToken === null) {
      skip("Set CITA_EMPTY_HISTORY_TOKEN to the token of a retailer that has no orders.");
    }
    const spec = withAuthorization(`Bearer ${stripBearer(cfg.emptyHistoryToken)}`, "retailer with no orders");
    const res = await ctx.request(spec);
    expectStatus(spec, res, 200);
    if (!hasNoOrders(res.body)) {
      const count = findOrderList(res.body)?.list.length ?? "some";
      throw new Error(
        `${spec.name}: expected an empty list but got ${count} orders. [test-data] check that ` +
          `CITA_EMPTY_HISTORY_TOKEN belongs to a retailer with no orders.`,
      );
    }
    return findOrderList(res.body) !== null
      ? "HTTP 200 with an empty order array."
      : "HTTP 200, but data has no array at all (empty object or null). The CSV expects an empty list; confirm with the developers that this is the intended empty response.";
  },
};

const s06: Scenario = {
  id: `${SUITE}.S06`,
  suite: SUITE,
  title: "[API][CITA][Success] GET order_history pagination is backward compatible when introduced",
  tags: ["success", "functional", "pagination", "requires-auth"],
  async run(ctx) {
    skipUnlessPagination();
    const pageSpec = withQuery({ [cfg.limitParam]: "20", [cfg.offsetParam]: "0" });
    const page = await ctx.request(pageSpec);
    expectStatus(pageSpec, page, 200);
    const pageList = findOrderList(page.body);
    if (pageList !== null && pageList.list.length > 20) {
      throw new Error(`${pageSpec.name}: [behavior] returned ${pageList.list.length} orders for ${cfg.limitParam}=20; the page is not bounded.`);
    }

    // Backward compatibility: callers that send no pagination parameters must still work.
    const plain = await ctx.request(listSpec);
    expectStatus(listSpec, plain, 200);
    if (findOrderList(plain.body) === null && !hasNoOrders(plain.body)) {
      throw new Error(`${listSpec.name}: [regression] the call without pagination parameters no longer returns an order list.`);
    }
    return `Page returned ${pageList?.list.length ?? 0} orders (limit 20); the call without parameters still returns the list.`;
  },
};

const s07: Scenario = {
  id: `${SUITE}.S07`,
  suite: SUITE,
  title: "[API][CITA][Success] GET order_history p95 response time meets the target",
  tags: ["success", "performance", "requires-auth"],
  async run(ctx) {
    const budget = ctx.config.defaultP95BudgetMs;
    const { stats, responses, timeoutCount } = await measureEndpoint(ctx, listSpec, ctx.config.perfIterations);
    expectNoTimeouts(listSpec, timeoutCount, stats);
    expectAllSucceeded(listSpec, responses);
    const within = stats.p95Ms <= budget;
    recordLatency(ctx, s07.id, `${listSpec.name} (p95)`, stats, timeoutCount, budget, within,
      within ? "within target" : explainLatency(stats, budget));
    if (!within) throw new Error(`${listSpec.name}: [performance] ${explainLatency(stats, budget)} New Relic baseline p95: 6,625 ms.`);
    return `p95 ${Math.round(stats.p95Ms)} ms (target ${budget} ms). ${formatStats(stats)}`;
  },
};

const s08: Scenario = {
  id: `${SUITE}.S08`,
  suite: SUITE,
  title: "[API][CITA][Success] GET order_history average response time improves versus baseline",
  tags: ["success", "performance", "requires-auth"],
  async run(ctx) {
    const { stats, responses, timeoutCount } = await measureEndpoint(ctx, listSpec, ctx.config.perfIterations);
    expectNoTimeouts(listSpec, timeoutCount, stats);
    expectAllSucceeded(listSpec, responses);
    const baseline = cfg.baselineAvgMs;
    const improved = stats.avgMs < baseline;
    recordLatency(ctx, s08.id, `${listSpec.name} (avg)`, stats, timeoutCount, baseline, improved,
      improved ? `avg ${Math.round(stats.avgMs)} ms < baseline ${baseline} ms` : `avg not below baseline ${baseline} ms`);
    if (!improved) {
      throw new Error(
        `${listSpec.name}: [performance] average ${Math.round(stats.avgMs)} ms is not lower than the ` +
          `${baseline} ms baseline (CITA_BASELINE_AVG_MS; default is the New Relic prod average). ${formatStats(stats)}`,
      );
    }
    return `Average ${Math.round(stats.avgMs)} ms vs baseline ${baseline} ms. Note: the default baseline is the prod average; set CITA_BASELINE_AVG_MS to a QA run captured before the fix for a like-for-like comparison.`;
  },
};

const s09: Scenario = {
  id: `${SUITE}.S09`,
  suite: SUITE,
  title: "[API][CITA][Success] GET order_history never hits the 300s hard timeout",
  tags: ["success", "performance", "requires-auth"],
  async run(ctx) {
    const { stats, responses, timeoutCount } = await measureEndpoint(ctx, listSpec, ctx.config.perfIterations);
    expectNoTimeouts(listSpec, timeoutCount, stats);
    expectAllSucceeded(listSpec, responses);
    // Fail well before the 300 s ceiling: at 80 % a request is already one slow query from the timeout.
    const ceiling = ctx.config.hardTimeoutMs * 0.8;
    const safe = stats.maxMs < ceiling;
    recordLatency(ctx, s09.id, `${listSpec.name} (max)`, stats, timeoutCount, ceiling, safe,
      safe ? "no request near the 300 s timeout" : "a request came within 80% of the 300 s timeout");
    if (!safe) {
      throw new Error(`${listSpec.name}: [reliability] max ${Math.round(stats.maxMs)} ms is within 80% of the ${ctx.config.hardTimeoutMs} ms timeout. ${formatStats(stats)}`);
    }
    return `No timeouts; max ${Math.round(stats.maxMs)} ms over ${stats.count} samples (client timeout ${ctx.config.requestTimeoutMs} ms).`;
  },
};

const s10: Scenario = {
  id: `${SUITE}.S10`,
  suite: SUITE,
  title: "[API][CITA][Success] GET order_history p95 stays stable across consecutive batches",
  tags: ["success", "performance", "requires-auth"],
  async run(ctx) {
    const budget = ctx.config.defaultP95BudgetMs;
    const p95s: number[] = [];
    for (let batch = 1; batch <= cfg.perfBatches; batch++) {
      const { stats, responses, timeoutCount } = await measureEndpoint(ctx, listSpec, cfg.batchSize);
      expectNoTimeouts(listSpec, timeoutCount, stats);
      expectAllSucceeded(listSpec, responses);
      p95s.push(stats.p95Ms);
      recordLatency(ctx, s10.id, `${listSpec.name} (batch ${batch}/${cfg.perfBatches})`, stats, timeoutCount, budget,
        stats.p95Ms <= budget, stats.p95Ms <= budget ? "batch within target" : explainLatency(stats, budget));
    }
    const over = p95s.map((p, i) => ({ batch: i + 1, p })).filter((b) => b.p > budget);
    if (over.length > 0) {
      throw new Error(
        `${listSpec.name}: [performance] p95 is over ${budget} ms in ${over.length}/${p95s.length} batches ` +
          `(${over.map((b) => `batch ${b.batch}: ${Math.round(b.p)} ms`).join(", ")}). The improvement is not stable.`,
      );
    }
    return `p95 per batch: ${p95s.map((p) => `${Math.round(p)} ms`).join(", ")} (target ${budget} ms).`;
  },
};

const s11: Scenario = {
  id: `${SUITE}.S11`,
  suite: SUITE,
  title: "[API][CITA][Success] GET order_history root cause latency breakdown is documented",
  tags: ["success", "evidence"],
  async run() {
    // This acceptance criterion is a document, not API behavior. The script only
    // checks that the evidence file exists; a person still reviews its content.
    if (cfg.rootCauseEvidence === null) {
      skip(
        "Manual evidence check. Export the New Relic distributed trace (DB segment time vs external calls) for " +
          "GET /api/v1/order_history, attach it to the ticket, and set CITA_ROOT_CAUSE_EVIDENCE to the file path.",
      );
    }
    const file = resolveFromTests(cfg.rootCauseEvidence);
    if (!existsSync(file) || statSync(file).size === 0) {
      throw new Error(`[evidence] CITA_ROOT_CAUSE_EVIDENCE points to ${file}, which is missing or empty.`);
    }
    return `Evidence file found: ${file}. Review that it shows the DB vs external segment breakdown.`;
  },
};

const s12: Scenario = {
  id: `${SUITE}.S12`,
  suite: SUITE,
  title: "[API][CITA][Success] GET order_history has no error-rate regression after the fix",
  tags: ["success", "performance", "requires-auth"],
  async run(ctx) {
    const { stats, responses, timeoutCount } = await measureEndpoint(ctx, listSpec, ctx.config.perfIterations);
    const errors = responses.filter((r) => r.timedOut || r.status !== 200);
    const ratePct = (errors.length / responses.length) * 100;
    const baseline = cfg.baselineErrorRatePct;
    const ok = ratePct <= baseline;
    recordLatency(ctx, s12.id, `${listSpec.name} (error rate)`, stats, timeoutCount, 0, ok,
      `error rate ${ratePct.toFixed(2)}% vs baseline ${baseline}%`);
    if (!ok) {
      const statuses = [...new Set(errors.map((r) => (r.timedOut ? "timeout" : String(r.status))))].join(", ");
      const first = errors[0];
      const why = first && !first.timedOut ? explainStatus(listSpec, first) : { category: "reliability", reason: "requests timed out." };
      throw new Error(
        `${listSpec.name}: error rate ${ratePct.toFixed(2)}% (${errors.length}/${responses.length}, statuses: ${statuses}) ` +
          `is above the ${baseline}% baseline. [${why.category}] ${why.reason}`,
      );
    }
    // With N samples the smallest non-zero rate is 100/N %, so against a 0.03 % baseline this means zero errors.
    return `${errors.length}/${responses.length} errors (${ratePct.toFixed(2)}%); baseline ${baseline}%. With ${responses.length} samples this requires zero errors.`;
  },
};

// ---------------------------------------------------------------------------
// Bad Request
// ---------------------------------------------------------------------------

const invalidTypeSpec = withQuery({ type: "INVALID_TYPE" });

const b13: Scenario = {
  id: `${SUITE}.B13`,
  suite: SUITE,
  title: "[API][CITA][Bad Request] GET order_history rejects an invalid type query parameter",
  tags: ["bad-request", "negative", "requires-auth"],
  async run(ctx) {
    const res = await ctx.request(invalidTypeSpec);
    expectStatus(invalidTypeSpec, res, 400);
    const message = expectAnyMessage(invalidTypeSpec, res);
    if (!hasNoOrders(res.body)) {
      throw new Error(`${invalidTypeSpec.name}: HTTP 400 but the body still contains orders. [contract] error responses must not return data.`);
    }
    return `HTTP 400 with message "${message}". The CSV has no exact message; record this one as the expected value.`;
  },
};

const b14: Scenario = {
  id: `${SUITE}.B14`,
  suite: SUITE,
  title: "[API][CITA][Bad Request] GET order_history rejects non-numeric pagination values",
  tags: ["bad-request", "negative", "pagination", "requires-auth"],
  async run(ctx) {
    skipUnlessPagination();
    const spec = withQuery({ [cfg.limitParam]: "abc", [cfg.offsetParam]: "xyz" });
    const res = await ctx.request(spec);
    expectStatus(spec, res, 400);
    return `HTTP 400 with message "${expectAnyMessage(spec, res)}".`;
  },
};

const b15: Scenario = {
  id: `${SUITE}.B15`,
  suite: SUITE,
  title: "[API][CITA][Bad Request] GET order_history rejects out-of-range pagination values",
  tags: ["bad-request", "negative", "pagination", "requires-auth"],
  async run(ctx) {
    skipUnlessPagination();
    const spec = withQuery({ [cfg.limitParam]: "100000", [cfg.offsetParam]: "-1" });
    const res = await ctx.request(spec);
    if (res.status === 400) return `HTTP 400 with message "${expectAnyMessage(spec, res)}".`;

    // The CSV also accepts HTTP 200 when the page size is capped to the maximum.
    expectStatus(spec, res, 200);
    const size = findOrderList(res.body)?.list.length ?? 0;
    if (size > cfg.paginationMaxLimit) {
      throw new Error(
        `${spec.name}: HTTP 200 with ${size} orders, above the ${cfg.paginationMaxLimit} maximum ` +
          `(CITA_PAGINATION_MAX_LIMIT). [performance] a huge limit brings back the unbounded query behind the latency problem.`,
      );
    }
    return `HTTP 200 with ${size} orders, capped at or below ${cfg.paginationMaxLimit}.`;
  },
};

const b16: Scenario = {
  id: `${SUITE}.B16`,
  suite: SUITE,
  title: "[API][CITA][Bad Request] GET order_history returns the bad request response quickly",
  tags: ["bad-request", "negative", "performance", "requires-auth"],
  async run(ctx) {
    // "No order list query is executed" cannot be seen from outside the API; a
    // fast 400 is the black-box evidence. Confirm in the New Relic trace if needed.
    return expectFastRejection(ctx, b16.id, invalidTypeSpec, 400);
  },
};

// ---------------------------------------------------------------------------
// 404
// ---------------------------------------------------------------------------

const NOT_FOUND_MESSAGE = "Page not found!";

const n17: Scenario = {
  id: `${SUITE}.N17`,
  suite: SUITE,
  title: "[API][CITA][404] GET order_history with a misspelled path returns 404",
  tags: ["not-found", "negative", "requires-auth"],
  async run(ctx) {
    const spec: EndpointSpec = { ...listSpec, name: "GET /api/v1/order-history", path: "/api/v1/order-history" };
    const res = await ctx.request(spec);
    expectStatus(spec, res, 404);
    expectMessage(spec, res, NOT_FOUND_MESSAGE);
  },
};

const n18: Scenario = {
  id: `${SUITE}.N18`,
  suite: SUITE,
  title: "[API][CITA][404] order_history called with an unsupported HTTP method returns 404",
  tags: ["not-found", "negative", "requires-auth"],
  async run(ctx) {
    const spec: EndpointSpec = { ...listSpec, name: `POST ${cfg.path}`, method: "POST", body: {} };
    const res = await ctx.request(spec);
    expectStatus(spec, res, 404);
    expectMessage(spec, res, NOT_FOUND_MESSAGE);
  },
};

const n19: Scenario = {
  id: `${SUITE}.N19`,
  suite: SUITE,
  title: "[API][CITA][404] GET order_history with an unknown nested path returns 404",
  tags: ["not-found", "negative", "requires-auth"],
  async run(ctx) {
    const path = `${cfg.path}/unknown/segment`;
    const spec: EndpointSpec = { ...listSpec, name: `GET ${path}`, path };
    const res = await ctx.request(spec);
    expectStatus(spec, res, 404);
    expectMessage(spec, res, NOT_FOUND_MESSAGE);
  },
};

// ---------------------------------------------------------------------------
// Unauthorized
// ---------------------------------------------------------------------------

const noAuthSpec = withAuthorization(null, "no Authorization header");

const u20: Scenario = {
  id: `${SUITE}.U20`,
  suite: SUITE,
  title: "[API][CITA][Unauthorized] GET order_history without an Authorization header returns 401",
  tags: ["unauthorized", "negative"],
  async run(ctx) {
    const res = await ctx.request(noAuthSpec);
    expectStatus(noAuthSpec, res, 401);
    expectMessage(noAuthSpec, res, "Tidak ada otorisasi");
  },
};

const u21: Scenario = {
  id: `${SUITE}.U21`,
  suite: SUITE,
  title: "[API][CITA][Unauthorized] GET order_history with an expired token returns 401",
  tags: ["unauthorized", "negative"],
  async run(ctx) {
    // An expired token cannot be made locally: editing the exp claim breaks the
    // signature, which is the tampered case (U22). A real expired token is needed.
    if (cfg.expiredToken === null) {
      skip("Set CITA_EXPIRED_TOKEN to a real CITA token whose exp claim is in the past.");
    }
    const exp = jwtExpiry(cfg.expiredToken);
    if (exp === null || exp.getTime() > Date.now()) {
      skip(`CITA_EXPIRED_TOKEN is not expired (exp: ${exp?.toISOString() ?? "unreadable"}), so it cannot prove this case. Use a token whose exp is in the past.`);
    }
    const spec = withAuthorization(`Bearer ${stripBearer(cfg.expiredToken)}`, "expired token");
    const res = await ctx.request(spec);
    expectStatus(spec, res, 401);
    return `HTTP 401 with message "${expectAnyMessage(spec, res)}" for a token that expired at ${exp.toISOString()}.`;
  },
};

const u22: Scenario = {
  id: `${SUITE}.U22`,
  suite: SUITE,
  title: "[API][CITA][Unauthorized] GET order_history with a tampered or invalid token returns 401",
  tags: ["unauthorized", "negative", "requires-auth"],
  async run(ctx) {
    await skipUnlessTokenAccepted(ctx);
    const token = ctx.config.authToken ?? "";
    const tampered = withAuthorization(`Bearer ${tamperSignature(token)}`, "tampered signature");
    const malformed = withAuthorization("Bearer invalid.token.value", "malformed token");
    for (const spec of [tampered, malformed]) {
      const res = await ctx.request(spec);
      expectStatus(spec, res, 401);
      expectAnyMessage(spec, res);
    }
    return "Both the tampered-signature token and the malformed token returned HTTP 401.";
  },
};

const u23: Scenario = {
  id: `${SUITE}.U23`,
  suite: SUITE,
  title: "[API][CITA][Unauthorized] GET order_history with a token missing the Bearer scheme returns 401",
  tags: ["unauthorized", "negative", "requires-auth"],
  async run(ctx) {
    await skipUnlessTokenAccepted(ctx);
    const spec = withAuthorization(stripBearer(ctx.config.authToken ?? ""), "raw token without Bearer");
    const res = await ctx.request(spec);
    if (res.status === 200) {
      throw new Error(
        `${spec.name}: expected HTTP 401 but got 200. [contract] the API accepts a raw token without the Bearer ` +
          `prefix. Per the CSV note, if this is by design, record it as current behavior and update the expected result.`,
      );
    }
    expectStatus(spec, res, 401);
    return `HTTP 401 with message "${expectAnyMessage(spec, res)}".`;
  },
};

const u24: Scenario = {
  id: `${SUITE}.U24`,
  suite: SUITE,
  title: "[API][CITA][Unauthorized] GET order_history returns the unauthorized response quickly",
  tags: ["unauthorized", "negative", "performance"],
  async run(ctx) {
    // As in B16, "no order list query is executed" is inferred from a fast 401.
    return expectFastRejection(ctx, u24.id, noAuthSpec, 401);
  },
};

/** CSV order. Do not reorder without reordering testcases-CDE-83165.csv. */
export const orderHistoryScenarios: Scenario[] = [
  s01, s02, s03, s04, s05, s06, s07, s08, s09, s10, s11, s12,
  b13, b14, b15, b16,
  n17, n18, n19,
  u20, u21, u22, u23, u24,
];
