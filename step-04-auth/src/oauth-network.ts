import type { ClientMetadataResourceFetch } from "@better-auth/oauth-provider";

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export const fetchClientMetadataResource: ClientMetadataResourceFetch =
  async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);

    if (url.protocol !== "https:") {
      throw new TypeError("CIMD metadata URL must use HTTPS");
    }

    const response = await fetch(request, {
      redirect: "manual",
    });

    if (REDIRECT_STATUSES.has(response.status)) {
      throw new TypeError("CIMD metadata redirects are not allowed");
    }

    return response;
  };