CREATE TABLE public.tenants (
  org_id TEXT PRIMARY KEY,
  tier TEXT NOT NULL CHECK (tier IN ('shared', 'dedicated')),
  database_binding_name TEXT NOT NULL CHECK (database_binding_name <> ''),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.tenants (org_id, tier, database_binding_name)
SELECT DISTINCT org_id, 'shared', 'HYPERDRIVE'
FROM public.customers
ON CONFLICT (org_id) DO NOTHING;

GRANT SELECT ON public.tenants TO learn_mcp_step_07_connector;
