/**
 * Explainability layer.
 *
 * Turns a raw failure (an HTTP status, a server error body, or a latency number)
 * into a plain-language reason plus a category, so a reader of the console
 * output or the report understands WHY a scenario failed and WHO should act:
 *
 *   - "harness"     -> the test definition is wrong (method/path/etc.). Fix the suite.
 *   - "auth"        -> the token is missing/expired. Refresh CITA_AUTH_TOKEN.
 *   - "test-data"   -> the request data doesn't match the token's retailer. Fix .env.
 *   - "performance" -> a real latency finding. Expected red before optimization.
 *   - "reliability" -> request hung / hit the timeout ceiling.
 *   - "server"      -> an unexpected 5xx from the service.
 *
 * The CITA API wraps errors as: { code, error: { message, errors: [{code,message}] } }
 */
import type { EndpointSpec, LatencyStats, TimedResponse } from "./types.js";

export type FailureCategory =
  | "harness"
  | "auth"
  | "test-data"
  | "performance"
  | "reliability"
  | "server";

/** Pull the human-readable message the CITA API returns in its error envelope. */
export function extractServerMessage(body: unknown): string | null {
  if (typeof body !== "object" || body === null) return null;
  const error = (body as Record<string, unknown>).error;
  if (typeof error !== "object" || error === null) return null;

  const direct = (error as Record<string, unknown>).message;
  if (typeof direct === "string" && direct.trim() !== "") return direct;

  const errors = (error as Record<string, unknown>).errors;
  if (Array.isArray(errors) && errors.length > 0) {
    const first = errors[0] as Record<string, unknown>;
    if (typeof first?.message === "string") return first.message;
  }
  return null;
}

/**
 * Explain a non-success HTTP response: category + why, including the server's
 * own message and a hint on what to do about it.
 */
export function explainStatus(
  _spec: EndpointSpec,
  res: TimedResponse,
): { category: FailureCategory; reason: string } {
  if (res.timedOut) {
    return {
      category: "reliability",
      reason: `request hung and was aborted by the client timeout — the server did not respond in time.`,
    };
  }

  const serverMsg = extractServerMessage(res.body);
  const said = serverMsg ? ` Server said: "${serverMsg}".` : "";

  if (res.status === 401 || res.status === 403) {
    return {
      category: "auth",
      reason: `authentication/authorization rejected (${res.status}).${said} The token is missing, expired or revoked — get a fresh CITA_AUTH_TOKEN.`,
    };
  }

  if (res.status === 404) {
    return {
      category: "harness",
      reason: `endpoint not found (404).${said} The method/path in src/endpoints.ts is likely wrong for this API (e.g. GET vs POST, or a query param is required).`,
    };
  }

  if (res.status === 400) {
    const msg = (serverMsg ?? "").toLowerCase();
    if (msg.includes("akses") || msg.includes("access") || msg.includes("toko")) {
      return {
        category: "test-data",
        reason: `bad request (400).${said} The authenticated retailer cannot access this store/supplier — set CITA_SUPPLIER_CODE in .env to a supplier this token owns.`,
      };
    }
    if (msg.includes("required") || msg.includes("pengaturan")) {
      return {
        category: "test-data",
        reason: `bad request (400).${said} The request payload is missing required/valid fields for this account — fix the matching fixture in .env (see .env.example).`,
      };
    }
    return {
      category: "test-data",
      reason: `bad request (400).${said} The server rejected the request payload; the .env fixture likely doesn't match real data for this token's retailer.`,
    };
  }

  if (res.status >= 500) {
    return {
      category: "server",
      reason: `server error (${res.status}).${said} This is an unexpected service-side failure, not a test defect — capture and report to the dev team.`,
    };
  }

  return {
    category: "server",
    reason: `unexpected status ${res.status}.${said}`,
  };
}

/** Explain a p95 latency breach as a performance finding (expected pre-fix). */
export function explainLatency(stats: LatencyStats, budgetMs: number): string {
  const over = Math.round(stats.p95Ms - budgetMs);
  return (
    `performance finding: p95 is ${Math.round(stats.p95Ms)}ms, ${over}ms over the ${budgetMs}ms ` +
    `budget (avg ${Math.round(stats.avgMs)}ms, max ${Math.round(stats.maxMs)}ms). ` +
    `This is the slowness the ticket targets and is EXPECTED to be red until the ` +
    `query/caching optimization ships — it is not a harness bug.`
  );
}
