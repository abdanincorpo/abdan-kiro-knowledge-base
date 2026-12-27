/**
 * Scenarios for GET /api/v1/setting/coin-toggle.
 * AC (PRD): toggle behavior & response structure maintained, eligibility rules
 * unchanged, avg & p95 response time improved. NR shows max hitting 300s, so
 * the hard-timeout scenario is especially relevant here.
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

const suite = "coin-toggle";
const spec = endpoints.coinToggle;

export const coinToggleScenarios: Scenario[] = [
  respondsOk(suite, spec),
  returnsJsonObject(suite, spec),
  singleCallUnderBudget(suite, spec),
  p95UnderBudget(suite, spec),
  neverHitsHardTimeout(suite, spec),
];
