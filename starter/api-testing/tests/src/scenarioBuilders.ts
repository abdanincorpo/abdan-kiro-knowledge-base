/**
 * Scenario builders. Each builder returns a Scenario whose `run` is a single,
 * self-contained function covering exactly one unit concern.
 *
 * Every failure is EXPLAINED, not just reported: the thrown Error message
 * includes the server's own error text plus a plain-language "likely cause" and
 * a category (harness / auth / test-data / performance / reliability / server)
 * so whoever reads the console or the report knows why it failed and who should
 * act. See src/explain.ts for the interpretation logic.
 *
 * Why each scenario can fail (quick reference):
 *   - respondsOk .............. 4xx/5xx. Usually test-data (.env) or a harness
 *                               method/path bug (404), or an expired token (401).
 *   - returnsJsonObject ....... body isn't a JSON object — often an HTML error
 *                               page from a gateway, or an empty/timeout body.
 *   - hasField ................ contract drift: the response no longer contains
 *                               an expected field (a regression signal).
 *   - singleCallUnderBudget ... one call slower than budget — a quick smoke of
 *                               latency before the full p95 sample.
 *   - p95UnderBudget .......... p95 over the NFR. The real performance finding;
 *                               EXPECTED red before the optimization ships.
 *   - neverHitsHardTimeout .... a sample approached the 300s ceiling / hung.
 */
import {
  assertHasKey,
  assertIsObject,
  assertNoTimeout,
} from "./assert.js";
import { explainLatency, explainStatus, extractServerMessage } from "./explain.js";
import { formatStats } from "./metrics.js";
import { measureEndpoint } from "./measure.js";
import type { EndpointSpec, Scenario } from "./types.js";

const SUCCESS_STATUSES = [200, 201];

function isSuccess(status: number): boolean {
  return SUCCESS_STATUSES.includes(status);
}

export function respondsOk(suite: string, spec: EndpointSpec): Scenario {
  return {
    id: `${suite}.responds-ok`,
    suite,
    title: `${spec.name} responds with a success status`,
    tags: ["functional", "requires-auth"],
    async run(ctx) {
      const res = await ctx.request(spec);
      if (!isSuccess(res.status)) {
        // Explain the failure: category + server message + what to do about it.
        const { category, reason } = explainStatus(spec, res);
        throw new Error(`${spec.name}: expected 200/201 but got ${res.status}. [${category}] ${reason}`);
      }
    },
  };
}

export function returnsJsonObject(suite: string, spec: EndpointSpec): Scenario {
  return {
    id: `${suite}.json-object`,
    suite,
    title: `${spec.name} returns a JSON object body`,
    tags: ["functional", "requires-auth"],
    async run(ctx) {
      const res = await ctx.request(spec);
      assertNoTimeout(res.timedOut, spec.name);
      // If the body isn't an object, show what came back instead (often an error
      // envelope or an HTML gateway page) so the reason is obvious.
      if (typeof res.body !== "object" || res.body === null || Array.isArray(res.body)) {
        const serverMsg = extractServerMessage(res.body);
        const preview = serverMsg ?? res.rawText.slice(0, 120);
        throw new Error(
          `${spec.name}: expected a JSON object body but got ${typeof res.body} (HTTP ${res.status}). ` +
            `Content seen: ${preview}`,
        );
      }
      assertIsObject(res.body, `${spec.name} body`);
    },
  };
}

export function hasField(suite: string, spec: EndpointSpec, field: string): Scenario {
  return {
    id: `${suite}.has-field.${field}`,
    suite,
    title: `${spec.name} response contains "${field}"`,
    tags: ["functional", "contract", "requires-auth"],
    async run(ctx) {
      const res = await ctx.request(spec);
      assertNoTimeout(res.timedOut, spec.name);
      // A missing field signals a response-structure regression, which the PRD
      // explicitly forbids ("Maintain existing API response structure").
      assertHasKey(res.body, field, `${spec.name} body (possible contract regression)`);
    },
  };
}

export function singleCallUnderBudget(suite: string, spec: EndpointSpec): Scenario {
  return {
    id: `${suite}.single-call-latency`,
    suite,
    title: `${spec.name} single call is under its latency budget`,
    tags: ["performance", "requires-auth"],
    async run(ctx) {
      const budget = spec.singleCallBudgetMs ?? ctx.config.defaultSingleCallBudgetMs;
      const res = await ctx.request(spec);
      assertNoTimeout(res.timedOut, spec.name);
      if (res.durationMs > budget) {
        throw new Error(
          `${spec.name}: single-call latency ${Math.round(res.durationMs)}ms exceeded the ${budget}ms ` +
            `budget. [performance] a single request is already slow — see the p95 scenario for the ` +
            `sampled picture. Expected red until the optimization ships.`,
        );
      }
    },
  };
}

export function p95UnderBudget(suite: string, spec: EndpointSpec): Scenario {
  return {
    id: `${suite}.p95-latency`,
    suite,
    title: `${spec.name} p95 latency is within budget`,
    tags: ["performance", "nfr", "requires-auth"],
    async run(ctx) {
      const budget = spec.p95BudgetMs ?? ctx.config.defaultP95BudgetMs;
      const { stats, timeoutCount } = await measureEndpoint(ctx, spec, ctx.config.perfIterations);
      const withinBudget = timeoutCount === 0 && stats.p95Ms <= budget;

      // Publish the measurement (with a human note) into the report either way.
      ctx.record({
        scenarioId: `${suite}.p95-latency`,
        endpoint: spec.name,
        stats,
        timeoutCount,
        budgetMs: budget,
        withinBudget,
        note: withinBudget
          ? "within budget"
          : timeoutCount > 0
            ? `${timeoutCount}/${stats.count} samples timed out`
            : explainLatency(stats, budget),
      });

      if (timeoutCount > 0) {
        throw new Error(
          `${spec.name}: ${timeoutCount}/${stats.count} samples timed out. [reliability] the endpoint ` +
            `is hanging under load. ${formatStats(stats)}`,
        );
      }
      if (stats.p95Ms > budget) {
        throw new Error(`${spec.name}: [performance] ${explainLatency(stats, budget)}`);
      }
    },
  };
}

export function neverHitsHardTimeout(suite: string, spec: EndpointSpec): Scenario {
  return {
    id: `${suite}.no-hard-timeout`,
    suite,
    title: `${spec.name} never approaches the 300s hard timeout`,
    tags: ["performance", "reliability", "requires-auth"],
    async run(ctx) {
      const { stats, timeoutCount } = await measureEndpoint(ctx, spec, ctx.config.perfIterations);
      if (timeoutCount > 0) {
        throw new Error(
          `${spec.name}: ${timeoutCount} request(s) hit the client timeout. [reliability] matches the ` +
            `PRD's observed 300s max — the endpoint hangs instead of failing fast.`,
        );
      }
      // No sample should get anywhere near the 300s server ceiling (use 80%).
      const ceiling = ctx.config.hardTimeoutMs * 0.8;
      if (stats.maxMs > ceiling) {
        throw new Error(
          `${spec.name}: max latency ${Math.round(stats.maxMs)}ms is within 80% of the ` +
            `${ctx.config.hardTimeoutMs}ms hard timeout. [reliability] requests risk hitting the ` +
            `300s ceiling under load. ${formatStats(stats)}`,
        );
      }
    },
  };
}
