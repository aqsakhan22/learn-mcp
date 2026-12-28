import type { Client } from "pg";
import { z } from "zod";

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isIsoDate(value: string): boolean {
  if (!ISO_DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const isoDateSchema = z.string().refine(isIsoDate, "Use a real date in YYYY-MM-DD format.");

const listOrdersFiltersSchema = z.object({
  from: isoDateSchema.nullable(),
  to: isoDateSchema.nullable(),
  customerId: z.string().min(1).max(200).nullable(),
  productId: z.string().min(1).max(200).nullable(),
}).strict();

export const listOrdersInputSchema = z.object({
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
  customerId: z.string().min(1).max(200).optional(),
  productId: z.string().min(1).max(200).optional(),
  pageSize: z.number().int().min(1).max(50).default(20),
  cursor: z.string().max(4096).optional(),
}).strict();

export type ListOrdersInput = z.infer<typeof listOrdersInputSchema>;
type ListOrdersFilters = z.infer<typeof listOrdersFiltersSchema>;

const cursorPayloadSchema = z.object({
  version: z.literal(1),
  filters: listOrdersFiltersSchema,
  orderDate: isoDateSchema,
  orderId: z.string().min(1).max(200),
}).strict();

type CursorPayload = z.infer<typeof cursorPayloadSchema>;

export const listOrderSchema = z.object({
  orderId: z.string(),
  orderDate: isoDateSchema,
  customerId: z.string(),
  customerName: z.string(),
  itemCount: z.number().int().nonnegative(),
  total: z.string(),
});

export const listOrdersOutputSchema = z.object({
  orders: z.array(listOrderSchema),
  pageSize: z.number().int().positive(),
  returned: z.number().int().nonnegative(),
  hasMore: z.boolean(),
  truncated: z.boolean(),
  nextCursor: z.string().nullable(),
});

export type ListOrdersOutput = z.infer<typeof listOrdersOutputSchema>;

export const summaryGroupSchema = z.enum(["month", "product", "customer"]);
export const getSalesSummaryInputSchema = z.object({
  groupBy: summaryGroupSchema,
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
  limit: z.number().int().min(1).max(50).default(20),
}).strict();

export type GetSalesSummaryInput = z.infer<typeof getSalesSummaryInputSchema>;

const summaryRowSchema = z.object({
  key: z.string(),
  label: z.string(),
  orders: z.number().int().nonnegative(),
  units: z.number().int().nonnegative(),
  total: z.string(),
});

export const getSalesSummaryOutputSchema = z.object({
  groupBy: summaryGroupSchema,
  rows: z.array(summaryRowSchema),
  limit: z.number().int().positive(),
  returned: z.number().int().nonnegative(),
  truncated: z.boolean(),
});

export type GetSalesSummaryOutput = z.infer<typeof getSalesSummaryOutputSchema>;

type NormalizedListFilters = ListOrdersFilters;

function normalizeListFilters(input: ListOrdersInput): NormalizedListFilters {
  if (input.from && input.to && input.from > input.to) {
    throw new Error("The from date must be on or before the to date.");
  }
  return {
    from: input.from ?? null,
    to: input.to ?? null,
    customerId: input.customerId ?? null,
    productId: input.productId ?? null,
  };
}

function normalizeSummaryDates(input: GetSalesSummaryInput): { from: string | null; to: string | null } {
  if (input.from && input.to && input.from > input.to) {
    throw new Error("The from date must be on or before the to date.");
  }
  return { from: input.from ?? null, to: input.to ?? null };
}

function encodeCursor(payload: CursorPayload): string {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function decodeCursor(value: string, filters: NormalizedListFilters): CursorPayload {
  try {
    const padded = value.replaceAll("-", "+").replaceAll("_", "/")
      .padEnd(Math.ceil(value.length / 4) * 4, "=");
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    const payload = cursorPayloadSchema.parse(JSON.parse(new TextDecoder().decode(bytes)));
    if (JSON.stringify(payload.filters) !== JSON.stringify(filters)) {
      throw new Error("The cursor does not match the supplied filters.");
    }
    return payload;
  } catch (error) {
    if (error instanceof Error && error.message === "The cursor does not match the supplied filters.") {
      throw error;
    }
    throw new Error("The cursor is invalid or expired.");
  }
}

type OrderRow = {
  order_id: string;
  order_date: string;
  customer_id: string;
  customer_name: string;
  item_count: number;
  total: string;
};

const LIST_ORDERS_QUERY = `
  SELECT o.order_id,
         o.order_date::text AS order_date,
         c.customer_id,
         c.customer_name,
         COUNT(oi.line_number)::int AS item_count,
         COALESCE(SUM(oi.unit_price * oi.quantity), 0.00::numeric) AS total
  FROM public.orders AS o
  INNER JOIN public.customers AS c
    ON c.org_id = o.org_id AND c.customer_id = o.customer_id
  LEFT JOIN public.order_items AS oi
    ON oi.org_id = o.org_id AND oi.order_id = o.order_id
  WHERE o.org_id = $1
    AND ($2::date IS NULL OR o.order_date >= $2::date)
    AND ($3::date IS NULL OR o.order_date <= $3::date)
    AND ($4::text IS NULL OR o.customer_id = $4::text)
    AND ($5::text IS NULL OR EXISTS (
      SELECT 1
      FROM public.order_items AS filter_item
      INNER JOIN public.products AS filter_product
        ON filter_product.org_id = filter_item.org_id
       AND filter_product.product_id = filter_item.product_id
      WHERE filter_item.org_id = o.org_id
        AND filter_item.order_id = o.order_id
        AND filter_product.product_id = $5::text
    ))
    AND ($6::date IS NULL OR (o.order_date, o.order_id) < ($6::date, $7::text))
  GROUP BY o.org_id, o.order_id, o.order_date, c.org_id, c.customer_id, c.customer_name
  ORDER BY o.order_date DESC, o.order_id DESC
  LIMIT $8::int
`;

export async function runListOrders(
  client: Client,
  companyId: string,
  input: ListOrdersInput,
): Promise<ListOrdersOutput> {
  if (companyId.length === 0) throw new Error("A trusted company context is required.");
  const filters = normalizeListFilters(input);
  const cursor = input.cursor ? decodeCursor(input.cursor, filters) : undefined;
  const result = await client.query<OrderRow>(LIST_ORDERS_QUERY, [
    companyId,
    filters.from,
    filters.to,
    filters.customerId,
    filters.productId,
    cursor?.orderDate ?? null,
    cursor?.orderId ?? null,
    input.pageSize + 1,
  ]);

  const hasMore = result.rows.length > input.pageSize;
  const rows = result.rows.slice(0, input.pageSize).map((row) => ({
    orderId: row.order_id,
    orderDate: row.order_date,
    customerId: row.customer_id,
    customerName: row.customer_name,
    itemCount: row.item_count,
    total: String(row.total),
  }));
  const last = rows.at(-1);
  return {
    orders: rows,
    pageSize: input.pageSize,
    returned: rows.length,
    hasMore,
    truncated: hasMore,
    nextCursor: hasMore && last
      ? encodeCursor({
          version: 1,
          filters,
          orderDate: last.orderDate,
          orderId: last.orderId,
        })
      : null,
  };
}

type SummaryRow = {
  key: string;
  label: string;
  orders: number;
  units: number;
  total: string;
};

const SUMMARY_QUERIES: Record<z.infer<typeof summaryGroupSchema>, string> = {
  month: `
    SELECT to_char(date_trunc('month', o.order_date), 'YYYY-MM') AS key,
           to_char(date_trunc('month', o.order_date), 'YYYY-MM') AS label,
           COUNT(DISTINCT o.order_id)::int AS orders,
           COALESCE(SUM(oi.quantity), 0)::int AS units,
           COALESCE(SUM(oi.unit_price * oi.quantity), 0.00::numeric) AS total
    FROM public.orders AS o
    LEFT JOIN public.order_items AS oi
      ON oi.org_id = o.org_id AND oi.order_id = o.order_id
    WHERE o.org_id = $1
      AND ($2::date IS NULL OR o.order_date >= $2::date)
      AND ($3::date IS NULL OR o.order_date <= $3::date)
    GROUP BY date_trunc('month', o.order_date)
    ORDER BY date_trunc('month', o.order_date) ASC
    LIMIT $4::int
  `,
  product: `
    SELECT p.product_id AS key,
           p.product_name AS label,
           COUNT(DISTINCT o.order_id)::int AS orders,
           COALESCE(SUM(oi.quantity), 0)::int AS units,
           COALESCE(SUM(oi.unit_price * oi.quantity), 0.00::numeric) AS total
    FROM public.order_items AS oi
    INNER JOIN public.orders AS o
      ON o.org_id = oi.org_id AND o.order_id = oi.order_id
    INNER JOIN public.products AS p
      ON p.org_id = oi.org_id AND p.product_id = oi.product_id
    WHERE oi.org_id = $1
      AND ($2::date IS NULL OR o.order_date >= $2::date)
      AND ($3::date IS NULL OR o.order_date <= $3::date)
    GROUP BY p.org_id, p.product_id, p.product_name
    ORDER BY SUM(oi.unit_price * oi.quantity) DESC, p.product_name ASC, p.product_id ASC
    LIMIT $4::int
  `,
  customer: `
    SELECT c.customer_id AS key,
           c.customer_name AS label,
           COUNT(DISTINCT o.order_id)::int AS orders,
           COALESCE(SUM(oi.quantity), 0)::int AS units,
           COALESCE(SUM(oi.unit_price * oi.quantity), 0.00::numeric) AS total
    FROM public.customers AS c
    INNER JOIN public.orders AS o
      ON o.org_id = c.org_id AND o.customer_id = c.customer_id
    LEFT JOIN public.order_items AS oi
      ON oi.org_id = o.org_id AND oi.order_id = o.order_id
    WHERE c.org_id = $1
      AND ($2::date IS NULL OR o.order_date >= $2::date)
      AND ($3::date IS NULL OR o.order_date <= $3::date)
    GROUP BY c.org_id, c.customer_id, c.customer_name
    ORDER BY SUM(oi.unit_price * oi.quantity) DESC NULLS LAST,
             c.customer_name ASC, c.customer_id ASC
    LIMIT $4::int
  `,
};

export async function runSalesSummary(
  client: Client,
  companyId: string,
  input: GetSalesSummaryInput,
): Promise<GetSalesSummaryOutput> {
  if (companyId.length === 0) throw new Error("A trusted company context is required.");
  const dates = normalizeSummaryDates(input);
  const result = await client.query<SummaryRow>(SUMMARY_QUERIES[input.groupBy], [
    companyId,
    dates.from,
    dates.to,
    input.limit + 1,
  ]);
  const truncated = result.rows.length > input.limit;
  const rows = result.rows.slice(0, input.limit).map((row) => ({
    key: row.key,
    label: row.label,
    orders: row.orders,
    units: row.units,
    total: String(row.total),
  }));
  return {
    groupBy: input.groupBy,
    rows,
    limit: input.limit,
    returned: rows.length,
    truncated,
  };
}

export const createOrderInputSchema = z.object({
  customerId: z.string().min(1).max(200),
  orderDate: isoDateSchema.optional(),
  items: z.array(z.object({
    productId: z.string().min(1).max(200),
    quantity: z.number().int().positive().max(100_000),
  }).strict()).min(1).max(50),
}).strict();

export type CreateOrderInput = z.infer<typeof createOrderInputSchema>;

export const createOrderItemSchema = z.object({
  productId: z.string(),
  quantity: z.number().int().positive(),
  unitPrice: z.string(),
});

export const createOrderOutputSchema = z.object({
  orderId: z.string(),
  orderDate: isoDateSchema,
  customerId: z.string(),
  items: z.array(createOrderItemSchema),
  itemCount: z.number().int().positive(),
  total: z.string(),
});

export type CreateOrderOutput = z.infer<typeof createOrderOutputSchema>;

export class RecoverableOrderError extends Error {}

type ProductPriceRow = {
  product_id: string;
  current_unit_price: string | null;
};

type OrderTotalRow = { total: string };

function normalizedCreateOrderInput(input: CreateOrderInput): Required<CreateOrderInput> {
  const productIds = input.items.map((item) => item.productId);
  if (new Set(productIds).size !== productIds.length) {
    throw new RecoverableOrderError("Each product may appear only once in an order.");
  }
  return {
    customerId: input.customerId,
    orderDate: input.orderDate ?? new Date().toISOString().slice(0, 10),
    items: input.items,
  };
}

export async function runCreateOrder(
  client: Client,
  companyId: string,
  rawInput: CreateOrderInput,
): Promise<CreateOrderOutput> {
  if (companyId.length === 0) throw new RecoverableOrderError("A trusted company context is required.");
  const input = normalizedCreateOrderInput(createOrderInputSchema.parse(rawInput));
  let commitAttempted = false;

  await client.query("BEGIN");
  try {
    const customer = await client.query(
      `SELECT customer_id
       FROM public.customers
       WHERE org_id = $1 AND customer_id = $2`,
      [companyId, input.customerId],
    );
    if (customer.rowCount !== 1) {
      throw new RecoverableOrderError("The customer was not found in the authenticated company.");
    }

    const productIds = input.items.map((item) => item.productId);
    const products = await client.query<ProductPriceRow>(
      `SELECT product_id, current_unit_price::text AS current_unit_price
       FROM public.products
       WHERE org_id = $1 AND product_id = ANY($2::text[])`,
      [companyId, productIds],
    );
    const productById = new Map(products.rows.map((product) => [product.product_id, product]));
    if (products.rowCount !== productIds.length) {
      throw new RecoverableOrderError("One or more products were not found in the authenticated company.");
    }
    if (products.rows.some((product) => product.current_unit_price === null)) {
      throw new RecoverableOrderError("One or more products have no configured current price; no order was created.");
    }

    const orderId = `SO-${crypto.randomUUID()}`;
    await client.query(
      `INSERT INTO public.orders (org_id, order_id, order_date, customer_id)
       VALUES ($1, $2, $3::date, $4)`,
      [companyId, orderId, input.orderDate, input.customerId],
    );

    for (const [index, item] of input.items.entries()) {
      const price = productById.get(item.productId)?.current_unit_price;
      if (price === null || price === undefined) {
        throw new RecoverableOrderError("One or more products have no configured current price; no order was created.");
      }
      await client.query(
        `INSERT INTO public.order_items
           (org_id, order_id, line_number, product_id, unit_price, quantity)
         VALUES ($1, $2, $3, $4, $5::numeric, $6)`,
        [companyId, orderId, index + 1, item.productId, price, item.quantity],
      );
    }

    const total = await client.query<OrderTotalRow>(
      `SELECT COALESCE(SUM(unit_price * quantity), 0.00::numeric)::text AS total
       FROM public.order_items
       WHERE org_id = $1 AND order_id = $2`,
      [companyId, orderId],
    );
    if (total.rowCount !== 1) throw new Error("The order total could not be calculated.");

    commitAttempted = true;
    await client.query("COMMIT");
    return {
      orderId,
      orderDate: input.orderDate,
      customerId: input.customerId,
      items: input.items.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
        unitPrice: productById.get(item.productId)?.current_unit_price as string,
      })),
      itemCount: input.items.length,
      total: total.rows[0].total,
    };
  } catch (error) {
    if (!commitAttempted) {
      await client.query("ROLLBACK").catch(() => undefined);
    }
    if (error instanceof RecoverableOrderError) throw error;
    if (commitAttempted) {
      throw new Error("The order commit outcome is uncertain; do not retry automatically.");
    }
    throw error;
  }
}
