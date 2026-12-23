import { afterEach, describe, expect, it, vi } from "vitest";

import { fetchClientMetadataResource } from "../src/oauth-network.js";


describe("CIMD metadata fetch security", () => {
  afterEach(() => {
    vi.restoreAllMocks();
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
    fetchClientMetadataResource(
      "https://example.com/oauth/client.json",
    ),
  ).rejects.toThrow("CIMD metadata host is not allowed");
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


});