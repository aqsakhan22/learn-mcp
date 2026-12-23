import type { JWTPayload } from "jose";

export interface TrustedMcpContext {
  readonly userId: string;
  readonly companyId: string;
  readonly role: string;
}

export type CurrentMemberLookup = (
  userId: string,
  companyId: string,
) => Promise<{ role: string } | null>;

export function isTrustedMcpContext(value: unknown): value is TrustedMcpContext {
  if (typeof value !== "object" || value === null) return false;
  const context = value as Record<string, unknown>;
  return (
    typeof context.userId === "string" && context.userId.length > 0 &&
    typeof context.companyId === "string" && context.companyId.length > 0 &&
    typeof context.role === "string" && context.role.length > 0
  );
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
  const userId = claims.sub;
  const companyId = claims.organizationId;

  if (typeof userId !== "string" || userId.length === 0) {
    return forbiddenMcpResponse("The access token does not identify a user.");
  }
  if (typeof companyId !== "string" || companyId.length === 0) {
    return forbiddenMcpResponse("The access token does not identify a company.");
  }

  const member = await findCurrentMember(userId, companyId);
  if (!member) {
    return forbiddenMcpResponse("The user is not a member of this company.");
  }

  return { userId, companyId, role: member.role };
}
