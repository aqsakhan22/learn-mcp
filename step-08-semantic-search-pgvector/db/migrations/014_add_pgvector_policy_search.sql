-- Step 08 Prompts 3-4: pgvector-backed, tenant-scoped policy and product search data.
CREATE EXTENSION IF NOT EXISTS vector;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS description_embedding vector(1024);

UPDATE public.products
SET description = CASE product_id
  WHEN 'prod-001' THEN 'A4 Paper provides standard white sheets for office printing and document preparation.'
  WHEN 'prod-002' THEN 'Barcode Scanner captures product barcodes quickly for warehouse receiving and checkout.'
  WHEN 'prod-003' THEN 'Desk Organizer keeps pens, markers and small office supplies arranged on a work surface.'
  WHEN 'prod-004' THEN 'Ink Cartridge supplies replacement ink for compatible office printers.'
  WHEN 'prod-005' THEN 'Label Roll provides adhesive labels for packages, shelves and shipping containers.'
  WHEN 'prod-006' THEN 'Label Roll provides adhesive labels for packages, shelves and shipping containers.'
  WHEN 'prod-007' THEN 'Marker Set provides assorted markers for labeling, sorting and warehouse notes.'
  WHEN 'prod-008' THEN 'Packing Tape seals cartons and parcels for safe warehouse shipment.'
  WHEN 'prod-009' THEN 'Receipt Paper provides thermal paper rolls for point-of-sale receipt printers.'
  WHEN 'prod-010' THEN 'Shipping Box protects goods during packing and delivery.'
  WHEN 'prod-011' THEN 'Shipping Labels identify parcels for shipment and delivery handling.'
  WHEN 'prod-012' THEN 'Thermal Label Printer prints durable shipping and inventory labels.'
  WHEN 'prod-013' THEN 'Toner Cartridge provides replacement toner for compatible laser printers.'
  ELSE COALESCE(description, 'This product is available in the company catalog.')
END
WHERE description IS NULL;

CREATE TABLE public.policy_documents (
  org_id TEXT NOT NULL,
  document_id TEXT NOT NULL,
  title TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (org_id, document_id)
);

CREATE TABLE public.policy_passages (
  org_id TEXT NOT NULL,
  document_id TEXT NOT NULL,
  line INTEGER NOT NULL CHECK (line > 0),
  content TEXT NOT NULL CHECK (content <> ''),
  embedding vector(1024) NOT NULL,
  PRIMARY KEY (org_id, document_id, line),
  CONSTRAINT policy_passages_document_fk
    FOREIGN KEY (org_id, document_id)
    REFERENCES public.policy_documents (org_id, document_id)
    ON DELETE CASCADE
);

CREATE INDEX policy_passages_embedding_hnsw_idx
  ON public.policy_passages USING hnsw (embedding vector_cosine_ops);

ALTER TABLE public.policy_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.policy_documents FORCE ROW LEVEL SECURITY;
ALTER TABLE public.policy_passages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.policy_passages FORCE ROW LEVEL SECURITY;

CREATE POLICY step08_policy_documents_isolation ON public.policy_documents
  FOR ALL TO PUBLIC
  USING (org_id = current_setting('app.tenant_id', true))
  WITH CHECK (org_id = current_setting('app.tenant_id', true));

CREATE POLICY step08_policy_passages_isolation ON public.policy_passages
  FOR ALL TO PUBLIC
  USING (org_id = current_setting('app.tenant_id', true))
  WITH CHECK (org_id = current_setting('app.tenant_id', true));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.policy_documents, public.policy_passages TO learn_mcp_step_08_connector;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.policy_documents, public.policy_passages FROM PUBLIC, learn_mcp_step_08_connector;

DO $$
BEGIN
  IF (SELECT COUNT(*) FROM public.products WHERE org_id = 'demo-stockroom' AND description IS NOT NULL) <> 13 THEN
    RAISE EXCEPTION 'Step 08 product description validation failed.';
  END IF;
END
$$;
