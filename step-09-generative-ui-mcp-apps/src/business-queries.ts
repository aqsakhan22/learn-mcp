import type { Client } from "pg";
import { z } from "zod";

export const businessQuestionSchema = z.enum([
  "monthly_revenue", "top_products", "top_customers", "category_revenue",
  "monthly_order_count", "average_order_value", "largest_orders",
  "repeat_customers", "units_by_product", "city_revenue",
]);

export type BusinessQuestion = z.infer<typeof businessQuestionSchema>;
export type BusinessRow = Record<string, string | number | null>;

export const BUSINESS_QUESTION_QUERIES: Record<BusinessQuestion, string> = {
  monthly_revenue: `
    SELECT to_char(date_trunc('month', o.order_date), 'YYYY-MM') AS month,
           COALESCE(SUM(oi.unit_price * oi.quantity), 0.00::numeric) AS revenue
    FROM public.orders AS o
    INNER JOIN public.order_items AS oi ON oi.org_id = o.org_id AND oi.order_id = o.order_id
    WHERE o.org_id = $1
    GROUP BY date_trunc('month', o.order_date) ORDER BY month ASC
  `,
  top_products: `
    SELECT p.product_id, p.product_name, SUM(oi.quantity) AS units,
           SUM(oi.unit_price * oi.quantity) AS revenue
    FROM public.order_items AS oi
    INNER JOIN public.products AS p ON p.org_id = oi.org_id AND p.product_id = oi.product_id
    WHERE oi.org_id = $1
    GROUP BY p.org_id, p.product_id, p.product_name
    ORDER BY SUM(oi.unit_price * oi.quantity) DESC, p.product_name ASC, p.product_id ASC LIMIT 10
  `,
  top_customers: `
    SELECT c.customer_id, c.customer_name, c.customer_email,
           COUNT(DISTINCT o.order_id) AS orders,
           COALESCE(SUM(oi.unit_price * oi.quantity), 0.00::numeric) AS revenue
    FROM public.customers AS c
    INNER JOIN public.orders AS o ON o.org_id = c.org_id AND o.customer_id = c.customer_id
    LEFT JOIN public.order_items AS oi ON oi.org_id = o.org_id AND oi.order_id = o.order_id
    WHERE c.org_id = $1
    GROUP BY c.org_id, c.customer_id, c.customer_name, c.customer_email
    ORDER BY COALESCE(SUM(oi.unit_price * oi.quantity), 0.00::numeric) DESC, c.customer_name ASC, c.customer_id ASC
  `,
  category_revenue: `
    SELECT c.category_id, c.category_name, SUM(oi.quantity) AS units,
           SUM(oi.unit_price * oi.quantity) AS revenue
    FROM public.categories AS c
    INNER JOIN public.products AS p ON p.org_id = c.org_id AND p.category_id = c.category_id
    INNER JOIN public.order_items AS oi ON oi.org_id = p.org_id AND oi.product_id = p.product_id
    WHERE c.org_id = $1
    GROUP BY c.org_id, c.category_id, c.category_name
    ORDER BY SUM(oi.unit_price * oi.quantity) DESC, c.category_name ASC, c.category_id ASC
  `,
  monthly_order_count: `
    SELECT to_char(date_trunc('month', o.order_date), 'YYYY-MM') AS month,
           COUNT(*) AS orders
    FROM public.orders AS o WHERE o.org_id = $1
    GROUP BY date_trunc('month', o.order_date) ORDER BY month ASC
  `,
  average_order_value: `
    SELECT COUNT(DISTINCT o.order_id) AS orders,
           CASE WHEN COUNT(DISTINCT o.order_id) = 0 THEN 0.00::numeric
           ELSE ROUND(COALESCE(SUM(oi.unit_price * oi.quantity), 0.00::numeric) /
             COUNT(DISTINCT o.order_id), 2) END AS average_order_value
    FROM public.orders AS o
    LEFT JOIN public.order_items AS oi ON oi.org_id = o.org_id AND oi.order_id = o.order_id
    WHERE o.org_id = $1
  `,
  largest_orders: `
    SELECT o.order_id, o.order_date::text AS order_date,
           SUM(oi.unit_price * oi.quantity) AS revenue
    FROM public.orders AS o
    INNER JOIN public.order_items AS oi ON oi.org_id = o.org_id AND oi.order_id = o.order_id
    WHERE o.org_id = $1
    GROUP BY o.org_id, o.order_id, o.order_date
    ORDER BY SUM(oi.unit_price * oi.quantity) DESC, o.order_id ASC LIMIT 5
  `,
  repeat_customers: `
    SELECT c.customer_id, c.customer_name, c.customer_email,
           COUNT(DISTINCT o.order_id) AS order_count,
           COALESCE(SUM(oi.unit_price * oi.quantity), 0.00::numeric) AS revenue
    FROM public.customers AS c
    INNER JOIN public.orders AS o ON o.org_id = c.org_id AND o.customer_id = c.customer_id
    LEFT JOIN public.order_items AS oi ON oi.org_id = o.org_id AND oi.order_id = o.order_id
    WHERE c.org_id = $1
    GROUP BY c.org_id, c.customer_id, c.customer_name, c.customer_email
    HAVING COUNT(DISTINCT o.order_id) > 1
    ORDER BY COUNT(DISTINCT o.order_id) DESC, c.customer_name ASC, c.customer_id ASC
  `,
  units_by_product: `
    SELECT p.product_id, p.product_name, SUM(oi.quantity) AS units
    FROM public.products AS p
    INNER JOIN public.order_items AS oi ON oi.org_id = p.org_id AND oi.product_id = p.product_id
    WHERE p.org_id = $1
    GROUP BY p.org_id, p.product_id, p.product_name
    ORDER BY SUM(oi.quantity) DESC, p.product_name ASC, p.product_id ASC
  `,
  city_revenue: `
    SELECT c.customer_city AS city,
           SUM(oi.unit_price * oi.quantity) AS revenue
    FROM public.customers AS c
    INNER JOIN public.orders AS o ON o.org_id = c.org_id AND o.customer_id = c.customer_id
    INNER JOIN public.order_items AS oi ON oi.org_id = o.org_id AND oi.order_id = o.order_id
    WHERE c.org_id = $1
    GROUP BY c.org_id, c.customer_city
    ORDER BY SUM(oi.unit_price * oi.quantity) DESC, city ASC
  `,
};

export async function runBusinessQuestion(client: Client, question: BusinessQuestion, companyId: string): Promise<BusinessRow[]> {
  if (companyId.length === 0) throw new Error("A trusted company context is required.");
  const result = await client.query<BusinessRow>(BUSINESS_QUESTION_QUERIES[question], [companyId]);
  return result.rows;
}
