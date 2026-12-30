-- Step 08 Prompt 1: restore grants that were skipped because Step 07
-- migration history is inherited by the new branches.
GRANT SELECT ON public.tenants TO learn_mcp_step_08_connector;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_settings TO learn_mcp_step_08_connector;
