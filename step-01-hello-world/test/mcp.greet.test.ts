import { McpServer } from "@modelcontextprotocol/server";
import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

import { createServer } from "../src/server.js";

// Modern MCP 2026-07-28 Streamable HTTP request metadata.
// The server must not fall back to legacy mode: we always send the protocol
// version header and the matching _meta fields the 2026-07-28 spec requires.
const MCP_PROTOCOL_VERSION = "2026-07-28";
const MCP_ENDPOINT = "https://example.test/mcp";
const CLIENT_INFO = { name: "step-01-vitest", version: "0.0.0" } as const;
const CLIENT_CAPABILITIES = {} as const;

type JsonRpcId = string;

interface JsonRpcError {
  code: number;
  message: string;
  data?: unknown;
}

interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: JsonRpcId | number | null;
  result?: {
    content?: Array<{ type: string; text?: string }>;
    structuredContent?: Record<string, unknown>;
    isError?: boolean;
    tools?: Array<{ name: string; description?: string; inputSchema?: unknown }>;
  };
  error?: JsonRpcError;
}

function buildToolCallRequest(options: {
  id: JsonRpcId;
  toolName: string;
  arguments: Record<string, unknown>;
}): Request {
  const body = {
    jsonrpc: "2.0",
    id: options.id,
    method: "tools/call",
    params: {
      name: options.toolName,
      arguments: options.arguments,
      _meta: {
        // Required by MCP 2026-07-28: these mirror/declare the request metadata.
        "io.modelcontextprotocol/protocolVersion": MCP_PROTOCOL_VERSION,
        "io.modelcontextprotocol/clientInfo": CLIENT_INFO,
        "io.modelcontextprotocol/clientCapabilities": CLIENT_CAPABILITIES
      }
    }
  };

  return new Request(MCP_ENDPOINT, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      // Streamable HTTP requires clients to accept both JSON and SSE.
      accept: "application/json, text/event-stream",
      // Required modern MCP request headers (no legacy fallback).
      "mcp-protocol-version": MCP_PROTOCOL_VERSION,
      "mcp-method": "tools/call",
      "mcp-name": options.toolName
    },
    body: JSON.stringify(body)
  });
}

function buildToolsListRequest(id: JsonRpcId): Request {
  const body = {
    jsonrpc: "2.0",
    id,
    method: "tools/list",
    params: {
      _meta: {
        "io.modelcontextprotocol/protocolVersion": MCP_PROTOCOL_VERSION,
        "io.modelcontextprotocol/clientInfo": CLIENT_INFO,
        "io.modelcontextprotocol/clientCapabilities": CLIENT_CAPABILITIES
      }
    }
  };

  return new Request(MCP_ENDPOINT, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": MCP_PROTOCOL_VERSION,
      "mcp-method": "tools/list"
    },
    body: JSON.stringify(body)
  });
}

async function readRpcResponse(response: Response): Promise<JsonRpcResponse> {
  const contentType = response.headers.get("content-type") ?? "";

  if (contentType.includes("application/json")) {
    return (await response.json()) as JsonRpcResponse;
  }

  if (contentType.includes("text/event-stream")) {
    const body = await response.text();
    // SSE messages carry JSON-RPC payloads in `data:` lines.
    const dataLines = body
      .split("\n")
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice("data:".length).trim())
      .filter((line) => line.length > 0 && line !== "[DONE]");

    // Return the last JSON-RPC response-shaped message (the tool result).
    for (let index = dataLines.length - 1; index >= 0; index -= 1) {
      const parsed = JSON.parse(dataLines[index]) as JsonRpcResponse;
      if (parsed && parsed.jsonrpc === "2.0" && ("result" in parsed || "error" in parsed)) {
        return parsed;
      }
    }

    throw new Error(`No JSON-RPC response found in SSE body: ${body}`);
  }

  throw new Error(`Unexpected content-type: ${contentType}`);
}

function textContent(rpc: JsonRpcResponse): string {
  return (rpc.result?.content ?? [])
    .filter((item) => item.type === "text" && typeof item.text === "string")
    .map((item) => item.text as string)
    .join("\n");
}

describe("Stockroom MCP server (modern MCP 2026-07-28 over Worker endpoint)", () => {
  // This test fires 20 overlapping greet calls and checks that each reply still
  // carries its own name and request ID. That proves per-call response
  // correctness under load. It does NOT by itself prove isolation: greet keeps
  // no request state and never awaits, so a shared server would likely pass too.
  // Isolation comes from the per-request factory, checked by the createServer()
  // test below.
  it("returns the exact personalized greeting for 20 concurrent greet calls", async () => {
    const calls = Array.from({ length: 20 }, (_, index) => {
      const id = `req-${index}-${crypto.randomUUID()}`;
      const name = `user-${index}-${crypto.randomUUID()}`;
      return { id, name };
    });

    // Dispatch all 20 tools/call requests concurrently through the real Worker.
    const responses = await Promise.all(
      calls.map((call) =>
        exports.default.fetch(
          buildToolCallRequest({
            id: call.id,
            toolName: "greet",
            arguments: { name: call.name }
          })
        )
      )
    );

    expect(responses).toHaveLength(20);

    const rpcs = await Promise.all(responses.map((response) => readRpcResponse(response)));

    for (let index = 0; index < calls.length; index += 1) {
      const call = calls[index];
      const response = responses[index];
      const rpc = rpcs[index];
      const expectedGreeting = `Hello, ${call.name}! Welcome to the Stockroom MCP server.`;

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBeTruthy();
      expect(rpc.jsonrpc).toBe("2.0");
      expect(rpc.id).toBe(call.id);
      expect(rpc.error).toBeUndefined();
      expect(rpc.result).toBeDefined();
      expect(rpc.result?.isError).not.toBe(true);
      expect(rpc.result?.structuredContent?.greeting).toBe(expectedGreeting);
      expect(textContent(rpc)).toBe(expectedGreeting);
    }
  });

  it("creates a distinct McpServer instance on every createServer() call", () => {
    const first = createServer();
    const second = createServer();

    // Factory behavior only: this proves two calls return two different server
    // objects, so no server instance is shared between requests. It does NOT
    // prove full tenant isolation; that needs auth and tenant-scoped data from
    // later steps (4 and 7). Isolation here is per-request, not per-tenant.
    expect(first).toBeInstanceOf(McpServer);
    expect(second).toBeInstanceOf(McpServer);
    expect(first).not.toBe(second);
  });

  it("defaults get_time to UTC when timezone is omitted", async () => {
    const id = `req-time-${crypto.randomUUID()}`;

    const response = await exports.default.fetch(
      buildToolCallRequest({
        id,
        toolName: "get_time",
        arguments: {}
      })
    );

    expect(response.status).toBe(200);

    const rpc = await readRpcResponse(response);
    expect(rpc.jsonrpc).toBe("2.0");
    expect(rpc.id).toBe(id);
    expect(rpc.error).toBeUndefined();
    expect(rpc.result).toBeDefined();
    expect(rpc.result?.isError).not.toBe(true);

    const structured = rpc.result?.structuredContent as
      | { timezone?: unknown; currentTime?: unknown; isoUtc?: unknown }
      | undefined;

    expect(structured?.timezone).toBe("UTC");
    expect(typeof structured?.currentTime).toBe("string");
    expect((structured?.currentTime as string).length).toBeGreaterThan(0);

    expect(typeof structured?.isoUtc).toBe("string");
    const isoUtc = structured?.isoUtc as string;
    // Must be a real ISO-8601 UTC timestamp.
    expect(new Date(isoUtc).toISOString()).toBe(isoUtc);

    const text = textContent(rpc);
    expect(text).toContain("UTC");
    expect(text).toContain(isoUtc);
  });

  it("rejects a greet call when the required name is missing", async () => {
    const id = `req-missing-name-${crypto.randomUUID()}`;

    const response = await exports.default.fetch(
      buildToolCallRequest({
        id,
        toolName: "greet",
        arguments: {}
      })
    );

    expect(response.status).toBe(200);

    const rpc = await readRpcResponse(response);
    expect(rpc.jsonrpc).toBe("2.0");
    expect(rpc.id).toBe(id);

    const isProtocolError = rpc.error !== undefined;
    const isToolError = rpc.result?.isError === true;
    // Missing required input must be rejected, not treated as a valid greet.
    expect(isProtocolError || isToolError).toBe(true);

    const details = isProtocolError ? JSON.stringify(rpc.error) : JSON.stringify(rpc.result);
    expect(details.toLowerCase()).toContain("name");

    // No successful greeting must be returned.
    expect(rpc.result?.structuredContent?.greeting).toBeUndefined();
    expect(textContent(rpc)).not.toContain("Welcome to the Stockroom MCP server.");
  });

  it("discovers both tools through tools/list", async () => {
    const id = `req-list-${crypto.randomUUID()}`;

    const response = await exports.default.fetch(buildToolsListRequest(id));

    expect(response.status).toBe(200);

    const rpc = await readRpcResponse(response);
    expect(rpc.jsonrpc).toBe("2.0");
    expect(rpc.id).toBe(id);
    expect(rpc.error).toBeUndefined();

    const names = (rpc.result?.tools ?? []).map((tool) => tool.name).sort();
    expect(names).toEqual(["get_time", "greet"]);
  });

  it("returns the current time for a valid Asia/Karachi timezone", async () => {
    const id = `req-karachi-${crypto.randomUUID()}`;

    const response = await exports.default.fetch(
      buildToolCallRequest({
        id,
        toolName: "get_time",
        arguments: { timezone: "Asia/Karachi" }
      })
    );

    expect(response.status).toBe(200);

    const rpc = await readRpcResponse(response);
    expect(rpc.jsonrpc).toBe("2.0");
    expect(rpc.id).toBe(id);
    expect(rpc.error).toBeUndefined();
    expect(rpc.result?.isError).not.toBe(true);

    const structured = rpc.result?.structuredContent as
      | { timezone?: unknown; currentTime?: unknown; isoUtc?: unknown }
      | undefined;

    expect(structured?.timezone).toBe("Asia/Karachi");
    expect(typeof structured?.currentTime).toBe("string");
    expect((structured?.currentTime as string).length).toBeGreaterThan(0);

    expect(typeof structured?.isoUtc).toBe("string");
    const isoUtc = structured?.isoUtc as string;
    expect(new Date(isoUtc).toISOString()).toBe(isoUtc);
  });

  it("returns a fixed error for an invalid timezone without echoing it", async () => {
    const id = `req-bad-zone-${crypto.randomUUID()}`;
    const invalidTimezone = "Not/A_Real_Zone";

    const response = await exports.default.fetch(
      buildToolCallRequest({
        id,
        toolName: "get_time",
        arguments: { timezone: invalidTimezone }
      })
    );

    expect(response.status).toBe(200);

    const rpc = await readRpcResponse(response);
    expect(rpc.jsonrpc).toBe("2.0");
    expect(rpc.id).toBe(id);
    expect(rpc.result?.isError).toBe(true);

    const text = textContent(rpc);
    expect(text).toContain("Invalid IANA timezone");
    // The fixed message must not echo the invalid input or leak internal text.
    expect(text).not.toContain(invalidTimezone);
    expect(rpc.result?.structuredContent).toBeUndefined();
  });

  it("rejects a whitespace-only greet name", async () => {
    const id = `req-blank-name-${crypto.randomUUID()}`;

    const response = await exports.default.fetch(
      buildToolCallRequest({
        id,
        toolName: "greet",
        arguments: { name: "   " }
      })
    );

    expect(response.status).toBe(200);

    const rpc = await readRpcResponse(response);
    expect(rpc.jsonrpc).toBe("2.0");
    expect(rpc.id).toBe(id);

    const isProtocolError = rpc.error !== undefined;
    const isToolError = rpc.result?.isError === true;
    expect(isProtocolError || isToolError).toBe(true);
    expect(rpc.result?.structuredContent?.greeting).toBeUndefined();
  });

  it("rejects an empty greet name", async () => {
    const id = `req-empty-name-${crypto.randomUUID()}`;

    const response = await exports.default.fetch(
      buildToolCallRequest({
        id,
        toolName: "greet",
        arguments: { name: "" }
      })
    );

    expect(response.status).toBe(200);

    const rpc = await readRpcResponse(response);
    expect(rpc.jsonrpc).toBe("2.0");
    expect(rpc.id).toBe(id);

    const isProtocolError = rpc.error !== undefined;
    const isToolError = rpc.result?.isError === true;
    expect(isProtocolError || isToolError).toBe(true);
    expect(rpc.result?.structuredContent?.greeting).toBeUndefined();
  });

  it("accepts a 100-character greet name", async () => {
    const id = `req-name-100-${crypto.randomUUID()}`;
    const name = "a".repeat(100);

    const response = await exports.default.fetch(
      buildToolCallRequest({
        id,
        toolName: "greet",
        arguments: { name }
      })
    );

    expect(response.status).toBe(200);

    const rpc = await readRpcResponse(response);
    expect(rpc.error).toBeUndefined();
    expect(rpc.result?.isError).not.toBe(true);
    expect(rpc.result?.structuredContent?.greeting).toBe(
      `Hello, ${name}! Welcome to the Stockroom MCP server.`
    );
  });

  it("rejects a 101-character greet name", async () => {
    const id = `req-name-101-${crypto.randomUUID()}`;
    const name = "a".repeat(101);

    const response = await exports.default.fetch(
      buildToolCallRequest({
        id,
        toolName: "greet",
        arguments: { name }
      })
    );

    expect(response.status).toBe(200);

    const rpc = await readRpcResponse(response);
    expect(rpc.jsonrpc).toBe("2.0");
    expect(rpc.id).toBe(id);

    const isProtocolError = rpc.error !== undefined;
    const isToolError = rpc.result?.isError === true;
    expect(isProtocolError || isToolError).toBe(true);
    expect(rpc.result?.structuredContent?.greeting).toBeUndefined();
  });

  it("rejects a get_time timezone longer than 64 characters", async () => {
    const id = `req-long-zone-${crypto.randomUUID()}`;
    const timezone = "A".repeat(65);

    const response = await exports.default.fetch(
      buildToolCallRequest({
        id,
        toolName: "get_time",
        arguments: { timezone }
      })
    );

    expect(response.status).toBe(200);

    const rpc = await readRpcResponse(response);
    expect(rpc.jsonrpc).toBe("2.0");
    expect(rpc.id).toBe(id);

    const isProtocolError = rpc.error !== undefined;
    const isToolError = rpc.result?.isError === true;
    expect(isProtocolError || isToolError).toBe(true);
    expect(rpc.result?.structuredContent?.timezone).toBeUndefined();
  });
});
