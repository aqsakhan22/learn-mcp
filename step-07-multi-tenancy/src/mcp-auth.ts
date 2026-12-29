import type { JWTPayload } from "jose";
import {
  isTenantContext,
  resolveTenantContext,
  type CurrentMemberLookup,
  type TenantContext,
} from "./tenant.js";

export type TrustedMcpContext = TenantContext;
export type { CurrentMemberLookup };

export function isTrustedMcpContext(value: unknown): value is TrustedMcpContext {
  return isTenantContext(value);
}

export function forbiddenMcpResponse(message: string): Response {
  return new Response(JSON.stringify({ error: "forbidden", error_description: message }), {
    status: 403,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

export async function resolveTrustedMcpContext(
  claims: JWTPayload,
  findCurrentMember: CurrentMemberLookup,
): Promise<TrustedMcpContext | Response> {
  return resolveTenantContext(
    claims as JWTPayload & { organizationId?: unknown },
    findCurrentMember,
  );
}
