# Step 05 Notes: Relational Databases and Normal Forms

[Live MCP endpoint](https://learn-mcp-step-05.aqsakhan-dev.workers.dev/mcp)

## Status and boundaries

This step moves Stockroom's business data from a deliberately messy sales
spreadsheet into normalized PostgreSQL tables on Neon. D1 remains the
authentication database; Neon contains business data only.

Migrations 001–005 and the standalone business, comparison, tenant-constraint
and flat-anomaly tests were applied, independently verified and passed on the
`step-05-dev` Neon branch. The same migrations were successfully applied to
the fresh deployment branch, `step-05-deploy`. Better Auth authentication tables were
initialized and independently verified in the Step 05 remote `AUTH_DB`, and
the personal company was successfully seeded. The Worker is deployed and the
client evidence is recorded below.

## The original flat table

Migration `001_create_flat_sales.sql` creates `staging.flat_sales` with one row
per order line:

| Column | Purpose |
| --- | --- |
| `order_id`, `order_date`, `line_number` | Order and line identity |
| `customer_name`, `customer_email`, `customer_city` | Repeated customer facts |
| `product_name`, `category_name` | Repeated product facts |
| `unit_price`, `quantity` | Historical sale-line facts |
| `products_in_order` | A comma-separated repeating group |

The deterministic fixture contains 24 rows across 12 orders and 12 months.
Every order has two lines. For example:

| order_id | line_number | product_name | products_in_order | quantity |
| --- | ---: | --- | --- | ---: |
| `SO-2026-01-A` | 1 | Ink Cartridge | Ink Cartridge, A4 Paper | 4 |
| `SO-2026-01-A` | 2 | A4 Paper | Ink Cartridge, A4 Paper | 20 |

### Flat-table anomalies

- Update anomaly: customer information is repeated on every line. Updating
  Aisha Khan's city on only one `SO-2026-01-A` row makes the same customer
  inconsistent across rows.
- Insert anomaly: the table requires an order line and product fields, so a
  new customer or product cannot be stored independently. The demonstration
  intentionally causes the expected `NOT NULL` error and rolls back to a
  savepoint.
- Delete anomaly: `Thermal Label Printer` occurs exactly once. Deleting its
  only order line also deletes the only stored product facts for that product.

The anomaly demonstration is development-only, requires `--target
step-05-dev`, and rolls back every transaction.

## Normalization walkthrough

### 1NF: one value per cell

First normal form requires atomic values and no repeating groups. The exact
violating column is `products_in_order`, which stores multiple product names in
one cell. The individual `product_name` rows already provide the atomic sales
lines.

Migration `002_create_sales_1nf.sql`:

1. Checks that each order has one consistent `products_in_order` value.
2. Splits the list and verifies it matches the individual product lines in
   both directions.
3. Creates `staging.sales_1nf` without `products_in_order`.
4. Copies the ten atomic columns and preserves `(order_id, line_number)`.
5. Raises an exception if any record, quantity, order count or sales total
   changes.

Representative 1NF row:

| order_id | line_number | customer_email | product_name | category_name | unit_price | quantity |
| --- | ---: | --- | --- | --- | ---: | ---: |
| `SO-2026-01-A` | 1 | `aisha@karachifoods.example` | Ink Cartridge | Office Supplies | 24.50 | 4 |

### 2NF: every fact depends on the whole key

The 1NF key is `(order_id, line_number)`. In `staging.sales_1nf`:

- `order_date`, `customer_name`, `customer_email` and `customer_city` are
  partial dependencies on `order_id` alone.
- `product_name` depends on the complete order-line key.
- `quantity` depends on the complete order-line key.
- `unit_price` is a historical order-line fact and is retained at line level.
- `category_name` has a transitive dependency through product identity and is
  addressed in 3NF.

Migration `003_create_sales_2nf.sql` creates:

- `staging.orders_2nf` keyed by `order_id`, containing order-level facts;
- `staging.order_items_2nf` keyed by `(order_id, line_number)`, containing
  line-level facts;
- a foreign key from `order_items_2nf.order_id` to `orders_2nf.order_id`.

It validates consistent order data before copying, expects 12 orders and 24
order items, reconstructs the original ten-column rows in both directions and
checks the expected totals.

### 3NF: remove transitive dependencies

Third normal form requires non-key facts to depend on the key, the whole key,
and nothing but the key.

The remaining transitive dependencies are:

- `customer_name` and `customer_city` depend on customer identity, represented
  by `customer_email`, rather than directly on an order;
- `category_name` depends on product identity rather than directly on an
  order line.

Migration `004_create_sales_3nf.sql` validates those dependencies, builds
deterministic customer/category/product mappings with sorted values and
`ROW_NUMBER()`, and creates the final five business tables.

`unit_price` intentionally remains on `order_items`. It is the price actually
charged at the time of sale, so a later catalog price change must not rewrite
historical sales.

## Migration sequence

| Migration | Result |
| --- | --- |
| `001_create_flat_sales.sql` | Creates and loads the intentionally unnormalized `staging.flat_sales` table. |
| `002_create_sales_1nf.sql` | Creates `staging.sales_1nf` with atomic sales-line values. |
| `003_create_sales_2nf.sql` | Separates order-level facts from order-line facts in staging. |
| `004_create_sales_3nf.sql` | Creates the final tenant-scoped `customers`, `categories`, `products`, `orders` and `order_items` tables and loads `demo-stockroom`. |
| `005_add_flat_sales_org_id.sql` | Adds tenant identity to the preserved flat table and keeps its original data and anomalies. |

The migration runner applies numbered SQL files in order and records applied
migrations in `schema_migrations`. Migrations 001–005 ran successfully on both
the development branch `step-05-dev` and the fresh deployment branch
`step-05-deploy`.

## Final schema and tenant keys

Every final business row has a required `org_id`. D1 remains responsible for
Better Auth users, organizations and memberships; no cross-database foreign key
is attempted between D1 and Neon.

- `customers`: primary key `(org_id, customer_id)`; composite unique
  `(org_id, customer_email)`.
- `categories`: primary key `(org_id, category_id)`; composite unique
  `(org_id, category_name)`.
- `products`: primary key `(org_id, product_id)`; composite unique
  `(org_id, product_name)`; composite foreign key `(org_id, category_id)` to
  `categories`. Its `org_id` is both part of the primary key and part of a
  foreign key.
- `orders`: primary key `(org_id, order_id)`; composite foreign key
  `(org_id, customer_id)` to `customers`. Its `org_id` is both part of the
  primary key and part of a foreign key.
- `order_items`: primary key `(org_id, order_id, line_number)`; composite
  foreign keys `(org_id, order_id)` to `orders` and `(org_id, product_id)` to
  `products`. Its `org_id` is both part of the primary key and part of both
  foreign keys.

The composite keys prevent a row in one company from pointing at a row in
another company. `customer_email`, `category_name` and `product_name` are not
globally unique: each is unique only together with `org_id`.

All columns in the five final tables are `NOT NULL`. The final `CHECK`
constraints require `line_number > 0`, `unit_price >= 0` and `quantity > 0`.
Database constraints protect relationships for every writer, but they do not
independently authorize reads; application request context and later row-level
security must still enforce access control.

```mermaid
erDiagram
    CUSTOMERS {
        text org_id PK
        text customer_id PK
        text customer_name
        text customer_email UK
        text customer_city
    }
    CATEGORIES {
        text org_id PK
        text category_id PK
        text category_name UK
    }
    PRODUCTS {
        text org_id PK,FK
        text product_id PK
        text product_name UK
        text category_id FK
    }
    ORDERS {
        text org_id PK,FK
        text order_id PK
        date order_date
        text customer_id FK
    }
    ORDER_ITEMS {
        text org_id PK,FK
        text order_id PK,FK
        int line_number PK
        text product_id FK
        numeric unit_price
        int quantity
    }

    CATEGORIES ||--o{ PRODUCTS : contains
    CUSTOMERS ||--o{ ORDERS : places
    ORDERS ||--o{ ORDER_ITEMS : contains
    PRODUCTS ||--o{ ORDER_ITEMS : sold_as
```

In Mermaid, `||` means exactly one and `o{` means zero or many. Thus each
order belongs to one customer, a customer may have zero or many orders, and an
order may have zero or many items. The last relationship intentionally uses
zero-or-many because the database does not enforce at least one item per order.
The `PK,FK` markers identify columns participating in both composite key types;
the relationships themselves include `org_id`.

## Verified migration results

The verified `demo-stockroom` dataset contains:

| Table | Rows |
| --- | ---: |
| customers | 5 |
| categories | 3 |
| products | 13 |
| orders | 12 |
| order_items | 24 |

Verified business totals:

- Quantity: **323 units**
- Sales: **3631.50**

Migration 004 also reconstructs the original ten-column 1NF records through
joins across all five normalized tables and raises an exception for any
discrepancy.

## Tenant constraint verification

`scripts/verify-tenant-constraints.ts` is a real PostgreSQL test, not a mock.
It requires `step-05-dev`, generates unique temporary organization IDs with
`randomUUID()`, and rolls back all test data.

It verified:

- same business identifiers can exist independently in two organizations;
- same-company relationships succeed for all four composite foreign keys;
- cross-company relationships are rejected for:
  - `products_category_fk`;
  - `orders_customer_fk`;
  - `order_items_order_fk`;
  - `order_items_product_fk`;
- each negative case returns SQLSTATE `23503` and the expected constraint;
- each negative case uses its own savepoint;
- the demo-stockroom snapshot remains unchanged after rollback.

## Company seed script

`scripts/seed-company.ts` and the `seed:company` npm script implement the
company-copy requirement. The script copies the five normalized tables with
parameterized `INSERT INTO ... SELECT` statements in foreign-key dependency
order:

1. customers;
2. categories;
3. products;
4. orders;
5. order_items.

It preserves business identifiers, relationships, historical prices and
quantities while replacing only `org_id`. It uses a transaction-scoped
advisory lock, refuses `demo-stockroom`, refuses destinations containing
business records, validates complete source and destination snapshots, and
handles pre-commit failures, successful commits with cleanup warnings and
uncertain commit outcomes separately.

This is a trusted local administrator script, not an authenticated MCP
operation. It does not query D1 or enforce membership itself. Before running,
the administrator must use the read-only Cloudflare D1 query to verify that the
supplied organization ID belongs to the intended Better Auth user and that the
membership role is `admin`.

### Seed result and administrator boundary

The personal company seed completed successfully. It copied the flat and five
normalized tables in one transaction while preserving identifiers,
relationships, historical prices and quantities. The script remains a trusted
local administrator operation, not an MCP write tool; its organization ID was
verified through Better Auth membership data before seeding.

The seed uses parameterized SQL, an advisory lock, an empty-destination guard,
complete snapshot validation and rollback/uncertain-commit handling. It never
accepts organization identity from an MCP model argument.

## Runtime compatibility investigation

The required Worker compatibility date is `2026-12-24`. The installed local
runtime reports that its newest supported date is `2026-12-22`.

Installed relevant versions include:

| Package | Version |
| --- | --- |
| `cf` | 1.0.0 |
| `@cloudflare/vite-plugin` | 2.0.3 |
| `@cloudflare/vitest-plugin` | 1.11.3 |
| `miniflare` under Cloudflare plugins | 5.20261208.1 |
| `workerd` under Cloudflare plugins | 1.20261208.1 |

The incompatible runtime is supplied by the Miniflare/workerd dependency
trees used by the Cloudflare Vite and Vitest plugins. Upgrading `cf` alone
would not update both runtime consumers. No supported package change was
verified that guarantees support for `2026-12-24`; dependency versions and the
compatibility date remain unchanged.

### Unsuccessful local SQL-generation attempt

A temporary local-only Worker entrypoint was prepared to call Better Auth
1.7.31's supported `getMigrations(auth.options)` and
`compileMigrations()` APIs. It was configured without `dev.remote`, with a
localhost-only route and a temporary token.

The Worker failed before route execution with:

```text
This Worker requires compatibility date "2026-12-24", but the newest date
supported by this server binary is "2026-12-22".
```

No `runMigrations()` call occurred, no SQL was generated, and no local or
remote D1 database was changed. The temporary entrypoint, binding, token file
and migration code were removed, and the normal Worker entrypoint was restored.

## Better Auth D1 schema initialization

The Worker runtime could not start with the required compatibility date, so the
schema was generated outside Workerd using Node's `DatabaseSync` together with
Better Auth 1.7.31's `getMigrations()` and `compileMigrations()` APIs. This
kept schema generation independent of the local Cloudflare runtime while
preserving the exact `organization`, `jwt`, `mcp` and `cimd` plugin
configuration from `src/auth.ts`.

The generated SQL was reviewed and applied to the remote Step 05 `AUTH_DB`.
All 37 SQL statements returned success. Independent remote verification
confirmed all 15 Better Auth authentication/plugin tables, 21 non-unique
indexes and the composite unique index
`oauthClientResource_clientId_resourceId_uidx`. The remote table definitions
matched the generated schema, and the existing Cloudflare `_cf_KV` table
remained present.

The disposable local SQLite verification returned `ok` from
`PRAGMA integrity_check`, and the remote `PRAGMA foreign_key_check` returned
zero violations. Remote `PRAGMA integrity_check` remains unverified because a
combined PRAGMA request returned `SQLITE_AUTH`. Codex's shell did not have
Cloudflare authentication, so the remote verification was performed manually.

The local Worker runtime compatibility blocker remains unresolved, but it did
not prevent hosted deployment or the independent Node-only schema workflow.

## Authentication status

Step 05 retains Better Auth with D1 as the authentication store and Neon as the
business store. The Step 05 remote D1 schema is now initialized and the 15
Better Auth/plugin tables have been verified. Sign-in, personal-company
creation and company-ID verification succeeded against the deployed Worker.

## Read-only MCP tools

The deployed server exposes three read-only business tools:

- `describe_schema` returns only the five normalized business tables, their
  columns, composite keys, foreign keys and constraints; it does not expose
  Better Auth tables or unrelated metadata.
- `answer_business_question` accepts one of ten named questions and runs only
  reviewed, parameterized, tenant-scoped SQL. All ten expected demo-stockroom
  result sets were independently verified, including the 323-unit and
  3631.50 revenue totals, numeric ordering and empty-company behavior.
- `compare_designs` compares the fixed `monthly_revenue` question between the
  tenant-scoped flat and normalized representations in one read-only
  repeatable-read transaction. Matching means monthly revenue and month
  presence match; it does not mean every record is identical. Missing data,
  zero-item orders, revenue differences and normalization findings remain
  distinguishable.

All three tools obtain the company from trusted authenticated request context,
never from model-supplied organization arguments. Their database queries use
parameters and tenant-scoped joins.

## Client testing and CIMD fix

Claude and ChatGPT both authenticated successfully against the deployed MCP
server and successfully used the business tools. The independent evidence
files are `claude.png` and `chatgpt.png`.

Claude initially returned:

```json
{"error":"invalid_client","error_description":"Failed to fetch metadata document (network error or redirect blocked)"}
```

The root cause was the CIMD transport hostname allowlist: it allowed only
`chatgpt.com`, while Claude's client metadata document is hosted on
`claude.ai`. The secure fix added exactly `claude.ai` alongside
`chatgpt.com`; it did not add wildcards or arbitrary subdomains. HTTPS-only
requests, manual redirect rejection, the five-second timeout and the 5 KB
response-size limit were preserved.

The fixed Worker was successfully redeployed. ChatGPT regression testing after
the redeployment passed, preserving its existing authentication and tool
behavior. Transport regression coverage also rejects unrelated and deceptive
hostnames, non-HTTPS URLs, redirects, timeouts and oversized responses.

## Independent verification results

- Real PostgreSQL business-query, compare-designs, tenant-constraint and flat
  anomaly suites passed on `step-05-dev`.
- Migrations 001–005 were applied and verified on both Neon branches.
- Tenant tests confirmed same-company composite relationships, rejected all
  four cross-company foreign-key cases with SQLSTATE `23503`, and preserved
  the demo-stockroom snapshot.
- Independent Node transport assertions passed for both ChatGPT and Claude
  allowlisted hosts and all CIMD network protections.
- The local Cloudflare Worker runtime still supports only through compatibility
  date `2026-12-22`, while this step requires `2026-12-24`. Cloudflare Vitest
  therefore cannot start the Worker pool locally; focused Vitest execution is
  blocked before tests run. The independent Node transport tests do not require
  Workerd and passed.

## Phase 6B: tenant-safe design comparison

### Implemented and verified

Phase 6B adds migration `005_add_flat_sales_org_id.sql`. It adds a required
`org_id` to `staging.flat_sales`, backfills existing rows with the reserved
synthetic `demo-stockroom` identifier, replaces the primary key with
`(org_id, order_id, line_number)`, and validates that the original 24 rows,
12 orders, 323 units and 3631.50 sales remain unchanged. Migration 005 has
been applied and independently verified on both `step-05-dev` and the fresh
deployment branch `step-05-deploy`.

The trusted `seed:company` script is designed to copy both flat and normalized
data in one transaction. It preserves the existing administrator trust
boundary, advisory lock, empty-destination guard, snapshot checks, rollback
handling and uncertain-commit handling. The personal company seed completed
successfully for the authenticated company.

`compare_designs` is implemented as a read-only, tenant-scoped tool with an
empty strict input schema. It compares only the fixed `monthly_revenue`
question. It reads flat and normalized data through one PostgreSQL
`REPEATABLE READ READ ONLY` transaction and reports matching,
mismatching, empty, missing-flat-data and missing-normalized-data states. It
preserves month-presence indicators, calculates PostgreSQL NUMERIC revenue
differences and equality, and reports observed inconsistencies separately
from structural flat-table redundancy. `matching` means only that monthly
revenue and month presence match; it does not prove that every business row
or field is identical. Normalized zero-item orders remain explicitly
reported as an anomaly rather than being treated as an empty company.

The comparison includes a separate design note for `unit_price`: storing it
on `order_items` is intentional historical data, not an anomaly. It records
the price charged at the time of sale so later catalog-price changes cannot
rewrite historical revenue.

The standalone regression suite covers matching data, different revenue,
equal annual revenue with different monthly distributions, missing data on
either side, empty companies, zero-item orders and cross-tenant isolation, and
these database tests passed on `step-05-dev` after migration 005.

## Practice results and revision notes

Practice score: 10/15 (66.7%)

Incorrect answers:

- Q3: C → D
- Q4: C → B
- Q7: C → B
- Q8: C → D
- Q15: C → A

Revision areas: project instruction lifecycle, fixed parameterized SQL
queries, production secret management, skills vs. subagents, and foreign key
deletion behavior.

1. I learned about database schema design, normalization through 1NF, 2NF and 3NF, and how to create and manage Neon database branches.
2. The hardest part was understanding migration commands and relationships between tables. I overcame this by applying migrations one at a time, verifying their results in Neon and studying practical examples of table relationships.
3. Next, I will independently practise writing SQL queries, designing relational database schemas and understanding migration commands before moving towards production database integrations.
