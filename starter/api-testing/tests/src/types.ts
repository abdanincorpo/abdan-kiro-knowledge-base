/**
 * Shared types for the CITA performance test suite (CDE-83165).
 */

export type HttpMethod = "GET" | "POST" | "PUT" | "DELETE";

/** Result of a single timed HTTP call. */
export interface TimedResponse {
  readonly status: number;
  /** Wall-clock duration of the request in milliseconds. */
  readonly durationMs: number;
  /** Parsed JSON body when the response was JSON, otherwise the raw text. */
  readonly body: unknown;
  /** Raw response text (useful for structure/encoding assertions). */
  readonly rawText: string;
  /** True when the request was aborted by the client-side timeout. */
  readonly timedOut: boolean;
  /** Lowercased response headers. */
  readonly headers: Record<string, string>;
}

/** Definition of one endpoint under test. */
export interface EndpointSpec {
  readonly name: string;
  readonly method: HttpMethod;
  /** Path relative to the base URL, e.g. "/api/v1/cart". */
  readonly path: string;
  /** Optional query string parameters. */
  readonly query?: Record<string, string>;
  /** Optional JSON request body (POST/PUT). */
  readonly body?: unknown;
  /** Per-endpoint p95 latency budget in ms (overrides the global default). */
  readonly p95BudgetMs?: number;
  /** Per-endpoint single-call latency budget in ms. */
  readonly singleCallBudgetMs?: number;
  /**
   * Authorization header override:
   * - undefined: send "Bearer <CITA_AUTH_TOKEN>" (default)
   * - null: send no Authorization header at all
   * - string: send this exact header value (for expired/tampered/raw tokens)
   */
  readonly authorization?: string | null;
}

/** Latency statistics computed over a batch of samples. */
export interface LatencyStats {
  readonly count: number;
  readonly minMs: number;
  readonly avgMs: number;
  readonly p50Ms: number;
  readonly p95Ms: number;
  readonly maxMs: number;
}

/** A latency measurement recorded by a scenario, surfaced in the report. */
export interface RecordedMetric {
  readonly scenarioId: string;
  readonly endpoint: string;
  readonly stats: LatencyStats;
  readonly timeoutCount: number;
  readonly budgetMs: number;
  readonly withinBudget: boolean;
  /** Human-readable explanation shown in the report (why it passed/failed). */
  readonly note?: string;
}

/** Context passed to every scenario function. */
export interface TestContext {
  readonly config: SuiteConfig;
  request(spec: EndpointSpec): Promise<TimedResponse>;
  /** Scenarios call this to publish latency data into the final report. */
  record(metric: RecordedMetric): void;
  /** The runner calls these around each scenario to collect its HTTP evidence. */
  beginCapture(): void;
  endCapture(): Evidence;
}

/**
 * A single unit scenario: one function, one assertion focus.
 * `run` throws to fail, calls skip() to skip with a reason, and may return a
 * short note explaining what was verified (shown in the console and report).
 */
export interface Scenario {
  readonly id: string;
  readonly suite: string;
  /** For order_history scenarios this is the exact CSV Summary (traceability). */
  readonly title: string;
  readonly tags: readonly string[];
  run(ctx: TestContext): Promise<void | string>;
}

export interface SuiteConfig {
  readonly baseUrl: string;
  readonly authToken: string | null;
  readonly requestTimeoutMs: number;
  /** Number of samples used for percentile (p95) scenarios. */
  readonly perfIterations: number;
  /** Global default p95 budget in ms (NFR target). */
  readonly defaultP95BudgetMs: number;
  /** Global default single-call budget in ms. */
  readonly defaultSingleCallBudgetMs: number;
  /** Hard timeout ceiling the service must never hit (300s from the PRD). */
  readonly hardTimeoutMs: number;
  /** Extra headers merged into every request. */
  readonly extraHeaders: Record<string, string>;
}

/** What the suite sent. Sensitive headers are already masked (see evidence.ts). */
export interface CapturedRequest {
  readonly method: string;
  readonly url: string;
  readonly headers: Record<string, string>;
  /** JSON text of the request body, or null when no body was sent (GET). */
  readonly body: string | null;
}

export interface CapturedResponse {
  readonly status: number;
  readonly durationMs: number;
  readonly timedOut: boolean;
  readonly headers: Record<string, string>;
  /** Response body text (JSON is pretty-printed), cut at the configured limit. */
  readonly body: string;
  readonly bodyChars: number;
  readonly bodyTruncated: boolean;
}

/** One HTTP request/response pair made by a test case. */
export interface Exchange {
  readonly seq: number;
  readonly sentAt: string;
  /** "slowest" marks the slowest call of a sampled case whose other calls were left out. */
  readonly note: "slowest" | null;
  readonly request: CapturedRequest;
  /** null when the request failed before any response (DNS, connection refused). */
  readonly response: CapturedResponse | null;
  readonly error: string | null;
}

/** Every HTTP call a test case made, for the report. */
export interface Evidence {
  /** Number of requests the case sent, including warm-ups and samples. */
  readonly total: number;
  /** How many responses had each status, e.g. { "200": 31 } ("timeout" / "error" too). */
  readonly statusCounts: Record<string, number>;
  readonly exchanges: readonly Exchange[];
  /** Requests not shown in full (sampled cases keep the first few and the slowest). */
  readonly omitted: number;
}

export interface ScenarioResult {
  readonly scenario: Scenario;
  readonly status: "pass" | "fail" | "skipped";
  readonly durationMs: number;
  readonly message?: string;
  readonly evidence?: Evidence;
}
