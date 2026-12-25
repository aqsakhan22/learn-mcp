CREATE SCHEMA IF NOT EXISTS staging;

DO $$
DECLARE
  has_product_discrepancy BOOLEAN;
BEGIN
  IF EXISTS (
    SELECT 1
    FROM staging.flat_sales
    GROUP BY order_id
    HAVING COUNT(DISTINCT products_in_order) <> 1
  ) THEN
    RAISE EXCEPTION
      '1NF validation failed: an order has inconsistent products_in_order values.';
  END IF;

  WITH listed AS (
    SELECT DISTINCT
      fs.order_id,
      trim(split_product.product_name) AS product_name
    FROM staging.flat_sales AS fs
    CROSS JOIN LATERAL regexp_split_to_table(
      fs.products_in_order,
      ','
    ) AS split_product(product_name)
  ),
  actual AS (
    SELECT DISTINCT
      fs.order_id,
      fs.product_name
    FROM staging.flat_sales AS fs
  ),
  discrepancies AS (
    (
      SELECT order_id, product_name
      FROM listed
      EXCEPT
      SELECT order_id, product_name
      FROM actual
    )
    UNION ALL
    (
      SELECT order_id, product_name
      FROM actual
      EXCEPT
      SELECT order_id, product_name
      FROM listed
    )
  )
  SELECT EXISTS (
    SELECT 1
    FROM discrepancies
  )
  INTO has_product_discrepancy;

  IF has_product_discrepancy THEN
    RAISE EXCEPTION
      '1NF validation failed: products_in_order does not match the individual product lines.';
  END IF;
END
$$;

CREATE TABLE staging.sales_1nf (
  order_id TEXT NOT NULL,
  order_date DATE NOT NULL,
  line_number INTEGER NOT NULL
    CHECK (line_number > 0),

  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_city TEXT NOT NULL,

  product_name TEXT NOT NULL,
  category_name TEXT NOT NULL,
  unit_price NUMERIC(12, 2) NOT NULL
    CHECK (unit_price >= 0),
  quantity INTEGER NOT NULL
    CHECK (quantity > 0),

  PRIMARY KEY (order_id, line_number)
);

INSERT INTO staging.sales_1nf (
  order_id,
  order_date,
  line_number,
  customer_name,
  customer_email,
  customer_city,
  product_name,
  category_name,
  unit_price,
  quantity
)
SELECT
  fs.order_id,
  fs.order_date,
  fs.line_number,
  fs.customer_name,
  fs.customer_email,
  fs.customer_city,
  fs.product_name,
  fs.category_name,
  fs.unit_price,
  fs.quantity
FROM staging.flat_sales AS fs;

DO $$
DECLARE
  has_record_discrepancy BOOLEAN;
  flat_row_count BIGINT;
  sales_1nf_row_count BIGINT;
  flat_order_count BIGINT;
  sales_1nf_order_count BIGINT;
  flat_quantity BIGINT;
  sales_1nf_quantity BIGINT;
  flat_sales NUMERIC;
  sales_1nf_sales NUMERIC;
BEGIN
  WITH source_rows AS (
    SELECT
      fs.order_id,
      fs.order_date,
      fs.line_number,
      fs.customer_name,
      fs.customer_email,
      fs.customer_city,
      fs.product_name,
      fs.category_name,
      fs.unit_price,
      fs.quantity
    FROM staging.flat_sales AS fs
  ),
  copied_rows AS (
    SELECT
      s.order_id,
      s.order_date,
      s.line_number,
      s.customer_name,
      s.customer_email,
      s.customer_city,
      s.product_name,
      s.category_name,
      s.unit_price,
      s.quantity
    FROM staging.sales_1nf AS s
  ),
  discrepancies AS (
    (
      SELECT
        order_id,
        order_date,
        line_number,
        customer_name,
        customer_email,
        customer_city,
        product_name,
        category_name,
        unit_price,
        quantity
      FROM source_rows
      EXCEPT
      SELECT
        order_id,
        order_date,
        line_number,
        customer_name,
        customer_email,
        customer_city,
        product_name,
        category_name,
        unit_price,
        quantity
      FROM copied_rows
    )
    UNION ALL
    (
      SELECT
        order_id,
        order_date,
        line_number,
        customer_name,
        customer_email,
        customer_city,
        product_name,
        category_name,
        unit_price,
        quantity
      FROM copied_rows
      EXCEPT
      SELECT
        order_id,
        order_date,
        line_number,
        customer_name,
        customer_email,
        customer_city,
        product_name,
        category_name,
        unit_price,
        quantity
      FROM source_rows
    )
  )
  SELECT EXISTS (
    SELECT 1
    FROM discrepancies
  )
  INTO has_record_discrepancy;

  IF has_record_discrepancy THEN
    RAISE EXCEPTION
      '1NF copy validation failed: retained sales records differ between flat_sales and sales_1nf.';
  END IF;

  SELECT
    COUNT(*),
    COUNT(DISTINCT order_id),
    COALESCE(SUM(quantity), 0),
    COALESCE(SUM(quantity * unit_price), 0)
  INTO
    flat_row_count,
    flat_order_count,
    flat_quantity,
    flat_sales
  FROM staging.flat_sales;

  SELECT
    COUNT(*),
    COUNT(DISTINCT order_id),
    COALESCE(SUM(quantity), 0),
    COALESCE(SUM(quantity * unit_price), 0)
  INTO
    sales_1nf_row_count,
    sales_1nf_order_count,
    sales_1nf_quantity,
    sales_1nf_sales
  FROM staging.sales_1nf;

  IF flat_row_count <> 24
     OR sales_1nf_row_count <> 24
     OR flat_order_count <> 12
     OR sales_1nf_order_count <> 12
     OR flat_quantity <> 323
     OR sales_1nf_quantity <> 323
     OR flat_sales <> NUMERIC '3631.50'
     OR sales_1nf_sales <> NUMERIC '3631.50'
  THEN
    RAISE EXCEPTION
      '1NF totals validation failed: expected 24 rows, 12 orders, 323 units, and 3631.50 total sales.';
  END IF;
END
$$;
