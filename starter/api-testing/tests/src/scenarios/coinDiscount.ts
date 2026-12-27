/**
 * Scenarios for POST /api/v1/coin/discount.
 * AC (PRD): discount calculation results unchanged, accuracy preserved,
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

const suite = "coin-discount";
const spec = endpoints.coinDiscount;

export const coinDiscountScenarios: Scenario[] = [
  respondsOk(suite, spec),
  returnsJsonObject(suite, spec),
  singleCallUnderBudget(suite, spec),
  p95UnderBudget(suite, spec),
  neverHitsHardTimeout(suite, spec),
];
