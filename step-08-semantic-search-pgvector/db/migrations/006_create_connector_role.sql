-- Step 08 Prompt 3: least-privilege Worker connector role.
-- The password is deliberately not stored in the migration. Set it manually
-- after this migration is applied and before creating Hyperdrive.

DO $$
DECLARE
  existing_role pg_roles%ROWTYPE;
BEGIN
  SELECT *
  INTO existing_role
  FROM pg_roles
  WHERE rolname = 'learn_mcp_step_08_connector';

  IF NOT FOUND THEN
    CREATE ROLE learn_mcp_step_08_connector
      LOGIN
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOINHERIT
      NOREPLICATION
      NOBYPASSRLS;
  ELSIF
    NOT existing_role.rolcanlogin OR
    existing_role.rolsuper OR
    existing_role.rolcreatedb OR
    existing_role.rolcreaterole OR
    existing_role.rolinherit OR
    existing_role.rolbypassrls
  THEN
    RAISE EXCEPTION
      'Existing connector role has unsafe attributes; refusing to alter it.';
  END IF;
END
$$;

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE CREATE ON SCHEMA staging FROM PUBLIC;
REVOKE ALL ON SCHEMA public FROM learn_mcp_step_08_connector;
REVOKE ALL ON SCHEMA staging FROM learn_mcp_step_08_connector;
GRANT USAGE ON SCHEMA public TO learn_mcp_step_08_connector;
GRANT USAGE ON SCHEMA staging TO learn_mcp_step_08_connector;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM learn_mcp_step_08_connector;
REVOKE ALL ON ALL TABLES IN SCHEMA staging FROM learn_mcp_step_08_connector;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA staging FROM PUBLIC;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.customers,
  public.categories,
  public.products,
  public.orders,
  public.order_items
TO learn_mcp_step_08_connector;

-- flat_sales is retained for the later read-only design comparison. The
-- connector cannot write it and cannot reach intermediate staging tables.
GRANT SELECT ON staging.flat_sales TO learn_mcp_step_08_connector;

REVOKE TRUNCATE, REFERENCES, TRIGGER ON
  public.customers,
  public.categories,
  public.products,
  public.orders,
  public.order_items,
  staging.flat_sales
FROM PUBLIC, learn_mcp_step_08_connector;

REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM learn_mcp_step_08_connector;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA staging FROM learn_mcp_step_08_connector;
