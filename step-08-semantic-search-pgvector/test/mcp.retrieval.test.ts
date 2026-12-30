import { createMcpHandler } from "@modelcontextprotocol/server";
import { describe, expect, it } from "vitest";

import { createServer } from "../src/server.js";
import { chunkPolicyDocument } from "../src/policy-search.js";

const endpoint = "https://example.test/mcp";
const version = "2026-07-28";

function request(id: string, method: string, params: Record<string, unknown>): Request {
  return new Request(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": version, "mcp-method": method },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
  });
}

describe("Prompt 5-6 retrieval tools", () => {
  it("registers both retrieval tools as read-only and the document tool as admin-only", async () => {
    const handler = createMcpHandler(() => createServer({ orgId: "company", userId: "admin", role: "admin", tier: "shared" }));
    const response = await handler.fetch(request("list", "tools/list", {}));
    const json = await response.json() as { result: { tools: Array<{ name: string; annotations?: { readOnlyHint?: boolean } }> } };
    expect(json.result.tools.find((tool) => tool.name === "search_sales_policy")?.annotations?.readOnlyHint).toBe(true);
    expect(json.result.tools.find((tool) => tool.name === "find_products")?.annotations?.readOnlyHint).toBe(true);
    expect(json.result.tools.find((tool) => tool.name === "add_policy_document")?.annotations?.readOnlyHint).toBe(false);
  });

  it("refuses add_policy_document for a member before attempting embedding or database access", async () => {
    const handler = createMcpHandler(() => createServer({ orgId: "company", userId: "member", role: "member", tier: "shared" }));
    const response = await handler.fetch(request("member", "tools/call", {
      name: "add_policy_document",
      arguments: { documentId: "returns", title: "Returns", content: "1. A rule" },
    }));
    const json = await response.json() as { result: { isError?: boolean; content?: Array<{ text?: string }> } };
    expect(json.result.isError).toBe(true);
    expect(json.result.content?.[0]?.text).toContain("403");
  });

  it("chunks numbered rules without accepting empty documents", () => {
    expect(chunkPolicyDocument("1. First rule\n2) Second rule")).toEqual(["First rule", "Second rule"]);
    expect(() => chunkPolicyDocument("\n  \n")).toThrow();
  });
});
