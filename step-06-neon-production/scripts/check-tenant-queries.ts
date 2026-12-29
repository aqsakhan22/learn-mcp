import { strict as assert } from "node:assert";
import { BUSINESS_QUESTION_QUERIES } from "../src/business-queries.js";
import { FLAT_MONTHLY_REVENUE_QUERY, MONTHLY_REVENUE_DIFFERENCES_QUERY, TOTAL_REVENUE_QUERY, AVAILABILITY_QUERY, ANOMALY_QUERY } from "../src/design-comparison.js";
import { LIST_ORDERS_QUERY, SUMMARY_QUERIES } from "../src/order-queries.js";

function requireTenantPredicate(name: string, sql: string): void {
  assert(/(?:\b\w+\.)?org_id\s*=\s*\$1\b/i.test(sql), `${name} has no explicit org_id predicate.`);
}

for (const [name, sql] of Object.entries(BUSINESS_QUESTION_QUERIES)) requireTenantPredicate(name, sql);
requireTenantPredicate("list_orders", LIST_ORDERS_QUERY);
for (const [name, sql] of Object.entries(SUMMARY_QUERIES)) requireTenantPredicate(`summary_${name}`, sql);
for (const [name, sql] of Object.entries({ FLAT_MONTHLY_REVENUE_QUERY, MONTHLY_REVENUE_DIFFERENCES_QUERY, TOTAL_REVENUE_QUERY, AVAILABILITY_QUERY, ANOMALY_QUERY })) {
  requireTenantPredicate(name, sql);
}

try {
  requireTenantPredicate("planted_missing_org_id", "SELECT order_id FROM public.orders WHERE order_id = $1");
  throw new Error("The query-level check failed to detect the planted missing-org predicate.");
} catch (error) {
  if (error instanceof Error && error.message.includes("planted_missing_org_id")) {
    console.log("Query-level check caught the planted missing-org predicate.");
  } else {
    throw error;
  }
}

console.log("All fixed business queries contain explicit org_id predicates.");
