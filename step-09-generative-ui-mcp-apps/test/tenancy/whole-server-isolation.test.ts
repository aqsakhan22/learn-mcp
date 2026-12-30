import { createMcpHandler } from "@modelcontextprotocol/server";
import { describe, expect, it } from "vitest";

import { BUSINESS_QUESTION_QUERIES } from "../../src/business-queries.js";
import { LIST_ORDERS_QUERY, SUMMARY_QUERIES } from "../../src/order-queries.js";
import { createServer } from "../../src/server.js";
import { resolveTrustedMcpContext } from "../../src/mcp-auth.js";
import { tenantKey } from "../../src/tenant.js";

const endpoint = "https://example.test/mcp";
const protocolVersion = "2026-07-28";
const memberContext = { orgId: "shared-a", userId: "user-a", role: "member", tier: "shared" } as const;

const handler = createMcpHandler(() => createServer(memberContext));

function request(id: string, method: string, params: Record<string, unknown>): Request {
  return new Request(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": protocolVersion,
      "mcp-method": method,
    },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
  });
}

async function json(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>;
}

async function callTool(name: string, args: Record<string, unknown>): Promise<Record<string, unknown>> {
  return json(await handler.fetch(request(crypto.randomUUID(), "tools/call", { name, arguments: args })));
}

describe("Prompt 7 whole-server tenant isolation contract", () => {
  it("keeps tenant identity out of every tool schema and has no unscoped resources or prompts", async () => {
    const toolsResponse = await json(await handler.fetch(request("tools", "tools/list", {})));
    const tools = (toolsResponse.result as { tools: Array<{ name: string; inputSchema?: { properties?: Record<string, unknown> } }> }).tools;
    expect(tools.length).toBeGreaterThan(0);
    for (const tool of tools) {
      const properties = tool.inputSchema?.properties ?? {};
      expect(properties).not.toHaveProperty("orgId");
      expect(properties).not.toHaveProperty("organizationId");
      expect(properties).not.toHaveProperty("userId");
    }

    const resources = await json(await handler.fetch(request("resources", "resources/list", {})));
    const prompts = await json(await handler.fetch(request("prompts", "prompts/list", {})));
    expect((resources.result as { resources?: unknown[] }).resources ?? []).toEqual([]);
    expect((prompts.result as { prompts?: unknown[] }).prompts ?? []).toEqual([]);
  });

  it("rejects guessed order IDs and company selectors before database access", async () => {
    const result = await callTool("list_orders", { orderId: "another-company-order", organizationId: "shared-b" });
    expect(result.error ?? (result.result as { isError?: boolean }).isError).toBeTruthy();
  });

  it("keeps KV cache keys tenant-scoped", () => {
    expect(tenantKey({ orgId: "shared-a" }, "settings")).toBe("org:shared-a:settings");
    expect(tenantKey({ orgId: "dedicated-b" }, "settings")).toBe("org:dedicated-b:settings");
    expect(tenantKey({ orgId: "shared-a" }, "settings")).not.toBe(tenantKey({ orgId: "dedicated-b" }, "settings"));
  });

  it("requires current membership for an attempted company switch and after removal", async () => {
    let member = true;
    const lookup = async (userId: string, orgId: string) =>
      member && userId === "user-a" && orgId === "shared-a" ? { role: "member" } : null;

    expect(await resolveTrustedMcpContext({ sub: "user-a", organizationId: "shared-a" }, lookup)).toMatchObject({ orgId: "shared-a" });
    expect(await resolveTrustedMcpContext({ sub: "user-a", organizationId: "dedicated-b" }, lookup)).toBeInstanceOf(Response);
    member = false;
    const removed = await resolveTrustedMcpContext({ sub: "user-a", organizationId: "shared-a" }, lookup);
    expect(removed).toBeInstanceOf(Response);
    expect((removed as Response).status).toBe(403);
  });

  it("refuses every company-admin operation for a member", async () => {
    const attempts = [
      ["list_company_members", {}],
      ["update_company_settings", { currency: "USD", fiscalYearStart: 1, salesThreshold: "0.00" }],
      ["invite_member", { email: "other@example.test", role: "member" }],
      ["remove_member", { email: "other@example.test" }],
    ] as const;
    for (const [name, args] of attempts) {
      const result = await callTool(name, args);
      const toolResult = result.result as { isError?: boolean; content?: Array<{ text?: string }> };
      expect(toolResult.isError).toBe(true);
      expect(toolResult.content?.[0]?.text).toContain("Forbidden (403)");
    }
  });

  it("requires explicit tenant predicates in all reviewed business queries", () => {
    const queries = {
      ...BUSINESS_QUESTION_QUERIES,
      list_orders: LIST_ORDERS_QUERY,
      ...Object.fromEntries(Object.entries(SUMMARY_QUERIES).map(([key, sql]) => [`summary_${key}`, sql])),
    };
    for (const [name, sql] of Object.entries(queries)) {
      expect(/(?:\b\w+\.)?org_id\s*=\s*\$1\b/i.test(sql), name).toBe(true);
    }
    expect(/(?:\b\w+\.)?org_id\s*=\s*\$1\b/i.test("SELECT order_id FROM public.orders WHERE order_id = $1")).toBe(false);
  });
});
