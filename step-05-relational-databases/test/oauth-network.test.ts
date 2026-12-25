import { afterEach, describe, expect, it, vi } from "vitest";

import { fetchClientMetadataResource } from "../src/oauth-network.js";


describe("CIMD metadata fetch security", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it.each([
    "https://chatgpt.com/oauth/client.json",
    "https://claude.ai/oauth/mcp-oauth-client-metadata",
  ])("allows the exact provider hostname in %s", async (url) => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("{}", {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    const response = await fetchClientMetadataResource(url);

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([301, 302, 303, 307, 308])(
    "rejects HTTP %i redirects",
    async (status) => {
      vi.spyOn(globalThis, "fetch").mockResolvedValue(
        new Response(null, {
          status,
          headers: {
            location: "https://example.com/redirected",
          },
        }),
      );

      await expect(
        fetchClientMetadataResource(
          "https://chatgpt.com/oauth/client.json",
        ),
      ).rejects.toThrow("CIMD metadata redirects are not allowed");
    },
  );

  it("allows HTTP 304 Not Modified", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(null, {
        status: 304,
      }),
    );

    const response = await fetchClientMetadataResource(
      "https://chatgpt.com/oauth/client.json",
    );

    expect(response.status).toBe(304);
  });

  it("rejects CIMD metadata from a non-allowlisted host", async () => {
    await expect(
      fetchClientMetadataResource("https://example.com/oauth/client.json"),
    ).rejects.toThrow("CIMD metadata host is not allowed");
  });

  it.each([
    "https://chatgpt.com.evil.example/oauth/client.json",
    "https://evil-chatgpt.com/oauth/client.json",
    "https://claude.ai.evil.example/oauth/client.json",
  ])("rejects deceptive hostname %s", async (url) => {
    await expect(fetchClientMetadataResource(url)).rejects.toThrow(
      "CIMD metadata host is not allowed",
    );
  });

  it("rejects a deceptive userinfo URL", async () => {
    await expect(
      fetchClientMetadataResource(
        "https://claude.ai@evil.example/oauth/client.json",
      ),
    ).rejects.toThrow();
  });

  it("rejects non-HTTPS metadata URLs", async () => {
    await expect(
      fetchClientMetadataResource("http://chatgpt.com/oauth/client.json"),
    ).rejects.toThrow("CIMD metadata URL must use HTTPS");
  });

it("rejects CIMD metadata larger than 5 KB", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(null, {
      status: 200,
      headers: {
        "content-length": String(5 * 1024 + 1),
      },
    }),
  );

  await expect(
    fetchClientMetadataResource(
      "https://chatgpt.com/oauth/client.json",
    ),
  ).rejects.toThrow(
    "CIMD metadata document exceeds the 5 KB size limit",
  );
});

it("rejects an oversized CIMD body without Content-Length", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response("x".repeat(5 * 1024 + 1), {
      status: 200,
    }),
  );

  await expect(
    fetchClientMetadataResource(
      "https://chatgpt.com/oauth/client.json",
    ),
  ).rejects.toThrow(
    "CIMD metadata document exceeds the 5 KB size limit",
  );
});

it("passes a five-second timeout signal to the fetch", async () => {
  vi.useFakeTimers();
  vi.spyOn(globalThis, "fetch").mockImplementation(
    (_input, init) =>
      new Promise((_resolve, reject) => {
        const signal = init?.signal;
        if (!signal) {
          reject(new Error("Expected a timeout signal"));
          return;
        }
        signal.addEventListener(
          "abort",
          () => reject(signal.reason),
          { once: true },
        );
      }),
  );

  const request = fetchClientMetadataResource(
    "https://claude.ai/oauth/mcp-oauth-client-metadata",
  );
  await vi.advanceTimersByTimeAsync(5_000);

  await expect(request).rejects.toThrow();
});

});
