import type { ClientMetadataResourceFetch } from "@better-auth/oauth-provider";

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const ALLOWED_CIMD_HOSTS = new Set(["chatgpt.com", "claude.ai"]);

export const fetchClientMetadataResource: ClientMetadataResourceFetch =
  async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);

    if (url.protocol !== "https:") {
      throw new TypeError("CIMD metadata URL must use HTTPS");
    }
    if (!ALLOWED_CIMD_HOSTS.has(url.hostname)) {
      throw new TypeError("CIMD metadata host is not allowed");
    }

    const response = await fetch(request, {
      redirect: "manual",
      signal: AbortSignal.timeout(5_000),
    });

    if (REDIRECT_STATUSES.has(response.status)) {
      throw new TypeError("CIMD metadata redirects are not allowed");
    }
    const contentLength = response.headers.get("content-length");

    if (contentLength !== null && Number(contentLength) > 5 * 1024) {
      throw new TypeError(
        "CIMD metadata document exceeds the 5 KB size limit",
      );
    }

    if (contentLength === null) {
      const body = await response.clone().arrayBuffer();

      if (body.byteLength > 5 * 1024) {
        throw new TypeError(
          "CIMD metadata document exceeds the 5 KB size limit",
        );
      }
    }

    return response;
  };
