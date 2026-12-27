/**
 * Scenario registry for CDE-83165.
 *
 * SCOPE: this ticket is "[API] CITA - GET /order_history - Query/Latency
 * Improvement" (see ../../description.md). Only the order_history LIST endpoint
 * is in scope. The other endpoint scenario files (cart, coin-discount,
 * check-phone, coin-toggle, config-master-category) belong to the broader PRD
 * initiative / sibling tickets and are intentionally NOT registered here.
 */
import type { Scenario } from "../types.js";
import { orderHistoryScenarios } from "./orderHistory.js";

export const allScenarios: Scenario[] = [...orderHistoryScenarios];
