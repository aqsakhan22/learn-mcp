import { deepStrictEqual as equal } from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Client } from "pg";

import { withDatabase } from "../src/db.js";
import {
  runCreateOrder,
  runListOrders,
  runSalesSummary,
} from "../src/order-queries.js";
import { runDesignComparisonInTransaction } from "../src/design-comparison.js";
import { loadTargetEnvironment } from "./load-target-environment.js";
import { setTenant } from "./tenant-context.js";

const DEV_TARGET = "step-06-dev";

async function seed(client: Client, first: string, second: string): Promise<void> {
  await client.query(
    `INSERT INTO public.categories (org_id, category_id, category_name)
     VALUES ($1, 'prompt4-category', 'Prompt 4 category'),
            ($2, 'prompt4-category', 'Prompt 4 category')`,
    [first, second],
  );
  await client.query(
    `INSERT INTO public.customers
       (org_id, customer_id, customer_name, customer_email, customer_city)
     VALUES ($1, 'prompt4-customer', 'Prompt 4 A', 'prompt4-a@example.test', 'Test City'),
            ($2, 'prompt4-other-customer', 'Prompt 4 B', 'prompt4-b@example.test', 'Test City')`,
    [first, second],
  );
  await client.query(
    `INSERT INTO public.products (org_id, product_id, product_name, category_id)
     VALUES ($1, 'prompt4-product', 'Prompt 4 Product A', 'prompt4-category'),
            ($1, 'prompt4-no-price', 'Prompt 4 No Price', 'prompt4-category'),
            ($1, 'prompt4-fail-product', 'Prompt 4 Failure Product', 'prompt4-category'),
            ($2, 'prompt4-product', 'Prompt 4 Product B', 'prompt4-category'),
            ($2, 'prompt4-other-product', 'Prompt 4 Other Product', 'prompt4-category')`,
    [first, second],
  );
  await client.query(
    `UPDATE public.products
     SET current_unit_price = CASE
       WHEN org_id = $1 AND product_id = 'prompt4-product' THEN 12.34
       WHEN org_id = $1 AND product_id = 'prompt4-fail-product' THEN 4.44
       WHEN org_id = $2 AND product_id = 'prompt4-product' THEN 999.99
       WHEN org_id = $2 AND product_id = 'prompt4-other-product' THEN 88.88
       ELSE current_unit_price
     END
     WHERE org_id IN ($1, $2)`,
    [first, second],
  );
  await client.query(
    `INSERT INTO public.orders (org_id, order_id, order_date, customer_id)
     VALUES ($1, 'prompt4-a-1', DATE '2026-01-01', 'prompt4-customer'),
            ($1, 'prompt4-a-2', DATE '2026-01-01', 'prompt4-customer'),
            ($1, 'prompt4-a-3', DATE '2026-01-02', 'prompt4-customer'),
            ($2, 'prompt4-a-1', DATE '2026-01-03', 'prompt4-other-customer')`,
    [first, second],
  );
  await client.query(
    `INSERT INTO public.order_items
       (org_id, order_id, line_number, product_id, unit_price, quantity)
     VALUES ($1, 'prompt4-a-1', 1, 'prompt4-product', 12.34, 2),
            ($1, 'prompt4-a-2', 1, 'prompt4-product', 5.00, 1),
            ($1, 'prompt4-a-3', 1, 'prompt4-product', 9.99, 3),
            ($2, 'prompt4-a-1', 1, 'prompt4-product', 999.99, 1)`,
    [first, second],
  );
}

async function main(): Promise<void> {
  await loadTargetEnvironment(process.argv);
  if (process.env.DATABASE_TARGET !== DEV_TARGET) {
    throw new Error("Refusing order-tool tests unless DATABASE_TARGET=step-06-dev.");
  }
  const first = `prompt4-a-${randomUUID()}`;
  const second = `prompt4-b-${randomUUID()}`;

  await withDatabase({ HYPERDRIVE: { connectionString: process.env.DATABASE_URL } }, async (client) => {
    await client.query("BEGIN");
    try {
      await seed(client, first, second);

      const firstPage = await runListOrders(client, first, { pageSize: 2 });
      equal(firstPage.orders.map((row) => row.orderId), ["prompt4-a-3", "prompt4-a-2"]);
      equal(firstPage.hasMore, true);
      equal(firstPage.truncated, true);
      if (!firstPage.nextCursor) throw new Error("Expected a cursor for the second page.");

      const secondPage = await runListOrders(client, first, {
        pageSize: 2,
        cursor: firstPage.nextCursor,
      });
      equal(secondPage.orders.map((row) => row.orderId), ["prompt4-a-1"]);
      equal(secondPage.hasMore, false);
      equal(secondPage.nextCursor, null);

      await expectFailure(
        () => runListOrders(client, first, { pageSize: 2, customerId: "other-customer", cursor: firstPage.nextCursor ?? undefined }),
        "cursor does not match",
      );
      equal(
        (await runListOrders(client, first, { from: "2026-01-02", to: "2026-01-02", pageSize: 50 })).orders.map((row) => row.orderId),
        ["prompt4-a-3"],
      );
      equal(
        (await runListOrders(client, first, { productId: "prompt4-product", pageSize: 50 })).orders.length,
        3,
      );
      equal(
        (await runListOrders(client, first, { customerId: "prompt4-customer", pageSize: 50 })).orders.length,
        3,
      );
      await expectFailure(
        () => runListOrders(client, first, { from: "2026-02-01", to: "2026-01-01", pageSize: 50 }),
        "from date",
      );

      const monthly = await runSalesSummary(client, first, { groupBy: "month", limit: 50 });
      equal(monthly.rows, [
        { key: "2026-01", label: "2026-01", orders: 3, units: 6, total: "59.65" },
      ]);
      const products = await runSalesSummary(client, first, { groupBy: "product", limit: 50 });
      equal(products.rows[0], {
        key: "prompt4-product", label: "Prompt 4 Product A", orders: 3, units: 6, total: "59.65",
      });
      const customers = await runSalesSummary(client, first, { groupBy: "customer", limit: 50 });
      equal(customers.rows[0]?.total, "59.65");
      equal(JSON.stringify(monthly).includes("999.99"), false);
      equal(JSON.stringify(products).includes("Prompt 4 Product B"), false);

      const bounded = await runSalesSummary(client, "demo-stockroom", { groupBy: "month", limit: 1 });
      equal(bounded.returned, 1);
      equal(bounded.truncated, true);

      await client.query("ROLLBACK");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    }
  });
  await runCreateOrderRegressionTests();
  console.log("Prompt 4 and Prompt 5 development-branch database tests passed.");
}

async function runCreateOrderRegressionTests(): Promise<void> {
  const first = `prompt5-a-${randomUUID()}`;
  const second = `prompt5-b-${randomUUID()}`;
  await withDatabase({ HYPERDRIVE: { connectionString: process.env.DATABASE_URL } }, async (client) => {
    await client.query("BEGIN");
    await seed(client, first, second);
    await client.query("COMMIT");
    try {
      const created = await runCreateOrderTransaction(client, first, {
        customerId: "prompt4-customer",
        orderDate: "2026-03-04",
        items: [{ productId: "prompt4-product", quantity: 3 }],
      });
      equal(created.itemCount, 1);
      equal(created.total, "37.02");
      equal(created.items[0]?.unitPrice, "12.34");

      const snapshot = await client.query<{ unit_price: string }>(
        `SELECT unit_price::text FROM public.order_items
         WHERE org_id = $1 AND order_id = $2`,
        [first, created.orderId],
      );
      equal(snapshot.rows, [{ unit_price: "12.34" }]);

      await expectFailure(
        () => runCreateOrderTransaction(client, first, {
          customerId: "missing-customer",
          items: [{ productId: "prompt4-product", quantity: 1 }],
        }),
        "customer",
      );
      await expectFailure(
        () => runCreateOrderTransaction(client, first, {
          customerId: "prompt4-customer",
          items: [{ productId: "prompt4-other-product", quantity: 1 }],
        }),
        "products were not found",
      );
      await expectFailure(
        () => runCreateOrderTransaction(client, second, {
          customerId: "prompt4-customer",
          items: [{ productId: "prompt4-product", quantity: 1 }],
        }),
        "customer",
      );
      await expectFailure(
        () => runCreateOrderTransaction(client, first, {
          customerId: "prompt4-customer",
          items: [{ productId: "prompt4-no-price", quantity: 1 }],
        }),
        "no configured current price",
      );
      await expectFailure(
        () => runCreateOrderTransaction(client, first, {
          customerId: "prompt4-customer",
          items: [{ productId: "prompt4-product", quantity: 0 }],
        }),
        "Too small",
      );
      await expectFailure(
        () => runCreateOrderTransaction(client, first, {
          customerId: "prompt4-customer",
          organizationId: first,
          items: [{ productId: "prompt4-product", quantity: 1, unitPrice: 1 },
          ],
        } as never),
        "Unrecognized key",
      );

      const beforeOrders = await client.query<{ count: string }>(
        "SELECT COUNT(*)::text AS count FROM public.orders WHERE org_id = $1",
        [first],
      );
      await client.query(`
        CREATE FUNCTION pg_temp.prompt5_fail_insert() RETURNS trigger
        LANGUAGE plpgsql AS $$
        BEGIN
          IF NEW.product_id = 'prompt4-fail-product' THEN
            RAISE EXCEPTION 'prompt5 forced item failure';
          END IF;
          RETURN NEW;
        END;
        $$;
      `);
      await client.query(
        `CREATE TRIGGER prompt5_fail_insert
         BEFORE INSERT ON public.order_items
         FOR EACH ROW EXECUTE FUNCTION pg_temp.prompt5_fail_insert()`,
      );
      await expectFailure(
        () => runCreateOrderTransaction(client, first, {
          customerId: "prompt4-customer",
          items: [
            { productId: "prompt4-product", quantity: 1 },
            { productId: "prompt4-fail-product", quantity: 1 },
          ],
        }),
        "forced item failure",
      );
      const afterOrders = await client.query<{ count: string }>(
        "SELECT COUNT(*)::text AS count FROM public.orders WHERE org_id = $1",
        [first],
      );
      equal(afterOrders.rows, beforeOrders.rows);

      const comparison = await runDesignComparisonInTransaction(client, first);
      if (!comparison.designNotes.some((note) => note.code === "flat_sales_historical_snapshot")) {
        throw new Error("compare_designs did not explain the preserved flat historical snapshot.");
      }
    } finally {
      await client.query("BEGIN");
      await client.query("DELETE FROM public.order_items WHERE org_id IN ($1, $2)", [first, second]);
      await client.query("DELETE FROM public.orders WHERE org_id IN ($1, $2)", [first, second]);
      await client.query("DELETE FROM public.products WHERE org_id IN ($1, $2)", [first, second]);
      await client.query("DELETE FROM public.customers WHERE org_id IN ($1, $2)", [first, second]);
      await client.query("DELETE FROM public.categories WHERE org_id IN ($1, $2)", [first, second]);
      await client.query("COMMIT");
    }
  });
}

async function runCreateOrderTransaction(
  client: Client,
  companyId: string,
  input: Parameters<typeof runCreateOrder>[2],
): Promise<Awaited<ReturnType<typeof runCreateOrder>>> {
  await client.query("BEGIN");
  await setTenant(client, companyId);
  try {
    const result = await runCreateOrder(client, companyId, input);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  }
}

async function expectFailure(operation: () => Promise<unknown>, expectedText: string): Promise<void> {
  try {
    await operation();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!message.toLowerCase().includes(expectedText.toLowerCase())) {
      throw new Error(`Expected '${expectedText}' in error, got '${message}'.`);
    }
    return;
  }
  throw new Error("Expected operation to fail.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Prompt 4 database test failed.");
  process.exitCode = 1;
});
