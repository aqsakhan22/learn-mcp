import { createMcpHandler as createSdkMcpHandler } from "@modelcontextprotocol/server";
import { describe, expect, it, vi } from "vitest";

const routing = vi.hoisted(() => ({
  calls: [] as Array<{ environment: Record<string, unknown>; orgId: string }>,
  failDedicated: false,
}));

vi.mock("../src/db.js", () => ({
  forTenant: async (
    environment: Record<string, unknown>,
    context: { orgId: string; tier?: string },
    operation: (client: { query: (sql: string, values?: unknown[]) => Promise<{ rows: unknown[] }> }) => Promise<unknown>,
  ) => {
    routing.calls.push({ environment, orgId: context.orgId });
    if (context.tier === "dedicated" && routing.failDedicated) {
      throw new Error("Dedicated tenant database binding is not configured.");
    }
    const client = {
      query: async (sql: string) => ({
        rows: sql.includes("date_trunc")
          ? [{ key: "2026-12", label: "2026-12", orders: 1, units: 3, total: "51.75" }]
          : [{ order_id: "enterprise-live-order", order_date: "2026-12-29", customer_id: "enterprise-live-customer", customer_name: "Enterprise Live Customer", item_count: 1, total: "51.75" }],
      }),
    };
    return operation(client);
  },
}));

import { createServer } from "../src/server.js";

const endpoint = "https://example.test/mcp";
const protocolVersion = "2026-07-28";

function request(id: string, params: Record<string, unknown>): Request {
  return new Request(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": protocolVersion,
      "mcp-method": "tools/call",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call", params }),
  });
}

async function callTool(handler: ReturnType<typeof createSdkMcpHandler>, name: string, args: Record<string, unknown>) {
  return (await handler.fetch(request(crypto.randomUUID(), { name, arguments: args }))).json() as Promise<Record<string, unknown>>;
}

describe("business tool Hyperdrive routing", () => {
  it("routes actual list and summary handlers with both shared and dedicated bindings", async () => {
    routing.calls.length = 0;
    routing.failDedicated = false;
    const shared = createSdkMcpHandler(() => createServer({ orgId: "demo-stockroom", userId: "user", role: "admin", tier: "shared" }));
    const dedicated = createSdkMcpHandler(() => createServer({ orgId: "enterprise-verification", userId: "user", role: "admin", tier: "dedicated" }));

    for (const handler of [shared, dedicated]) {
      const orders = await callTool(handler, "list_orders", { pageSize: 10 });
      const summary = await callTool(handler, "get_sales_summary", { groupBy: "month", limit: 10 });
      expect((orders.result as { structuredContent: { orders: unknown[] } }).structuredContent.orders).toHaveLength(1);
      expect((summary.result as { structuredContent: { rows: unknown[] } }).structuredContent.rows).toHaveLength(1);
    }

    expect(routing.calls).toHaveLength(4);
    for (const call of routing.calls) {
      expect(call.environment.HYPERDRIVE).toBeDefined();
      expect(call.environment.HYPERDRIVE_ENTERPRISE).toBeDefined();
    }
  });

  it("fails closed when a dedicated handler cannot obtain its enterprise binding", async () => {
    routing.failDedicated = true;
    const dedicated = createSdkMcpHandler(() => createServer({ orgId: "enterprise-verification", userId: "user", role: "admin", tier: "dedicated" }));
    const result = await callTool(dedicated, "list_orders", { pageSize: 10 });
    const toolResult = result.result as { isError?: boolean; content?: Array<{ text?: string }> };
    expect(toolResult.isError).toBe(true);
    expect(toolResult.content?.[0]?.text).toContain("Unable to list the company's orders.");
    routing.failDedicated = false;
  });
});
