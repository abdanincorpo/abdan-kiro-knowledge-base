/**
 * Entry point for the CITA performance test suite (CDE-83165).
 *
 * Usage:
 *   npm test                        # all 24 CSV test cases
 *   npm run test:success            # Success cases
 *   npm run test:bad-request        # Bad Request cases
 *   npm run test:404                # 404 cases
 *   npm run test:unauthorized       # Unauthorized cases
 *   npm test -- --tag performance   # latency cases only
 *   npm run check:trace             # verify script == CSV
 *
 * Config via env (see src/config.ts): CITA_BASE_URL, CITA_AUTH_TOKEN,
 * CITA_PERF_ITERATIONS, CITA_P95_BUDGET_MS, ...
 */
// IMPORTANT: this side-effect import must stay first so .env is loaded before
// config.js (which reads process.env at import time) is evaluated.
import "./bootstrap.js";

import { loadConfig } from "./config.js";
import { EvidenceRecorder } from "./evidence.js";
import { timedRequest } from "./httpClient.js";
import { printSummary, runScenarios, type RunOptions } from "./runner.js";
import { tokenPreflight } from "./preflight.js";
import { writeReport } from "./reporter.js";
import { allScenarios } from "./scenarios/index.js";
import type { EndpointSpec, RecordedMetric, TestContext } from "./types.js";

function parseArgs(argv: readonly string[]): { suite?: string; tag?: string; noReport: boolean } {
  const out: { suite?: string; tag?: string; noReport: boolean } = { noReport: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--suite" && argv[i + 1]) out.suite = argv[++i];
    else if (argv[i] === "--tag" && argv[i + 1]) out.tag = argv[++i];
    else if (argv[i] === "--no-report") out.noReport = true;
  }
  return out;
}

async function main(): Promise<void> {
  const config = loadConfig();
  const args = parseArgs(process.argv.slice(2));

  const metrics: RecordedMetric[] = [];
  // Every request a test case sends goes through the recorder, which keeps the
  // request and response for the report (the token preflight below does not).
  const recorder = new EvidenceRecorder(config, timedRequest);
  const ctx: TestContext = {
    config,
    request: (spec: EndpointSpec) => recorder.request(spec),
    record: (metric) => metrics.push(metric),
    beginCapture: () => recorder.begin(),
    endCapture: () => recorder.end(),
  };

  // eslint-disable-next-line no-console
  console.log(`CITA perf suite (CDE-83165)`);
  // eslint-disable-next-line no-console
  console.log(`Target: ${config.baseUrl}`);
  // eslint-disable-next-line no-console
  console.log(`Auth:   ${config.authToken ? "token set" : "NOT set (auth scenarios will be skipped)"}`);
  // eslint-disable-next-line no-console
  console.log(`p95 budget: ${config.defaultP95BudgetMs}ms  iterations: ${config.perfIterations}`);
  // eslint-disable-next-line no-console
  console.log(`${await tokenPreflight(config)}\n`);

  const options: RunOptions = {
    suite: args.suite,
    tag: args.tag,
    skipAuthWhenMissing: true,
    hasAuth: config.authToken !== null,
  };

  const startedAt = new Date();
  const results = await runScenarios(allScenarios, ctx, options);
  const finishedAt = new Date();
  const exitCode = printSummary(results);

  if (!args.noReport) {
    const paths = writeReport({ config, results, metrics, startedAt, finishedAt });
    // eslint-disable-next-line no-console
    console.log(`\nReport written:\n  ${paths.markdownPath}\n  ${paths.jsonPath}`);
  }

  process.exit(exitCode);
}

main().catch((error) => {
  // eslint-disable-next-line no-console
  console.error("Fatal error running suite:", error);
  process.exit(1);
});
