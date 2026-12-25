CREATE SCHEMA IF NOT EXISTS staging;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM staging.orders_2nf
    GROUP BY customer_email
    HAVING
      COUNT(DISTINCT customer_name) <> 1
      OR COUNT(DISTINCT customer_city) <> 1
  ) THEN
    RAISE EXCEPTION
      '3NF validation failed: customer information is inconsistent for a customer email.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM staging.order_items_2nf
    GROUP BY product_name
    HAVING COUNT(DISTINCT category_name) <> 1
  ) THEN
    RAISE EXCEPTION
      '3NF validation failed: product category information is inconsistent for a product.';
  END IF;
END
$$;

CREATE TEMP TABLE migration_customer_map (
  org_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_city TEXT NOT NULL,
  PRIMARY KEY (org_id, customer_id),
  UNIQUE (org_id, customer_email)
) ON COMMIT DROP;

CREATE TEMP TABLE migration_category_map (
  org_id TEXT NOT NULL,
  category_id TEXT NOT NULL,
  category_name TEXT NOT NULL,
  PRIMARY KEY (org_id, category_id),
  UNIQUE (org_id, category_name)
) ON COMMIT DROP;

CREATE TEMP TABLE migration_product_map (
  org_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  category_name TEXT NOT NULL,
  PRIMARY KEY (org_id, product_id),
  UNIQUE (org_id, product_name)
) ON COMMIT DROP;

INSERT INTO migration_customer_map (
  org_id,
  customer_id,
  customer_name,
  customer_email,
  customer_city
)
SELECT
  'demo-stockroom',
  'cust-' || lpad(
    ROW_NUMBER() OVER (ORDER BY source_customer.customer_email)::TEXT,
    3,
    '0'
  ),
  source_customer.customer_name,
  source_customer.customer_email,
  source_customer.customer_city
FROM (
  SELECT DISTINCT
    customer_name,
    customer_email,
    customer_city
  FROM staging.orders_2nf
) AS source_customer;

INSERT INTO migration_category_map (
  org_id,
  category_id,
  category_name
)
SELECT
  'demo-stockroom',
  'cat-' || lpad(
    ROW_NUMBER() OVER (ORDER BY source_category.category_name)::TEXT,
    3,
    '0'
  ),
  source_category.category_name
FROM (
  SELECT DISTINCT category_name
  FROM staging.order_items_2nf
) AS source_category;

INSERT INTO migration_product_map (
  org_id,
  product_id,
  product_name,
  category_name
)
SELECT
  'demo-stockroom',
  'prod-' || lpad(
    ROW_NUMBER() OVER (ORDER BY source_product.product_name)::TEXT,
    3,
    '0'
  ),
  source_product.product_name,
  source_product.category_name
FROM (
  SELECT DISTINCT
    product_name,
    category_name
  FROM staging.order_items_2nf
) AS source_product;

CREATE TABLE public.customers (
  org_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_city TEXT NOT NULL,

  PRIMARY KEY (org_id, customer_id),
  UNIQUE (org_id, customer_email)
);

CREATE TABLE public.categories (
  org_id TEXT NOT NULL,
  category_id TEXT NOT NULL,
  category_name TEXT NOT NULL,

  PRIMARY KEY (org_id, category_id),
  UNIQUE (org_id, category_name)
);

CREATE TABLE public.products (
  org_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  category_id TEXT NOT NULL,

  PRIMARY KEY (org_id, product_id),
  UNIQUE (org_id, product_name),

  CONSTRAINT products_category_fk
    FOREIGN KEY (org_id, category_id)
    REFERENCES public.categories (org_id, category_id)
);

CREATE TABLE public.orders (
  org_id TEXT NOT NULL,
  order_id TEXT NOT NULL,
  order_date DATE NOT NULL,
  customer_id TEXT NOT NULL,

  PRIMARY KEY (org_id, order_id),

  CONSTRAINT orders_customer_fk
    FOREIGN KEY (org_id, customer_id)
    REFERENCES public.customers (org_id, customer_id)
);

CREATE TABLE public.order_items (
  org_id TEXT NOT NULL,
  order_id TEXT NOT NULL,
  line_number INTEGER NOT NULL
    CHECK (line_number > 0),
  product_id TEXT NOT NULL,
  unit_price NUMERIC(12, 2) NOT NULL
    CHECK (unit_price >= 0),
  quantity INTEGER NOT NULL
    CHECK (quantity > 0),

  PRIMARY KEY (org_id, order_id, line_number),

  CONSTRAINT order_items_order_fk
    FOREIGN KEY (org_id, order_id)
    REFERENCES public.orders (org_id, order_id),

  CONSTRAINT order_items_product_fk
    FOREIGN KEY (org_id, product_id)
    REFERENCES public.products (org_id, product_id)
);

INSERT INTO public.customers (
  org_id,
  customer_id,
  customer_name,
  customer_email,
  customer_city
)
SELECT
  org_id,
  customer_id,
  customer_name,
  customer_email,
  customer_city
FROM migration_customer_map;

INSERT INTO public.categories (
  org_id,
  category_id,
  category_name
)
SELECT
  org_id,
  category_id,
  category_name
FROM migration_category_map;

INSERT INTO public.products (
  org_id,
  product_id,
  product_name,
  category_id
)
SELECT
  product.org_id,
  product.product_id,
  product.product_name,
  category.category_id
FROM migration_product_map AS product
INNER JOIN migration_category_map AS category
  ON category.org_id = product.org_id
 AND category.category_name = product.category_name;

INSERT INTO public.orders (
  org_id,
  order_id,
  order_date,
  customer_id
)
SELECT
  'demo-stockroom',
  source_order.order_id,
  source_order.order_date,
  customer.customer_id
FROM staging.orders_2nf AS source_order
INNER JOIN public.customers AS customer
  ON customer.org_id = 'demo-stockroom'
 AND customer.customer_email = source_order.customer_email;

INSERT INTO public.order_items (
  org_id,
  order_id,
  line_number,
  product_id,
  unit_price,
  quantity
)
SELECT
  'demo-stockroom',
  source_item.order_id,
  source_item.line_number,
  product.product_id,
  source_item.unit_price,
  source_item.quantity
FROM staging.order_items_2nf AS source_item
INNER JOIN public.orders AS order_row
  ON order_row.org_id = 'demo-stockroom'
 AND order_row.order_id = source_item.order_id
INNER JOIN public.products AS product
  ON product.org_id = 'demo-stockroom'
 AND product.product_name = source_item.product_name;

DO $$
DECLARE
  customer_count BIGINT;
  category_count BIGINT;
  product_count BIGINT;
  order_count BIGINT;
  item_count BIGINT;
BEGIN
  SELECT COUNT(*)
  INTO customer_count
  FROM public.customers
  WHERE org_id = 'demo-stockroom';

  SELECT COUNT(*)
  INTO category_count
  FROM public.categories
  WHERE org_id = 'demo-stockroom';

  SELECT COUNT(*)
  INTO product_count
  FROM public.products
  WHERE org_id = 'demo-stockroom';

  SELECT COUNT(*)
  INTO order_count
  FROM public.orders
  WHERE org_id = 'demo-stockroom';

  SELECT COUNT(*)
  INTO item_count
  FROM public.order_items
  WHERE org_id = 'demo-stockroom';

  IF customer_count <> 5 THEN
    RAISE EXCEPTION
      '3NF count validation failed: expected 5 customers, found %.',
      customer_count;
  END IF;

  IF category_count <> 3 THEN
    RAISE EXCEPTION
      '3NF count validation failed: expected 3 categories, found %.',
      category_count;
  END IF;

  IF product_count <> 13 THEN
    RAISE EXCEPTION
      '3NF count validation failed: expected 13 products, found %.',
      product_count;
  END IF;

  IF order_count <> 12 THEN
    RAISE EXCEPTION
      '3NF count validation failed: expected 12 orders, found %.',
      order_count;
  END IF;

  IF item_count <> 24 THEN
    RAISE EXCEPTION
      '3NF count validation failed: expected 24 order items, found %.',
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
      order_row.order_id,
      order_row.order_date,
      item.line_number,
      customer.customer_name,
      customer.customer_email,
      customer.customer_city,
      product.product_name,
      category.category_name,
      item.unit_price,
      item.quantity
    FROM public.orders AS order_row
    INNER JOIN public.customers AS customer
      ON customer.org_id = order_row.org_id
     AND customer.customer_id = order_row.customer_id
    INNER JOIN public.order_items AS item
      ON item.org_id = order_row.org_id
     AND item.order_id = order_row.order_id
    INNER JOIN public.products AS product
      ON product.org_id = item.org_id
     AND product.product_id = item.product_id
    INNER JOIN public.categories AS category
      ON category.org_id = product.org_id
     AND category.category_id = product.category_id
    WHERE order_row.org_id = 'demo-stockroom'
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
      '3NF reconstruction validation failed: normalized joins differ from sales_1nf.';
  END IF;
END
$$;

DO $$
DECLARE
  total_quantity BIGINT;
  total_sales NUMERIC;
BEGIN
  SELECT
    COALESCE(SUM(quantity), 0),
    COALESCE(SUM(quantity * unit_price), 0)
  INTO
    total_quantity,
    total_sales
  FROM public.order_items
  WHERE org_id = 'demo-stockroom';

  IF total_quantity <> 323
     OR total_sales <> NUMERIC '3631.50'
  THEN
    RAISE EXCEPTION
      '3NF totals validation failed: expected 323 units and 3631.50 total sales.';
  END IF;
END
$$;
