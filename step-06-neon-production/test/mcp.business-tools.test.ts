import { createMcpHandler as createSdkMcpHandler } from "@modelcontextprotocol/server";
import { describe, expect, it } from "vitest";

import { createServer } from "../src/server.js";

const handler = createSdkMcpHandler(() => createServer({ userId: "user", companyId: "company", role: "member" }));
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

describe("Prompt 6 read-only business tools", () => {
  it("discovers describe_schema and answer_business_question as read-only tools", async () => {
    const response = await handler.fetch(request("list", "tools/list", {}));
    const json = await body(response);
    const tools = (json.result as { tools: Array<{ name: string; annotations?: { readOnlyHint?: boolean } }> }).tools;
    expect(tools.find((tool) => tool.name === "describe_schema")?.annotations?.readOnlyHint).toBe(true);
    expect(tools.find((tool) => tool.name === "answer_business_question")?.annotations?.readOnlyHint).toBe(true);
    expect(tools.find((tool) => tool.name === "compare_designs")?.annotations?.readOnlyHint).toBe(true);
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
});
