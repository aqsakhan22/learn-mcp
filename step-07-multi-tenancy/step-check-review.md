# Check of step-07-multi-tenancy before commit

Checked on 2026-12-30 with the `work-checker` skill. The code report is saved
unedited in [`step-check.md`](step-check.md). The checker self-test passed
38/38; the final Step 07 report has a valid seal.

## 1. What the code found

The final checker reported seven exceptions:

- [ ] **Secret-like Postgres URL in `.dev.vars`.** This is an ignored local
  credential file and is not a tracked submission file (`.dev.vars`, line 1).
- [ ] **Secret assignment in `vitest.config.ts`.** The file loads a value from
  ignored `.dev.vars` at runtime; it contains no literal secret
  (`vitest.config.ts`, lines 14–16).
- [ ] **`userId` in a schema.** It is output-only: the tool input is an empty
  object (`src/tools/list-company-members.ts`, lines 8–18 and 31–38), and the
  value is returned from the trusted adapter (`lines 55–63`).
- [ ] **BYPASSRLS migration warning.** The migration explicitly creates the
  connector with `NOBYPASSRLS` (`db/migrations/006_create_connector_role.sql`,
  lines 15–22); this is a substring-based false positive.
- [ ] **Five driver imports.** These are in the business data-access modules
  named by the checker; review whether further consolidation is desired.
- [ ] **`npm test` did not start.** The checker could not load
  `/private/tmp/step07-dev-connector.env`; no test assertion was reported.
- [ ] **Live probe CA failure.** The checker’s Python runtime rejected the
  certificate chain. The prior manual normal-TLS probe returned HTTP 401 with
  the OAuth challenge.

## 2. Claude's review: leads to check yourself

- [ ] **Submission files.** The checker found `package.json`, configuration,
  `NOTES.md`, both root screenshots, `.dev.vars.example` and `TENANCY.md`.
- [ ] **Metadata and reflection.** The checker found the live URL first, Route,
  Hours, Practice and all three reflection lines (`NOTES.md`, lines 1–5 and
  87–89).
- [ ] **Tenant source.** Verified claims are resolved into a tenant context and
  membership is refreshed with `findMemberByOrgId`
  (`src/index.ts`, lines 66–83).
- [ ] **Isolation evidence.** The whole-server suite rejects company selectors,
  checks cross-tenant refusal and checks member 403 responses
  (`test/tenancy/whole-server-isolation.test.ts`, lines 37–92).
- [ ] **Client evidence.** `NOTES.md` records ChatGPT and Claude verification,
  dedicated routing, cross-company refusal and member HTTP 403
  (`NOTES.md`, lines 28–41).
- [ ] **Known limitation.** Workerd/Vitest support ends at `2026-12-22`, while
  Step 07 requires `2026-12-29`; the full Vitest suite is not claimed as passed
  (`NOTES.md`, lines 54–57).
- [ ] **Git completion.** The checker reports the Step 07 changes are not yet
  committed and the `step-07-done` tag is not present (`step-check.md`, Git
  section).

## 3. Not checked

The checker did not authenticate to Claude or ChatGPT, inspect deployed secret
values, or independently prove Hyperdrive routing from its unauthenticated
probe. The CA failure is a checker-environment limitation, not evidence that
the deployed endpoint is unavailable.

## 4. Your decisions

- [ ] Review the seven checker exceptions, retaining the documented false
  positives and environment limitations unless the learner chooses otherwise.
- [ ] Review the Step 07-only staged diff, then commit, create and push
  `step-07-done`, and submit the official form manually.
