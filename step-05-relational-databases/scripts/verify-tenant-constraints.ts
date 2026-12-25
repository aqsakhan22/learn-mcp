import { deepStrictEqual as deepEqual } from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import { Client } from "pg";

const REQUIRED_TARGET = "step-05-dev";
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
} as const;

type TestOrganizations = { first: string; second: string };

type DemoSnapshot = {
  flatSales: Array<Record<string, unknown>>;
  customers: Array<Record<string, unknown>>;
  categories: Array<Record<string, unknown>>;
  products: Array<Record<string, unknown>>;
  orders: Array<Record<string, unknown>>;
  orderItems: Array<Record<string, unknown>>;
};

type DemoSummary = {
  flatRows: number;
  customers: number;
  categories: number;
  products: number;
  orders: number;
  orderItems: number;
  totalQuantity: number;
  totalSales: string;
};

type DatabaseFailure = { code?: unknown; constraint?: unknown };

function loadTargetArgument(): string | undefined {
  const targetIndex = process.argv.indexOf("--target");
  if (targetIndex === -1) return undefined;

  const target = process.argv[targetIndex + 1];
  if (!target || target.startsWith("--")) {
    throw new Error("Usage: npm run test:tenant-constraints -- --target step-05-dev");
  }
  return target;
}

function assertDevelopmentTarget(): void {
  if (loadTargetArgument() !== REQUIRED_TARGET) {
    throw new Error(`Refusing to run without --target ${REQUIRED_TARGET}.`);
  }
  if (process.env.DATABASE_TARGET !== REQUIRED_TARGET) {
    throw new Error(`Refusing to run unless DATABASE_TARGET=${REQUIRED_TARGET}.`);
  }
}

function createTestOrganizations(): TestOrganizations {
  const runId = randomUUID();
  return {
    first: `tenant-constraint-a-${runId}`,
    second: `tenant-constraint-b-${runId}`,
  };
}

function asDatabaseFailure(error: unknown): DatabaseFailure {
  return typeof error === "object" && error !== null
    ? (error as DatabaseFailure)
    : {};
}

function redactSensitiveText(value: string): string {
  return value
    .replace(/postgres(?:ql)?:\/\/[^\s]+/gi, "[redacted DATABASE_URL]")
    .replace(/password\s*=\s*\S+/gi, "password=[redacted]");
}

function formatFailure(error: unknown): string {
  return redactSensitiveText(error instanceof Error ? error.message : String(error));
}

async function getDemoSnapshot(client: Client): Promise<DemoSnapshot> {
  const flatSales = await client.query(
    `SELECT org_id, order_id, order_date::text AS order_date, line_number,
            customer_name, customer_email, customer_city, product_name,
            category_name, unit_price::text AS unit_price, quantity,
            products_in_order
     FROM staging.flat_sales WHERE org_id = $1
     ORDER BY org_id, order_id, line_number`,
    [DEMO_ORG_ID],
  );
  const customers = await client.query(
    `SELECT org_id, customer_id, customer_email, customer_name, customer_city
     FROM public.customers WHERE org_id = $1 ORDER BY org_id, customer_id`,
    [DEMO_ORG_ID],
  );
  const categories = await client.query(
    `SELECT org_id, category_id, category_name
     FROM public.categories WHERE org_id = $1 ORDER BY org_id, category_id`,
    [DEMO_ORG_ID],
  );
  const products = await client.query(
    `SELECT org_id, product_id, product_name, category_id
     FROM public.products WHERE org_id = $1 ORDER BY org_id, product_id`,
    [DEMO_ORG_ID],
  );
  const orders = await client.query(
    `SELECT org_id, order_id, order_date::text AS order_date, customer_id
     FROM public.orders WHERE org_id = $1 ORDER BY org_id, order_id`,
    [DEMO_ORG_ID],
  );
  const orderItems = await client.query(
    `SELECT org_id, order_id, line_number, product_id,
            unit_price::text AS unit_price, quantity
     FROM public.order_items WHERE org_id = $1
     ORDER BY org_id, order_id, line_number`,
    [DEMO_ORG_ID],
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

async function getDemoSummary(client: Client): Promise<DemoSummary> {
  const flatRows = await client.query<{ count: number }>(
    "SELECT COUNT(*)::integer AS count FROM staging.flat_sales WHERE org_id = $1",
    [DEMO_ORG_ID],
  );
  const customers = await client.query<{ count: number }>(
    "SELECT COUNT(*)::integer AS count FROM public.customers WHERE org_id = $1",
    [DEMO_ORG_ID],
  );
  const categories = await client.query<{ count: number }>(
    "SELECT COUNT(*)::integer AS count FROM public.categories WHERE org_id = $1",
    [DEMO_ORG_ID],
  );
  const products = await client.query<{ count: number }>(
    "SELECT COUNT(*)::integer AS count FROM public.products WHERE org_id = $1",
    [DEMO_ORG_ID],
  );
  const orders = await client.query<{ count: number }>(
    "SELECT COUNT(*)::integer AS count FROM public.orders WHERE org_id = $1",
    [DEMO_ORG_ID],
  );
  const orderItems = await client.query<{ count: number }>(
    "SELECT COUNT(*)::integer AS count FROM public.order_items WHERE org_id = $1",
    [DEMO_ORG_ID],
  );
  const totals = await client.query<{ total_quantity: number; total_sales: string }>(
    `SELECT COALESCE(SUM(quantity), 0)::integer AS total_quantity,
            COALESCE(SUM(unit_price * quantity), 0)::numeric(12, 2)::text AS total_sales
     FROM public.order_items WHERE org_id = $1`,
    [DEMO_ORG_ID],
  );
  const totalRow = totals.rows[0];
  if (!totalRow) throw new Error("Could not calculate demo-stockroom totals.");

  return {
    flatRows: flatRows.rows[0]?.count ?? 0,
    customers: customers.rows[0]?.count ?? 0,
    categories: categories.rows[0]?.count ?? 0,
    products: products.rows[0]?.count ?? 0,
    orders: orders.rows[0]?.count ?? 0,
    orderItems: orderItems.rows[0]?.count ?? 0,
    totalQuantity: totalRow.total_quantity,
    totalSales: totalRow.total_sales,
  };
}

function validateDemoDataset(summary: DemoSummary): void {
  deepEqual(summary, EXPECTED_DEMO);
}

async function insertSameCompanyFixtures(
  client: Client,
  organizations: TestOrganizations,
): Promise<void> {
  const { first, second } = organizations;

  await client.query(
    `INSERT INTO public.categories (org_id, category_id, category_name)
     VALUES ($1, $2, $3), ($4, $2, $3)`,
    [first, "shared-category", "Shared category", second],
  );
  await client.query(
    `INSERT INTO public.customers
       (org_id, customer_id, customer_email, customer_name, customer_city)
     VALUES ($1, $2, $3, $4, $5), ($6, $2, $3, $4, $5)`,
    [first, "shared-customer", "shared@example.test", "Shared Customer", "Singapore", second],
  );
  await client.query(
    `INSERT INTO public.products (org_id, product_id, product_name, category_id)
     VALUES ($1, $2, $3, $4), ($5, $2, $3, $4)`,
    [first, "shared-product", "Shared Product", "shared-category", second],
  );
  await client.query(
    `INSERT INTO public.orders (org_id, order_id, order_date, customer_id)
     VALUES ($1, $2, DATE '2026-01-01', $3),
            ($4, $2, DATE '2026-01-01', $3)`,
    [first, "shared-order", "shared-customer", second],
  );
  await client.query(
    `INSERT INTO public.order_items
       (org_id, order_id, line_number, product_id, unit_price, quantity)
     VALUES ($1, $2, 1, $3, 10.00, 2),
            ($4, $2, 1, $3, 10.00, 2)`,
    [first, "shared-order", "shared-product", second],
  );
}

async function insertSecondCompanyOnlyFixtures(
  client: Client,
  organizations: TestOrganizations,
): Promise<void> {
  const { second } = organizations;

  await client.query(
    "INSERT INTO public.categories (org_id, category_id, category_name) VALUES ($1, $2, $3)",
    [second, "category-b-only", "Company B category"],
  );
  await client.query(
    `INSERT INTO public.customers
       (org_id, customer_id, customer_email, customer_name, customer_city)
     VALUES ($1, $2, $3, $4, $5)`,
    [second, "customer-b-only", "b-only@example.test", "Company B Customer", "Singapore"],
  );
  await client.query(
    "INSERT INTO public.products (org_id, product_id, product_name, category_id) VALUES ($1, $2, $3, $4)",
    [second, "product-b-only", "Company B Product", "category-b-only"],
  );
  await client.query(
    `INSERT INTO public.orders (org_id, order_id, order_date, customer_id)
     VALUES ($1, $2, DATE '2026-01-02', $3)`,
    [second, "order-b-only", "customer-b-only"],
  );
}

async function expectForeignKeyViolation(
  client: Client,
  savepoint: string,
  statement: string,
  values: unknown[],
  expectedConstraint: string,
): Promise<void> {
  await client.query(`SAVEPOINT ${savepoint}`);
  let databaseError: unknown;

  try {
    await client.query(statement, values);
  } catch (error) {
    databaseError = error;
  } finally {
    await client.query(`ROLLBACK TO SAVEPOINT ${savepoint}`);
    await client.query(`RELEASE SAVEPOINT ${savepoint}`);
  }

  if (!databaseError) {
    throw new Error(`Expected constraint ${expectedConstraint} to reject the statement.`);
  }

  const failure = asDatabaseFailure(databaseError);
  if (failure.code !== "23503" || failure.constraint !== expectedConstraint) {
    throw new Error(
      `Expected SQLSTATE 23503 from ${expectedConstraint}; received ` +
        `SQLSTATE ${String(failure.code)} from ${String(failure.constraint)}.`,
    );
  }
}

async function verifyForeignKeys(
  client: Client,
  organizations: TestOrganizations,
): Promise<void> {
  const { first } = organizations;

  await expectForeignKeyViolation(
    client,
    "fk_products_category",
    `INSERT INTO public.products (org_id, product_id, product_name, category_id)
     VALUES ($1, $2, $3, $4)`,
    [first, "invalid-product", "Invalid product", "category-b-only"],
    "products_category_fk",
  );
  await expectForeignKeyViolation(
    client,
    "fk_orders_customer",
    `INSERT INTO public.orders (org_id, order_id, order_date, customer_id)
     VALUES ($1, $2, DATE '2026-01-03', $3)`,
    [first, "invalid-order", "customer-b-only"],
    "orders_customer_fk",
  );
  await expectForeignKeyViolation(
    client,
    "fk_order_items_order",
    `INSERT INTO public.order_items
       (org_id, order_id, line_number, product_id, unit_price, quantity)
     VALUES ($1, $2, 1, $3, 12.00, 1)`,
    [first, "order-b-only", "shared-product"],
    "order_items_order_fk",
  );
  await expectForeignKeyViolation(
    client,
    "fk_order_items_product",
    `INSERT INTO public.order_items
       (org_id, order_id, line_number, product_id, unit_price, quantity)
     VALUES ($1, $2, 2, $3, 12.00, 1)`,
    [first, "shared-order", "product-b-only"],
    "order_items_product_fk",
  );
}

async function verifyNoTemporaryRowsRemain(
  client: Client,
  organizations: TestOrganizations,
): Promise<void> {
  const tables = ["customers", "categories", "products", "orders", "order_items"] as const;

  for (const table of tables) {
    const result = await client.query<{ count: number }>(
      `SELECT COUNT(*)::integer AS count FROM public.${table}
       WHERE org_id = ANY($1::text[])`,
      [[organizations.first, organizations.second]],
    );
    if ((result.rows[0]?.count ?? 0) !== 0) {
      throw new Error(`Temporary organization rows remain in public.${table}.`);
    }
  }

  const flatRows = await client.query<{ count: number }>(
    `SELECT COUNT(*)::integer AS count FROM staging.flat_sales
     WHERE org_id = ANY($1::text[])`,
    [[organizations.first, organizations.second]],
  );
  if ((flatRows.rows[0]?.count ?? 0) !== 0) {
    throw new Error("Temporary organization rows remain in staging.flat_sales.");
  }
}

async function run(): Promise<void> {
  config({ path: ".dev.vars" });
  assertDevelopmentTarget();

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is required in .dev.vars.");

  const organizations = createTestOrganizations();
  const client = new Client({ connectionString: databaseUrl });
  let connected = false;
  let transactionStarted = false;
  let rollbackSucceeded = false;
  let originalSnapshot: DemoSnapshot | undefined;
  let failure: unknown;
  let asynchronousClientError: unknown;

  const recordFailure = (error: unknown): void => {
    failure ??= error;
  };

  client.on("error", (error: Error) => {
    asynchronousClientError ??= error;
  });

  try {
    await client.connect();
    connected = true;
    validateDemoDataset(await getDemoSummary(client));
    originalSnapshot = await getDemoSnapshot(client);
    await client.query("BEGIN");
    transactionStarted = true;
    await insertSameCompanyFixtures(client, organizations);
    await insertSecondCompanyOnlyFixtures(client, organizations);
    await verifyForeignKeys(client, organizations);
  } catch (error) {
    recordFailure(error);
  } finally {
    if (connected && transactionStarted) {
      try {
        await client.query("ROLLBACK");
        rollbackSucceeded = true;
      } catch (error) {
        recordFailure(error);
      }
    }

    if (connected && originalSnapshot && rollbackSucceeded) {
      try {
        deepEqual(await getDemoSnapshot(client), originalSnapshot);
        await verifyNoTemporaryRowsRemain(client, organizations);
      } catch (error) {
        recordFailure(error);
      }
    }

    try {
      await client.end();
    } catch (error) {
      recordFailure(error);
    }

    if (asynchronousClientError) recordFailure(asynchronousClientError);
  }

  if (failure) throw new Error(formatFailure(failure));
  if (!connected || !originalSnapshot || !rollbackSucceeded) {
    throw new Error("Tenant constraint verification did not complete safely.");
  }

  console.log(
    "Tenant constraint verification passed for step-05-dev; " +
      "all test data was rolled back and the demo-stockroom dataset is unchanged.",
  );
}

run().catch((error: unknown) => {
  console.error(`Tenant constraint verification failed: ${formatFailure(error)}`);
  process.exitCode = 1;
});
