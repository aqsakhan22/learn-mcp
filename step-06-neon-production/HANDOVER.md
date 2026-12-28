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
| 3. Add branches, connector role and Hyperdrive | Partially complete. Neon branches, migrations 001–006 and connector credentials are complete. Hyperdrive creation and binding remain. |
| 4. Build list and summary tools | Not started. |
| 5. Build `create_order` | Not started. A trusted current product-price design is still required. |
| 6. Add row-level security and security tests | Not started. The approved plan includes transaction-local tenant context, RLS, data matrix tests and query-level checks. |
| 7. Deploy and test | Not complete. Production migrations and credentials are ready, but Hyperdrive, deployment and Claude/ChatGPT testing remain. |

The repository README is the source of truth for the exact prompt sequence.

## Cloud and database identifiers

### Cloudflare

- Worker name: `learn-mcp-step-06`
- Worker URL is not yet available; deployment has not occurred.
- D1 authentication database: `learn-mcp-step-06-auth`
- D1 database ID: `c781b8b5-0cf2-4305-b319-8962b06b248b`
- D1 is used only for Better Auth data.
- `cloudflare.config.ts` still has the D1 binding and secret bindings, but no
  Hyperdrive binding yet.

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

`hyperdrive.json` is ignored and currently contains the production Neon host,
database, connector role, a password placeholder and:

```json
"caching": { "disabled": true }
```

No password is stored in the repository. No Hyperdrive resource exists yet.
The official repository guide is
[docs/cloudflare-cli-with-your-agent.md](../docs/cloudflare-cli-with-your-agent.md),
section “Hyperdrive: the command you run”.

On the home MacBook:

1. Open `hyperdrive.json` locally and replace only the password placeholder
   with the production connector password from the protected local credential
   store. Do not paste it into chat or source code.
2. In the Step 06 directory, with Cloudflare authentication active, run:

   ```bash
   npx cf hyperdrive create --body "$(cat hyperdrive.json)"
   ```

3. Provide only the returned Hyperdrive ID for review.
4. Bind that ID in `cloudflare.config.ts` using the installed `cf` config API.
   Verify the exact binding syntax before editing; do not guess it.
5. Disable caching explicitly with the installed CLI if creation does not
   preserve the request body setting:

   ```bash
   npx cf hyperdrive edit <HYPERDRIVE_ID> --caching-disabled
   ```

6. Move the Worker from direct `DATABASE_URL` access to the Hyperdrive
   binding as required by the README. Remove the temporary deployed
   `DATABASE_URL` secret only after the Hyperdrive path is verified.
7. Delete `hyperdrive.json` after the ID is recorded and the binding is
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

Implement `list_orders` with strict filters and cursor pagination, and
`get_sales_summary` with bounded month/product/customer summaries. Use the
connector/Hyperdrive path and keep responses small.

### Prompt 5

Implement `create_order` with strict validation, a transaction and trusted
current product prices. The current `products` schema has no trusted current
price column. Do not accept a model-supplied price or infer a current price
from historical `order_items.unit_price`; obtain approval for the required
price-data migration/design first.

### Prompt 6

Implement forced RLS on all business tables, the `forTenant` transaction
helper, transaction-local tenant context and identical not-found behavior.
Add the official security-gap protections and tests:

- data matrix test through the connector role;
- planted `WITH CHECK` bug caught by the matrix;
- planted query-outside-`forTenant` bug caught by the matrix;
- planted query missing `org_id` filter, which the matrix cannot catch;
- separate query-level check that catches the missing-filter bug;
- remove all planted bugs after verification.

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
