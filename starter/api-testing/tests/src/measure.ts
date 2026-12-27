/**
 * Collect latency samples by issuing an endpoint N times sequentially.
 *
 * Sequential issue keeps load deterministic and avoids the test client itself
 * becoming the bottleneck. A warm-up call is excluded from the samples so
 * one-off connection setup (TLS handshake, DNS) does not skew p95.
 */
import type { EndpointSpec, LatencyStats, TestContext, TimedResponse } from "./types.js";
import { summarize } from "./metrics.js";

export interface MeasureResult {
  readonly stats: LatencyStats;
  readonly responses: readonly TimedResponse[];
  readonly timeoutCount: number;
}

export async function measureEndpoint(
  ctx: TestContext,
  spec: EndpointSpec,
  iterations: number,
): Promise<MeasureResult> {
  // Warm-up (not sampled).
  await ctx.request(spec);

  const responses: TimedResponse[] = [];
  const latencies: number[] = [];
  let timeoutCount = 0;

  for (let i = 0; i < iterations; i++) {
    const res = await ctx.request(spec);
    responses.push(res);
    latencies.push(res.durationMs);
    if (res.timedOut) timeoutCount++;
  }

  return { stats: summarize(latencies), responses, timeoutCount };
}
