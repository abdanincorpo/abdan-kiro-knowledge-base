/**
 * Reliable, timed HTTP client built on Node's native fetch.
 *
 * Reliability features:
 * - Per-request abort timeout (no hanging test runs).
 * - High-resolution timing via performance.now().
 * - Defensive JSON parsing (never throws on a non-JSON body).
 * - Timing is captured even when the request fails or times out.
 */
import { performance } from "node:perf_hooks";
import type { EndpointSpec, SuiteConfig, TimedResponse } from "./types.js";

/**
 * Exactly what timedRequest() will send for a spec: method, URL, headers and
 * body text. The evidence recorder uses it so the report shows the real request.
 * Headers are UNMASKED here; evidence.ts masks them before anything is stored.
 */
export function describeRequest(
  config: SuiteConfig,
  spec: EndpointSpec,
): { method: string; url: string; headers: Record<string, string>; body: string | null } {
  return {
    method: spec.method,
    url: buildUrl(config, spec),
    headers: buildHeaders(config, spec),
    body: spec.method === "GET" || spec.body === undefined ? null : JSON.stringify(spec.body),
  };
}

function buildUrl(config: SuiteConfig, spec: EndpointSpec): string {
  const url = new URL(config.baseUrl + spec.path);
  for (const [key, value] of Object.entries(spec.query ?? {})) {
    url.searchParams.set(key, value);
  }
  return url.toString();
}

function buildHeaders(config: SuiteConfig, spec: EndpointSpec): Record<string, string> {
  const headers: Record<string, string> = { ...config.extraHeaders };
  // Explicit override: null = no header, string = exact value (negative auth cases).
  if (spec.authorization === null) return headers;
  if (typeof spec.authorization === "string") {
    headers.authorization = spec.authorization;
    return headers;
  }
  if (config.authToken) {
    headers.authorization = config.authToken.startsWith("Bearer ")
      ? config.authToken
      : `Bearer ${config.authToken}`;
  }
  return headers;
}

function headersToObject(headers: Headers): Record<string, string> {
  const out: Record<string, string> = {};
  headers.forEach((value, key) => {
    out[key.toLowerCase()] = value;
  });
  return out;
}

function safeParseJson(text: string): unknown {
  if (text.length === 0) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export async function timedRequest(
  config: SuiteConfig,
  spec: EndpointSpec,
): Promise<TimedResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.requestTimeoutMs);
  const start = performance.now();

  try {
    const sent = describeRequest(config, spec);
    const response = await fetch(sent.url, {
      method: sent.method,
      headers: sent.headers,
      body: sent.body ?? undefined,
      signal: controller.signal,
    });
    const rawText = await response.text();
    const durationMs = performance.now() - start;

    return {
      status: response.status,
      durationMs,
      rawText,
      body: safeParseJson(rawText),
      timedOut: false,
      headers: headersToObject(response.headers),
    };
  } catch (error) {
    const durationMs = performance.now() - start;
    const timedOut = error instanceof Error && error.name === "AbortError";
    if (!timedOut) {
      // Surface genuine network/DNS failures; timeouts are reported as data.
      throw new Error(
        `Request to ${spec.method} ${spec.path} failed: ${(error as Error).message}`,
      );
    }
    return {
      status: 0,
      durationMs,
      rawText: "",
      body: null,
      timedOut: true,
      headers: {},
    };
  } finally {
    clearTimeout(timer);
  }
}
