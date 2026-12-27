/**
 * Minimal, explicit assertion helpers. Each throws an Error with a clear,
 * actionable message on failure so scenario output is self-describing.
 */

export function assert(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

export function assertStatus(actual: number, expected: number, context: string): void {
  assert(actual === expected, `${context}: expected HTTP ${expected} but got ${actual}.`);
}

export function assertStatusIn(actual: number, allowed: readonly number[], context: string): void {
  assert(
    allowed.includes(actual),
    `${context}: expected HTTP status in [${allowed.join(", ")}] but got ${actual}.`,
  );
}

export function assertUnder(actualMs: number, budgetMs: number, context: string): void {
  assert(
    actualMs <= budgetMs,
    `${context}: ${Math.round(actualMs)}ms exceeded the ${budgetMs}ms budget.`,
  );
}

export function assertNoTimeout(timedOut: boolean, context: string): void {
  assert(!timedOut, `${context}: request hit the client timeout (hanging request).`);
}

export function assertIsObject(value: unknown, context: string): asserts value is Record<string, unknown> {
  assert(
    typeof value === "object" && value !== null && !Array.isArray(value),
    `${context}: expected a JSON object body.`,
  );
}

export function assertHasKey(
  value: unknown,
  key: string,
  context: string,
): void {
  assertIsObject(value, context);
  assert(key in value, `${context}: response body is missing the "${key}" field.`);
}

/**
 * Thrown by skip(). The runner reports the scenario as SKIPPED with this reason
 * instead of FAILED — used for conditional cases (e.g. pagination not shipped)
 * and cases that need test data the user has not provided yet.
 */
export class ScenarioSkipped extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = "ScenarioSkipped";
  }
}

export function skip(reason: string): never {
  throw new ScenarioSkipped(reason);
}
