CREATE SCHEMA IF NOT EXISTS staging;

CREATE TABLE staging.flat_sales (
  order_id TEXT NOT NULL,
  order_date DATE NOT NULL,
  line_number INTEGER NOT NULL CHECK (line_number > 0),
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_city TEXT NOT NULL,
  product_name TEXT NOT NULL,
  category_name TEXT NOT NULL,
  unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  products_in_order TEXT NOT NULL,
  PRIMARY KEY (order_id, line_number)
);

INSERT INTO staging.flat_sales (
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
)
VALUES
  ('SO-2026-01-A', DATE '2026-01-05', 1, 'Aisha Khan', 'aisha@karachifoods.example', 'Karachi', 'Ink Cartridge', 'Office Supplies', 24.50, 4, 'Ink Cartridge, A4 Paper'),
  ('SO-2026-01-A', DATE '2026-01-05', 2, 'Aisha Khan', 'aisha@karachifoods.example', 'Karachi', 'A4 Paper', 'Office Supplies', 8.75, 20, 'Ink Cartridge, A4 Paper'),
  ('SO-2026-02-A', DATE '2026-02-07', 1, 'Aisha Khan', 'aisha@karachifoods.example', 'Karachi', 'Packing Tape', 'Shipping Supplies', 6.20, 10, 'Packing Tape, Marker Set'),
  ('SO-2026-02-A', DATE '2026-02-07', 2, 'Aisha Khan', 'aisha@karachifoods.example', 'Karachi', 'Marker Set', 'Office Supplies', 12.40, 5, 'Packing Tape, Marker Set'),
  ('SO-2026-03-A', DATE '2026-03-04', 1, 'Bilal Ahmed', 'bilal@lahoretraders.example', 'Lahore', 'Marker Set', 'Office Supplies', 12.40, 5, 'Marker Set, A4 Paper'),
  ('SO-2026-03-A', DATE '2026-03-04', 2, 'Bilal Ahmed', 'bilal@lahoretraders.example', 'Lahore', 'A4 Paper', 'Office Supplies', 8.75, 20, 'Marker Set, A4 Paper'),
  ('SO-2026-04-A', DATE '2026-04-08', 1, 'Farah Malik', 'farah@islamabadretail.example', 'Islamabad', 'Label Roll', 'Shipping Supplies', 32.00, 6, 'Label Roll, Packing Tape'),
  ('SO-2026-04-A', DATE '2026-04-08', 2, 'Farah Malik', 'farah@islamabadretail.example', 'Islamabad', 'Packing Tape', 'Shipping Supplies', 6.20, 10, 'Label Roll, Packing Tape'),
  ('SO-2026-05-A', DATE '2026-05-06', 1, 'Chen Wei', 'chen@singaporewholesale.example', 'Singapore', 'Receipt Paper', 'Office Supplies', 11.25, 12, 'Receipt Paper, A4 Paper'),
  ('SO-2026-05-A', DATE '2026-05-06', 2, 'Chen Wei', 'chen@singaporewholesale.example', 'Singapore', 'A4 Paper', 'Office Supplies', 8.75, 25, 'Receipt Paper, A4 Paper'),
  ('SO-2026-06-A', DATE '2026-06-09', 1, 'Aisha Khan', 'aisha@karachifoods.example', 'Karachi', 'Shipping Box', 'Shipping Supplies', 3.40, 50, 'Shipping Box, Packing Tape'),
  ('SO-2026-06-A', DATE '2026-06-09', 2, 'Aisha Khan', 'aisha@karachifoods.example', 'Karachi', 'Packing Tape', 'Shipping Supplies', 6.20, 20, 'Shipping Box, Packing Tape'),
  ('SO-2026-07-A', DATE '2026-07-11', 1, 'Chen Wei', 'chen@singaporewholesale.example', 'Singapore', 'Barcode Scanner', 'Equipment', 145.00, 1, 'Barcode Scanner, Shipping Labels'),
  ('SO-2026-07-A', DATE '2026-07-11', 2, 'Chen Wei', 'chen@singaporewholesale.example', 'Singapore', 'Shipping Labels', 'Shipping Supplies', 18.90, 8, 'Barcode Scanner, Shipping Labels'),
  ('SO-2026-08-A', DATE '2026-08-05', 1, 'Farah Malik', 'farah@islamabadretail.example', 'Islamabad', 'Desk Organizer', 'Office Supplies', 15.75, 5, 'Desk Organizer, Marker Set'),
  ('SO-2026-08-A', DATE '2026-08-05', 2, 'Farah Malik', 'farah@islamabadretail.example', 'Islamabad', 'Marker Set', 'Office Supplies', 12.40, 8, 'Desk Organizer, Marker Set'),
  ('SO-2026-09-A', DATE '2026-09-10', 1, 'Chen Wei', 'chen@singaporewholesale.example', 'Singapore', 'Toner Cartridge', 'Office Supplies', 89.50, 3, 'Toner Cartridge, Ink Cartridge'),
  ('SO-2026-09-A', DATE '2026-09-10', 2, 'Chen Wei', 'chen@singaporewholesale.example', 'Singapore', 'Ink Cartridge', 'Office Supplies', 24.50, 6, 'Toner Cartridge, Ink Cartridge'),
  ('SO-2026-10-A', DATE '2026-10-12', 1, 'Aisha Khan', 'aisha@karachifoods.example', 'Karachi', 'USB Hub', 'Equipment', 29.90, 7, 'USB Hub, Barcode Scanner'),
  ('SO-2026-10-A', DATE '2026-10-12', 2, 'Aisha Khan', 'aisha@karachifoods.example', 'Karachi', 'Barcode Scanner', 'Equipment', 145.00, 1, 'USB Hub, Barcode Scanner'),
  ('SO-2026-11-A', DATE '2026-11-08', 1, 'Bilal Ahmed', 'bilal@lahoretraders.example', 'Lahore', 'Shipping Box', 'Shipping Supplies', 3.40, 80, 'Shipping Box, Shipping Labels'),
  ('SO-2026-11-A', DATE '2026-11-08', 2, 'Bilal Ahmed', 'bilal@lahoretraders.example', 'Lahore', 'Shipping Labels', 'Shipping Supplies', 18.90, 12, 'Shipping Box, Shipping Labels'),
  ('SO-2026-12-A', DATE '2026-12-19', 1, 'Delta Retail', 'orders@deltaretail.example', 'Dubai', 'Thermal Label Printer', 'Equipment', 225.00, 1, 'Thermal Label Printer, Label Roll'),
  ('SO-2026-12-A', DATE '2026-12-19', 2, 'Delta Retail', 'orders@deltaretail.example', 'Dubai', 'Label Roll', 'Shipping Supplies', 32.00, 4, 'Thermal Label Printer, Label Roll');
