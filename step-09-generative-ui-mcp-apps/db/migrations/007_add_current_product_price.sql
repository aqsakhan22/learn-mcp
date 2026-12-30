ALTER TABLE public.products
  ADD COLUMN current_unit_price NUMERIC(12, 2)
  CHECK (current_unit_price >= 0);
