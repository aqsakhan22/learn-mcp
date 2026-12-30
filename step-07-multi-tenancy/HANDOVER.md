# Step 07 handover

## Checkpoint

Step 07 is complete through Prompt 8 deployment and live ChatGPT verification.
The dedicated tenant routing fix was deployed successfully. This checkpoint
contains the code, tests, documentation and screenshot evidence; no
`step-07-done` tag has been created.
Step 06 was preserved.

Completed prompts:

- Prompt 1: copied/configured Step 07 and provisioned its D1, Neon branches,
  restricted connectors and shared/enterprise Hyperdrive configurations.
- Prompt 2: wrote `TENANCY.md`; selected Pool/shared RLS by default and
  Silo/dedicated Neon for enterprise tenants.
- Prompt 3: added trusted tenant context, membership/role refresh and scoped
  key, object-name and background-envelope helpers.
- Prompt 4: added tenant routing, migration 010 and `db:migrate:tenants`;
  dedicated enterprise database and Hyperdrive are configured.
- Prompt 5: completed company tools, migration 011 with settings RLS, tenant-
  scoped SETTINGS KV cache and Better Auth member operations. The inherited
  Step 06 connector paths were corrected, shared production migrations 010–011
  were applied after an identity/baseline check, and focused checks passed.
- Prompt 6: documented the optional per-company OIDC design using the existing
  Better Auth organization authority and trusted tenant context. No identity
  provider, paid SSO service, credential or remote resource was provisioned.
  The Step 04 distinction, two-organization behavior and mandatory SSO review
  evidence are recorded in `TENANCY.md`.
- Prompt 7: added `test/tenancy/whole-server-isolation.test.ts`, extended the
  development isolation runner for shared/dedicated routing and whole-server
  tenant checks, and wired the existing enterprise connector into local dev and
  Vitest without provisioning resources.
- Prompt 8: created and verified the Enterprise Verification company through
  the existing Better Auth organization flow, assigned the existing user the
  `admin` role, added dedicated `HYPERDRIVE_ENTERPRISE` routing, and seeded
  one isolated enterprise customer, product and order totaling `$51.75`.
- Prompt 8 live verification: ChatGPT listed both organizations, reconnected
  specifically as Enterprise Verification, read settings, and verified the
  dedicated tenant's business path after the routing fix.
- Prompt 8 live verification also passed in Claude: cross-company order access
  was refused, and a non-admin member received the expected HTTP 403 when
  calling `update_company_settings`.
- Routing fix: all five routed business tools now pass both shared and
  enterprise Hyperdrive bindings to `forTenant`; handler regression coverage
  includes shared/dedicated routing and fail-closed behavior.

## Infrastructure

- Worker: `learn-mcp-step-07`; compatibility date `2026-12-29`.
- D1: `learn-mcp-step-07-auth`; ID `8fe17699-ec96-4342-b075-7e3f4a5442a8`.
- Shared Neon project: `floral-butterfly-56678423`.
- Shared production branch: `step-07`; ID `br-misty-bonus-bi9690hx`.
- Shared development branch: `step-07-dev`; ID `br-silent-darkness-bif5yf7n`.
- Shared Hyperdrive: `learn-mcp-step-07-prod`; ID
  `b8e58a6566e14aa182bf91787805a038`.
- Enterprise Neon project: `learn-mcp-step-07-enterprise`; ID
  `tiny-glitter-06669077`.
- Enterprise branch: `main`; ID `br-plain-hat-bsl1h63f`.
- Enterprise Hyperdrive: `learn-mcp-step-07-enterprise`; ID
  `35199c6263354107b48f4245d53a2fbc`.
- SETTINGS KV: `learn-mcp-step-07-settings`; ID
  `f96dfffa91664d0eb696689d62dea600`.

Both Hyperdrive configurations use the restricted
`learn_mcp_step_07_connector` role and have caching disabled. Both connector
roles were verified with TLS, `NOBYPASSRLS`, `NOINHERIT` and no memberships.

## Credentials

All files below are local-only, mode `600`, and must never be committed:

- Development owner: `step-07-multi-tenancy/.dev.vars`
- Production owner: `step-07-multi-tenancy/.deploy.vars`
- Development connector: `/private/tmp/step07-dev-connector.env`
- Production connector: `/private/tmp/step07-prod-connector.env`
- Enterprise connector: `/private/tmp/step07-enterprise-connector.env`
- Enterprise owner administration: `/private/tmp/step07-enterprise-owner.url`

The enterprise owner credential is required only for enterprise migrations,
role administration and verification. Worker traffic must use the connector,
never an owner credential. Restore these files securely on the home Mac; never
put their contents in this handover.

## Migrations

- Step 07 development: migrations 001–011 applied and verified.
- Enterprise database: migrations 001–011 applied; RLS and settings policy
  verified.
- Shared Step 07 production: migrations 001–011 applied and verified.

Production verification confirmed the expected `step-07` branch and owner
identity, tenant routing metadata as shared/`HYPERDRIVE`, forced RLS on
`company_settings` with its isolation policy, and preservation of the demo
dataset: 24 flat-sales rows, 5 customers, 3 categories, 13 products, 12
orders and 24 order items.

The migration commands run inside `step-07-multi-tenancy`:

```bash
npm install
npm run typecheck
npm run test:typecheck
npm run build
npm run db:migrate -- --target step-07-dev
npm run db:migrate -- --target step-07
npm run db:migrate:tenants -- --target step-07-dev
git diff --check
```

`db:migrate:tenants` requires dedicated connection
variables named from each tenant binding, such as
`TENANT_DATABASE_URL_HYPERDRIVE_ENTERPRISE`, supplied only through ignored
local environment files.

## Prompt 8 deployment and live verification

The production configuration was deployed with provisioning disabled. It uses
the existing Step 07 resources: D1 `learn-mcp-step-07-auth`, shared Hyperdrive
`b8e58a6566e14aa182bf91787805a038`, enterprise Hyperdrive
`35199c6263354107b48f4245d53a2fbc`, and SETTINGS KV
`f96dfffa91664d0eb696689d62dea600`. The Worker remains
`learn-mcp-step-07` with compatibility date `2026-12-29`. Current deployed
version: `2c6206ed-5e89-4924-b39e-c3062758a9d5`.

Secret handling is ready: `BETTER_AUTH_SECRET` is a Cloudflare secret binding;
no secret value, owner URL or connector URL is in source or Git. The ignored
`.dev.vars`, `.deploy.vars` and `hyperdrive.json` files remain local-only.
The Worker has no owner `DATABASE_URL` binding; owner credentials remain for
migrations and administration only. Existing connector roles are restricted,
`NOBYPASSRLS`, and Hyperdrive caching is disabled. Production migrations
001–011 are applied and verified.

The deployment was run from `step-07-multi-tenancy` with existing resources
and the existing secret:

```bash
npm run build
npx cf deploy --provision=false --message "Step 07 business-tool routing fix"
```

No secret was generated, rotated, printed or changed during this deployment.

After deployment, the live verification plan is:

1. Connect a shared-company admin and a dedicated-company admin in Claude and
   ChatGPT using the deployed `/mcp` URL.
2. For each company, list orders and read settings; attempt a settings update
   as a member and confirm a 403-style refusal; repeat as an admin and confirm
   the update succeeds.
3. Ask each user for the other company's order ID and confirm the request is
   refused or returns the same not-found result as an unknown order.
4. Use a user who belongs to both companies, select each company during the
   browser consent/reconnect flow, and confirm each token sees only its chosen
   company's data without a company-picker loop.
5. Confirm routing through the shared and enterprise Hyperdrive resource
   metrics/logs, matching the shared and dedicated Hyperdrive IDs above; do
   not expose database credentials or business rows in evidence.

Deployment verification passed: `/mcp` returned HTTP 401 with the expected
OAuth protected-resource challenge. Live ChatGPT verification passed for both
Personal Company and Enterprise Verification, and Claude live verification
passed for the cross-company and member-authorization checks. The dedicated
business data returned the expected one order and `$51.75` total; shared
tenant data and `demo-stockroom` were preserved.

The installed `cf` CLI is version 1.0.0. Its deploy syntax supports
`--dry-run`, `--provision=false`, `--message` and `--prebuilt`. The deployed
version and OAuth challenge were verified. No secret was generated, rotated,
printed or changed during this deployment.

For future office continuation, do not rotate the secret or redeploy without
explicit approval. The endpoint check used was:

```bash
curl -i https://learn-mcp-step-07.aqsakhan-dev.workers.dev/mcp
```

Expected result: HTTP `401` with a `WWW-Authenticate` header containing the
protected-resource metadata challenge. This result passed.

## Blockers and next work

The focused Prompt 5 checks passed on `step-07-dev`: business-tool regression,
rollback-safe company-settings update/readback with cross-tenant hiding,
admin-role authorization guard, and settings-cache invalidation guard.

The local-development and tenant-isolation scripts now use
`/private/tmp/step07-dev-connector.env`.

Prompt 6 did not add a live SSO integration because SSO is optional and no
enterprise identity provider was supplied. Before a customer SSO rollout,
complete the documented issuer/client/redirect/audience review and test
membership, role, removal and two-organization behavior with the customer's
approved provider.

Prompt 7 results:

- `DATABASE_TARGET=step-07-dev npm run test:tenant-isolation -- --target step-07-dev` passed. It exercised shared and dedicated routing, tenant context, RLS, cross-tenant reads/writes, business tools, order creation, planted policy/query gaps and rollback cleanup.
- The new test file and integration runner passed targeted TypeScript checks.
- `npm test` was attempted after supplying both existing local Hyperdrive connector bindings. Vitest executed no test files because Workerd rejects compatibility date `2026-12-29` (maximum supported locally: `2026-12-22`). The suite is blocked, not passed.
- The local development and Vitest configurations now identity-verify and inject the existing enterprise connector without printing or committing credentials.

Prompt 8 deployment and live verification are complete. Prompt 9 does not
exist in the Step 07 README.

## Final submission evidence

The official practice assessment recorded Route `On my own` and 14
independently attempted answers correct out of 15; Question 10 was reviewed
because its answer was revealed before the attempt. Required root screenshots
`claude.png` and `chatgpt.png` now match their preserved originals under
`screenshots/`. Claude and ChatGPT cross-company isolation, member HTTP 403
refusal and dedicated routing verification are documented in `NOTES.md`.

The local Workerd/Vitest compatibility limitation, checker CA-certificate
limitation, missing local connector-file condition and reviewed security
false positives remain documented. No secret values or credential files are
submission files.

## Office continuation tasks

1. Review this checkpoint and the staged diff; do not create `step-07-done`
   until the maintainer confirms the Step 07 submission evidence is complete.
2. If further live evidence is required, capture only redacted screenshots of
   the two-company reconnect and cross-tenant refusal flows. Do not expose
   tokens, cookies, connection strings or passwords.
3. Keep the known Workerd/Vitest blocker documented: the installed Workerd
   supports through compatibility date `2026-12-22`, while this step requires
   `2026-12-29`; the Vitest suite did not execute. Do not change dependencies,
   the compatibility date or runtime flags to bypass it.
4. Any future production change requires a new explicit approval. Do not
   reseed the enterprise tenant, rotate secrets, provision resources, deploy,
   commit or push without that approval.

Known limitation: the local Workerd/Vitest runtime rejects compatibility date
`2026-12-29` because it supports only through `2026-12-22`; the full Vitest
suite therefore did not execute. No dependency, compatibility date or runtime
flag changes are approved.
