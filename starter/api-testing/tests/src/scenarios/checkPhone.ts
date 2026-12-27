/**
 * Scenarios for POST /api/v1/setting/check-phone.
 * AC (PRD): validation behavior unchanged, validation rules unchanged,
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

const suite = "check-phone";
const spec = endpoints.checkPhone;

export const checkPhoneScenarios: Scenario[] = [
  respondsOk(suite, spec),
  returnsJsonObject(suite, spec),
  singleCallUnderBudget(suite, spec),
  p95UnderBudget(suite, spec),
  neverHitsHardTimeout(suite, spec),
];
