-- Step 09 baseline: restore grants that were skipped by the previous step's history.
-- migration history is inherited by the new branches.
GRANT SELECT ON public.tenants TO learn_mcp_step_09_connector;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_settings TO learn_mcp_step_09_connector;
