# Step 07 handover

## Checkpoint

Step 07 is locally complete through Prompt 5 implementation. Prompt 6 has not
started. No Step 07 commit, deployment or push was performed by this session.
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
  scoped SETTINGS KV cache and Better Auth member operations. Essential local
  validation passed; Prompt 6 is the next official prompt.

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
- Shared Step 07 production: migrations 001–009 applied; 010 and 011 remain
  intentionally pending before deployment.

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

Do not run the production migration until its branch identity and baseline
have been reviewed again. `db:migrate:tenants` requires dedicated connection
variables named from each tenant binding, such as
`TENANT_DATABASE_URL_HYPERDRIVE_ENTERPRISE`, supplied only through ignored
local environment files.

## Blockers and next work

1. Apply migrations 010 and 011 to shared production after a read-only
   identity/baseline check.
2. Run focused settings, admin authorization and cache-invalidation checks.
3. Then begin Prompt 6: cross-tenant isolation proof and the official planted
   bug experiments.

Known limitations: the local Workerd/Vitest compatibility issue remains from
earlier steps, and Vitest startup also requires a valid development connector.
Static typecheck, test typecheck and build pass. No dependency, compatibility
date or runtime flag changes are approved.
