/**
 * Endpoint definitions for the six in-scope CITA endpoints plus the
 * order_history list endpoint from description.md (CDE-83165).
 *
 * Methods follow the PRD scope list and sequence diagrams. Where the PRD is
 * internally inconsistent (e.g. config-master-category is listed as both GET
 * and POST), the sequence diagram is treated as authoritative and the method
 * is centralised here so a single edit fixes every scenario.
 */
import { fixtures } from "./config.js";
import type { EndpointSpec } from "./types.js";

export const endpoints = {
  getCart: {
    name: "GET /api/v1/cart",
    method: "GET",
    path: "/api/v1/cart",
    query: fixtures.cartQuery,
  },
  postCart: {
    name: "POST /api/v1/cart",
    method: "POST",
    path: "/api/v1/cart",
    body: fixtures.postCartBody,
  },
  coinDiscount: {
    name: "POST /api/v1/coin/discount",
    method: "POST",
    path: "/api/v1/coin/discount",
    body: fixtures.coinDiscountBody,
    // PRD "Expected P95": 1.5s. Checkout-critical; allow a wider interim budget.
    p95BudgetMs: 1_500,
  },
  checkPhone: {
    name: "POST /api/v1/setting/check-phone",
    method: "POST",
    path: "/api/v1/setting/check-phone",
    body: fixtures.checkPhoneBody,
  },
  coinToggle: {
    name: "GET /api/v1/setting/coin-toggle",
    method: "GET",
    path: "/api/v1/setting/coin-toggle",
  },
  configMasterCategory: {
    // Verified against QA: GET with a required `category` query param returns 200.
    // (The PRD sequence diagram showing POST returns 404 Page not found.)
    name: "GET /api/v1/setting/config-master-category",
    method: "GET",
    path: "/api/v1/setting/config-master-category",
    query: fixtures.configMasterCategoryQuery,
  },
  orderHistory: {
    name: "GET /api/v1/order_history",
    method: "GET",
    path: "/api/v1/order_history",
  },
} as const satisfies Record<string, EndpointSpec>;
