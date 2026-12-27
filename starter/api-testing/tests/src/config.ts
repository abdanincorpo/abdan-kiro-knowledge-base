/**
 * Suite configuration. Everything is overridable through environment variables
 * so the same script runs against QA, staging, or a local mock without edits.
 */
import { fileURLToPath } from "node:url";
import type { SuiteConfig } from "./types.js";

/** Absolute path of the tests/ folder, so relative paths work from any cwd. */
export const testsDir = fileURLToPath(new URL("..", import.meta.url));

function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (Number.isNaN(parsed) || parsed < 0) {
    throw new Error(`Environment variable ${name} must be a non-negative integer, got "${raw}".`);
  }
  return parsed;
}

function envStr(name: string, fallback: string): string {
  const raw = process.env[name];
  return raw === undefined || raw.trim() === "" ? fallback : raw.trim();
}

/**
 * Parse a JSON value from an env var. If the env value is missing or malformed,
 * fall back to the default and warn instead of crashing the whole suite — a bad
 * fixture must not prevent unrelated scenarios from running.
 */
function envJson(name: string, fallbackJson: string): unknown {
  const raw = process.env[name];
  const source = raw === undefined || raw.trim() === "" ? fallbackJson : raw.trim();
  try {
    return JSON.parse(source);
  } catch (error) {
    if (raw !== undefined && raw.trim() !== "") {
      // eslint-disable-next-line no-console
      console.warn(
        `[config] ${name} is not valid JSON (${(error as Error).message}); using default. ` +
          `Value seen: ${raw}`,
      );
    }
    return JSON.parse(fallbackJson);
  }
}

export function loadConfig(): SuiteConfig {
  const authToken = process.env.CITA_AUTH_TOKEN?.trim() || null;

  return {
    // Default to the authorized QA host referenced in the PRD/test template.
    baseUrl: envStr("CITA_BASE_URL", "https://cita.api.qa.src.id").replace(/\/+$/, ""),
    authToken,
    requestTimeoutMs: envInt("CITA_REQUEST_TIMEOUT_MS", 30_000),
    perfIterations: envInt("CITA_PERF_ITERATIONS", 30),
    // Project NFR target documented in description.md.
    defaultP95BudgetMs: envInt("CITA_P95_BUDGET_MS", 200),
    defaultSingleCallBudgetMs: envInt("CITA_SINGLE_CALL_BUDGET_MS", 1_000),
    // The PRD calls out a 300s hard timeout that must never be reached.
    hardTimeoutMs: envInt("CITA_HARD_TIMEOUT_MS", 300_000),
    extraHeaders: {
      accept: "application/json",
      "content-type": "application/json",
    },
  };
}

/** Sample request payloads. Override with real fixtures via env for live runs. */
export const fixtures = {
  cartQuery: {
    supplier_code: envStr("CITA_SUPPLIER_CODE", "MCITASAMUEL"),
    delivery_type: envStr("CITA_DELIVERY_TYPE", "same-day"),
  },
  checkPhoneBody: envJson("CITA_CHECK_PHONE_BODY", '{"phone":"081234567890"}'),
  // API requires BOTH supplier_code and a non-empty products array.
  coinDiscountBody: envJson(
    "CITA_COIN_DISCOUNT_BODY",
    '{"supplier_code":"MCITASAMUEL","products":[]}',
  ),
  postCartBody: envJson(
    "CITA_POST_CART_BODY",
    '{"supplier_code":"MCITASAMUEL","sku_id":"","quantity":1,"delivery_type":"same-day"}',
  ),
  // config-master-category is a GET with a `category` query param (verified 200).
  configMasterCategoryQuery: {
    category: envStr("CITA_CONFIG_CATEGORY", "general"),
  },
};

function envFloat(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const parsed = Number.parseFloat(raw);
  if (Number.isNaN(parsed) || parsed < 0) {
    throw new Error(`Environment variable ${name} must be a non-negative number, got "${raw}".`);
  }
  return parsed;
}

function envBool(name: string, fallback: boolean): boolean {
  const raw = process.env[name]?.trim().toLowerCase();
  if (raw === undefined || raw === "") return fallback;
  return raw === "1" || raw === "true" || raw === "yes";
}

function envList(name: string): string[] {
  return (process.env[name] ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s !== "");
}

function envOptional(name: string): string | null {
  const raw = process.env[name]?.trim();
  return raw === undefined || raw === "" ? null : raw;
}

/**
 * Settings for the CDE-83165 order_history scenarios (one per CSV test case).
 * Baseline numbers come from description.md (New Relic, prod, last 24h).
 */
export const orderHistoryConfig = {
  path: "/api/v1/order_history",

  // Success 02: the PRD frontend calls ?type=ID+CITA+Web ('+' is an encoded space).
  frontendType: envStr("CITA_ORDER_HISTORY_TYPE", "ID CITA Web"),

  // Success 03: field names each order must keep (comma-separated). Left empty
  // by default because the PRD names the data sources, not the JSON keys; the
  // scenario skips and prints the keys it found so you can fill this in.
  requiredOrderFields: envList("CITA_ORDER_REQUIRED_FIELDS"),

  // Success 04: which order field identifies the owner, and the expected value.
  ownerField: envOptional("CITA_ORDER_OWNER_FIELD"),
  ownerValue: envOptional("CITA_ORDER_OWNER_VALUE"),

  // Success 05: token of a retailer that has no orders.
  emptyHistoryToken: envOptional("CITA_EMPTY_HISTORY_TOKEN"),

  // Pagination cases only run when the fix actually adds pagination.
  paginationEnabled: envBool("CITA_ORDER_HISTORY_PAGINATION", false),
  limitParam: envStr("CITA_PAGINATION_LIMIT_PARAM", "limit"),
  offsetParam: envStr("CITA_PAGINATION_OFFSET_PARAM", "offset"),
  paginationMaxLimit: envInt("CITA_PAGINATION_MAX_LIMIT", 100),

  // Success 08 / 12: pre-optimization baselines from description.md.
  baselineAvgMs: envFloat("CITA_BASELINE_AVG_MS", 1_339),
  baselineErrorRatePct: envFloat("CITA_BASELINE_ERROR_RATE_PCT", 0.03),

  // Success 10: batches x batch size for the p95 stability check.
  perfBatches: envInt("CITA_PERF_BATCHES", 3),
  batchSize: envInt("CITA_BATCH_SIZE", 10),

  // Success 11: path to the root-cause evidence (New Relic trace export, doc, screenshot).
  rootCauseEvidence: envOptional("CITA_ROOT_CAUSE_EVIDENCE"),

  // Success 01: where the pre-optimization response shape is stored.
  shapeBaselinePath: envStr("CITA_SHAPE_BASELINE", "baselines/order-history-shape.json"),
  updateShapeBaseline: envBool("CITA_UPDATE_BASELINE", false),

  // Bad Request 16 / Unauthorized 24: samples for the "returns quickly" checks.
  fastFailSamples: envInt("CITA_FAST_FAIL_SAMPLES", 5),

  // Unauthorized 21: a real token whose exp claim is in the past.
  expiredToken: envOptional("CITA_EXPIRED_TOKEN"),
};

/** How much HTTP evidence goes into the reports. */
export const reportConfig = {
  // Calls shown in full per test case. Sampled cases (p95, timeout, error rate)
  // send 30+ requests; the first N and the slowest one are kept, the rest are counted.
  maxExchangesPerCase: envInt("CITA_REPORT_MAX_EXCHANGES", 2),
  // Response bodies are stored in the JSON report up to this length (the real
  // order list is about 90,000 characters). Longer bodies are cut and marked.
  maxBodyChars: envInt("CITA_REPORT_MAX_BODY_CHARS", 200_000),
  // The Markdown report shows only the start of long bodies, to stay readable;
  // the complete body is in the JSON report.
  markdownBodyChars: envInt("CITA_REPORT_MD_BODY_CHARS", 15_000),
  // In sampled cases the repeated calls return the same list again, so after the
  // first call their bodies are cut to this length to keep the report readable.
  sampledBodyChars: envInt("CITA_REPORT_SAMPLED_BODY_CHARS", 2_000),
  // Reports mask the Authorization token (start and end only). Set true to write
  // the complete token. Reports are git-ignored, but treat a full-token report as a secret.
  showFullToken: envBool("CITA_REPORT_FULL_TOKEN", false),
};
