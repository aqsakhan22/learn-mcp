import { createMcpHandler as createSdkMcpHandler } from "@modelcontextprotocol/server";
import { describe, expect, it } from "vitest";

import { createServer } from "../src/server.js";

const handler = createSdkMcpHandler(() => createServer({ orgId: "company", userId: "user", role: "member", tier: "shared" }));
const endpoint = "https://example.test/mcp";
const version = "2026-07-28";

function request(id: string, method: string, params: Record<string, unknown>): Request {
  return new Request(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": version, "mcp-method": method },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
  });
}

async function body(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>;
}

describe("business tool metadata and contracts", () => {
  it("discovers describe_schema and answer_business_question as read-only tools", async () => {
    const response = await handler.fetch(request("list", "tools/list", {}));
    const json = await body(response);
    const tools = (json.result as { tools: Array<{ name: string; annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean; idempotentHint?: boolean; openWorldHint?: boolean } }> }).tools;
    expect(tools.find((tool) => tool.name === "describe_schema")?.annotations?.readOnlyHint).toBe(true);
    expect(tools.find((tool) => tool.name === "answer_business_question")?.annotations?.readOnlyHint).toBe(true);
    expect(tools.find((tool) => tool.name === "compare_designs")?.annotations?.readOnlyHint).toBe(true);
    expect(tools.find((tool) => tool.name === "list_orders")?.annotations?.readOnlyHint).toBe(true);
    expect(tools.find((tool) => tool.name === "get_sales_summary")?.annotations?.readOnlyHint).toBe(true);
    expect(tools.find((tool) => tool.name === "open_order_form")?.annotations).toEqual({
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    });
    expect(tools.find((tool) => tool.name === "create_order")?.annotations).toEqual({
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    });
  });

  it("opens the order form without invoking a database write", async () => {
    const response = await handler.fetch(request("form", "tools/call", { name: "open_order_form", arguments: {} }));
    const json = await body(response);
    expect(json.result).toMatchObject({
      structuredContent: { ready: true },
      content: [{ text: "The order form is ready. No order has been created." }],
    });
  });

  it("returns the reviewed five-table schema without database metadata", async () => {
    const response = await handler.fetch(request("schema", "tools/call", { name: "describe_schema", arguments: {} }));
    const json = await body(response);
    const result = json.result as { structuredContent: { tables: Array<{ name: string }> } };
    expect(result.structuredContent.tables.map((table) => table.name)).toEqual([
      "customers", "categories", "products", "orders", "order_items",
    ]);
  });

  it("rejects an invalid business-question enum before database access", async () => {
    const response = await handler.fetch(request("invalid", "tools/call", {
      name: "answer_business_question", arguments: { question: "arbitrary_sql", organizationId: "forbidden" },
    }));
    const json = await body(response);
    expect(json.error ?? (json.result as { isError?: boolean }).isError).toBeTruthy();
  });

  it("rejects unexpected compare_designs arguments before database access", async () => {
    const response = await handler.fetch(request("compare-invalid", "tools/call", {
      name: "compare_designs", arguments: { organizationId: "not-accepted" },
    }));
    const json = await body(response);
    expect(json.error ?? (json.result as { isError?: boolean }).isError).toBeTruthy();
  });

  it("rejects organization IDs and invalid list filters before database access", async () => {
    const response = await handler.fetch(request("list-invalid", "tools/call", {
      name: "list_orders", arguments: { organizationId: "must-not-be-accepted", pageSize: 0 },
    }));
    const json = await body(response);
    expect(json.error ?? (json.result as { isError?: boolean }).isError).toBeTruthy();
  });

  it("rejects invalid summary grouping before database access", async () => {
    const response = await handler.fetch(request("summary-invalid", "tools/call", {
      name: "get_sales_summary", arguments: { groupBy: "arbitrary_sql" },
    }));
    const json = await body(response);
    expect(json.error ?? (json.result as { isError?: boolean }).isError).toBeTruthy();
  });

  it("rejects unexpected create_order fields before database access", async () => {
    const response = await handler.fetch(request("create-invalid", "tools/call", {
      name: "create_order",
      arguments: {
        customerId: "customer",
        organizationId: "must-not-be-accepted",
        items: [{ productId: "product", quantity: 1, unitPrice: 1 }],
      },
    }));
    const json = await body(response);
    expect(json.error ?? (json.result as { isError?: boolean }).isError).toBeTruthy();
  });
});
