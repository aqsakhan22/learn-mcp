import { config } from "dotenv";
import { Client } from "pg";
import { setTenant } from "./tenant-context.js";

config({ path: ".dev.vars" });

const REQUIRED_TARGET = "step-06-dev";
const UPDATE_EMAIL = "aisha@karachifoods.example";
const UPDATE_ORDER_ID = "SO-2026-01-A";
const DELETE_PRODUCT = "Thermal Label Printer";
const DEMO_ORG_ID = "demo-stockroom";

function targetArgument(): string | undefined {
  const index = process.argv.indexOf("--target");
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function requireDevelopmentTarget(): void {
  if (
    targetArgument() !== REQUIRED_TARGET ||
    process.env.DATABASE_TARGET !== REQUIRED_TARGET
  ) {
    throw new Error(
      `Refusing anomaly demonstration: use --target ${REQUIRED_TARGET} and DATABASE_TARGET=${REQUIRED_TARGET}.`,
    );
  }
}

function isNotNullViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "23502"
  );
}

async function demonstrateUpdateAnomaly(client: Client): Promise<void> {
  await client.query("BEGIN");
  try {
    await setTenant(client, DEMO_ORG_ID);
    const before = await client.query<{ customer_city: string }>(
      "SELECT customer_city FROM staging.flat_sales WHERE org_id = $1 AND customer_email = $2 ORDER BY order_id, line_number",
      [DEMO_ORG_ID, UPDATE_EMAIL],
    );
    if (before.rowCount < 2 || new Set(before.rows.map((row) => row.customer_city)).size !== 1) {
      throw new Error("Update-anomaly precondition failed: customer data is not consistently repeated.");
    }

    await client.query(
      "UPDATE staging.flat_sales SET customer_city = $1 WHERE org_id = $2 AND order_id = $3 AND line_number = 1 AND customer_email = $4",
      ["Lahore", DEMO_ORG_ID, UPDATE_ORDER_ID, UPDATE_EMAIL],
    );
    const after = await client.query<{ order_id: string; customer_city: string }>(
      "SELECT order_id, customer_city FROM staging.flat_sales WHERE org_id = $1 AND customer_email = $2 ORDER BY order_id, line_number",
      [DEMO_ORG_ID, UPDATE_EMAIL],
    );
    if (new Set(after.rows.map((row) => row.customer_city)).size < 2) {
      throw new Error("Update anomaly was not demonstrated: repeated customer information stayed consistent.");
    }
    console.log("Update anomaly: one customer now has inconsistent city values across repeated rows.");
  } finally {
    await client.query("ROLLBACK");
  }
}

async function demonstrateInsertAnomaly(client: Client): Promise<void> {
  await client.query("BEGIN");
  await setTenant(client, DEMO_ORG_ID);
  await client.query("SAVEPOINT failed_insert");
  try {
    await client.query(
      `INSERT INTO staging.flat_sales (
        org_id, order_id, order_date, line_number, customer_name, customer_email,
        customer_city, product_name, category_name, unit_price, quantity,
        products_in_order
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [DEMO_ORG_ID, null, "2026-12-24", 1, "New Customer", "new@example.test", "Singapore", null, null, null, null, ""],
    );
    throw new Error("Insert anomaly was not demonstrated: the invalid insert unexpectedly succeeded.");
  } catch (error) {
    if (!isNotNullViolation(error)) throw error;
    await client.query("ROLLBACK TO SAVEPOINT failed_insert");
    console.log("Insert anomaly: the flat table cannot store a customer or product without an order line.");
  } finally {
    await client.query("ROLLBACK");
  }
}

async function demonstrateDeleteAnomaly(client: Client): Promise<void> {
  await client.query("BEGIN");
  try {
    await setTenant(client, DEMO_ORG_ID);
    const before = await client.query(
      "SELECT COUNT(*)::integer AS count FROM staging.flat_sales WHERE org_id = $1 AND product_name = $2",
      [DEMO_ORG_ID, DELETE_PRODUCT],
    );
    if (before.rows[0]?.count !== 1) {
      throw new Error("Delete-anomaly precondition failed: the fixture product does not occur exactly once.");
    }

    await client.query("DELETE FROM staging.flat_sales WHERE org_id = $1 AND product_name = $2", [DEMO_ORG_ID, DELETE_PRODUCT]);
    const after = await client.query(
      "SELECT COUNT(*)::integer AS count FROM staging.flat_sales WHERE org_id = $1 AND product_name = $2",
      [DEMO_ORG_ID, DELETE_PRODUCT],
    );
    if (after.rows[0]?.count !== 0) {
      throw new Error("Delete anomaly was not demonstrated: product information still remains.");
    }
    console.log("Delete anomaly: deleting the only order line also removes the product's stored facts.");
  } finally {
    await client.query("ROLLBACK");
  }
}

async function main(): Promise<void> {
  requireDevelopmentTarget();
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is missing from the local environment.");

  const client = new Client({ connectionString });
  client.on("error", (error: Error) => {
    console.error("Anomaly demonstration database client error:", error.message);
  });

  try {
    await client.connect();
    await client.query("BEGIN");
    await setTenant(client, DEMO_ORG_ID);
    const count = await client.query<{ count: number }>(
      "SELECT COUNT(*)::integer AS count FROM staging.flat_sales WHERE org_id = $1",
      [DEMO_ORG_ID],
    );
    if (count.rows[0]?.count !== 24) {
      throw new Error(`Expected exactly 24 staging rows; found ${count.rows[0]?.count ?? "unknown"}.`);
    }

    await client.query("ROLLBACK");
    await demonstrateUpdateAnomaly(client);
    await demonstrateInsertAnomaly(client);
    await demonstrateDeleteAnomaly(client);
    console.log("All anomaly demonstrations completed and rolled back.");
  } finally {
    await client.end().catch((error: Error) => {
      console.error("Anomaly demonstration cleanup error:", error.message);
    });
  }
}

await main();
