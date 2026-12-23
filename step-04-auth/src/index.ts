import { createMcpHandler } from "agents/mcp/server";
import { requireMcpAuth } from "@better-auth/mcp";
import type { AuthInfo } from "@modelcontextprotocol/server";
import { getOrgAdapter } from "better-auth/plugins";

import { auth } from "./auth.js";

import {
  forbiddenMcpResponse,
  isTrustedMcpContext,
  resolveTrustedMcpContext,
  type TrustedMcpContext,
} from "./mcp-auth.js";
import { createServer } from "./server.js";
import { env } from "cloudflare:workers";

import { handleSignIn } from "./sign-in.js";
import { handleConsent } from "./consent.js";
import { handleSignUp } from "./sign-up.js";

let notifyResourcesChanged: () => void = () => {};

// Created once at module level; the factory builds a new McpServer per request.
const handler = createMcpHandler(({ authInfo }) => {
  const requestContext: unknown = authInfo?.extra;
  if (!isTrustedMcpContext(requestContext)) {
    throw new Error("Missing trusted MCP request context.");
  }
  return createServer(notifyResourcesChanged, requestContext);
});
notifyResourcesChanged = () => handler.notify.resourcesChanged();

function bearerToken(request: Request): string | undefined {
  const authorization = request.headers.get("authorization");
  if (!authorization) return undefined;
  const [scheme, token] = authorization.split(/\s+/, 2);
  return scheme?.toLowerCase() === "bearer" && token ? token : undefined;
}

function scopesFromClaims(claims: Record<string, unknown>): string[] {
  return typeof claims.scope === "string"
    ? claims.scope.split(/\s+/).filter((scope) => scope.length > 0)
    : [];
}

function authInfoForRequest(
  request: Request,
  claims: Record<string, unknown>,
  requestContext: TrustedMcpContext,
): AuthInfo | Response {
  const token = bearerToken(request);
  const clientId = claims.azp;
  if (!token || typeof clientId !== "string" || clientId.length === 0) {
    return forbiddenMcpResponse("The verified access token has incomplete client context.");
  }

  const authInfo: AuthInfo = {
    token,
    clientId,
    scopes: scopesFromClaims(claims),
    extra: { ...requestContext },
  };
  if (typeof claims.exp === "number") authInfo.expiresAt = claims.exp;
  return authInfo;
}



const protectedMcpHandler = requireMcpAuth(
  auth,
  async (request, claims) => {
 
    const authContext = await auth.$context;
    const organizationAdapter = getOrgAdapter(
      authContext as unknown as Parameters<typeof getOrgAdapter>[0],
    );
    const requestContext = await resolveTrustedMcpContext(
      claims,
      (userId, companyId) =>
        organizationAdapter.findMemberByOrgId({
          userId,
          organizationId: companyId,
        }),
    );

    if (requestContext instanceof Response) return requestContext;

    const authInfo = authInfoForRequest(
      request,
      claims as Record<string, unknown>,
      requestContext,
    );
    if (authInfo instanceof Response) return authInfo;

   



return handler.fetch(request, { authInfo });


  },
  {
    resource: `${env.BETTER_AUTH_URL}/mcp`,
  },
);

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const pathname = new URL(request.url).pathname;

    if (pathname === "/mcp" || pathname.startsWith("/mcp/")) {
      return protectedMcpHandler(request);
    }
       if (pathname === "/sign-in") {
     return handleSignIn(request);
    }
    if (pathname === "/sign-up") {
  return handleSignUp(request);
}
    if (pathname === "/consent") {
  return handleConsent(request);
}
  

    return auth.handler(request);
  }
} satisfies ExportedHandler<Env>;
