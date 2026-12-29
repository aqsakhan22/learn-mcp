import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Client } from "pg";
import { config, parse } from "dotenv";
import { forTenant } from "../src/db.js";
import { runBusinessQuestion } from "../src/business-queries.js";
import { runDesignComparisonInTransaction } from "../src/design-comparison.js";
import { runCreateOrder, runListOrders, runSalesSummary } from "../src/order-queries.js";
import { setTenant } from "./tenant-context.js";

const TARGET = "step-07-dev";
const CONNECTOR_FILE = "/private/tmp/step07-dev-connector.env";
const ENTERPRISE_CONNECTOR_FILE = "/private/tmp/step07-enterprise-connector.env";
const ENTERPRISE_OWNER_FILE = "/private/tmp/step07-enterprise-owner.url";

async function connectorUrl(): Promise<string> {
  const value = parse(await readFile(CONNECTOR_FILE, "utf8")).DATABASE_URL;
  if (!value) throw new Error("Development connector credential is unavailable.");
  return value;
}

async function dotenvUrl(file: string): Promise<string> {
  const value = parse(await readFile(file, "utf8")).DATABASE_URL;
  if (!value) throw new Error(`Credential file ${file} has no DATABASE_URL.`);
  return value;
}

async function rawUrl(file: string): Promise<string> {
  const value = (await readFile(file, "utf8")).trim();
  if (!value) throw new Error(`Credential file ${file} is empty.`);
  return value;
}

async function seedTenant(client: Client, org: string, suffix: string): Promise<void> {
  await setTenant(client, org);
  await client.query("INSERT INTO public.categories (org_id, category_id, category_name) VALUES ($1, 'matrix-category', $2)", [org, `Matrix ${suffix} category`]);
  await client.query("INSERT INTO public.customers (org_id, customer_id, customer_name, customer_email, customer_city) VALUES ($1, 'matrix-customer', $2, $3, 'Singapore')", [org, `Matrix ${suffix} customer`, `${suffix.toLowerCase()}@example.test`]);
  await client.query("INSERT INTO public.products (org_id, product_id, product_name, category_id, current_unit_price) VALUES ($1, 'matrix-product', $2, 'matrix-category', 10.00)", [org, `Matrix ${suffix} product`]);
  await client.query("INSERT INTO public.orders (org_id, order_id, order_date, customer_id) VALUES ($1, 'matrix-order', DATE '2026-01-01', 'matrix-customer')", [org]);
  await client.query("INSERT INTO public.order_items (org_id, order_id, line_number, product_id, unit_price, quantity) VALUES ($1, 'matrix-order', 1, 'matrix-product', 10.00, 2)", [org]);
}

async function expectRlsDenied(client: Client, savepoint: string, sql: string, values: unknown[]): Promise<void> {
  await client.query(`SAVEPOINT ${savepoint}`);
  let code: unknown;
  try { await client.query(sql, values); } catch (error) { code = (error as { code?: unknown }).code; }
  await client.query(`ROLLBACK TO SAVEPOINT ${savepoint}`);
  await client.query(`RELEASE SAVEPOINT ${savepoint}`);
  assert.equal(code, "42501", `expected RLS denial, received ${String(code)}`);
}

async function verifySharedAndDedicatedRouting(): Promise<void> {
  const dedicatedOrg = `dedicated-isolation-${randomUUID()}`;
  const sharedOwner = new Client({ connectionString: await dotenvUrl(".dev.vars") });
  const enterpriseOwner = new Client({ connectionString: await rawUrl(ENTERPRISE_OWNER_FILE) });
  const environment = {
    HYPERDRIVE: { connectionString: await connectorUrl() },
    HYPERDRIVE_ENTERPRISE: { connectionString: await dotenvUrl(ENTERPRISE_CONNECTOR_FILE) },
  };
  try {
    await sharedOwner.connect();
    await enterpriseOwner.connect();
    await sharedOwner.query(
      `INSERT INTO public.tenants (org_id, tier, database_binding_name)
       VALUES ($1, 'dedicated', 'HYPERDRIVE_ENTERPRISE')`,
      [dedicatedOrg],
    );
    await enterpriseOwner.query("BEGIN");
    await seedTenant(enterpriseOwner, dedicatedOrg, "Dedicated");
    await enterpriseOwner.query("COMMIT");

    const sharedRoute = await forTenant(environment, { orgId: "demo-stockroom" }, async (client) =>
      client.query<{ branch: string; current_user: string }>(
        "SELECT current_setting('neon.branch_id', true) AS branch, current_user",
      ).then((result) => result.rows[0]),
    );
    const dedicatedRoute = await forTenant(environment, { orgId: dedicatedOrg }, async (client) =>
      client.query<{ branch: string; current_user: string; tenant: string }>(
        "SELECT current_setting('neon.branch_id', true) AS branch, current_user, current_setting('app.tenant_id', true) AS tenant",
      ).then((result) => result.rows[0]),
    );
    assert.equal(sharedRoute?.branch, "br-silent-darkness-bif5yf7n");
    assert.equal(sharedRoute?.current_user, "learn_mcp_step_07_connector");
    assert.equal(dedicatedRoute?.branch, "br-plain-hat-bsl1h63f");
    assert.equal(dedicatedRoute?.current_user, "learn_mcp_step_07_connector");
    assert.equal(dedicatedRoute?.tenant, dedicatedOrg);
    console.log("Shared and dedicated tenant routing passed with transaction-local tenant context.");
  } finally {
    await enterpriseOwner.query("ROLLBACK").catch(() => undefined);
    await sharedOwner.query("DELETE FROM public.tenants WHERE org_id = $1", [dedicatedOrg]).catch(() => undefined);
    await enterpriseOwner.query("DELETE FROM public.order_items WHERE org_id = $1", [dedicatedOrg]).catch(() => undefined);
    await enterpriseOwner.query("DELETE FROM public.orders WHERE org_id = $1", [dedicatedOrg]).catch(() => undefined);
    await enterpriseOwner.query("DELETE FROM public.products WHERE org_id = $1", [dedicatedOrg]).catch(() => undefined);
    await enterpriseOwner.query("DELETE FROM public.customers WHERE org_id = $1", [dedicatedOrg]).catch(() => undefined);
    await enterpriseOwner.query("DELETE FROM public.categories WHERE org_id = $1", [dedicatedOrg]).catch(() => undefined);
    await sharedOwner.end().catch(() => undefined);
    await enterpriseOwner.end().catch(() => undefined);
  }
}

async function main(): Promise<void> {
  config({ path: ".dev.vars" });
  const targetIndex = process.argv.indexOf("--target");
  if (targetIndex < 0 || process.argv[targetIndex + 1] !== TARGET || process.env.DATABASE_TARGET !== TARGET) throw new Error("Refusing tenant isolation tests unless --target step-07-dev and DATABASE_TARGET=step-07-dev.");
  const first = `matrix-a-${randomUUID()}`;
  const second = `matrix-b-${randomUUID()}`;
  await verifySharedAndDedicatedRouting();
  const client = new Client({ connectionString: await connectorUrl() });
  let failure: unknown;
  try {
    await client.connect();
    const identity = await client.query<{ current_user: string }>("SELECT current_user");
    assert.equal(identity.rows[0]?.current_user, "learn_mcp_step_07_connector");
    await client.query("BEGIN");
    await seedTenant(client, first, "A");
    await seedTenant(client, second, "B");
    await setTenant(client, first);
    for (const table of ["customers", "categories", "products", "orders", "order_items", "staging.flat_sales"] as const) {
      const tableName = table.includes(".") ? table : `public.${table}`;
      const expected = tableName === "staging.flat_sales" ? 0 : 1;
      assert.equal((await client.query(`SELECT COUNT(*)::int AS count FROM ${tableName}`)).rows[0]?.count, expected, `cross-tenant rows leaked from ${tableName}`);
    }
    await expectRlsDenied(client, "deny_insert", "INSERT INTO public.categories (org_id, category_id, category_name) VALUES ($1, 'matrix-cross-write', 'blocked')", [second]);
    const crossUpdate = await client.query("UPDATE public.customers SET customer_name = 'blocked' WHERE org_id = $1 AND customer_id = 'matrix-customer'", [second]);
    const crossDelete = await client.query("DELETE FROM public.orders WHERE org_id = $1 AND order_id = 'matrix-order'", [second]);
    assert.equal(crossUpdate.rowCount, 0, "cross-tenant UPDATE must affect no rows");
    assert.equal(crossDelete.rowCount, 0, "cross-tenant DELETE must affect no rows");
    assert.equal((await runListOrders(client, first, { pageSize: 10 })).orders.length, 1, "list_orders did not see tenant A");
    assert.equal((await runSalesSummary(client, first, { groupBy: "month", limit: 10 })).rows.length, 1, "get_sales_summary did not see tenant A");
    assert.equal((await runBusinessQuestion(client, "monthly_revenue", first)).length, 1, "answer_business_question did not see tenant A");
    assert.equal((await runDesignComparisonInTransaction(client, first)).status, "missing_flat_data", "compare_designs status mismatch");
    assert.equal((await runCreateOrder(client, first, { customerId: "matrix-customer", items: [{ productId: "matrix-product", quantity: 1 }] })).total, "10.00");
    await client.query("RESET app.tenant_id");
    assert.equal((await client.query("SELECT COUNT(*)::int AS count FROM public.orders")).rows[0]?.count, 0, "missing tenant context must fail closed");
    await setTenant(client, first);
    assert.equal((await client.query("SELECT COUNT(*)::int AS count FROM public.orders WHERE order_id = 'matrix-order'")).rows[0]?.count, 1, "RLS should mask the missing org_id predicate bug");
    await client.query("CREATE TEMP TABLE prompt6_policy_probe (org_id text PRIMARY KEY) ON COMMIT DROP");
    await client.query("ALTER TABLE prompt6_policy_probe ENABLE ROW LEVEL SECURITY");
    await client.query("ALTER TABLE prompt6_policy_probe FORCE ROW LEVEL SECURITY");
    await client.query("CREATE POLICY prompt6_bad_check ON prompt6_policy_probe FOR ALL TO PUBLIC USING (org_id = current_setting('app.tenant_id', true)) WITH CHECK (true)");
    await client.query("INSERT INTO prompt6_policy_probe VALUES ($1)", [second]);
    await setTenant(client, second);
    assert.equal((await client.query("SELECT COUNT(*)::int AS count FROM prompt6_policy_probe WHERE org_id = $1", [second])).rows[0]?.count, 1);
    console.log("Bug 1 caught: WITH CHECK true admitted a cross-tenant write; Bug 2 caught: no tenant context returned no rows; Bug 3 masked by RLS and caught by test:tenant-queries.");
  } catch (error) { failure = error instanceof Error ? new Error(`matrix stage failed: ${error.message.replace(/postgres(?:ql)?:\/\/\S+/gi, "[redacted]")}`) : new Error("matrix stage failed"); }
  try { await client.query("ROLLBACK"); } catch (error) { failure ??= error; }
  try { await client.end(); } catch (error) { failure ??= error; }
  if (failure) {
    console.error(failure instanceof Error ? failure.message : "matrix failure");
    throw new Error("Tenant isolation matrix failed.");
  }
  console.log("Tenant isolation matrix passed; all fixtures rolled back.");
}

main().catch(() => { console.error("Tenant isolation matrix failed."); process.exitCode = 1; });
