https://learn-mcp-step-09.aqsakhan-dev.workers.dev/mcp

# Step 09: Generative UI with MCP Apps

## What was built

This step adds three interactive React MCP Apps widgets to the Stockroom MCP server:

- OrdersTable for `list_orders`, including bounded results, deterministic cursor pagination and filter preservation.
- SalesChart for `get_sales_summary`, supporting month, product and customer groupings with a tabular accessibility fallback.
- OrderForm for `open_order_form` and the final `create_order` callback. Opening the form is read-only; submitting it calls the existing server tool and reports success only after commit confirmation.

## Architecture and design decisions

The server registers each self-contained HTML bundle as a standard `ui://` resource with `text/html;profile=mcp-app`. The corresponding tools link to those resources through standard MCP Apps metadata. Widgets receive actual tool results through `ontoolresult` and call server tools through `app.callServerTool`.

React and React DOM are bundled with Vite into inline HTML so the Worker does not depend on a runtime filesystem or external browser assets. A shared safe-mount helper handles hosts that execute the inlined script before `#root` exists or dynamically inject the document. Authentication, trusted tenant context, RLS and business validation remain server-side; React never connects directly to Neon or supplies organization IDs or prices.

The implementation uses only `@modelcontextprotocol/ext-apps` APIs and has no ChatGPT-specific or Claude-specific code. Text responses remain available as a fallback when a host does not render widgets.

## Build, run and deploy

From this folder:

```bash
npm ci
npm run build:widgets
npm run typecheck
npm run test:typecheck
npm run test:widgets
npm run build
```

For local development, configure the protected local environment for the intended Step 09 target and run:

```bash
npm run dev
```

After reviewing the build and authenticating the Cloudflare CLI:

```bash
npm run deploy
```

The deployment uses the existing Step 09 D1, shared and enterprise Hyperdrive, SETTINGS KV, Workers AI and Better Auth secret bindings. Secrets and database connection strings are never committed.

## Cross-platform testing

ChatGPT testing passed for all three widgets, pagination from 5 to 10 to 12 orders, all three sales groupings, invalid-customer and missing-price errors, successful order submission followed by retrieval, and light/dark themes.

Claude web testing passed for all three widgets, pagination, invalid-customer rejection, successful order submission, light/dark themes, and verification of 14 total company orders.

Claude Desktop testing passed for connection, OrdersTable rendering, pagination and the light theme. Other widgets, write callbacks and error states were not separately tested in Claude Desktop.

Observed client differences:

- ChatGPT initially showed React error #299 because the inlined classic script ran before the React mount container. The shared safe-mount helper fixed this by waiting for DOM readiness or dynamic `#root` insertion.
- One remaining OrdersTable timeout was resolved by disabling browser cache and performing a hard refresh.
- ChatGPT exposed raw technical error details in one case, while Claude displayed a cleaner validation message.
- Widget pagination updates the widget without rewriting the original conversation response.

## Tenant provisioning and demo pricing

Personal Company was provisioned through the existing Better Auth organization flow and routed as a shared tenant through `HYPERDRIVE`. The production tenant data is scoped by the trusted authenticated organization context; widget callbacks do not accept a model-supplied organization ID.

The demo product catalog initially had NULL current prices. For the approved live demo, only Personal Company's `prod-001` (`A4 Paper`) was configured manually at `8.75`, guarded by the exact organization, product name, NULL precondition and one-row update check. Historical order-item prices were preserved.

Successful order creation was verified through both ChatGPT and Claude, and the company total reached 14 orders.

## Validation limitations

The known Workerd compatibility limitation remains: the configured compatibility date is newer than the Workerd runtime available to Vitest, so the affected Vitest suite cannot execute there. This is reported as blocked, not passed. Development database regression checks and live client checks are recorded separately from that runtime limitation.

Dedicated-tenant live widget verification was not separately executed for this Step 09 submission. Claude Desktop did not separately test SalesChart, OrderForm callbacks or error states. These are untested rather than claimed as passed.

**What I learned:** I learned how to build interactive React widgets using standard MCP Apps APIs and make the same MCP server work in ChatGPT, Claude web and Claude Desktop without platform-specific code.

**What was hard and how I got past it:** The hardest parts were setting up independent infrastructure, fixing tenant routing, resolving React error #299 and widget caching issues, and configuring missing product prices. I solved these problems through terminal diagnostics, browser Developer Tools and step-by-step testing.

**What I will learn next on my own:** I want to learn more about building secure, production-ready MCP Apps, improving widget error handling, and automating end-to-end testing for AI Workers.
