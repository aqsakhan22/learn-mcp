# Step 06 Notes

Live server: https://learn-mcp-step-06.aqsakhan-dev.workers.dev/mcp
Route: On my own
Hours: in class 0 · at home 3 · total 3
Practice: 1 D, 2 D, 3 C, 4 C, 5 D, 6 unanswered, 7 A, 8 C, 9 B, 10 A, 11 D, 12 D, 13 unanswered, 14 D, 15 B — completed through guided revision; initial score 13/15; mistakes reviewed.

## Prompt 1: copied step and authentication database

Step 06 was copied as an independent project from Step 05 using only source
and configuration files. The official Step 06 `README.md` was preserved
unchanged. Step 04 and Step 05 were not modified.

The Worker is configured as `learn-mcp-step-06` with compatibility date
`2026-12-28`. Its D1 authentication database is the dedicated
`learn-mcp-step-06-auth` database. The Step 06 configuration does not reuse
Step 05 resource IDs or secrets.

The Step 06 D1 authentication schema was generated locally with the installed
Better Auth migration APIs and reviewed before remote execution. The remote
database identity was independently confirmed before applying the schema.

Remote initialization results:

- All 37 Better Auth schema statements returned `success: true` with zero
  failures.
- All 15 expected Better Auth application tables were verified:
  `account`, `invitation`, `jwks`, `member`, `oauthAccessToken`,
  `oauthClient`, `oauthClientAssertion`, `oauthClientResource`,
  `oauthConsent`, `oauthRefreshToken`, `oauthResource`, `organization`,
  `session`, `user`, and `verification`.
- The existing Cloudflare internal `_cf_KV` table remains present.
- Table definitions, columns, types, nullability, keys and foreign keys match
  the generated Better Auth schema.
- All 22 explicit indexes were verified, including the composite unique index
  `oauthClientResource_clientId_resourceId_uidx`.
- Foreign-key verification passed with zero violations.
- Implicit indexes were not independently inspected and remain a follow-up
  verification item.
- Remote `PRAGMA integrity_check` was not available: Cloudflare returned error
  7500 (`SQLITE_AUTH`). This is recorded as an unverified limitation, not as a
  passed integrity check.

No additional remote mutations were performed during post-migration
verification. Neon branch creation, Hyperdrive configuration, production data
tools, row-level security and deployment belong to later prompts.

## Prompt 2 architecture approval and Prompt 3 preparation

The approved architecture keeps D1 exclusively for Better Auth and uses Neon
PostgreSQL for business data. Production will use the `step-06` Neon branch;
local development and verification will use `step-06-dev`. The Worker will
connect through Cloudflare Hyperdrive using a least-privilege connector role,
while the owner connection remains restricted to migrations and trusted local
administrator scripts.

The approved design requires transaction-local tenant context through
`set_config('app.tenant_id', $1, true)`, forced row-level security on every
business table, parameterized queries, bounded pagination, transactional order
creation and separate data-matrix/query-level security verification. The
Hyperdrive configuration must have query caching disabled because cached reads
must not mix tenant context or return stale post-write results.

Prompt 3 local preparation now includes:

- migration `006_create_connector_role.sql`, which creates the
  `learn_mcp_step_06_connector` role without storing a password;
- `scripts/verify-connector-role.ts`, a read-only effective-privilege check;
- a password-free `hyperdrive.json` template, protected by the repository's
  `hyperdrive.json` ignore rule.

The connector role is intended to read `staging.flat_sales` for the later
read-only design comparison and to read/write only the five final business
tables. It has no access to intermediate staging tables, schema creation,
TRUNCATE, REFERENCES, TRIGGER, unsafe views, materialized views or executable
`SECURITY DEFINER` functions. The role migration and verifier have not yet been
executed against Neon.

Unresolved limitations and manual gates:

- `public.products` currently has no trusted current-price column. `create_order`
  must wait for an approved price-column migration and trusted price data; it
  will never accept a model-supplied price or infer a current price from
  historical `order_items.unit_price` values.
- `step-06-dev` and `step-06` branch/role verification, connector-password
  setup and Hyperdrive creation require the learner's authenticated Neon and
  Cloudflare terminals. No remote resource creation or database mutation was
  performed during this preparation.
- The installed `cf` CLI supports `cf hyperdrive create --body` and
  `cf hyperdrive edit <id> --caching-disabled`. The current CLI/docs require
  disabling caching with the edit command after creation; the older local guide
  describes caching in the create body.
- The required compatibility date remains `2026-12-28`. The local Workerd and
  Vitest compatibility limitation remains unresolved, and no compatibility flag
  or dependency change was made.

## Prompt 3 development migration attempt

The approved development-only command was run against `step-06-dev`:

```text
npm run db:migrate -- --target step-06-dev
```

Migrations `001_create_flat_sales.sql` through
`005_add_flat_sales_org_id.sql` applied successfully. Read-only verification
confirmed the expected development data:

- `staging.flat_sales`: 24 rows
- customers: 5
- categories: 3
- products: 13
- orders: 12
- order_items: 24
- total quantity: 323
- total sales: 3631.50

Migration `006_create_connector_role.sql` did not apply. PostgreSQL returned
SQLSTATE `42501` (`permission denied to alter role`) because the Neon owner
connection is not permitted to alter the `SUPERUSER` attribute. The migration
runner rolled back the `006` transaction. Read-only verification confirmed that
`schema_migrations` contains only `001` through `005` and that
`learn_mcp_step_06_connector` does not exist.

The connector-role verifier was run and correctly failed with
`Connector role verification failed: role was not found.` No connector
password was created, no production migration was attempted, and no
Hyperdrive configuration was created.

The PostgreSQL client emitted its existing SSL-mode warning about future
`pg` major-version behavior. No SSL configuration was changed automatically.

The migration was corrected after review. The original `ALTER ROLE` statement
was removed because it attempted to change the `SUPERUSER` attribute and was
not permitted by the Neon owner role. The corrected migration creates the role
with the safe attributes, preserves explicit `NOBYPASSRLS`, and refuses to
alter an existing connector role if any unsafe attribute is detected.

The corrected migration was rerun against `step-06-dev` only and applied
successfully. Read-only verification confirmed:

- all six migrations are recorded in `schema_migrations`;
- `rolcanlogin` is true, while `rolsuper`, `rolcreatedb`, `rolcreaterole`,
  `rolinherit` and `rolbypassrls` are false;
- the connector role has no role memberships;
- the connector-role security verifier passed its effective DML, schema,
  TRUNCATE, staging-object, view, materialized-view and `SECURITY DEFINER`
  checks;
- business data remains unchanged: 24 flat rows, 5 customers, 3 categories,
  13 products, 12 orders, 24 order items, 323 units and 3631.50 sales.

`psql` is not installed in the local environment. No connector password was
created during this step. Before Hyperdrive is created, the password must be
entered through a private interactive method that does not place it in command
arguments, shell history, logs or repository files. Actual connector-login
tests remain pending until that password is configured.

### Connector-password attempt

The development-only password procedure passed its preflight checks: the
installed `pg` and `dotenv` packages resolved from the temporary script
context, and the temporary password file used exclusive creation with `600`
permissions. The procedure verified the expected `step-06-dev` Neon branch,
project, owner role, connector attributes and memberships before attempting
the change.

The password was not changed. Neon’s control plane rejected the SCRAM verifier
with HTTP 400 and reported that Neon only supports plaintext passwords for
this role operation. No plaintext password was printed or written to the
repository, and the temporary credential file was removed after each failed
attempt. The effective connector privilege verifier still passes, but actual
connector login and rollback-safe DML/denial tests remain pending until a
secure Neon-supported password-setting method is approved.

### Neon CLI password-reset attempt

The Neon CLI installation and authentication were verified in the learner's
authenticated terminal. The available executable is `neonctl` version
`9.25.0`; its global output options support JSON, and its
`roles reset-password` command accepts an explicit project ID and branch ID.

The protected development-only procedure then attempted the documented reset
for `learn_mcp_step_06_connector` on `step-06-dev`. The CLI rejected the
passwordless SQL-created role before any password was changed. The procedure
reported `Password changed: false`, did not execute the SQL fallback, and did
not modify production.

The protected JSON capture file was created outside the repository with
restrictive permissions and removed after the failed attempt. No development
connector URL was retained because no password was issued. Branch identity,
owner identity, role attributes, memberships and pre-change privilege checks
passed before the CLI call. Actual connector authentication, rollback-safe DML
and denied-operation tests remain pending. The existing read-only
`test:connector-role -- --target step-06-dev` verifier was rerun afterward and
passed. It emitted the existing `pg` SSL-mode warning; no SSL configuration was
changed automatically.

### Development connector password configured

The approved plaintext-initial-password fallback was executed against
`step-06-dev` only. Before mutation, the procedure verified the development
branch and project identity, owner identity, connector role attributes,
memberships, effective role policy and the expected staging table. The owner
connection used certificate-verified TLS with `sslmode=verify-full`.

A strong random temporary plaintext password was generated locally and set on
the existing connector role. The password-bearing SQL was not printed, but it
may be present in database-side statement statistics as an acknowledged Neon
limitation. The temporary password was immediately replaced with a Neon CLI
generated password using `neonctl` 9.25.0. The temporary password was then
verified to reject new connections and was never reused.

The final development connector credential successfully passed actual
authentication, session identity and branch checks, rollback-safe business
DML, denied schema/TRUNCATE/unauthorized-staging operations, business-data
snapshot comparison and role-security checks. The independent
`test:connector-role -- --target step-06-dev` verifier also passed.

The final development connector URL is retained outside the repository in a
mode-600 local file for future Worker testing. The temporary initial-password
file and CLI JSON response file were removed. No production credential or
database was modified; Hyperdrive and Prompt 4 remain pending.

### Prompt 3 production database and connector

The production preflight used `.deploy.vars` with `DATABASE_TARGET=step-06`
and verified owner identity `neondb_owner`, project
`floral-butterfly-56678423` and production branch
`br-ancient-grass-bimop7a1`. The branch initially contained no migration or
business tables.

Migrations `001_create_flat_sales.sql` through
`006_create_connector_role.sql` were applied to `step-06` without changing
their contents. Verification confirmed all six migration records, the
expected staging and normalized business tables, the connector's safe role
attributes, no memberships and the effective least-privilege policy. The
existing `pg` SSL-mode warning was reported; no SSL configuration was changed
automatically.

The production connector used a separate random temporary plaintext password,
which was immediately rotated with `neonctl` 9.25.0. The temporary password
was rejected after rotation. Final production connector authentication,
branch/session identity, rollback-safe DML, denied schema/TRUNCATE/staging
operations, business-data snapshot comparison and independent role
verification all passed. The temporary password and CLI response files were
removed. The final production connector URL is retained outside the
repository in a separate mode-600 local file from the development credential.

### Prompt 3 Hyperdrive binding and local development

The existing production Hyperdrive configuration was created manually through
the Cloudflare Dashboard, not through the repository's official CLI creation
workflow. Its ID is bound in `cloudflare.config.ts` using the installed `cf`
1.0.0 API, and the compatibility date remains `2026-12-28`. The configuration
is `learn-mcp-step-06-prod` with query caching disabled and a 20-connection
origin limit. Query caching disabled was verified through the `cf` CLI; the
CLI reported `caching.disabled=true` for the existing configuration.

The Worker runtime now uses only `HYPERDRIVE.connectionString`. The old
`DATABASE_URL` Worker binding was removed. `DATABASE_URL` remains available
only to the owner-based migration and trusted administration scripts, so
production owner credentials are not a runtime fallback.

`npm run dev` now reads the development connector URL only from the protected
mode-600 file `/private/tmp/step06-dev-connector.env`. Before starting `cf
dev`, it connects without printing the credential and verifies the expected
`step-06-dev` Neon branch ID, the
`learn_mcp_step_06_connector` role and `rolbypassrls=false`. Missing, wrong or
unsafe credentials fail closed. The verified URL is injected only as the
local Hyperdrive development connection string; it is never written to
`cloudflare.config.ts`, committed or used as a production fallback.

Prompt 3 implementation validation passed:

- `npm run typecheck`
- `npm run test:typecheck`
- `npm run build`

The full Vitest suite remains blocked in this environment by the Cloudflare
local worker pool's localhost listener permission (`listen EPERM`); an earlier
run without the injected development binding also correctly failed closed with
`Hyperdrive binding "HYPERDRIVE" must define dev.connectionString`.

## Prompt 4 list and summary tools

Prompt 4 adds two read-only tools. `list_orders` accepts inclusive `from` and
`to` dates, `customerId`, `productId`, a page size capped at 50 and a
base64url cursor. The cursor contains the normalized filters and the last
`(order_date, order_id)` key, so a cursor cannot be reused with different
filters. PostgreSQL performs deterministic keyset pagination in descending
order-date and order-ID order, and the response includes `hasMore`,
`truncated`, `returned`, `pageSize` and `nextCursor` metadata.

`get_sales_summary` groups by month, product or customer, with date filters
and a result limit capped at 50. All totals are calculated in PostgreSQL from
historical `order_items.unit_price * quantity` values. Numeric totals are
returned as strings so precision is not lost when they cross the MCP JSON
boundary. Both tools use the verified company context, explicit `org_id`
predicates in business joins and parameterized SQL; neither accepts an
organization ID from the model.

Added validation:

- `npm run typecheck` passed.
- `npm run test:typecheck` passed.
- `npm run build` passed.
- `npm run test:order-tools -- --target step-06-dev` passed. Its Prompt 4 and
  Prompt 5 fixtures are isolated to the development branch and cleaned up.
- `npm run test:business-tools -- --target step-06-dev` passed.
- `git diff --check` passed.

The full Vitest Worker suite did not pass or fail application assertions: it
stopped during Worker startup because the installed Workerd supports only
through compatibility date `2026-12-22`, while this step must preserve
`2026-12-28`. No compatibility date, dependency or runtime flag was changed.

## Prompt 5 create-order tool

Prompt 5 adds `create_order` with a strict Zod schema. The input accepts only a
bounded item list, customer ID, product IDs, positive integer quantities and an
optional ISO order date. Unexpected organization IDs and unit prices are
rejected; organization identity comes only from the trusted request context.

Migration `007_add_current_product_price.sql` adds the nullable trusted
`products.current_unit_price NUMERIC(12,2)` column on `step-06-dev` only. It
does not populate persistent prices. The tool verifies the customer and every
product under the trusted organization, rejects missing products or missing
current prices as recoverable errors, and never infers prices from historical
orders.

Order creation uses one client and one transaction. It inserts the order and
all order items with explicit tenant predicates, snapshots the trusted current
price into each `order_items.unit_price`, calculates the total in PostgreSQL,
preserves numeric values as strings, commits before returning, and rolls back
on ordinary failures. A failed commit is reported as an uncertain outcome and
is never automatically retried. New orders are not dual-written to
`staging.flat_sales`; `compare_designs` now documents that historical flat
data remains preserved and may differ from live normalized-only orders.

The tool uses the approved write annotations:
`readOnlyHint=false`, `destructiveHint=false`, `idempotentHint=false` and
`openWorldHint=false`.

Prompt 5 validation passed:

- `npm run db:migrate -- --target step-06-dev` applied migration 007 only.
- `npm run test:order-tools -- --target step-06-dev` passed, including
  successful creation, historical price snapshots, invalid inputs, missing
  prices, cross-tenant access, unexpected fields, rollback after a partial
  insertion failure, precision and compare-designs coverage.
- `npm run test:business-tools -- --target step-06-dev` passed, preserving the
  existing business-tool regression behavior.
- `npm run typecheck` passed.
- `npm run test:typecheck` passed.
- `npm run build` passed.
- `git diff --check` passed.

The full Vitest Worker suite remains separately blocked before application
tests run: the installed Workerd supports only through compatibility date
`2026-12-22`, while this step must preserve `2026-12-28`. No compatibility
date, dependency, runtime flag or architectural integration was changed, and
the blocked Worker suite is not claimed as passed.

No production business data was accessed, no production migration was run, no
cloud resource was created, and nothing was deployed, committed or pushed.
Prompt 6 implementation is complete on `step-06-dev`; production was not
accessed and Prompt 7 has not started.

## Prompt 6: forced RLS and tenant-safe transactions

Migration `008_enable_tenant_rls.sql` was applied to `step-06-dev` only. It
enables and forces RLS on `public.customers`, `public.categories`,
`public.products`, `public.orders`, `public.order_items` and
`staging.flat_sales`. One `TO PUBLIC` policy per table uses the same
transaction-local condition for `USING` and `WITH CHECK`:
`org_id = current_setting('app.tenant_id', true)`. An absent setting therefore
fails closed. Migrations 001–007 were not changed.

The Worker now uses one `forTenant` helper for all business tools. It opens a
single transaction, sets `app.tenant_id` with parameterized `set_config`, runs
all queries on the same client, commits or rolls back safely, closes the
connection and reports uncertain commit outcomes without retrying. `create_order`
no longer owns a competing transaction; `compare_designs` uses the helper's
repeatable-read, read-only transaction. Trusted company identity still comes
only from the verified MCP request context, never from tool arguments.

The development connector verifier still passes: the connector has no
`BYPASSRLS`, unsafe role memberships, schema privileges or `TRUNCATE` rights,
and no access to unsafe staging objects, views, materialized views or executable
`SECURITY DEFINER` paths. Existing records-not-found behavior remains generic
and business errors do not expose credentials, SQL values or raw database
errors.

Security verification completed on `step-06-dev`:

- `npm run test:tenant-isolation -- --target step-06-dev` passed using the real
  connector and unique tenants. Overlapping identifiers were isolated across
  all final business tables; cross-tenant inserts were rejected, hidden
  updates/deletes affected zero rows, and missing tenant context returned no
  rows. All fixtures rolled back.
- The matrix caught the planted `WITH CHECK true` policy experiment and the
  no-context query experiment. The matrix intentionally could not detect a
  missing `org_id` predicate because RLS masked it; `npm run test:tenant-queries`
  separately caught that planted query bug. All planted experiments were
  disposable and removed by rollback.
- `npm run test:tenant-constraints -- --target step-06-dev` passed, and the
  demo-stockroom snapshot remained unchanged.
- `npm run demo:flat-sales -- --target step-06-dev` passed; every anomaly
  transaction rolled back.
- `npm run test:business-tools -- --target step-06-dev` and
  `npm run test:order-tools -- --target step-06-dev` passed after adapting
  their transaction assumptions.

The owner seed path now reads the demo tenant under its tenant context and
writes the destination under the destination context with parameterized
inserts. This is required by forced RLS; an owner-side cross-tenant
`INSERT ... SELECT` would fail the policy. No company seed was executed during
Prompt 6.

Static validation passed: `npm run typecheck`, `npm run test:typecheck`,
`npm run build`, `npm run test:tenant-queries` and `git diff --check`. The full
Worker/Vitest suite remains unverified because the installed Workerd runtime
rejects required compatibility date `2026-12-28` (local support stops at
`2026-12-22`). No dependency, compatibility date or runtime flag was changed.
## Prompt 6 final security review

Read-only catalog verification on `step-06-dev` returned PASS for all six
business tables: RLS is enabled and forced, and each policy has both
`USING (org_id = current_setting('app.tenant_id', true))` and the identical
`WITH CHECK` condition. The connector has no effective TRUNCATE privilege,
no application-schema unsafe view or materialized-view access, and no
executable application `SECURITY DEFINER` function. PostgreSQL system catalog
views remain visible as normal database metadata; no application business view
was exposed.

The owner role initially retained effective TRUNCATE because it owns the
business tables. FORCE RLS did not remove that privilege. Migration 009 now
revokes TRUNCATE explicitly while preserving ownership, so both roles pass the
effective privilege and operation-denial checks.

The business tools use `forTenant` with trusted company context, one client and
transaction-local cleanup. Missing and cross-tenant customer/product lookups
return the same not-found messages. Production business-tool errors do not
return raw database errors, credentials, SQL parameters or business rows.
`src/sign-up.ts` was hardened: provider failures now produce safe status-based
messages, while logs contain only status and error-type metadata. Raw Better
Auth responses and exception messages are no longer forwarded to clients.

Final experiment evidence: the temporary `WITH CHECK true` policy admitted an
unauthorized write and the matrix caught it; a query without `forTenant` had no
tenant context and returned no rows; a query missing `org_id` was intentionally
masked by RLS and the independent query-level check caught it. All policies,
queries and fixtures used for experiments were disposable or rolled back, and
the demo dataset remained unchanged.

The Vitest loader now reuses the protected development connector file, verifies
the expected branch, connector role and `NOBYPASSRLS`, and injects the value
only into the local test process. The previous missing-Hyperdrive error is
resolved. Vitest now reaches Worker startup but remains BLOCKED solely because
Workerd supports only through `2026-12-22`, while the required compatibility
date is `2026-12-28`. No workaround was applied.
The development `.dev.vars` now contains a non-empty `BETTER_AUTH_SECRET`;
its value was not displayed, and the missing-secret warning is resolved.

## Prompt 7 production migration verification

The production owner and connector connections were verified with
certificate-verified TLS (`sslmode=verify-full`). The production target is
`step-06`, branch `br-ancient-grass-bimop7a1`, and the verified roles are
`neondb_owner` and `learn_mcp_step_06_connector`.

The migration runner skipped migrations 001–006 and applied exactly these
pending migrations:

- `007_add_current_product_price.sql`
- `008_enable_tenant_rls.sql`
- `009_revoke_business_truncate.sql`

The final migration history contains 001–009. All six business tables have
RLS enabled and forced, with the `step06_tenant_isolation` policy using the
transaction-local `app.tenant_id` for both `USING` and `WITH CHECK`. The
connector remains `NOBYPASSRLS` and has no unsafe view, materialized-view or
`SECURITY DEFINER` function access.

Effective privilege checks and twelve rollback-safe TRUNCATE denial tests
passed for both owner and connector across all six business tables. The owner
retains ordinary business DML but no effective TRUNCATE grant; ownership still
allows the owner to grant privileges back deliberately. The connector has
CRUD on the five normalized tables and SELECT-only access to
`staging.flat_sales`.

The production isolation test used two unique temporary tenants in a single
connector transaction. Positive reads worked, cross-tenant reads returned no
rows, cross-tenant inserts were rejected with SQLSTATE `42501`, cross-tenant
updates/deletes affected zero rows, missing tenant context failed closed, and
tenant context was empty after both commit and rollback. All temporary rows
were rolled back. Empty context is represented by an empty custom setting on
this PostgreSQL runtime; it does not match any organization and remains
fail-closed.

The pre-migration baseline remained unchanged: 5 customers, 3 categories, 13
products, 12 orders, 24 order items, 24 flat-sales rows, 323 units and
`3631.50` historical revenue. All existing row snapshots matched their
pre-migration hashes, and all 13 existing products still have NULL
`current_unit_price` values. No persistent production test data was created.

The connector-role verifier and query-level tenant predicate check passed.
The current Codex shell is not authenticated to Cloudflare, so Worker
existence and secret-binding status were not independently queried here.
Cloudflare account/Hyperdrive/D1 metadata had been verified manually before
this batch. Production `BETTER_AUTH_SECRET` configuration and Worker
deployment remain pending; no secret was configured and no deployment was
performed.

The rollback-safe TRUNCATE experiment revoked TRUNCATE from PUBLIC,
`neondb_owner` and the connector for all final tables and `staging.flat_sales`.
Both roles then reported no effective TRUNCATE privilege; rollback restored the
owner privilege. Migration 009 made the revoke permanent without changing
ownership:

```sql
REVOKE TRUNCATE ON public.customers, public.categories, public.products,
  public.orders, public.order_items, staging.flat_sales
  FROM PUBLIC, CURRENT_USER, learn_mcp_step_06_connector;
```

This keeps ownership unchanged and removes only TRUNCATE grants. It must be
approved, numbered as a new migration and verified with effective privileges
and denied-operation tests before Prompt 7.
## Prompt 6 final remediation

The previous report's links were a reporting mistake: the documentation files
are [NOTES.md](NOTES.md) and [HANDOVER.md](HANDOVER.md) inside this Step 06
directory. No root-level `NOTES.md` or `HANDOVER.md` was changed.

Migration `009_revoke_business_truncate.sql` was applied to `step-06-dev` only
after verifying `DATABASE_TARGET=step-06-dev`, `current_user=neondb_owner`
and the expected development branch. Migrations 001–008 and table ownership
were preserved.

Effective privilege and operation checks passed for both actual roles across
all six business tables. The owner retains SELECT, INSERT, UPDATE and DELETE,
while TRUNCATE is false. The connector retains SELECT, INSERT, UPDATE and
DELETE on the five final business tables, SELECT-only access to
`staging.flat_sales`, and no TRUNCATE privilege. Rollback-safe real TRUNCATE
attempts were denied for both roles.

The owner remains an administrator and can intentionally grant TRUNCATE back
later. The Worker must never use owner credentials; it uses only the connector
through Hyperdrive.

All approved development checks passed after migration 009: connector-role
verification, tenant-isolation matrix, tenant constraints, business tools,
order tools, flat anomaly demonstrations, query-level checks, typecheck,
test:typecheck, build and `git diff --check`. The demo dataset remained
unchanged and all temporary fixtures rolled back.

The development `.dev.vars` secret is now configured, ignored by Git and mode
600. Its value was not displayed or modified by Codex.

Vitest loads and verifies the protected development connector, but the full
suite remains blocked before tests execute because Workerd supports only
through compatibility date `2026-12-22`, while Step 06 requires `2026-12-28`.
No dependencies, compatibility date or runtime flags were changed. Prompt 7
has not started.

## Final production and client verification

The Step 06 Worker was deployed at the live URL above. Production migrations
001–009, the restricted connector role, forced RLS, tenant-isolation checks and
the production seed were completed and verified. The authenticated company
received its copied six-table dataset, and the trusted Barcode Scanner price
was set to `145.00` only for that company.

ChatGPT and Claude OAuth testing passed for pagination, sales summaries and
order creation. The two intentional test orders were `290.00` and `435.00`.
The final production totals are 14 orders, 26 order items, 328 units and
`4356.50` revenue. The demo company and historical `staging.flat_sales` data
remain unchanged.

Hyperdrive evidence showed 56 queries, reported latency of 7 ms, zero reported
errors, zero cache hits and caching disabled. The required root screenshots
`claude.png` and `chatgpt.png`, plus supporting pagination and Hyperdrive
screenshots, were verified as valid PNG evidence. Before submission, crop any
fictional customer names or opaque pagination cursors that should not be
public in the fork.

The work-checker self-test passed 38/38 checks. The saved Step 06 checker
report records the known local Workerd compatibility-date limitation: the
normal Vitest Worker suite cannot start because the installed runtime supports
only through `2026-12-22`, while this step requires `2026-12-28`. The full test
suite is therefore not claimed as passed.

Remaining submission actions are learner-owned: review the saved checker
exceptions, commit the final documentation and screenshots, create and push
the `step-06-done` tag, push the fork, and update the submission form. No
secret, credential or connection string belongs in the commit.

The learner independently verified the deployed `/mcp` endpoint with `curl`
on 29 December 2026 at 09:39:04 GMT using normal TLS certificate validation.
The unauthenticated MCP `initialize` request returned HTTP/2 401 with the
expected OAuth Bearer challenge and the correct OAuth resource metadata URL.
`WWW-Authenticate` was exposed through `Access-Control-Expose-Headers`, and
the JSON-RPC error was `-32000` for a missing authorization header. No
unauthorized business data was returned.

## Reflection

- What I learned: I learned how tenant isolation works at the database level and how SQL queries, Row-Level Security (RLS), and tenant context help prevent unauthorized access to another company's data. I also learned about Hyperdrive, pagination, and database transactions.
- What was hard, and how I got past it: I initially found database roles, permissions, and tenant isolation confusing. I improved my understanding through practical examples, guided explanations, and testing the security implementation.
- What I will learn next on my own: I would like to implement tenant isolation and secure read/write tools in another MCP server independently, with less AI assistance.
