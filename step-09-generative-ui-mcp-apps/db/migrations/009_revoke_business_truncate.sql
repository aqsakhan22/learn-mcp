-- Remove TRUNCATE from the owner, connector and PUBLIC without changing ownership.
-- The owner remains an administrator and can intentionally grant privileges back.
REVOKE TRUNCATE ON public.customers, public.categories, public.products,
  public.orders, public.order_items, staging.flat_sales
  FROM PUBLIC, CURRENT_USER, learn_mcp_step_09_connector;
