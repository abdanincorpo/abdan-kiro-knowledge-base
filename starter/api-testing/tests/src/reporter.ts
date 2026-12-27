/**
 * Report generator. Writes two artifacts after a run:
 *   - reports/test-report-<timestamp>.json  (machine-readable, for CI dashboards)
 *   - reports/test-report-<timestamp>.md     (human-readable QA report)
 *
 * The Markdown report summarizes pass/fail/skip, lists every scenario with its
 * outcome, and includes a latency table (p95 vs budget) for the performance
 * scenarios so the ticket's acceptance criteria can be evidenced directly.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { formatStats } from "./metrics.js";
import { reportConfig } from "./config.js";
import type { Evidence, Exchange, RecordedMetric, ScenarioResult, SuiteConfig } from "./types.js";

export interface ReportInput {
  readonly config: SuiteConfig;
  readonly results: readonly ScenarioResult[];
  readonly metrics: readonly RecordedMetric[];
  readonly startedAt: Date;
  readonly finishedAt: Date;
}

interface ReportPaths {
  readonly jsonPath: string;
  readonly markdownPath: string;
}

function counts(results: readonly ScenarioResult[]) {
  return {
    total: results.length,
    pass: results.filter((r) => r.status === "pass").length,
    fail: results.filter((r) => r.status === "fail").length,
    skipped: results.filter((r) => r.status === "skipped").length,
  };
}

function round(n: number): number {
  return Math.round(n);
}

function buildJson(input: ReportInput): string {
  const summary = counts(input.results);
  return JSON.stringify(
    {
      ticket: "CDE-83165",
      target: input.config.baseUrl,
      startedAt: input.startedAt.toISOString(),
      finishedAt: input.finishedAt.toISOString(),
      durationMs: input.finishedAt.getTime() - input.startedAt.getTime(),
      p95BudgetMs: input.config.defaultP95BudgetMs,
      perfIterations: input.config.perfIterations,
      tokenMasked: !reportConfig.showFullToken,
      summary,
      scenarios: input.results.map((r) => ({
        id: r.scenario.id,
        suite: r.scenario.suite,
        title: r.scenario.title,
        tags: r.scenario.tags,
        status: r.status,
        durationMs: round(r.durationMs),
        message: r.message ?? null,
        evidence: r.evidence ?? null,
      })),
      latency: input.metrics.map((m) => ({
        endpoint: m.endpoint,
        budgetMs: m.budgetMs,
        withinBudget: m.withinBudget,
        timeoutCount: m.timeoutCount,
        stats: {
          count: m.stats.count,
          minMs: round(m.stats.minMs),
          avgMs: round(m.stats.avgMs),
          p50Ms: round(m.stats.p50Ms),
          p95Ms: round(m.stats.p95Ms),
          maxMs: round(m.stats.maxMs),
        },
      })),
    },
    null,
    2,
  );
}

/** A code fence longer than any backtick run inside the text, so the body cannot close it. */
function fence(text: string, lang: string): string {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const marks = "`".repeat(Math.max(3, longest + 1));
  return `${marks}${lang}\n${text}\n${marks}`;
}

function headerLines(headers: Record<string, string>): string[] {
  const entries = Object.entries(headers);
  return entries.length === 0 ? ["(no headers)"] : entries.map(([name, value]) => `${name}: ${value}`);
}

function formatExchange(ex: Exchange, index: number, shown: number): string[] {
  const lines: string[] = [];
  const label = ex.note === "slowest" ? `Call #${ex.seq} (slowest of the sampled calls)` : `Call #${ex.seq}`;
  lines.push(`**${label}** — sent ${ex.sentAt} (${index + 1} of ${shown} shown)`);
  lines.push("");
  lines.push("Request:");
  lines.push(fence([`${ex.request.method} ${ex.request.url}`, ...headerLines(ex.request.headers)].join("\n"), "http"));
  lines.push("");
  lines.push("Request body:");
  lines.push(ex.request.body === null ? "_none (no body sent)_" : fence(ex.request.body, "json"));
  lines.push("");
  if (ex.response === null) {
    lines.push(`Response: **no response** — ${ex.error ?? "request failed"}`);
  } else {
    const r = ex.response;
    const status = r.timedOut ? "no response (client timeout)" : `HTTP ${r.status}`;
    lines.push(`Response: **${status}** in ${round(r.durationMs)} ms`);
    lines.push("");
    lines.push(fence(headerLines(r.headers).join("\n"), "http"));
    lines.push("");
    lines.push("Response body:");
    if (r.body === "") {
      lines.push("_empty_");
    } else {
      const shownBody = r.body.length > reportConfig.markdownBodyChars ? r.body.slice(0, reportConfig.markdownBodyChars) : r.body;
      const looksJson = r.body.trimStart().startsWith("{") || r.body.trimStart().startsWith("[");
      lines.push(fence(shownBody, looksJson ? "json" : "text"));
      if (shownBody.length < r.bodyChars) {
        const inJson = r.body.length === r.bodyChars;
        lines.push(
          `_Showing ${shownBody.length} of ${r.bodyChars} characters` +
            (inJson
              ? `. The complete response is in the JSON report (scenarios[].evidence.exchanges[].response.body).`
              : `; the report keeps ${r.body.length} (limits: CITA_REPORT_MAX_BODY_CHARS, CITA_REPORT_SAMPLED_BODY_CHARS for repeated calls of a sampled case).`) +
            "_",
        );
      }
    }
  }
  lines.push("");
  return lines;
}

function formatEvidence(r: ScenarioResult, evidence: Evidence): string[] {
  const lines: string[] = [];
  lines.push(`### ${r.scenario.id.split(".").pop()} — ${r.scenario.title.replace(/^\[API\]\[CITA\]/, "")}`);
  lines.push("");
  lines.push(`Result: **${r.status.toUpperCase()}**${r.message ? ` — ${r.message}` : ""}`);
  lines.push("");
  if (evidence.total === 0) {
    lines.push("_No HTTP request was sent by this test case._");
    lines.push("");
    return lines;
  }
  const counts = Object.entries(evidence.statusCounts).map(([status, n]) => `${status} x${n}`).join(", ");
  lines.push(
    `Requests sent: **${evidence.total}** (${counts}).` +
      (evidence.omitted > 0 ? ` Showing the first ${evidence.exchanges.length - 1} and the slowest; ${evidence.omitted} more not shown in full.` : ""),
  );
  lines.push("");
  evidence.exchanges.forEach((ex, i) => lines.push(...formatExchange(ex, i, evidence.exchanges.length)));
  return lines;
}

function buildMarkdown(input: ReportInput): string {
  const s = counts(input.results);
  const verdict = s.fail > 0 ? "FAIL" : "PASS";
  const lines: string[] = [];

  lines.push(`# CITA Performance Test Report — CDE-83165`);
  lines.push("");
  lines.push(`**Overall result: ${verdict}**`);
  lines.push("");
  lines.push(`| Field | Value |`);
  lines.push(`| --- | --- |`);
  lines.push(`| Target | ${input.config.baseUrl} |`);
  lines.push(`| Started | ${input.startedAt.toISOString()} |`);
  lines.push(`| Finished | ${input.finishedAt.toISOString()} |`);
  lines.push(`| p95 budget (NFR) | ${input.config.defaultP95BudgetMs} ms |`);
  lines.push(`| Samples per perf scenario | ${input.config.perfIterations} |`);
  lines.push("");
  lines.push(`## Summary`);
  lines.push("");
  lines.push(`| Total | Pass | Fail | Skipped |`);
  lines.push(`| --- | --- | --- | --- |`);
  lines.push(`| ${s.total} | ${s.pass} | ${s.fail} | ${s.skipped} |`);
  lines.push("");

  if (input.metrics.length > 0) {
    lines.push(`## Latency vs budget (performance evidence)`);
    lines.push("");
    lines.push(`| Endpoint | p50 | p95 | max | budget | timeouts | verdict | why |`);
    lines.push(`| --- | ---: | ---: | ---: | ---: | ---: | --- | --- |`);
    for (const m of input.metrics) {
      const why = (m.note ?? "").replace(/\|/g, "\\|");
      lines.push(
        `| ${m.endpoint} | ${round(m.stats.p50Ms)}ms | ${round(m.stats.p95Ms)}ms | ${round(
          m.stats.maxMs,
        )}ms | ${m.budgetMs}ms | ${m.timeoutCount} | ${m.withinBudget ? "PASS" : "FAIL"} | ${why} |`,
      );
    }
    lines.push("");
  }

  lines.push(`## Scenario detail`);
  lines.push("");
  lines.push(`| Status | Suite | Scenario | Duration | Notes |`);
  lines.push(`| --- | --- | --- | ---: | --- |`);
  for (const r of input.results) {
    const note = r.message ? r.message.replace(/\|/g, "\\|") : "";
    lines.push(
      `| ${r.status.toUpperCase()} | ${r.scenario.suite} | ${r.scenario.title} | ${round(
        r.durationMs,
      )}ms | ${note} |`,
    );
  }
  lines.push("");

  const failed = input.results.filter((r) => r.status === "fail");
  if (failed.length > 0) {
    lines.push(`## Failures`);
    lines.push("");
    for (const r of failed) {
      lines.push(`- **${r.scenario.suite} :: ${r.scenario.title}** — ${r.message ?? "no message"}`);
    }
    lines.push("");
  }

  lines.push(`## HTTP request / response evidence`);
  lines.push("");
  lines.push(
    `Every request each test case sent and the response it got. Headers are the ones the suite sets; the HTTP client may add its own (such as user-agent). ` +
      (reportConfig.showFullToken
        ? "**The Authorization token is written in full — treat this report as a secret.**"
        : "The Authorization token is masked (start and end only); set CITA_REPORT_FULL_TOKEN=true to write it in full."),
  );
  lines.push("");
  for (const r of input.results) {
    lines.push(...formatEvidence(r, r.evidence ?? { total: 0, statusCounts: {}, exchanges: [], omitted: 0 }));
  }

  lines.push(`---`);
  lines.push(`_Generated by the CDE-83165 suite. Latency summary (last perf scenario each):_`);
  for (const m of input.metrics) {
    lines.push(`- ${m.endpoint}: ${formatStats(m.stats)}`);
  }
  lines.push("");

  return lines.join("\n");
}

export function writeReport(input: ReportInput, outDir = "reports"): ReportPaths {
  mkdirSync(outDir, { recursive: true });
  const stamp = input.finishedAt.toISOString().replace(/[:.]/g, "-");
  const jsonPath = join(outDir, `test-report-${stamp}.json`);
  const markdownPath = join(outDir, `test-report-${stamp}.md`);

  writeFileSync(jsonPath, buildJson(input), "utf8");
  writeFileSync(markdownPath, buildMarkdown(input), "utf8");

  return { jsonPath, markdownPath };
}
