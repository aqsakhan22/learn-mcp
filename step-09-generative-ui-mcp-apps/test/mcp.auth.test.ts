import { createMcpHandler as createSdkMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

import { resolveTrustedMcpContext } from "../src/mcp-auth.js";
import { createServer } from "../src/server.js";

const MCP_PROTOCOL_VERSION = "2026-07-28";
const MCP_ENDPOINT = "https://example.test/mcp";
const CLIENT_INFO = { name: "step-09-vitest", version: "0.0.0" } as const;
const CLIENT_CAPABILITIES = {} as const;
const TEST_CONTEXT = { orgId: "test-company", userId: "test-user", role: "member", tier: "shared" } as const;
const primitiveHandler = createSdkMcpHandler(() => createServer(TEST_CONTEXT));

function buildToolsListRequest(id: string): Request {
  return new Request(MCP_ENDPOINT, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": MCP_PROTOCOL_VERSION,
      "mcp-method": "tools/list",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id,
      method: "tools/list",
      params: {
        _meta: {
          "io.modelcontextprotocol/protocolVersion": MCP_PROTOCOL_VERSION,
          "io.modelcontextprotocol/clientInfo": CLIENT_INFO,
          "io.modelcontextprotocol/clientCapabilities": CLIENT_CAPABILITIES,
        },
      },
    }),
  });
}

function buildMemberToolRequest(id: string): Request {
  return new Request(MCP_ENDPOINT, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": MCP_PROTOCOL_VERSION,
      "mcp-method": "tools/call",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id,
      method: "tools/call",
      params: {
        name: "list_company_members",
        arguments: {},
        _meta: {
          "io.modelcontextprotocol/protocolVersion": MCP_PROTOCOL_VERSION,
          "io.modelcontextprotocol/clientInfo": CLIENT_INFO,
          "io.modelcontextprotocol/clientCapabilities": CLIENT_CAPABILITIES,
        },
      },
    }),
  });
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>;
}

describe("Step 09 tenant security", () => {
  it("rejects a missing token with 401 and OAuth discovery information", async () => {
    const response = await exports.default.fetch(
      buildToolsListRequest(`auth-missing-${crypto.randomUUID()}`),
    );
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toContain("resource_metadata");
  });

  it("rejects an invalid token with 401", async () => {
    const request = buildToolsListRequest(`auth-invalid-${crypto.randomUUID()}`);
    const headers = new Headers(request.headers);
    headers.set("authorization", "Bearer definitely-invalid");
    const response = await exports.default.fetch(new Request(request, { headers }));
    expect(response.status).toBe(401);
  });

  it("returns 403 when verified claims do not include a company", async () => {
    const result = await resolveTrustedMcpContext({ sub: "user-1" }, async () => ({ role: "member" }));
    expect(result).toBeInstanceOf(Response);
    expect((result as Response).status).toBe(403);
  });

  it("returns 403 when the user is not a member of the claimed company", async () => {
    const result = await resolveTrustedMcpContext(
      { sub: "user-1", organizationId: "company-1" },
      async () => null,
    );
    expect(result).toBeInstanceOf(Response);
    expect((result as Response).status).toBe(403);
  });

  it("passes the current membership role into trusted MCP context", async () => {
    const result = await resolveTrustedMcpContext(
      { sub: "user-1", organizationId: "company-1" },
      async (userId, companyId) => {
        expect(userId).toBe("user-1");
        expect(companyId).toBe("company-1");
        return { role: "admin" };
      },
    );
    expect(result).toEqual({ orgId: "company-1", userId: "user-1", role: "admin", tier: "shared" });
  });

  it("looks up membership and role on every authenticated request", async () => {
    let lookupCount = 0;
    const roles = ["member", "admin"] as const;
    const lookup = async () => ({ role: roles[lookupCount++] });
    const claims = { sub: "user-1", organizationId: "company-1" };
    expect(await resolveTrustedMcpContext(claims, lookup)).toEqual({
      orgId: "company-1",
      userId: "user-1",
      role: "member",
      tier: "shared",
    });
    expect(await resolveTrustedMcpContext(claims, lookup)).toEqual({
      orgId: "company-1",
      userId: "user-1",
      role: "admin",
      tier: "shared",
    });
    expect(lookupCount).toBe(2);
  });

  it("creates a distinct MCP server instance for each request context", () => {
    const first = createServer(TEST_CONTEXT);
    const second = createServer(TEST_CONTEXT);
    expect(first).toBeInstanceOf(McpServer);
    expect(second).toBeInstanceOf(McpServer);
    expect(first).not.toBe(second);
  });

  it("rejects list_company_members for a member with a 403-style tool error", async () => {
    const response = await primitiveHandler.fetch(buildMemberToolRequest(`member-${crypto.randomUUID()}`));
    expect(response.status).toBe(200);
    const body = await readJson(response);
    const result = body.result as { isError?: boolean; content?: Array<{ text?: string }> };
    expect(result.isError).toBe(true);
    expect(result.content?.[0]?.text).toContain("Forbidden (403)");
  });
});
