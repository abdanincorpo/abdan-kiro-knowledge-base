/**
 * Helpers for reading the order_history response.
 *
 * The CITA API wraps every response as { code, error, data }. The PRD does not
 * document where the order array sits inside `data`, so findOrderList() looks
 * for it instead of hard-coding a key: `data` itself when it is an array,
 * otherwise a well-known key (orders, list, items, ...), otherwise the first
 * array found up to two levels deep.
 */

export interface OrderList {
  readonly list: readonly unknown[];
  /** Where the array was found, e.g. "data" or "data.orders" (shown in messages). */
  readonly path: string;
}

const PREFERRED_KEYS = ["orders", "order_history", "list", "items", "rows", "results", "data"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function searchArray(value: unknown, path: string, depth: number): OrderList | null {
  if (Array.isArray(value)) return { list: value, path };
  if (!isRecord(value) || depth > 2) return null;

  for (const key of PREFERRED_KEYS) {
    if (Array.isArray(value[key])) return { list: value[key] as unknown[], path: `${path}.${key}` };
  }
  for (const [key, child] of Object.entries(value)) {
    const found = searchArray(child, `${path}.${key}`, depth + 1);
    if (found) return found;
  }
  return null;
}

export function findOrderList(body: unknown): OrderList | null {
  if (!isRecord(body)) return null;
  return searchArray(body.data, "data", 0);
}

/** True when `data` carries no orders at all (null, {}, or [] at the order path). */
export function hasNoOrders(body: unknown): boolean {
  if (!isRecord(body)) return true;
  const data = body.data;
  if (data === null || data === undefined) return true;
  if (isRecord(data) && Object.keys(data).length === 0) return true;
  const found = findOrderList(body);
  return found !== null && found.list.length === 0;
}

/** Read a dotted path such as "rating.score" from an object. */
export function getPath(value: unknown, path: string): unknown {
  let current: unknown = value;
  for (const part of path.split(".")) {
    if (!isRecord(current)) return undefined;
    current = current[part];
  }
  return current;
}

export function topLevelKeys(value: unknown): string[] {
  return isRecord(value) ? Object.keys(value) : [];
}
