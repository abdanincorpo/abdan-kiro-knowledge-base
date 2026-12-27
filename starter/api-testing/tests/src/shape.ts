/**
 * Response-structure comparison for "returns ... in unchanged structure".
 *
 * flattenShape() turns a JSON body into { path: [types] }, for example
 *   "data.orders[].invoice_number": ["string"]
 * Array elements are merged, so a field that is a string in one order and null
 * in another is recorded once as ["null", "string"].
 *
 * compareShape() checks the current response against a saved baseline:
 *   - missing path ............ FAIL (a field the frontend relies on is gone)
 *   - type changed ............ FAIL (e.g. number -> string)
 *   - new path ................ reported only (additive, non-breaking)
 * "null" is compatible with any type, because optional fields are often null.
 */
export type Shape = Record<string, string[]>;

function typeOf(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

function add(shape: Shape, path: string, type: string): void {
  const types = shape[path] ?? [];
  if (!types.includes(type)) types.push(type);
  types.sort();
  shape[path] = types;
}

function walk(value: unknown, path: string, shape: Shape): void {
  add(shape, path, typeOf(value));
  if (Array.isArray(value)) {
    for (const item of value) walk(item, `${path}[]`, shape);
  } else if (value !== null && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) walk(child, path === "" ? key : `${path}.${key}`, shape);
  }
}

export function flattenShape(body: unknown): Shape {
  const shape: Shape = {};
  walk(body, "", shape);
  delete shape[""];
  return shape;
}

export interface ShapeDiff {
  readonly missing: string[];
  readonly changed: string[];
  readonly added: string[];
}

function compatible(baseline: string[], current: string[]): boolean {
  const b = baseline.filter((t) => t !== "null");
  const c = current.filter((t) => t !== "null");
  if (b.length === 0 || c.length === 0) return true;
  return c.some((t) => b.includes(t));
}

export function compareShape(baseline: Shape, current: Shape): ShapeDiff {
  const missing: string[] = [];
  const changed: string[] = [];
  const added: string[] = [];

  for (const [path, types] of Object.entries(baseline)) {
    const now = current[path];
    if (now === undefined) {
      // A child of an array that is empty right now cannot be checked; only
      // report it missing when its parent array actually has elements.
      const parent = path.slice(0, path.lastIndexOf("[]") + 2);
      const parentEmpty = path.includes("[]") && current[parent] === undefined;
      if (!parentEmpty) missing.push(path);
    } else if (!compatible(types, now)) {
      changed.push(`${path}: ${types.join("|")} -> ${now.join("|")}`);
    }
  }
  for (const path of Object.keys(current)) {
    if (baseline[path] === undefined) added.push(path);
  }
  return { missing, changed, added };
}
