import type { Client } from "pg";
import { z } from "zod";

import { BUSINESS_QUESTION_QUERIES } from "./business-queries.js";

export const compareDesignsOutputSchema = z.object({
  status: z.enum(["empty", "missing_flat_data", "missing_normalized_data", "matching", "mismatching"]),
  statusExplanation: z.string(),
  flatRows: z.array(z.record(z.string(), z.union([z.string(), z.number(), z.null()]))),
  normalizedRows: z.array(z.record(z.string(), z.union([z.string(), z.number(), z.null()]))),
  monthlyDifferences: z.array(z.object({
    month: z.string(),
    flatPresent: z.boolean(),
    normalizedPresent: z.boolean(),
    flatRevenue: z.string(),
    normalizedRevenue: z.string(),
    revenueDifference: z.string(),
    revenueMatches: z.boolean(),
  })),
  revenue: z.object({ flat: z.string(), normalized: z.string(), difference: z.string() }),
  anomalies: z.array(z.object({ code: z.string(), description: z.string(), affectedCount: z.string() })),
  designNotes: z.array(z.object({ code: z.string(), text: z.string() })),
});

export type DesignComparison = z.infer<typeof compareDesignsOutputSchema>;

export const FLAT_MONTHLY_REVENUE_QUERY = `
  SELECT to_char(date_trunc('month', order_date), 'YYYY-MM') AS month,
         COALESCE(SUM(unit_price * quantity), 0.00::numeric) AS revenue
  FROM staging.flat_sales
  WHERE org_id = $1
  GROUP BY date_trunc('month', order_date)
  ORDER BY month ASC
`;

export const MONTHLY_REVENUE_DIFFERENCES_QUERY = `
  WITH flat_monthly AS (
    SELECT date_trunc('month', order_date) AS month_start,
           COALESCE(SUM(unit_price * quantity), 0.00::numeric) AS revenue
    FROM staging.flat_sales
    WHERE org_id = $1
    GROUP BY date_trunc('month', order_date)
  ), normalized_monthly AS (
    SELECT date_trunc('month', o.order_date) AS month_start,
           COALESCE(SUM(oi.unit_price * oi.quantity), 0.00::numeric) AS revenue
    FROM public.orders AS o
    JOIN public.order_items AS oi
      ON oi.org_id = o.org_id AND oi.order_id = o.order_id
    WHERE o.org_id = $1
    GROUP BY date_trunc('month', o.order_date)
  )
  SELECT to_char(COALESCE(f.month_start, n.month_start), 'YYYY-MM') AS month,
         f.month_start IS NOT NULL AS flat_present,
         n.month_start IS NOT NULL AS normalized_present,
         COALESCE(f.revenue, 0.00::numeric) AS flat_revenue,
         COALESCE(n.revenue, 0.00::numeric) AS normalized_revenue,
         COALESCE(f.revenue, 0.00::numeric)
           - COALESCE(n.revenue, 0.00::numeric) AS revenue_difference,
         COALESCE(f.revenue, 0.00::numeric)
           = COALESCE(n.revenue, 0.00::numeric) AS revenue_matches
  FROM flat_monthly AS f
  FULL OUTER JOIN normalized_monthly AS n ON n.month_start = f.month_start
  ORDER BY month ASC
`;

export const TOTAL_REVENUE_QUERY = `
  WITH totals AS (
    SELECT
      COALESCE((
        SELECT SUM(unit_price * quantity)
        FROM staging.flat_sales
        WHERE org_id = $1
      ), 0.00::numeric) AS flat_revenue,
      COALESCE((
        SELECT SUM(oi.unit_price * oi.quantity)
        FROM public.orders AS o
        JOIN public.order_items AS oi
          ON oi.org_id = o.org_id AND oi.order_id = o.order_id
        WHERE o.org_id = $1
      ), 0.00::numeric) AS normalized_revenue
  )
  SELECT flat_revenue, normalized_revenue,
         flat_revenue - normalized_revenue AS revenue_difference
  FROM totals
`;

export const AVAILABILITY_QUERY = `
  SELECT
    (SELECT COUNT(*) FROM staging.flat_sales WHERE org_id = $1) AS flat_row_count,
    (SELECT COUNT(*) FROM public.orders WHERE org_id = $1) AS normalized_order_count,
    (SELECT COUNT(*) FROM public.order_items WHERE org_id = $1) AS normalized_item_count
`;

export const ANOMALY_QUERY = `
  WITH flat AS (
    SELECT * FROM staging.flat_sales WHERE org_id = $1
  ), order_groups AS (
    SELECT order_id, COUNT(*) AS line_count,
           COUNT(DISTINCT order_date) AS distinct_order_dates,
           COUNT(DISTINCT customer_name) AS distinct_customer_names,
           COUNT(DISTINCT customer_email) AS distinct_customer_emails,
           COUNT(DISTINCT customer_city) AS distinct_customer_cities
    FROM flat GROUP BY order_id
  ), customer_groups AS (
    SELECT customer_email, COUNT(*) AS row_count,
           COUNT(DISTINCT customer_name) AS distinct_names,
           COUNT(DISTINCT customer_city) AS distinct_cities
    FROM flat GROUP BY customer_email
  ), product_groups AS (
    SELECT product_name, COUNT(*) AS row_count,
           COUNT(DISTINCT category_name) AS distinct_categories
    FROM flat GROUP BY product_name
  ), normalized_orders AS (
    SELECT o.order_id,
           EXISTS (
             SELECT 1 FROM public.order_items AS oi
             WHERE oi.org_id = o.org_id AND oi.order_id = o.order_id
           ) AS has_items
    FROM public.orders AS o WHERE o.org_id = $1
  )
  SELECT
    (SELECT COUNT(*) FROM flat WHERE strpos(products_in_order, ',') > 0) AS repeating_group_rows,
    (SELECT COUNT(DISTINCT order_id) FROM flat WHERE strpos(products_in_order, ',') > 0) AS repeating_group_orders,
    (SELECT COALESCE(SUM(line_count - 1), 0) FROM order_groups) AS duplicate_order_fact_rows,
    (SELECT COALESCE(SUM(row_count - 1), 0) FROM customer_groups) AS duplicate_customer_fact_rows,
    (SELECT COALESCE(SUM(row_count - 1), 0) FROM product_groups) AS duplicate_product_fact_rows,
    (SELECT COUNT(*) FROM order_groups
      WHERE distinct_order_dates > 1 OR distinct_customer_names > 1
         OR distinct_customer_emails > 1 OR distinct_customer_cities > 1)
      AS inconsistent_order_fact_groups,
    (SELECT COUNT(*) FROM customer_groups
      WHERE distinct_names > 1 OR distinct_cities > 1)
      AS inconsistent_customer_fact_groups,
    (SELECT COUNT(*) FROM product_groups WHERE distinct_categories > 1)
      AS inconsistent_product_category_groups,
    (SELECT COUNT(*) FROM normalized_orders WHERE NOT has_items)
      AS zero_item_orders_not_represented
`;

type CountRow = Record<string, string>;
type RevenueRow = { flat_revenue: string; normalized_revenue: string; revenue_difference: string };
type DifferenceRow = {
  month: string;
  flat_present: boolean;
  normalized_present: boolean;
  flat_revenue: string;
  normalized_revenue: string;
  revenue_difference: string;
  revenue_matches: boolean;
};

function statusFor(
  flatRowCount: string,
  normalizedOrderCount: string,
  normalizedItemCount: string,
  differences: DifferenceRow[],
): DesignComparison["status"] {
  const hasFlat = BigInt(flatRowCount) > 0n;
  const hasNormalized = BigInt(normalizedOrderCount) > 0n || BigInt(normalizedItemCount) > 0n;
  if (!hasFlat && !hasNormalized) return "empty";
  if (!hasFlat) return "missing_flat_data";
  if (!hasNormalized) return "missing_normalized_data";
  const matching = differences.every((row) =>
    row.flat_present && row.normalized_present && row.revenue_matches,
  );
  return matching ? "matching" : "mismatching";
}

function statusExplanation(status: DesignComparison["status"]): string {
  if (status === "matching") return "Monthly revenue matches; this does not prove every business record is identical.";
  if (status === "mismatching") return "Monthly revenue or month presence differs; inspect the returned rows and anomalies.";
  if (status === "empty") return "Neither representation contains sales data for this company.";
  if (status === "missing_flat_data") return "Normalized company data exists, but tenant-scoped flat sales data is absent.";
  return "Tenant-scoped flat sales data exists, but normalized company sales data is absent.";
}

export async function runDesignComparisonInTransaction(client: Client, companyId: string): Promise<DesignComparison> {
  if (companyId.length === 0) throw new Error("A trusted company context is required.");

  const flat = await client.query(FLAT_MONTHLY_REVENUE_QUERY, [companyId]);
    const normalized = await client.query(BUSINESS_QUESTION_QUERIES.monthly_revenue, [companyId]);
    const differences = await client.query<DifferenceRow>(MONTHLY_REVENUE_DIFFERENCES_QUERY, [companyId]);
    const revenue = (await client.query<RevenueRow>(TOTAL_REVENUE_QUERY, [companyId])).rows[0];
    const availability = (await client.query<CountRow>(AVAILABILITY_QUERY, [companyId])).rows[0];
    const anomalyRow = (await client.query<CountRow>(ANOMALY_QUERY, [companyId])).rows[0];
    if (!revenue || !availability || !anomalyRow) throw new Error("Comparison queries returned no result.");

    const normalizedRevenue = revenue.normalized_revenue;
    const flatRevenue = revenue.flat_revenue;
    const revenueDifference = revenue.revenue_difference;

  const status = statusFor(availability.flat_row_count, availability.normalized_order_count, availability.normalized_item_count, differences.rows);
  return {
      status,
      statusExplanation: statusExplanation(status),
      flatRows: flat.rows,
      normalizedRows: normalized.rows,
      monthlyDifferences: differences.rows.map((row) => ({
        month: row.month, flatPresent: row.flat_present, normalizedPresent: row.normalized_present,
        flatRevenue: row.flat_revenue, normalizedRevenue: row.normalized_revenue,
        revenueDifference: row.revenue_difference, revenueMatches: row.revenue_matches,
      })),
      revenue: { flat: flatRevenue, normalized: normalizedRevenue, difference: revenueDifference },
      anomalies: [
        ["repeating_group_rows", "Flat cells containing multiple products.", anomalyRow.repeating_group_rows],
        ["repeating_group_orders", "Orders containing a repeating product group.", anomalyRow.repeating_group_orders],
        ["duplicate_order_fact_rows", "Repeated order facts beyond the first line.", anomalyRow.duplicate_order_fact_rows],
        ["duplicate_customer_fact_rows", "Repeated customer facts beyond the first row.", anomalyRow.duplicate_customer_fact_rows],
        ["duplicate_product_fact_rows", "Repeated product facts beyond the first row.", anomalyRow.duplicate_product_fact_rows],
        ["inconsistent_order_fact_groups", "Orders with conflicting repeated order facts.", anomalyRow.inconsistent_order_fact_groups],
        ["inconsistent_customer_fact_groups", "Customers with conflicting repeated facts.", anomalyRow.inconsistent_customer_fact_groups],
        ["inconsistent_product_category_groups", "Products mapped to conflicting categories.", anomalyRow.inconsistent_product_category_groups],
        ["zero_item_orders_not_represented", "Normalized zero-item orders absent from flat sales.", anomalyRow.zero_item_orders_not_represented],
      ].map(([code, description, affectedCount]) => ({ code, description, affectedCount })),
      designNotes: [{
        code: "historical_unit_price_intentional",
        text: "unit_price on order_items is an intentional historical sale-price copy, not a normalization anomaly; it preserves the price charged when the sale occurred.",
      }, {
        code: "flat_sales_historical_snapshot",
        text: "staging.flat_sales is preserved historical data and is not dual-written when new normalized orders are created; normalized-only differences can therefore be expected after live orders.",
      }],
  };
}

export async function runDesignComparison(client: Client, companyId: string): Promise<DesignComparison> {
  await client.query("BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
  try {
    const result = await runDesignComparisonInTransaction(client, companyId);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  }
}
