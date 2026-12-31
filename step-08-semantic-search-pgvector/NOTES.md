# Step 08 notes

Live URL: [https://learn-mcp-step-08.aqsakhan-dev.workers.dev/mcp](https://learn-mcp-step-08.aqsakhan-dev.workers.dev/mcp)

Route: On my own

Hours: 4

Practice: 1 C, 2 B, 3 A, 4 D, 5 C, 6 A, 7 C, 8 B, 9 A, 10 D, 11 C, 12 D, 13 C, 14 C, 15 A

Project defence: https://drive.google.com/file/d/13HoaWXBxdkhKY44Z31uJnBM5ByeEl2Rl/view?usp=sharing

## Final live verification

- ChatGPT and Claude functional verification passed for cited policy answers, explicit abstention, semantic product search and retrieval of the newly uploaded delivery policy.
- D1 confirms Enterprise Verification has two members: one `admin` and one `member`.
- The invited member could search policies, but received HTTP 403 for `list_company_members` and `add_policy_document`.
- Read-only policy verification found only `credit-terms`, `discounts` and `returns` in Enterprise Verification. `member-permission-test` was not created.
- The official checker self-test passed 38/38. The sealed checker report is `step-check.md`; the separate AI review is `step-check-review.md`.
- Required screenshots `claude.png` and `chatgpt.png` are committed in the Step 08 root folder. Additional evidence is preserved under `screenshots/`, including cited answers, abstentions, semantic product search, document ingestion, enterprise isolation and member refusal.
- The known Workerd/Vitest compatibility limitation remains: local Vitest cannot start the required Worker runtime for compatibility date `2026-12-30`; the installed runtime supports only through `2026-12-22`. This is an environment limitation, not claimed as a passing test suite.
- All 15 official practice questions were completed, with 15/15 matching the README answer key. Answers are recorded at the top of this file, along with the project defence video link.

## Prompt 2: retrieval architecture

Policy documents are split into one numbered passage per rule. Each passage and product description is embedded with the same `bge-m3` model and stored in Neon with `vector(1024)`. Search will use cosine distance, return document/line citations, and abstain below a reviewed threshold. All retrieval runs through the existing transaction-local tenant context and forced RLS; the dedicated-tier company uses its dedicated Hyperdrive route.

## Prompts 3–4 implementation

- Migration 014 enables pgvector, adds product descriptions and embeddings, creates tenant-scoped `policy_documents` and `policy_passages`, adds an HNSW cosine index, forced RLS, composite keys and connector grants.
- Migration 015 corrects the deterministic sample-product description mapping without editing earlier migrations.
- `src/embeddings.ts` provides the Workers AI `@cf/baai/bge-m3` helper and a deterministic 1,024-dimensional test embedder.
- `scripts/embed.ts` loads six short policy passages per company and product-description embeddings transactionally. It requires `WORKERS_AI_API_TOKEN` for real Workers AI and supports `EMBEDDING_MODE=deterministic` for offline tests.

## Development verification

- Migrations 014–015 applied to Step 08 development and the provisioned dedicated enterprise database.
- Deterministic ingestion completed: 12 policy passages and 13 shared-company product descriptions.
- Verified vector dimensions, passage line metadata, citation fields and connector-based cross-tenant isolation.
- `npm run typecheck`, `npm run test:typecheck`, `npm run build` and `git diff --check` passed.
- Real Workers AI ingestion was initially deferred until protected credentials were available and was subsequently completed, as documented under Prompt 7. No token or secret is recorded here.

Known Step 08 Workerd/Vitest compatibility limitation remains unchanged.

## Prompts 5–6 retrieval tools

`search_sales_policy` and `find_products` use top-three cosine retrieval, explicit tenant predicates, configurable bounded thresholds, citations and abstention. `add_policy_document` is admin-only, validates and chunks numbered rules, embeds before opening the transaction, and atomically replaces one document inside `forTenant()`.

Standalone PostgreSQL tests passed for authorized retrieval, abstention, product search, cross-tenant isolation, member refusal and rollback-safe replacement. Deterministic vectors were used for these tests. Real Workers AI evaluation was subsequently completed under Prompt 7.

## Prompt 7 evaluation

- Protected `.env.workers-ai` was used without printing its values. Real `bge-m3` connectivity and ingestion passed in development: 12 policy passages and 13 product descriptions were replaced with real embeddings.
- Real retrieval evaluation: 10/10 answer cases found in the top three and 2/2 off-topic cases abstained correctly. The recorded selected threshold was `0.70`. The original notes report a passing range of 0.55–0.70, but the current evaluation script does not include 0.55 among its candidates; the exact historical sweep range has not been reverified.
- Deterministic offline evaluation: 10/10 answer cases and 2/2 abstentions passed. This mode is isolated from real vectors and evaluates retrieval without external AI or database access.
- GitHub Actions CI is configured in `.github/workflows/step-08-retrieval.yml` using Node.js 22, `npm ci` and `npm run eval:retrieval -- --offline`. Local offline evaluation passed with exit code 0. GitHub Actions workflow runs #1 and #2 passed successfully. Run #2 (commit `c8de7e7`) confirmed 10/10 top-three retrieval and 2/2 correct abstentions at the selected deterministic threshold of `0.20`, with a job execution duration of 23 seconds. No Neon or Cloudflare credentials were required. The production BGE-M3 threshold remains `0.70`. The offline evaluation selects the best candidate threshold and uses in-memory ranking, so it does not independently verify production SQL, RLS or real semantic retrieval accuracy. A non-blocking Node.js 20 deprecation warning was reported for the GitHub Actions components.
- Keyword comparison for three exact product-code questions confirmed keyword lookup is better for codes; no hybrid MCP tool was added.
- After development passed, real embeddings replaced deterministic vectors in the Step 08 production and dedicated enterprise databases. The known Workerd/Vitest compatibility limitation remains unchanged.
- Real Workers AI ingestion was subsequently completed in development, production and the dedicated database with protected credentials. No token or secret is recorded here.

## Prompt 8: performance, cost and deployment

- `DEFAULT_SEARCH_THRESHOLD` is `0.70` in the shared retrieval implementation and is used consistently by policy and product search unless a bounded caller-supplied threshold overrides it.
- Read-only checks confirmed real `bge-m3` vectors with dimension 1,024 in production (6 policy passages and 13 product descriptions) and in the dedicated database (6 policy passages; no product rows existed for that tenant at the time of this check; subsequent enterprise onboarding added 13 products). RLS is enabled and forced on the vector-bearing business tables, and the tenant policies use the transaction-local `app.tenant_id`.
- The HNSW cosine index `policy_passages_embedding_hnsw_idx` exists in each checked database. `EXPLAIN` on the current six-row policy dataset used the primary-key/bitmap path rather than HNSW; this is expected because the dataset is too small for an approximate-nearest-neighbor index to beat a simple scan. HNSW remains the production-ready index as passage volume grows.
- Vector storage estimate: one `vector(1024)` is approximately 4,096 bytes of raw 32-bit values, so 1,000 vectors are approximately 4 MB before row, TOAST and HNSW index overhead. Actual storage should be measured from PostgreSQL as the corpus grows.
- Workers AI pricing lists `@cf/baai/bge-m3` at $0.0118 per million input tokens. The estimate is `input_tokens / 1,000,000 * $0.0118`; 1,000 one-token inputs would be about $0.0000118, while actual cost depends on passage and product-description token counts. Retrieval uses the existing Neon/Hyperdrive path; no separate vector service was added. [Cloudflare bge-m3 pricing](https://developers.cloudflare.com/workers-ai/models/bge-m3/) and [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)
- Deployment passed for Worker `learn-mcp-step-08`: [https://learn-mcp-step-08.aqsakhan-dev.workers.dev](https://learn-mcp-step-08.aqsakhan-dev.workers.dev), version `8502ccf1-6741-4e23-a544-b7a1ec101862`. The deployment used the configured production D1, shared and dedicated Hyperdrive bindings, SETTINGS KV and Workers AI binding; the temporary deployment secret file contained only `BETTER_AUTH_SECRET` and was removed afterward.
- An unauthenticated MCP initialize request over normal TLS returned HTTP 401 with the expected `WWW-Authenticate` Bearer challenge and protected-resource metadata URL. No business data was returned.

### Manual Claude and ChatGPT verification checklist

For each client, authenticate and select the intended company before testing:

1. Ask a policy question in natural language; confirm a relevant answer includes a document/line citation.
2. Ask an unrelated question; confirm explicit abstention rather than an invented answer.
3. Ask a semantic product question such as a product used for scanning barcodes; confirm a product result and citation/description.
4. Switch to the dedicated enterprise company and repeat a policy question; confirm the tenant-specific result and no shared-company leakage.
5. Attempt `add_policy_document` as a member; confirm the clear 403-style refusal.
6. Confirm policy and product results never contain records from the other company.

Manual Claude and ChatGPT functional verification was subsequently completed, with screenshot evidence committed to the repository. The full Vitest suite also remains blocked by the documented Workerd compatibility-date mismatch: the project requires `2026-12-30`, while the installed local runtime supports only through `2026-12-22`. Dependencies, compatibility dates and runtime flags were not changed.

## Production tenant onboarding

- Root cause: the authenticated Personal Company organization existed in Step 08 D1, but it had no corresponding row in Neon `public.tenants`. `forTenant()` therefore rejected requests before `get_sales_summary` or retrieval SQL ran. The shared and enterprise Hyperdrive connections and connector permissions were healthy.
- The supplied live identity was verified read-only in the configured Step 08 D1: user `aqsa` is an admin member of Personal Company for the onboarding organization. No authentication records were changed.
- The guarded seed workflow now registers a missing organization as shared/HYPERDRIVE inside the same transaction, copies product descriptions and current prices, accepts an exact previously completed seed without overwriting it, and rejects partial or mismatched existing business data. It remains target-guarded and parameterized.
- The embedding runner now supports a single explicit `--org-id` onboarding mode. It reused the approved demo policy fixtures and generated real `bge-m3` vectors only for the new tenant; demo-stockroom and enterprise embeddings were not re-embedded.
- Production onboarding succeeded and the idempotency rerun succeeded. The new tenant contains 5 customers, 3 categories, 13 products, 12 orders, 24 order items, 24 flat-sales rows, 323 units and 3,631.50 historical revenue, plus 3 policy documents, 6 passages, 1,024-dimensional passage vectors and 13 product-description vectors.
- Retrieval verification passed: policy search returned a cited `discounts` line, the unrelated question explicitly abstained, and semantic product search returned `prod-002`. Monthly sales summary returned the expected 12 tenant-scoped rows. Under the new tenant context, demo-stockroom rows were not visible. The demo baseline remains 5/3/13/12/24/24, 323 units and 3,631.50 revenue with 13 embedded products.

## Dedicated Enterprise Verification onboarding

- Step 08 D1 verified `Enterprise Verification` with one admin member before onboarding. Its organization ID is the dedicated tenant identity used below.
- The guarded `seed-company` workflow now accepts `--tier dedicated`. It keeps the shared production owner as the source/routing registry, uses the protected enterprise owner credential only for the dedicated destination, seeds inside a transaction, rejects mismatched partial data and accepts exact reruns without overwriting.
- Dedicated routing is registered as `tier = dedicated` with `database_binding_name = HYPERDRIVE_ENTERPRISE`. The dedicated branch resolved through `forTenant()` as `br-aged-mud-bscfcs09`; the restricted connector was used for verification.
- The dedicated tenant now contains 5 customers, 3 categories, 13 products, 12 orders, 24 order items, 24 flat-sales rows, 323 units and 3,631.50 historical revenue. Real `bge-m3` embeddings were generated only for this tenant: 6 policy passages and 13 product descriptions at dimension 1,024.
- Dedicated verification passed: the admin discount question returned the `discounts` line 2 citation; the Personal Company express-delivery question abstained with no Personal Company citation; semantic product search returned `prod-002`; and the dedicated tenant saw zero Personal Company rows under forced RLS.
- The original Personal Company/demo baseline remained 5 customers, 3 categories, 13 products, 12 orders, 24 order items, 24 flat-sales rows, 323 units and 3,631.50 revenue. The dedicated seed rerun completed idempotently. No earlier tenant embeddings were re-generated.

**What I learned:** I learned how RAG works using BGE-M3 embeddings, pgvector, semantic search, similarity thresholds and document citations.

**What was difficult and how I got past it:** I faced problems with tenant onboarding, missing organization IDs and OAuth company switching. With guidance and Codex debugging, I understood and resolved these issues.

**What I will learn next on my own:** I want to improve my understanding of retrieval accuracy, AI evaluation and secure knowledge-based AI Workers.
