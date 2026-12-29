# Step 06 Handover

This handover records the verified state of `step-06-neon-production` for
continuing on another MacBook. It contains no passwords, connection strings,
API keys, authentication secrets or tokens.

## Current position

Step 06 is the copied, independent successor to Step 05. Step 04 and Step 05
were not modified. The official Step 06 `README.md` is preserved unchanged.

| Official prompt | Status |
| --- | --- |
| 1. Copy the step and initialize authentication | Complete. Step 06 source/config was copied, the dedicated D1 schema was initialized and verified. |
| 2. Plan production data access | Complete as an approved architecture and documented in `NOTES.md`. |
| 3. Add branches, connector role and Hyperdrive | Complete. Neon branches, migrations 001–006, connector credentials, the existing production Hyperdrive and the local Hyperdrive binding are verified. |
| 4. Build list and summary tools | Complete. `list_orders` and `get_sales_summary` use bounded, tenant-scoped, parameterized PostgreSQL queries with pagination and aggregation tests on `step-06-dev`. |
| 5. Build `create_order` | Complete. Strict validation, trusted current-price snapshots, transactional writes, rollback coverage and approved write annotations are implemented and tested on `step-06-dev`. |
| 6. Add row-level security and security tests | Complete on `step-06-dev`; migration 008, tenant transactions, matrix and query-level checks passed. |
| 7. Deploy and test | Not complete. Production migrations and credentials are ready, but Hyperdrive, deployment and Claude/ChatGPT testing remain. |

The repository README is the source of truth for the exact prompt sequence.

## Cloud and database identifiers

### Cloudflare

- Worker name: `learn-mcp-step-06`
- Worker URL is not yet available; deployment has not occurred.
- D1 authentication database: `learn-mcp-step-06-auth`
- D1 database ID: `c781b8b5-0cf2-4305-b319-8962b06b248b`
- D1 is used only for Better Auth data.
- `cloudflare.config.ts` has the D1, Hyperdrive and authentication bindings.

### Neon

- Project ID: `floral-butterfly-56678423`
- Development branch: `step-06-dev`
- Development branch ID: `br-polished-sea-bijfzl90`
- Production branch: `step-06`
- Production branch ID: `br-ancient-grass-bimop7a1`
- Connector role on both branches: `learn_mcp_step_06_connector`

Do not use Step 05 branch IDs, D1 IDs, secrets or connector credentials.

## Authentication database status

The Step 06 D1 authentication schema was generated locally with Better Auth's
installed migration APIs and applied remotely using the approved `cf d1 raw`
workflow. All 37 statements succeeded. Verification confirmed all 15 expected
Better Auth tables, 22 explicit indexes, the composite unique index and zero
foreign-key violations. The existing Cloudflare `_cf_KV` table remains.

Remote D1 `PRAGMA integrity_check` could not be completed because Cloudflare
returned `SQLITE_AUTH`; this remains documented as an unverified limitation.

## Neon migration and data status

Migrations 001–006 were applied successfully to both `step-06-dev` and
`step-06`. Migration contents were not modified during production execution.

Verified baseline data on both branches:

- `staging.flat_sales`: 24 rows
- customers: 5
- categories: 3
- products: 13
- orders: 12
- order_items: 24
- total quantity: 323
- total sales: 3631.50

Migration 006 creates the existing connector role with safe attributes and
explicit `NOBYPASSRLS`. The role has no unsafe memberships, no schema-change
rights, no `TRUNCATE` right and no access to intermediate staging tables,
unsafe views, materialized views or executable `SECURITY DEFINER` functions.
The independent connector-role verifier passed on both branches.

## Connector password history

The following approaches were attempted only on development before the final
workflow was approved:

1. A locally generated SCRAM verifier was rejected by Neon's control plane;
   Neon requires plaintext password management for this operation.
2. `neonctl roles reset-password` against the passwordless SQL-created role
   was rejected before changing the password.
3. The approved fallback succeeded: generate a strong temporary plaintext
   password locally, set it on the existing role through the owner connection,
   immediately rotate it with `neonctl roles reset-password`, verify the old
   password is rejected, then run the full connector tests.

The same successful workflow was completed separately for production. It
preserved the existing role, grants, memberships and security attributes.
Both development and production final connector URLs are retained outside the
repository in separate mode-600 files. Their values must never be copied into
this handover, chat, source code or Git.

The initial plaintext SQL password may appear in database-side statement
statistics. This is an acknowledged limitation of the approved fallback. Do
not reuse either temporary password.

## Architecture and security decisions

- D1 remains exclusively the authentication database.
- Neon PostgreSQL stores business data.
- The owner role runs migrations and trusted local administration.
- The connector role is the Worker-facing least-privilege role.
- `NOBYPASSRLS` is mandatory.
- Every future business-table policy must use forced RLS with both `USING`
  and `WITH CHECK`.
- Tenant context must be set with `set_config('app.tenant_id', $1, true)`
  inside a transaction for each request.
- Tools must derive the organization from verified authentication context,
  never from model arguments.
- Queries remain parameterized and must include tenant scoping.
- `TRUNCATE`, unsafe views, materialized views and `SECURITY DEFINER` escape
  paths must remain unavailable to the connector.
- Hyperdrive query caching must remain disabled because cached responses must
  not cross transaction-local tenant context.

## Hyperdrive state and remaining setup

The existing production Hyperdrive configuration was created manually through
the Cloudflare Dashboard rather than through the official CLI creation
workflow. Its ID is bound in `cloudflare.config.ts`. Query caching is disabled
and this was verified through the `cf` CLI.

`hyperdrive.json` remains ignored and contains the production Neon host,
database, connector role, a password placeholder and:

```json
"caching": { "disabled": true }
```

No password is stored in the repository. The existing Hyperdrive resource is
already bound; `hyperdrive.json` is retained only as the ignored creation
request record until the learner removes it.
The official repository guide is
[docs/cloudflare-cli-with-your-agent.md](../docs/cloudflare-cli-with-your-agent.md),
section “Hyperdrive: the command you run”.

On the home MacBook:

1. Open `hyperdrive.json` locally and replace only the password placeholder
   with the production connector password from the protected local credential
   store. Do not paste it into chat or source code.
2. If the resource ever needs to be recreated with explicit approval, in the
   Step 06 directory, with Cloudflare authentication active, run:

   ```bash
   npx cf hyperdrive create --body "$(cat hyperdrive.json)"
   ```

3. Provide only the returned Hyperdrive ID for review.
4. Bind that ID in `cloudflare.config.ts` using the installed `cf` config API.
   The current binding is already configured as `HYPERDRIVE`.
5. Disable caching explicitly with the installed CLI if creation does not
   preserve the request body setting:

   ```bash
   npx cf hyperdrive edit <HYPERDRIVE_ID> --caching-disabled
   ```

6. The Worker now uses only `HYPERDRIVE.connectionString`; `DATABASE_URL`
   remains for owner-based migration and trusted administration scripts only.
7. `npm run dev` verifies the protected development connector file,
   development branch and restricted role before starting local Cloudflare
   development. It never falls back to production or owner credentials.
8. Delete `hyperdrive.json` after the ID is recorded and the binding is
   configured.

### Safer CLI input assessment

The official `cf` guide uses `--body "$(cat hyperdrive.json)"`. This keeps the
password out of shell history and chat, but the expanded JSON can briefly be
visible as a process argument to local process inspection tools. Before
execution, inspect the installed `cf hyperdrive create --help` for a supported
file or stdin input. Prefer that method if available. If `--body` is the only
supported input, run it in a private terminal with shell tracing disabled,
avoid shared process inspection, never log the command output, and delete the
credential-bearing file immediately after creation. Do not invent an
unsupported `--password-stdin` option.

## Remaining implementation work

### Prompt 4

Complete. `list_orders` has strict date, customer and product filters,
deterministic keyset pagination, filter-bound cursors and bounded responses.
`get_sales_summary` has bounded month/product/customer summaries using
historical order-item prices and PostgreSQL numeric aggregation. The dedicated
development-branch database tests passed and roll back their fixtures.

The full Worker/Vitest suite remains blocked before test execution by the
installed Workerd runtime rejecting compatibility date `2026-12-28` because it
supports only through `2026-12-22`.

### Prompt 5

Complete. `007_add_current_product_price.sql` adds a nullable
`products.current_unit_price NUMERIC(12,2)` column on `step-06-dev` only; no
persistent prices were populated. `create_order` rejects unexpected fields,
uses only trusted tenant context, validates the customer and all products,
rejects missing current prices, snapshots trusted prices into order items and
performs the order plus all items in one transaction on one client. Ordinary
failures roll back; uncertain commit outcomes are surfaced without retries.

The development database tests cover success, historical price snapshots,
invalid customer/product/quantity, missing prices, cross-tenant access,
unexpected fields, partial-insert rollback, financial precision, annotations,
and existing business-tool regressions. New orders are not dual-written to
`staging.flat_sales`; `compare_designs` explains the preserved historical flat
dataset versus live normalized data.

Validation passed for `typecheck`, `test:typecheck`, `build`,
`test:order-tools -- --target step-06-dev`,
`test:business-tools -- --target step-06-dev` and `git diff --check`.
The full Worker/Vitest suite remains blocked before application tests by the
known Workerd compatibility-date limitation. Prompt 6 is now complete on
`step-06-dev`; Prompt 7 has not started.

### Prompt 6

Implemented forced RLS on all business tables, the `forTenant` transaction
helper and transaction-local tenant context. The production Worker uses the
helper for every business tool, and `create_order` no longer has a competing
transaction. `compare_designs` uses a read-only repeatable-read transaction.

Migration 008 was applied to `step-06-dev` only. The connector-role verifier,
tenant isolation matrix, query-level check, tenant-constraint verifier,
flat-anomaly demonstration, business-tool tests, order-tool tests, typechecks,
build and diff check passed. The matrix used unique rollback-scoped tenants,
verified missing-context fail-closed behavior and detected the three official
planted-bug experiments. Production was not accessed.

The owner seed script was adapted to set the source and destination tenant
contexts separately and use parameterized inserts because forced RLS prevents
cross-tenant `INSERT ... SELECT` under the owner connection. No seed was run.

The original security-gap requirements remain in force:

- data matrix test through the connector role;
- planted `WITH CHECK` bug caught by the matrix;
- planted query-outside-`forTenant` bug caught by the matrix;
- planted query missing `org_id` filter, which the matrix cannot catch;
- separate query-level check that catches the missing-filter bug;
- remove all planted bugs after verification.

### Prompt 6 final readiness review

Read-only checks on `step-06-dev` confirmed all six business tables have both
RLS enabled and forced. Every policy has the expected `USING` and `WITH CHECK`
expression based on transaction-local `app.tenant_id`, and the connector has
no access to application-schema unsafe views, materialized views or executable
`SECURITY DEFINER` functions.

The connector and owner now have no effective `TRUNCATE` privilege after
approved migration 009. FORCE RLS alone did not remove the owner's privilege;
the explicit ACL revoke did. The owner remains able to intentionally grant it
back, so the Worker must never use owner credentials.

The business tools all use `forTenant` with the verified request company,
one transaction client and cleanup. Missing and cross-tenant customer/product
lookups use the same not-found responses. Production source tools redact raw
database failures, and `src/sign-up.ts` now maps provider failures to safe
status-based messages while logging only status/error-type metadata.

The three planted-bug results are recorded: a temporary `WITH CHECK true`
policy admitted a cross-tenant write and was rolled back; a no-context query
returned no tenant rows and was caught; a missing `org_id` predicate was
correctly masked by RLS and was caught by the separate query-level check. No
planted policy, query or fixture remains.

The Vitest loader now reuses the protected development connector file, verifies
the expected branch, role and `NOBYPASSRLS`, and injects the URL only into the
local test process. The missing Hyperdrive binding error is resolved. Vitest
now reaches Worker startup but remains blocked solely by Workerd rejecting
required compatibility date `2026-12-28` because it supports only through
`2026-12-22`.
The development `.dev.vars` now contains a non-empty `BETTER_AUTH_SECRET`;
the value was not printed or modified, and the missing-secret warning is gone.

The rollback-safe TRUNCATE experiment showed that revoking TRUNCATE from
PUBLIC, `neondb_owner` and the connector makes both roles report false for all
six business tables; rollback restores the owner's true privilege. This result
was made permanent by migration 009:

```sql
REVOKE TRUNCATE ON public.customers, public.categories, public.products,
  public.orders, public.order_items, staging.flat_sales
  FROM PUBLIC, CURRENT_USER, learn_mcp_step_06_connector;
```

This preserves ownership and other grants. It must be applied as a new
numbered migration and followed by effective privilege and denied-operation
checks.

### Prompt 7

After Hyperdrive and Prompt 4–6 are complete:

- verify the production branch and apply any later approved migrations;
- configure the Worker production secrets without exposing values;
- deploy `learn-mcp-step-06`;
- verify `/mcp`;
- test paging, summaries and order creation in Claude and ChatGPT;
- confirm requests use Hyperdrive;
- add `claude.png` and `chatgpt.png` with private information cropped;
- finish `NOTES.md`, including the required independent reflection;
- run the complete checklist;
- create the `step-06-done` tag and push through GitHub Desktop;
- submit through the official form.

## Runtime and dependency limitations

The required compatibility date is `2026-12-28`. The local Workerd/Vitest
runtime previously supported only an earlier maximum date, so local Worker
tests may fail before application code runs. Do not silently lower the date,
add `nodejs_compat`, force dependency overrides or upgrade dependencies
without approval. This blocker is unresolved.

Current important versions:

- `cf`: 1.0.0
- `@cloudflare/vite-plugin`: 2.0.3
- `@cloudflare/vitest-plugin`: 1.11.3
- `better-auth`, `@better-auth/mcp`, `@better-auth/cimd`: 1.7.31
- `pg`: 8.23.1
- `tsx`: 4.23.16
- `typescript`: 7.0.2
- `vitest`: 4.1.12

The existing `pg` SSL warning about future `sslmode=require` semantics is
documented. The temporary password procedures used `sslmode=verify-full`; do
not change project configuration automatically.

## Home MacBook setup

1. Clone or pull the repository and work in
   `step-06-neon-production/`.
2. Run `npm install` using the committed `package.json` and lockfile.
3. Confirm the installed tools:

   ```bash
   node --version
   npm --version
   npx cf --version
   neonctl --version
   ```

4. Authenticate Neon with the browser flow if needed:

   ```bash
   neonctl login
   ```

5. Verify Neon project/branch access without printing credentials.
6. Authenticate Cloudflare using the installed CLI workflow and verify with
   `npx cf auth whoami`. Do not transfer Cloudflare credentials from the old
   machine; authenticate again.
7. Recreate or securely transfer the ignored environment files:

   - `.dev.vars`: `DATABASE_TARGET=step-06-dev`, development owner
     `DATABASE_URL`, local `BETTER_AUTH_SECRET` and any required local values.
   - `.deploy.vars`: `DATABASE_TARGET=step-06`, production owner
     `DATABASE_URL` and deployment-only local values.

   Keep both files mode `600`. Never print their contents. Do not replace the
   owner `DATABASE_URL` with a connector URL.
8. Securely transfer or recreate the separate connector URL files only if
   needed for local testing:

   - `/private/tmp/step06-dev-connector.env`
   - `/private/tmp/step06-prod-connector.env`

   Prefer recreating them through Neon credential rotation rather than sending
   secrets through chat, email or an unencrypted file transfer.
9. Do not transfer `~/.config/neon/credentials.json`; run `neonctl login`
   again on the new MacBook.
10. Run static checks before further implementation:

   ```bash
   npm run typecheck
   npm run test:typecheck
   npm run build
   git diff --check
   ```

   Treat Worker/Vitest compatibility-date failures as the known blocker.

## Git checkpoint

The following are the Step 06 files required for a checkpoint, subject to a
final review:

- `README.md` (preserved official instructions)
- `HANDOVER.md`
- `NOTES.md`
- `.dev.vars.example`
- `cloudflare.config.ts`
- `package.json` and `package-lock.json`
- `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`
- `db/migrations/001` through `006`
- all `src/` files
- all `scripts/` files
- all `test/` files
- `.neon` only if it contains no credentials and is intentionally part of the
  project configuration; inspect it before staging

Do not stage or transfer these private/local files:

- `.dev.vars`
- `.deploy.vars`
- any edited credential-bearing `hyperdrive.json`
- `/private/tmp/step06-dev-connector.env`
- `/private/tmp/step06-prod-connector.env`
- Neon CLI credentials under `~/.config/neon/`
- Cloudflare CLI credentials or local state
- `node_modules/`, `.cloudflare/`, `.wrangler/` or build output

## Safe checkpoint assessment

The Step 06 implementation is suitable for a local checkpoint after reviewing
the staged file list and confirming no ignored credential file is staged.
The current working tree reports the new Step 06 folder as untracked because
this step has not yet been committed. A checkpoint commit must contain only
the source/configuration/tests/documentation listed above. It must not include
credentials, connection strings, Hyperdrive passwords, local CLI state or
generated output.
## Prompt 6 final remediation

Migration `009_revoke_business_truncate.sql` is applied to `step-06-dev`.
The target and migration owner were verified first. Both actual owner and
connector connections report TRUNCATE false across all six business tables,
and rollback-safe real TRUNCATE attempts were denied. Existing DML remains:
the owner retains SELECT/INSERT/UPDATE/DELETE everywhere; the connector retains
those four privileges on the five final tables and SELECT-only access to
`staging.flat_sales`. Ownership was not changed. The owner can still
intentionally grant privileges back, so the Worker must never use owner
credentials.

All Prompt 6 development checks passed again after migration 009. The earlier
root-level NOTES/HANDOVER references were only a reporting mistake; only the
Step 06 files were changed. `.dev.vars` now contains the local secret, is
ignored by Git and has mode 600. No secret was printed or modified.

The protected connector loader is fixed. The full Vitest suite now reaches
Worker startup but remains blocked solely by the unchanged Workerd maximum
compatibility date `2026-12-22` versus the required `2026-12-28`. No
dependency, compatibility date or runtime flag was changed.
