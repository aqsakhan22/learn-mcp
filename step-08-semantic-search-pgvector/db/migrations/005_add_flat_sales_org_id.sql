CREATE TEMP TABLE migration_flat_sales_before
ON COMMIT DROP AS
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
  quantity,
  products_in_order
FROM staging.flat_sales;

DO $$
DECLARE
  row_count BIGINT;
  order_count BIGINT;
  total_quantity BIGINT;
  total_sales NUMERIC;
BEGIN
  SELECT COUNT(*), COUNT(DISTINCT order_id), COALESCE(SUM(quantity), 0),
         COALESCE(SUM(unit_price * quantity), 0)
  INTO row_count, order_count, total_quantity, total_sales
  FROM migration_flat_sales_before;

  IF row_count <> 24 OR order_count <> 12
     OR total_quantity <> 323 OR total_sales <> NUMERIC '3631.50' THEN
    RAISE EXCEPTION
      'Migration 005 preflight failed: expected 24 rows, 12 orders, 323 units and 3631.50 sales.';
  END IF;
END
$$;

ALTER TABLE staging.flat_sales ADD COLUMN org_id TEXT;

UPDATE staging.flat_sales
SET org_id = 'demo-stockroom';

ALTER TABLE staging.flat_sales
  ALTER COLUMN org_id SET NOT NULL;

ALTER TABLE staging.flat_sales
  DROP CONSTRAINT flat_sales_pkey;

ALTER TABLE staging.flat_sales
  ADD CONSTRAINT flat_sales_pkey
  PRIMARY KEY (org_id, order_id, line_number);

DO $$
DECLARE
  has_discrepancy BOOLEAN;
  row_count BIGINT;
  order_count BIGINT;
  total_quantity BIGINT;
  total_sales NUMERIC;
BEGIN
  SELECT EXISTS (
    (
      SELECT order_id, order_date, line_number, customer_name,
             customer_email, customer_city, product_name, category_name,
             unit_price, quantity, products_in_order
      FROM migration_flat_sales_before
      EXCEPT
      SELECT order_id, order_date, line_number, customer_name,
             customer_email, customer_city, product_name, category_name,
             unit_price, quantity, products_in_order
      FROM staging.flat_sales
      WHERE org_id = 'demo-stockroom'
    )
    UNION ALL
    (
      SELECT order_id, order_date, line_number, customer_name,
             customer_email, customer_city, product_name, category_name,
             unit_price, quantity, products_in_order
      FROM staging.flat_sales
      WHERE org_id = 'demo-stockroom'
      EXCEPT
      SELECT order_id, order_date, line_number, customer_name,
             customer_email, customer_city, product_name, category_name,
             unit_price, quantity, products_in_order
      FROM migration_flat_sales_before
    )
  ) INTO has_discrepancy;

  IF has_discrepancy THEN
    RAISE EXCEPTION
      'Migration 005 validation failed: flat_sales data changed during tenant backfill.';
  END IF;

  SELECT COUNT(*), COUNT(DISTINCT order_id), COALESCE(SUM(quantity), 0),
         COALESCE(SUM(unit_price * quantity), 0)
  INTO row_count, order_count, total_quantity, total_sales
  FROM staging.flat_sales
  WHERE org_id = 'demo-stockroom';

  IF row_count <> 24 OR order_count <> 12
     OR total_quantity <> 323 OR total_sales <> NUMERIC '3631.50' THEN
    RAISE EXCEPTION
      'Migration 005 totals validation failed.';
  END IF;

  IF EXISTS (SELECT 1 FROM staging.flat_sales WHERE org_id IS NULL) THEN
    RAISE EXCEPTION
      'Migration 005 validation failed: org_id contains NULL values.';
  END IF;
END
$$;
