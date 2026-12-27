/**
 * Tiny, dependency-free test runner.
 *
 * Runs each registered scenario in isolation, captures pass/fail with timing,
 * and returns an aggregate result. A scenario is one function; a thrown error
 * means failure, a clean return means pass.
 */
import { performance } from "node:perf_hooks";
import { ScenarioSkipped } from "./assert.js";
import type { Scenario, ScenarioResult, TestContext } from "./types.js";

export interface RunOptions {
  /** Only run scenarios whose suite matches (case-insensitive). */
  readonly suite?: string;
  /** Only run scenarios carrying this tag. */
  readonly tag?: string;
  /** When true, skip (not fail) scenarios needing auth if no token is set. */
  readonly skipAuthWhenMissing: boolean;
  readonly hasAuth: boolean;
}

const AUTH_TAG = "requires-auth";

function selected(scenario: Scenario, options: RunOptions): boolean {
  if (options.suite && scenario.suite.toLowerCase() !== options.suite.toLowerCase()) return false;
  if (options.tag && !scenario.tags.includes(options.tag)) return false;
  return true;
}

export async function runScenarios(
  scenarios: readonly Scenario[],
  ctx: TestContext,
  options: RunOptions,
): Promise<ScenarioResult[]> {
  const results: ScenarioResult[] = [];

  for (const scenario of scenarios) {
    if (!selected(scenario, options)) continue;

    const needsAuth = scenario.tags.includes(AUTH_TAG);
    if (needsAuth && !options.hasAuth && options.skipAuthWhenMissing) {
      const result: ScenarioResult = {
        scenario,
        status: "skipped",
        durationMs: 0,
        message: "No CITA_AUTH_TOKEN set; skipping authenticated scenario.",
      };
      results.push(result);
      report(result);
      continue;
    }

    ctx.beginCapture();
    const start = performance.now();
    try {
      const note = await scenario.run(ctx);
      const durationMs = performance.now() - start;
      const result: ScenarioResult = {
        scenario,
        status: "pass",
        durationMs,
        evidence: ctx.endCapture(),
        ...(typeof note === "string" && note !== "" ? { message: note } : {}),
      };
      results.push(result);
      report(result);
    } catch (error) {
      const durationMs = performance.now() - start;
      // skip() throws ScenarioSkipped: report SKIPPED with its reason, not FAIL.
      const skipped = error instanceof ScenarioSkipped;
      const result: ScenarioResult = {
        scenario,
        status: skipped ? "skipped" : "fail",
        durationMs,
        message: error instanceof Error ? error.message : String(error),
        evidence: ctx.endCapture(),
      };
      results.push(result);
      report(result);
    }
  }

  return results;
}

function icon(status: ScenarioResult["status"]): string {
  return status === "pass" ? "PASS" : status === "fail" ? "FAIL" : "SKIP";
}

function report(result: ScenarioResult): void {
  const { scenario, status, durationMs } = result;
  const line = `[${icon(status)}] ${scenario.suite} :: ${scenario.title} (${Math.round(durationMs)}ms)`;
  // eslint-disable-next-line no-console
  console.log(line);
  if (result.message) {
    // eslint-disable-next-line no-console
    console.log(`        ${result.message}`);
  }
}

export function printSummary(results: readonly ScenarioResult[]): number {
  const pass = results.filter((r) => r.status === "pass").length;
  const fail = results.filter((r) => r.status === "fail").length;
  const skip = results.filter((r) => r.status === "skipped").length;

  // eslint-disable-next-line no-console
  console.log("\n----------------------------------------");
  // eslint-disable-next-line no-console
  console.log(`Total: ${results.length}  Pass: ${pass}  Fail: ${fail}  Skipped: ${skip}`);
  // eslint-disable-next-line no-console
  console.log("----------------------------------------");

  return fail > 0 ? 1 : 0;
}
