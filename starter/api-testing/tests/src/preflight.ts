/**
 * Token preflight. Runs once before the scenarios and explains up front whether
 * CITA_AUTH_TOKEN works, so a run where every Success case fails with [auth]
 * has an obvious cause instead of N identical failures to read through.
 */
import { orderHistoryConfig } from "./config.js";
import { extractServerMessage } from "./explain.js";
import { timedRequest } from "./httpClient.js";
import { jwtExpiry } from "./jwt.js";
import type { SuiteConfig } from "./types.js";

export async function tokenPreflight(config: SuiteConfig): Promise<string> {
  if (config.authToken === null) {
    return "Token check: CITA_AUTH_TOKEN is not set. Cases that need a token are skipped.";
  }
  const exp = jwtExpiry(config.authToken);
  const expText = exp === null ? "exp claim unreadable" : `exp ${exp.toISOString()}`;
  if (exp !== null && exp.getTime() <= Date.now()) {
    return `Token check: CITA_AUTH_TOKEN EXPIRED (${expText}). Get a new token; cases that need a valid token will fail with [auth].`;
  }

  const res = await timedRequest(config, {
    name: "preflight",
    method: "GET",
    path: orderHistoryConfig.path,
  });
  if (res.status === 401 || res.status === 403) {
    const said = extractServerMessage(res.body);
    return (
      `Token check: the server REJECTS CITA_AUTH_TOKEN (HTTP ${res.status}${said ? `, "${said}"` : ""}) although it is not ` +
      `expired (${expText}). It was likely revoked by a logout or new login, or issued for another environment. ` +
      `Get a fresh token from the QA login; until then cases that need a valid token fail with [auth].`
    );
  }
  if (res.timedOut) return `Token check: no response from ${config.baseUrl} within ${config.requestTimeoutMs} ms.`;
  return `Token check: OK (HTTP ${res.status}, ${expText}).`;
}
