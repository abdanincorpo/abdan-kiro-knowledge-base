/**
 * Scenarios for GET /api/v1/setting/config-master-category?category=...
 * AC (PRD): Redis caching added, configuration data accuracy maintained,
 * avg & p95 response time improved. Includes a cache-consistency scenario that
 * asserts two consecutive responses are byte-identical (caching must not change
 * the payload).
 */
import { assertNoTimeout, assert } from "../assert.js";
import { explainStatus } from "../explain.js";
import { endpoints } from "../endpoints.js";
import {
  neverHitsHardTimeout,
  p95UnderBudget,
  respondsOk,
  returnsJsonObject,
  singleCallUnderBudget,
} from "../scenarioBuilders.js";
import type { Scenario } from "../types.js";

const suite = "config-master-category";
const spec = endpoints.configMasterCategory;

/** Caching must not alter the response payload between calls. */
const cacheConsistency: Scenario = {
  id: `${suite}.cache-consistency`,
  suite,
  title: `${spec.name} returns identical payload on repeated calls (cache safe)`,
  tags: ["functional", "caching", "requires-auth"],
  async run(ctx) {
    const first = await ctx.request(spec);
    const second = await ctx.request(spec);
    assertNoTimeout(first.timedOut, spec.name);
    assertNoTimeout(second.timedOut, spec.name);
    if (![200, 201].includes(first.status)) {
      const { category, reason } = explainStatus(spec, first);
      throw new Error(
        `${spec.name}: first call returned ${first.status}. [${category}] ${reason}`,
      );
    }
    // Caching must be transparent: the retailer must see the same config twice.
    assert(
      first.rawText === second.rawText,
      `${spec.name}: [regression] cached response payload differs between consecutive calls — ` +
        `caching changed the data the user sees, which the PRD forbids.`,
    );
  },
};

export const configMasterCategoryScenarios: Scenario[] = [
  respondsOk(suite, spec),
  returnsJsonObject(suite, spec),
  cacheConsistency,
  singleCallUnderBudget(suite, spec),
  p95UnderBudget(suite, spec),
  neverHitsHardTimeout(suite, spec),
];
