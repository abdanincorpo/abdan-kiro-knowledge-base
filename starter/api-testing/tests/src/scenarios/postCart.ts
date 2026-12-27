/**
 * Scenarios for POST /api/v1/cart.
 * AC (PRD): item stored, response structure maintained, cart data accurate,
 * avg & p95 response time improved after optimization.
 */
import { endpoints } from "../endpoints.js";
import {
  neverHitsHardTimeout,
  p95UnderBudget,
  respondsOk,
  returnsJsonObject,
  singleCallUnderBudget,
} from "../scenarioBuilders.js";
import type { Scenario } from "../types.js";

const suite = "cart";
const spec = endpoints.postCart;

export const postCartScenarios: Scenario[] = [
  respondsOk(suite, spec),
  returnsJsonObject(suite, spec),
  singleCallUnderBudget(suite, spec),
  p95UnderBudget(suite, spec),
  neverHitsHardTimeout(suite, spec),
];
