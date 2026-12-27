/**
 * HTTP evidence recorder.
 *
 * Wraps the request function so every call a test case makes is kept as an
 * Exchange (request URL, headers, body + response status, headers, body, time).
 * The runner calls begin() before a case and end() after it, and the result is
 * stored with that case in the report.
 *
 * Secrets are masked at capture time, so the full token is never stored:
 *   - Authorization keeps its scheme and the start/end of the token
 *     (enough to tell which token was used and whether "Bearer" was sent)
 *   - cookie, set-cookie, proxy-authorization and x-api-key become [hidden]
 * Tokens of 24 characters or fewer are shown as-is: they are the fake values
 * the negative cases send on purpose, not credentials.
 */
import { reportConfig } from "./config.js";
import { describeRequest } from "./httpClient.js";
import type {
  CapturedRequest,
  CapturedResponse,
  EndpointSpec,
  Evidence,
  Exchange,
  SuiteConfig,
  TimedResponse,
} from "./types.js";

const ALWAYS_HIDDEN = new Set(["cookie", "set-cookie", "proxy-authorization", "x-api-key"]);

function maskAuthorization(value: string): string {
  const match = /^(\S+)\s+(\S.*)$/.exec(value);
  const scheme = match?.[1] ?? "";
  const token = (match?.[2] ?? value).trim();
  if (token.length <= 24) return value;
  const masked = `${token.slice(0, 12)}...(${token.length} chars)...${token.slice(-6)}`;
  return scheme === "" ? masked : `${scheme} ${masked}`;
}

export function maskHeaders(headers: Record<string, string>, showFullToken: boolean): Record<string, string> {
  if (showFullToken) return { ...headers };
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) {
    const lower = name.toLowerCase();
    if (lower === "authorization") out[name] = maskAuthorization(value);
    else if (ALWAYS_HIDDEN.has(lower)) out[name] = "[hidden]";
    else out[name] = value;
  }
  return out;
}

function prettyBody(rawText: string, maxChars: number): Pick<CapturedResponse, "body" | "bodyChars" | "bodyTruncated"> {
  let text = rawText;
  try {
    text = JSON.stringify(JSON.parse(rawText), null, 2);
  } catch {
    // not JSON: keep the text as received
  }
  const truncated = text.length > maxChars;
  return {
    body: truncated ? text.slice(0, maxChars) : text,
    bodyChars: text.length,
    bodyTruncated: truncated,
  };
}

function prettyRequestBody(body: string | null): string | null {
  if (body === null) return null;
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
}

type Send = (config: SuiteConfig, spec: EndpointSpec) => Promise<TimedResponse>;

export class EvidenceRecorder {
  private seq = 0;
  private kept: Exchange[] = [];
  private slowest: Exchange | null = null;
  private statusCounts: Record<string, number> = {};

  constructor(
    private readonly config: SuiteConfig,
    private readonly send: Send,
  ) {}

  begin(): void {
    this.seq = 0;
    this.kept = [];
    this.slowest = null;
    this.statusCounts = {};
  }

  /** Send the request through the real client and keep the exchange. */
  async request(spec: EndpointSpec): Promise<TimedResponse> {
    const info = describeRequest(this.config, spec);
    const request: CapturedRequest = {
      method: info.method,
      url: info.url,
      headers: maskHeaders(info.headers, reportConfig.showFullToken),
      body: prettyRequestBody(info.body),
    };
    const seq = ++this.seq;
    const sentAt = new Date().toISOString();

    try {
      const res = await this.send(this.config, spec);
      this.keep({
        seq,
        sentAt,
        note: null,
        request,
        response: {
          status: res.status,
          durationMs: res.durationMs,
          timedOut: res.timedOut,
          headers: maskHeaders(res.headers, reportConfig.showFullToken),
          ...prettyBody(res.rawText, reportConfig.maxBodyChars),
        },
        error: null,
      }, res.timedOut ? "timeout" : String(res.status));
      return res;
    } catch (error) {
      this.keep({
        seq,
        sentAt,
        note: null,
        request,
        response: null,
        error: error instanceof Error ? error.message : String(error),
      }, "error");
      throw error;
    }
  }

  private keep(exchange: Exchange, statusKey: string): void {
    this.statusCounts[statusKey] = (this.statusCounts[statusKey] ?? 0) + 1;
    if (this.kept.length < reportConfig.maxExchangesPerCase) {
      this.kept.push(exchange);
      return;
    }
    // Past the limit: only the slowest call is worth keeping in full.
    const ms = exchange.response?.durationMs ?? 0;
    if (this.slowest === null || ms > (this.slowest.response?.durationMs ?? 0)) {
      this.slowest = { ...exchange, note: "slowest" };
    }
  }

  end(): Evidence {
    const all = this.slowest === null ? [...this.kept] : [...this.kept, this.slowest];
    // A sampled case (more requests than shown) repeats the same response; keep the
    // first one in full and shorten the others.
    const sampled = this.seq > all.length;
    const limit = reportConfig.sampledBodyChars;
    const exchanges = all.map((ex, i): Exchange => {
      const r = ex.response;
      if (!sampled || i === 0 || r === null || r.body.length <= limit) return ex;
      return { ...ex, response: { ...r, body: r.body.slice(0, limit), bodyTruncated: true } };
    });
    return {
      total: this.seq,
      statusCounts: { ...this.statusCounts },
      exchanges,
      omitted: this.seq - exchanges.length,
    };
  }
}
