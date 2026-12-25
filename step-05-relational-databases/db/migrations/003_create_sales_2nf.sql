CREATE SCHEMA IF NOT EXISTS staging;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM staging.sales_1nf
    GROUP BY order_id
    HAVING
      COUNT(DISTINCT order_date) <> 1
      OR COUNT(DISTINCT customer_name) <> 1
      OR COUNT(DISTINCT customer_email) <> 1
      OR COUNT(DISTINCT customer_city) <> 1
  ) THEN
    RAISE EXCEPTION
      '2NF validation failed: order-level information is inconsistent across order lines.';
  END IF;
END
$$;

CREATE TABLE staging.orders_2nf (
  order_id TEXT NOT NULL,
  order_date DATE NOT NULL,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_city TEXT NOT NULL,

  PRIMARY KEY (order_id)
);

CREATE TABLE staging.order_items_2nf (
  order_id TEXT NOT NULL,
  line_number INTEGER NOT NULL
    CHECK (line_number > 0),
  product_name TEXT NOT NULL,
  category_name TEXT NOT NULL,
  unit_price NUMERIC(12, 2) NOT NULL
    CHECK (unit_price >= 0),
  quantity INTEGER NOT NULL
    CHECK (quantity > 0),

  PRIMARY KEY (order_id, line_number),

  CONSTRAINT order_items_2nf_order_fk
    FOREIGN KEY (order_id)
    REFERENCES staging.orders_2nf (order_id)
);

INSERT INTO staging.orders_2nf (
  order_id,
  order_date,
  customer_name,
  customer_email,
  customer_city
)
SELECT DISTINCT
  order_id,
  order_date,
  customer_name,
  customer_email,
  customer_city
FROM staging.sales_1nf;

INSERT INTO staging.order_items_2nf (
  order_id,
  line_number,
  product_name,
  category_name,
  unit_price,
  quantity
)
SELECT
  order_id,
  line_number,
  product_name,
  category_name,
  unit_price,
  quantity
FROM staging.sales_1nf;

DO $$
DECLARE
  order_count BIGINT;
  item_count BIGINT;
BEGIN
  SELECT COUNT(*)
  INTO order_count
  FROM staging.orders_2nf;

  SELECT COUNT(*)
  INTO item_count
  FROM staging.order_items_2nf;

  IF order_count <> 12 THEN
    RAISE EXCEPTION
      '2NF table-count validation failed: expected 12 orders, found %.',
      order_count;
  END IF;

  IF item_count <> 24 THEN
    RAISE EXCEPTION
      '2NF table-count validation failed: expected 24 order items, found %.',
      item_count;
  END IF;
END
$$;

DO $$
DECLARE
  has_record_discrepancy BOOLEAN;
BEGIN
  WITH source_rows AS (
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
    FROM staging.sales_1nf
  ),
  reconstructed_rows AS (
    SELECT
      o.order_id,
      o.order_date,
      oi.line_number,
      o.customer_name,
      o.customer_email,
      o.customer_city,
      oi.product_name,
      oi.category_name,
      oi.unit_price,
      oi.quantity
    FROM staging.orders_2nf AS o
    INNER JOIN staging.order_items_2nf AS oi
      ON oi.order_id = o.order_id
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
      FROM reconstructed_rows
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
      FROM reconstructed_rows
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
      '2NF reconstruction validation failed: reconstructed rows differ from sales_1nf.';
  END IF;
END
$$;

DO $$
DECLARE
  source_row_count BIGINT;
  reconstructed_row_count BIGINT;
  source_order_count BIGINT;
  reconstructed_order_count BIGINT;
  source_quantity BIGINT;
  reconstructed_quantity BIGINT;
  source_sales NUMERIC;
  reconstructed_sales NUMERIC;
BEGIN
  SELECT
    COUNT(*),
    COUNT(DISTINCT order_id),
    COALESCE(SUM(quantity), 0),
    COALESCE(SUM(quantity * unit_price), 0)
  INTO
    source_row_count,
    source_order_count,
    source_quantity,
    source_sales
  FROM staging.sales_1nf;

  SELECT
    COUNT(*),
    COUNT(DISTINCT oi.order_id),
    COALESCE(SUM(oi.quantity), 0),
    COALESCE(SUM(oi.quantity * oi.unit_price), 0)
  INTO
    reconstructed_row_count,
    reconstructed_order_count,
    reconstructed_quantity,
    reconstructed_sales
  FROM staging.orders_2nf AS o
  INNER JOIN staging.order_items_2nf AS oi
    ON oi.order_id = o.order_id;

  IF source_row_count <> 24
     OR reconstructed_row_count <> 24
     OR source_order_count <> 12
     OR reconstructed_order_count <> 12
     OR source_quantity <> 323
     OR reconstructed_quantity <> 323
     OR source_sales <> NUMERIC '3631.50'
     OR reconstructed_sales <> NUMERIC '3631.50'
  THEN
    RAISE EXCEPTION
      '2NF totals validation failed: expected 24 items, 12 orders, 323 units, and 3631.50 total sales.';
  END IF;
END
$$;
