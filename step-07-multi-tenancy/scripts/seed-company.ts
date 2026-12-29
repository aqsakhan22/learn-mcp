import { deepStrictEqual as deepEqual } from "node:assert/strict";
import { Client } from "pg";

import { loadTargetEnvironment } from "./load-target-environment.js";
import { setTenant } from "./tenant-context.js";
import type { DeploymentTarget } from "./target-environment.js";

// Trusted local administrator script only. This is not an authenticated MCP
// operation and does not verify the supplied org ID against Better Auth D1.
// Before running, manually verify the organization ID and admin membership in
// the configured AUTH_DB with the read-only cf d1 query documented in README.
const DEMO_ORG_ID = "demo-stockroom";

const EXPECTED_DEMO = {
  flatRows: 24,
  customers: 5,
  categories: 3,
  products: 13,
  orders: 12,
  orderItems: 24,
  totalQuantity: 323,
  totalSales: "3631.50",
  flatTotalQuantity: 323,
  flatTotalSales: "3631.50",
} as const;

type Snapshot = {
  flatSales: Array<Record<string, unknown>>;
  customers: Array<Record<string, unknown>>;
  categories: Array<Record<string, unknown>>;
  products: Array<Record<string, unknown>>;
  orders: Array<Record<string, unknown>>;
  orderItems: Array<Record<string, unknown>>;
};

type Summary = {
  flatRows: number;
  customers: number;
  categories: number;
  products: number;
  orders: number;
  orderItems: number;
  totalQuantity: number;
  totalSales: string;
  flatTotalQuantity: number;
  flatTotalSales: string;
};

type CommitState = "not-attempted" | "committed" | "uncertain";

function organizationArgument(): string {
  const organizationIndex = process.argv.indexOf("--org-id");

  const orgId =
    organizationIndex >= 0 ? process.argv[organizationIndex + 1] : undefined;

  if (!orgId || orgId.startsWith("--")) {
    throw new Error(
      "Usage: npm run seed:company -- --target step-07-dev|step-07 --org-id <verified-organization-id>",
    );
  }

  if (orgId === DEMO_ORG_ID) {
    throw new Error("Refusing to seed the reserved demo-stockroom organization.");
  }

  return orgId;
}

function redact(value: string): string {
  return value
    .replace(/postgres(?:ql)?:\/\/[^\s]+/gi, "[redacted DATABASE_URL]")
    .replace(/password\s*=\s*\S+/gi, "password=[redacted]");
}

function formatFailure(error: unknown): string {
  return redact(error instanceof Error ? error.message : String(error));
}

async function getSnapshot(client: Client, orgId: string): Promise<Snapshot> {
  const flatSales = await client.query(
    `
      SELECT org_id, order_id, order_date::text AS order_date, line_number,
             customer_name, customer_email, customer_city, product_name,
             category_name, unit_price::text AS unit_price, quantity,
             products_in_order
      FROM staging.flat_sales
      WHERE org_id = $1
      ORDER BY org_id, order_id, line_number
    `,
    [orgId],
  );
  const customers = await client.query(
    `
      SELECT org_id, customer_id, customer_name, customer_email, customer_city
      FROM public.customers
      WHERE org_id = $1
      ORDER BY org_id, customer_id
    `,
    [orgId],
  );
  const categories = await client.query(
    `
      SELECT org_id, category_id, category_name
      FROM public.categories
      WHERE org_id = $1
      ORDER BY org_id, category_id
    `,
    [orgId],
  );
  const products = await client.query(
    `
      SELECT org_id, product_id, product_name, category_id
      FROM public.products
      WHERE org_id = $1
      ORDER BY org_id, product_id
    `,
    [orgId],
  );
  const orders = await client.query(
    `
      SELECT org_id, order_id, order_date::text AS order_date, customer_id
      FROM public.orders
      WHERE org_id = $1
      ORDER BY org_id, order_id
    `,
    [orgId],
  );
  const orderItems = await client.query(
    `
      SELECT
        org_id,
        order_id,
        line_number,
        product_id,
        unit_price::text AS unit_price,
        quantity
      FROM public.order_items
      WHERE org_id = $1
      ORDER BY org_id, order_id, line_number
    `,
    [orgId],
  );

  return {
    flatSales: flatSales.rows,
    customers: customers.rows,
    categories: categories.rows,
    products: products.rows,
    orders: orders.rows,
    orderItems: orderItems.rows,
  };
}

async function getSummary(client: Client, orgId: string): Promise<Summary> {
  const flatTotals = await client.query<{
    row_count: number;
    total_quantity: number;
    total_sales: string;
  }>(
    `
      SELECT COUNT(*)::integer AS row_count,
             COALESCE(SUM(quantity), 0)::integer AS total_quantity,
             COALESCE(SUM(unit_price * quantity), 0)::numeric(12, 2)::text AS total_sales
      FROM staging.flat_sales
      WHERE org_id = $1
    `,
    [orgId],
  );
  const customers = await client.query<{ count: number }>(
    "SELECT COUNT(*)::integer AS count FROM public.customers WHERE org_id = $1",
    [orgId],
  );
  const categories = await client.query<{ count: number }>(
    "SELECT COUNT(*)::integer AS count FROM public.categories WHERE org_id = $1",
    [orgId],
  );
  const products = await client.query<{ count: number }>(
    "SELECT COUNT(*)::integer AS count FROM public.products WHERE org_id = $1",
    [orgId],
  );
  const orders = await client.query<{ count: number }>(
    "SELECT COUNT(*)::integer AS count FROM public.orders WHERE org_id = $1",
    [orgId],
  );
  const orderItems = await client.query<{ count: number }>(
    "SELECT COUNT(*)::integer AS count FROM public.order_items WHERE org_id = $1",
    [orgId],
  );
  const totals = await client.query<{
    total_quantity: number;
    total_sales: string;
  }>(
    `
      SELECT
        COALESCE(SUM(quantity), 0)::integer AS total_quantity,
        COALESCE(SUM(unit_price * quantity), 0)::numeric(12, 2)::text AS total_sales
      FROM public.order_items
      WHERE org_id = $1
    `,
    [orgId],
  );

  const totalRow = totals.rows[0];
  if (!totalRow) throw new Error("Could not calculate company totals.");

  return {
    flatRows: flatTotals.rows[0]?.row_count ?? 0,
    customers: customers.rows[0]?.count ?? 0,
    categories: categories.rows[0]?.count ?? 0,
    products: products.rows[0]?.count ?? 0,
    orders: orders.rows[0]?.count ?? 0,
    orderItems: orderItems.rows[0]?.count ?? 0,
    totalQuantity: totalRow.total_quantity,
    totalSales: totalRow.total_sales,
    flatTotalQuantity: flatTotals.rows[0]?.total_quantity ?? 0,
    flatTotalSales: flatTotals.rows[0]?.total_sales ?? "0.00",
  };
}

function validateDemoSummary(summary: Summary): void {
  deepEqual(summary, EXPECTED_DEMO);
}

function normalizeOrganization(snapshot: Snapshot, sourceOrgId: string): Snapshot {
  const normalize = (rows: Array<Record<string, unknown>>) =>
    rows.map((row) => ({ ...row, org_id: sourceOrgId }));

  return {
    flatSales: normalize(snapshot.flatSales),
    customers: normalize(snapshot.customers),
    categories: normalize(snapshot.categories),
    products: normalize(snapshot.products),
    orders: normalize(snapshot.orders),
    orderItems: normalize(snapshot.orderItems),
  };
}

async function assertDestinationIsEmpty(
  client: Client,
  destinationOrgId: string,
): Promise<void> {
  const summary = await getSummary(client, destinationOrgId);

  if (
    summary.flatRows !== 0 ||
    summary.customers !== 0 ||
    summary.categories !== 0 ||
    summary.products !== 0 ||
    summary.orders !== 0 ||
    summary.orderItems !== 0
  ) {
    throw new Error(
      "Refusing to seed an organization that already contains business records.",
    );
  }
}

async function copyCompanyData(
  client: Client,
  source: Snapshot,
  destinationOrgId: string,
): Promise<void> {
  for (const row of source.categories) await client.query(
    "INSERT INTO public.categories (org_id, category_id, category_name) VALUES ($1, $2, $3)",
    [destinationOrgId, row.category_id, row.category_name],
  );
  for (const row of source.customers) await client.query(
    "INSERT INTO public.customers (org_id, customer_id, customer_name, customer_email, customer_city) VALUES ($1, $2, $3, $4, $5)",
    [destinationOrgId, row.customer_id, row.customer_name, row.customer_email, row.customer_city],
  );
  for (const row of source.products) await client.query(
    "INSERT INTO public.products (org_id, product_id, product_name, category_id) VALUES ($1, $2, $3, $4)",
    [destinationOrgId, row.product_id, row.product_name, row.category_id],
  );
  for (const row of source.orders) await client.query(
    "INSERT INTO public.orders (org_id, order_id, order_date, customer_id) VALUES ($1, $2, $3::date, $4)",
    [destinationOrgId, row.order_id, row.order_date, row.customer_id],
  );
  for (const row of source.orderItems) await client.query(
    "INSERT INTO public.order_items (org_id, order_id, line_number, product_id, unit_price, quantity) VALUES ($1, $2, $3, $4, $5::numeric, $6)",
    [destinationOrgId, row.order_id, row.line_number, row.product_id, row.unit_price, row.quantity],
  );
  for (const row of source.flatSales) await client.query(
    `INSERT INTO staging.flat_sales
      (org_id, order_id, order_date, line_number, customer_name, customer_email,
       customer_city, product_name, category_name, unit_price, quantity, products_in_order)
      VALUES ($1, $2, $3::date, $4, $5, $6, $7, $8, $9, $10::numeric, $11, $12)`,
    [destinationOrgId, row.order_id, row.order_date, row.line_number, row.customer_name,
      row.customer_email, row.customer_city, row.product_name, row.category_name,
      row.unit_price, row.quantity, row.products_in_order],
  );
}

async function verifyCopy(
  client: Client,
  destinationOrgId: string,
  originalSnapshot: Snapshot,
  originalSummary: Summary,
): Promise<void> {
  const destinationSummary = await getSummary(client, destinationOrgId);
  deepEqual(destinationSummary, originalSummary);

  deepEqual(
    normalizeOrganization(await getSnapshot(client, destinationOrgId), DEMO_ORG_ID),
    originalSnapshot,
  );

  if (
    destinationSummary.flatRows !== EXPECTED_DEMO.flatRows ||
    destinationSummary.customers !== EXPECTED_DEMO.customers ||
    destinationSummary.categories !== EXPECTED_DEMO.categories ||
    destinationSummary.products !== EXPECTED_DEMO.products ||
    destinationSummary.orders !== EXPECTED_DEMO.orders ||
    destinationSummary.orderItems !== EXPECTED_DEMO.orderItems ||
    destinationSummary.totalQuantity !== EXPECTED_DEMO.totalQuantity ||
    destinationSummary.totalSales !== EXPECTED_DEMO.totalSales
    || destinationSummary.flatTotalQuantity !== EXPECTED_DEMO.totalQuantity
    || destinationSummary.flatTotalSales !== EXPECTED_DEMO.totalSales
  ) {
    throw new Error("Seed verification failed against expected demo totals.");
  }
}

async function run(): Promise<void> {
  const { target } = await loadTargetEnvironment(process.argv);
  const destinationOrgId = organizationArgument();
  reportTargetBoundary(target);
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is required in .dev.vars.");

  const client = new Client({ connectionString: databaseUrl });
  let connected = false;
  let transactionOpen = false;
  let commitAttempted = false;
  let commitState: CommitState = "not-attempted";
  let originalSnapshot: Snapshot | undefined;
  let primaryFailure: unknown;
  let cleanupFailure: unknown;
  let asynchronousClientError: unknown;

  const recordPrimaryFailure = (error: unknown): void => {
    primaryFailure ??= error;
  };
  const recordCleanupFailure = (error: unknown): void => {
    cleanupFailure ??= error;
  };

  client.on("error", (error: Error) => {
    asynchronousClientError ??= error;
  });

  try {
    await client.connect();
    connected = true;

    await client.query("BEGIN");
    transactionOpen = true;

    // Coordinates cooperating seed executions only; unrelated writers are not blocked.
    await client.query(
      "SELECT pg_advisory_xact_lock(1905, hashtext($1::text))",
      [destinationOrgId],
    );

    // Capture and validate the demo source inside the transaction.
    await setTenant(client, DEMO_ORG_ID);
    const originalSummary = await getSummary(client, DEMO_ORG_ID);
    validateDemoSummary(originalSummary);
    originalSnapshot = await getSnapshot(client, DEMO_ORG_ID);

    await setTenant(client, destinationOrgId);
    await assertDestinationIsEmpty(client, destinationOrgId);
    await copyCompanyData(client, originalSnapshot, destinationOrgId);

    await verifyCopy(client, destinationOrgId, originalSnapshot, originalSummary);
    await setTenant(client, DEMO_ORG_ID);
    deepEqual(await getSnapshot(client, DEMO_ORG_ID), originalSnapshot);

    commitAttempted = true;
    try {
      await client.query("COMMIT");
      transactionOpen = false;
      commitState = "committed";
    } catch (error) {
      commitState = "uncertain";
      recordPrimaryFailure(error);
    }
  } catch (error) {
    if (commitAttempted) {
      commitState = "uncertain";
    }
    recordPrimaryFailure(error);
  } finally {
    if (connected && transactionOpen && !commitAttempted) {
      try {
        await client.query("ROLLBACK");
        transactionOpen = false;
      } catch (error) {
        recordCleanupFailure(error);
      }
    }

    try {
      await client.end();
    } catch (error) {
      recordCleanupFailure(error);
    }

    if (asynchronousClientError) {
      recordCleanupFailure(asynchronousClientError);
    }
  }

  if (commitState === "uncertain") {
    throw new Error(
      "COMMIT outcome is uncertain. Inspect the destination organization before retrying.",
    );
  }
  if (primaryFailure) throw new Error(formatFailure(primaryFailure));
  if (commitState !== "committed") throw new Error("Company seed did not commit.");

  if (cleanupFailure) {
    console.warn(
      `Company seed committed successfully, but cleanup reported: ${formatFailure(cleanupFailure)}`,
    );
  }

  console.log(
    "Company seed completed successfully; demo-stockroom was preserved and copied records were verified.",
  );
}

function reportTargetBoundary(target: DeploymentTarget): void {
  if (target === "step-07") {
    console.log("Using the explicitly selected deployment environment.");
  }
}

run().catch((error: unknown) => {
  console.error(`Company seed failed: ${formatFailure(error)}`);
  process.exitCode = 1;
});
