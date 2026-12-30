import { deepStrictEqual as deepEqual } from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import type { Client } from "pg";

import { withDatabase } from "../src/db.js";
import {
  businessQuestionSchema,
  runBusinessQuestion,
  type BusinessQuestion,
  type BusinessRow,
} from "../src/business-queries.js";
import { runDesignComparisonInTransaction } from "../src/design-comparison.js";

const REQUIRED_TARGET = "step-09-dev";
const DEMO_ORG_ID = "demo-stockroom";
const questions = businessQuestionSchema.options as [BusinessQuestion, ...BusinessQuestion[]];

const expected: Record<BusinessQuestion, BusinessRow[]> = {
  monthly_revenue: [
    ["2026-01", "273.00"], ["2026-02", "124.00"], ["2026-03", "237.00"], ["2026-04", "254.00"],
    ["2026-05", "353.75"], ["2026-06", "294.00"], ["2026-07", "296.20"], ["2026-08", "177.95"],
    ["2026-09", "415.50"], ["2026-10", "354.30"], ["2026-11", "498.80"], ["2026-12", "353.00"],
  ].map(([month, revenue]) => ({ month, revenue })),
  top_products: [
    ["prod-001", "A4 Paper", "65", "568.75"], ["prod-009", "Shipping Box", "130", "442.00"],
    ["prod-010", "Shipping Labels", "20", "378.00"], ["prod-005", "Label Roll", "10", "320.00"],
    ["prod-002", "Barcode Scanner", "2", "290.00"], ["prod-012", "Toner Cartridge", "3", "268.50"],
    ["prod-007", "Packing Tape", "40", "248.00"], ["prod-004", "Ink Cartridge", "10", "245.00"],
    ["prod-011", "Thermal Label Printer", "1", "225.00"], ["prod-006", "Marker Set", "18", "223.20"],
  ].map(([product_id, product_name, units, revenue]) => ({ product_id, product_name, units, revenue })),
  top_customers: [
    ["cust-003", "Chen Wei", "chen@singaporewholesale.example", "3", "1065.45"],
    ["cust-001", "Aisha Khan", "aisha@karachifoods.example", "4", "1045.30"],
    ["cust-002", "Bilal Ahmed", "bilal@lahoretraders.example", "2", "735.80"],
    ["cust-004", "Farah Malik", "farah@islamabadretail.example", "2", "431.95"],
    ["cust-005", "Delta Retail", "orders@deltaretail.example", "1", "353.00"],
  ].map(([customer_id, customer_name, customer_email, orders, revenue]) => ({ customer_id, customer_name, customer_email, orders, revenue })),
  category_revenue: [
    ["cat-002", "Office Supplies", "113", "1519.20"],
    ["cat-003", "Shipping Supplies", "200", "1388.00"],
    ["cat-001", "Equipment", "10", "724.30"],
  ].map(([category_id, category_name, units, revenue]) => ({ category_id, category_name, units, revenue })),
  monthly_order_count: Array.from({ length: 12 }, (_, index) => ({
    month: `2026-${String(index + 1).padStart(2, "0")}`,
    orders: "1",
  })),
  average_order_value: [{ orders: "12", average_order_value: "302.63" }],
  largest_orders: [
    ["SO-2026-11-A", "2026-11-08", "498.80"], ["SO-2026-09-A", "2026-09-10", "415.50"],
    ["SO-2026-10-A", "2026-10-12", "354.30"], ["SO-2026-05-A", "2026-05-06", "353.75"],
    ["SO-2026-12-A", "2026-12-19", "353.00"],
  ].map(([order_id, order_date, revenue]) => ({ order_id, order_date, revenue })),
  repeat_customers: [
    ["cust-001", "Aisha Khan", "aisha@karachifoods.example", "4", "1045.30"],
    ["cust-003", "Chen Wei", "chen@singaporewholesale.example", "3", "1065.45"],
    ["cust-002", "Bilal Ahmed", "bilal@lahoretraders.example", "2", "735.80"],
    ["cust-004", "Farah Malik", "farah@islamabadretail.example", "2", "431.95"],
  ].map(([customer_id, customer_name, customer_email, order_count, revenue]) => ({ customer_id, customer_name, customer_email, order_count, revenue })),
  units_by_product: [
    ["prod-009", "Shipping Box", "130"], ["prod-001", "A4 Paper", "65"], ["prod-007", "Packing Tape", "40"],
    ["prod-010", "Shipping Labels", "20"], ["prod-006", "Marker Set", "18"], ["prod-008", "Receipt Paper", "12"],
    ["prod-004", "Ink Cartridge", "10"], ["prod-005", "Label Roll", "10"], ["prod-013", "USB Hub", "7"],
    ["prod-003", "Desk Organizer", "5"], ["prod-012", "Toner Cartridge", "3"], ["prod-002", "Barcode Scanner", "2"],
    ["prod-011", "Thermal Label Printer", "1"],
  ].map(([product_id, product_name, units]) => ({ product_id, product_name, units })),
  city_revenue: [
    ["Singapore", "1065.45"], ["Karachi", "1045.30"], ["Lahore", "735.80"], ["Islamabad", "431.95"], ["Dubai", "353.00"],
  ].map(([city, revenue]) => ({ city, revenue })),
};

function requireTarget(): void {
  config({ path: ".dev.vars" });
  const index = process.argv.indexOf("--target");
  const target = index >= 0 ? process.argv[index + 1] : undefined;
  if (target !== REQUIRED_TARGET || process.env.DATABASE_TARGET !== REQUIRED_TARGET) {
    throw new Error(`Refusing to run unless --target ${REQUIRED_TARGET} and DATABASE_TARGET=${REQUIRED_TARGET} are set.`);
  }
}

async function insertFixtures(client: Client, first: string, second: string): Promise<void> {
  await client.query(
    `INSERT INTO public.categories (org_id, category_id, category_name)
     VALUES ($1, 'fixture-category', 'Fixture category'), ($2, 'fixture-category', 'Fixture category')`,
    [first, second],
  );
  await client.query(
    `INSERT INTO public.customers
       (org_id, customer_id, customer_name, customer_email, customer_city)
     VALUES ($1, 'fixture-customer', 'Fixture A', 'fixture-a@example.test', 'Test City'),
            ($2, 'fixture-customer', 'Fixture B', 'fixture-b@example.test', 'Test City')`,
    [first, second],
  );
  await client.query(
    `INSERT INTO public.products (org_id, product_id, product_name, category_id)
     VALUES ($1, 'fixture-product', 'Fixture A product', 'fixture-category'),
            ($2, 'fixture-product', 'Fixture B product', 'fixture-category')`,
    [first, second],
  );
  await client.query(
    `INSERT INTO public.orders (org_id, order_id, order_date, customer_id)
     VALUES ($1, 'fixture-order', DATE '2026-01-01', 'fixture-customer'),
            ($2, 'fixture-order', DATE '2026-01-01', 'fixture-customer')`,
    [first, second],
  );
  await client.query(
    `INSERT INTO public.order_items
       (org_id, order_id, line_number, product_id, unit_price, quantity)
     VALUES ($1, 'fixture-order', 1, 'fixture-product', 10.00, 1),
            ($2, 'fixture-order', 1, 'fixture-product', 999.99, 1)`,
    [first, second],
  );
  await client.query(
    `INSERT INTO staging.flat_sales (
       org_id, order_id, order_date, line_number, customer_name,
       customer_email, customer_city, product_name, category_name,
       unit_price, quantity, products_in_order
     ) VALUES
       ($1, 'fixture-order', DATE '2026-01-01', 1, 'Fixture A',
        'fixture-a@example.test', 'Test City', 'Fixture A product',
        'Fixture category', 10.00, 1, 'Fixture A product'),
       ($2, 'fixture-order', DATE '2026-01-01', 1, 'Fixture B',
        'fixture-b@example.test', 'Test City', 'Fixture B product',
        'Fixture category', 999.99, 1, 'Fixture B product')`,
    [first, second],
  );
}

async function insertFlatOnlyFixture(client: Client, organization: string): Promise<void> {
  await client.query(
    `INSERT INTO staging.flat_sales (
       org_id, order_id, order_date, line_number, customer_name,
       customer_email, customer_city, product_name, category_name,
       unit_price, quantity, products_in_order
     ) VALUES ($1, 'flat-only-order', DATE '2026-02-01', 1, 'Flat Only',
       'flat-only@example.test', 'Test City', 'Flat Only Product',
       'Flat Only Category', 25.00, 1, 'Flat Only Product')`,
    [organization],
  );
}

async function insertNormalizedOnlyFixture(client: Client, organization: string): Promise<void> {
  await client.query(
    `INSERT INTO public.categories (org_id, category_id, category_name)
     VALUES ($1, 'normalized-only-category', 'Normalized Only Category')`,
    [organization],
  );
  await client.query(
    `INSERT INTO public.customers
       (org_id, customer_id, customer_name, customer_email, customer_city)
     VALUES ($1, 'normalized-only-customer', 'Normalized Only',
       'normalized-only@example.test', 'Test City')`,
    [organization],
  );
  await client.query(
    `INSERT INTO public.products (org_id, product_id, product_name, category_id)
     VALUES ($1, 'normalized-only-product', 'Normalized Only Product', 'normalized-only-category')`,
    [organization],
  );
  await client.query(
    `INSERT INTO public.orders (org_id, order_id, order_date, customer_id)
     VALUES ($1, 'normalized-only-order', DATE '2026-02-01', 'normalized-only-customer')`,
    [organization],
  );
  await client.query(
    `INSERT INTO public.order_items
       (org_id, order_id, line_number, product_id, unit_price, quantity)
     VALUES ($1, 'normalized-only-order', 1, 'normalized-only-product', 25.00, 1)`,
    [organization],
  );
}

async function runComparisonRegressionTests(client: Client): Promise<void> {
  const matchingOrg = `comparison-matching-${randomUUID()}`;
  const flatOnlyOrg = `comparison-flat-only-${randomUUID()}`;
  const normalizedOnlyOrg = `comparison-normalized-only-${randomUUID()}`;
  const emptyOrg = `comparison-empty-${randomUUID()}`;

  await insertFixtures(client, matchingOrg, `comparison-other-${randomUUID()}`);
  const matching = await runDesignComparisonInTransaction(client, matchingOrg);
  deepEqual(matching.status, "matching");
  deepEqual(matching.revenue.difference, "0.00");
  if (!matching.monthlyDifferences.every((row) => row.revenueMatches)) {
    throw new Error("Matching comparison did not report PostgreSQL numeric equality for every month.");
  }
  if (!matching.designNotes.some((note) => note.code === "historical_unit_price_intentional")) {
    throw new Error("Historical unit_price design note is missing.");
  }
  if (JSON.stringify(matching).includes("999.99")) {
    throw new Error("Comparison tenant isolation failed: one company saw another company's revenue.");
  }

  await client.query(
    "UPDATE staging.flat_sales SET unit_price = $1 WHERE org_id = $2",
    [11.00, matchingOrg],
  );
  const mismatching = await runDesignComparisonInTransaction(client, matchingOrg);
  deepEqual(mismatching.status, "mismatching");
  deepEqual(mismatching.revenue.difference, "1.00");

  await client.query(
    "UPDATE staging.flat_sales SET unit_price = $1, order_date = $2 WHERE org_id = $3",
    [10.00, "2026-02-01", matchingOrg],
  );
  const redistributed = await runDesignComparisonInTransaction(client, matchingOrg);
  deepEqual(redistributed.status, "mismatching");
  deepEqual(redistributed.revenue.difference, "0.00");
  if (redistributed.monthlyDifferences.every((row) => row.flatPresent && row.normalizedPresent)) {
    throw new Error("Monthly presence regression failed to detect a missing month.");
  }

  await insertFlatOnlyFixture(client, flatOnlyOrg);
  deepEqual((await runDesignComparisonInTransaction(client, flatOnlyOrg)).status, "missing_normalized_data");

  await insertNormalizedOnlyFixture(client, normalizedOnlyOrg);
  deepEqual((await runDesignComparisonInTransaction(client, normalizedOnlyOrg)).status, "missing_flat_data");

  const empty = await runDesignComparisonInTransaction(client, emptyOrg);
  deepEqual(empty.status, "empty");
  deepEqual(empty.revenue, { flat: "0.00", normalized: "0.00", difference: "0.00" });

  const zeroItemOrg = `comparison-zero-item-${randomUUID()}`;
  await insertNormalizedOnlyFixture(client, zeroItemOrg);
  await client.query(
    "DELETE FROM public.order_items WHERE org_id = $1",
    [zeroItemOrg],
  );
  const zeroItem = await runDesignComparisonInTransaction(client, zeroItemOrg);
  deepEqual(zeroItem.status, "missing_flat_data");
  deepEqual(zeroItem.anomalies.find((anomaly) => anomaly.code === "zero_item_orders_not_represented")?.affectedCount, "1");
}

async function insertRegressionFixtures(client: Client, organization: string, precisionOrganization: string): Promise<void> {
  await client.query(
    `INSERT INTO public.categories (org_id, category_id, category_name)
     VALUES ($1, 'numeric-category', 'Numeric category'), ($2, 'precision-category', 'Precision category')`,
    [organization, precisionOrganization],
  );
  await client.query(
    `INSERT INTO public.customers
       (org_id, customer_id, customer_name, customer_email, customer_city)
     VALUES ($1, 'count-a', 'Ten Order Customer', 'ten@example.test', 'Test City'),
            ($1, 'count-b', 'Two Order Customer', 'two@example.test', 'Test City'),
            ($2, 'precision-customer', 'Precision Customer', 'precision@example.test', 'Test City')`,
    [organization, precisionOrganization],
  );
  await client.query(
    `INSERT INTO public.products (org_id, product_id, product_name, category_id)
     VALUES ($1, 'product-90', 'Product 90', 'numeric-category'),
            ($1, 'product-500', 'Product 500', 'numeric-category'),
            ($1, 'product-1000', 'Product 1000', 'numeric-category'),
            ($2, 'precision-product', 'Precision Product', 'precision-category')`,
    [organization, precisionOrganization],
  );
  await client.query(
    `INSERT INTO public.orders (org_id, order_id, order_date, customer_id)
     SELECT $1, 'count-a-' || series::text, DATE '2026-01-15', 'count-a'
     FROM generate_series(1, 10) AS fixture(series)
     UNION ALL
     SELECT $1, 'count-b-' || series::text, DATE '2026-01-15', 'count-b'
     FROM generate_series(1, 2) AS fixture(series)
     UNION ALL
     SELECT $2, 'precision-order-1', DATE '2026-01-15', 'precision-customer'
     UNION ALL
     SELECT $2, 'precision-order-2', DATE '2026-01-15', 'precision-customer'`,
    [organization, precisionOrganization],
  );
  await client.query(
    `INSERT INTO public.order_items
       (org_id, order_id, line_number, product_id, unit_price, quantity)
     VALUES ($1, 'count-a-1', 1, 'product-90', 90.00, 1),
            ($1, 'count-a-2', 1, 'product-500', 500.00, 1),
            ($1, 'count-a-3', 1, 'product-1000', 1000.00, 1),
            ($2, 'precision-order-1', 1, 'precision-product', 9000000000.00, 1),
            ($2, 'precision-order-2', 1, 'precision-product', 9000000000.00, 1)`,
    [organization, precisionOrganization],
  );
}

async function main(): Promise<void> {
  requireTarget();
  const first = `business-tools-a-${randomUUID()}`;
  const second = `business-tools-b-${randomUUID()}`;
  const regression = `business-tools-regression-${randomUUID()}`;
  const precision = `business-tools-precision-${randomUUID()}`;

  await withDatabase({ HYPERDRIVE: { connectionString: process.env.DATABASE_URL } }, async (client) => {
    await client.query("BEGIN");
    try {
      for (const question of questions) {
        const rows = await runBusinessQuestion(client, question, DEMO_ORG_ID);
        deepEqual(rows, expected[question], `Unexpected ${question} result.`);
      }

      await runComparisonRegressionTests(client);

      await insertFixtures(client, first, second);
      const firstRows = await runBusinessQuestion(client, "monthly_revenue", first);
      deepEqual(firstRows, [{ month: "2026-01", revenue: "10.00" }]);
      const isolatedRows = await runBusinessQuestion(client, "top_products", first);
      if (JSON.stringify(isolatedRows).includes("999.99") || JSON.stringify(isolatedRows).includes("Fixture B")) {
        throw new Error("Tenant isolation failed: company A saw company B data.");
      }

      for (const question of questions) {
        const rows = await runBusinessQuestion(client, question, `empty-${randomUUID()}`);
        if (question === "average_order_value") deepEqual(rows, [{ orders: "0", average_order_value: "0.00" }]);
        else deepEqual(rows, [], `Expected empty result for ${question}.`);
      }

      await insertRegressionFixtures(client, regression, precision);
      deepEqual(await runBusinessQuestion(client, "top_products", regression), [
        { product_id: "product-1000", product_name: "Product 1000", units: "1", revenue: "1000.00" },
        { product_id: "product-500", product_name: "Product 500", units: "1", revenue: "500.00" },
        { product_id: "product-90", product_name: "Product 90", units: "1", revenue: "90.00" },
      ]);
      deepEqual(await runBusinessQuestion(client, "repeat_customers", regression), [
        { customer_id: "count-a", customer_name: "Ten Order Customer", customer_email: "ten@example.test", order_count: "10", revenue: "1590.00" },
        { customer_id: "count-b", customer_name: "Two Order Customer", customer_email: "two@example.test", order_count: "2", revenue: "0.00" },
      ]);
      deepEqual(await runBusinessQuestion(client, "monthly_order_count", regression), [
        { month: "2026-01", orders: "12" },
      ]);
      deepEqual(await runBusinessQuestion(client, "average_order_value", regression), [
        { orders: "12", average_order_value: "132.50" },
      ]);
      deepEqual(await runBusinessQuestion(client, "top_products", precision), [
        { product_id: "precision-product", product_name: "Precision Product", units: "2", revenue: "18000000000.00" },
      ]);
      deepEqual(await runBusinessQuestion(client, "monthly_revenue", precision), [
        { month: "2026-01", revenue: "18000000000.00" },
      ]);

      await client.query("ROLLBACK");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    }
  });

  console.log("Business query PostgreSQL tests passed.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Business query test failed.");
  process.exitCode = 1;
});
