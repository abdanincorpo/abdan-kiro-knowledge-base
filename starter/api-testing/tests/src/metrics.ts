/**
 * Latency statistics helpers.
 *
 * Uses the "nearest rank" percentile method, which is deterministic and
 * standard for latency SLO reporting (p95 = smallest sample >= 95% of data).
 */
import type { LatencyStats } from "./types.js";

export function percentile(samples: readonly number[], p: number): number {
  if (samples.length === 0) throw new Error("Cannot compute percentile of an empty sample set.");
  if (p <= 0) return Math.min(...samples);
  if (p >= 100) return Math.max(...samples);

  const sorted = [...samples].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length);
  const index = Math.min(sorted.length - 1, Math.max(0, rank - 1));
  return sorted[index]!;
}

export function summarize(samples: readonly number[]): LatencyStats {
  if (samples.length === 0) throw new Error("Cannot summarize an empty sample set.");
  const sum = samples.reduce((acc, value) => acc + value, 0);
  return {
    count: samples.length,
    minMs: Math.min(...samples),
    avgMs: sum / samples.length,
    p50Ms: percentile(samples, 50),
    p95Ms: percentile(samples, 95),
    maxMs: Math.max(...samples),
  };
}

export function formatStats(stats: LatencyStats): string {
  const r = (n: number) => Math.round(n);
  return `n=${stats.count} min=${r(stats.minMs)}ms avg=${r(stats.avgMs)}ms p50=${r(
    stats.p50Ms,
  )}ms p95=${r(stats.p95Ms)}ms max=${r(stats.maxMs)}ms`;
}
