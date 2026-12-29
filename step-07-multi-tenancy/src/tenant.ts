import type { JWTPayload } from "jose";

export const TENANT_TIERS = ["shared", "dedicated"] as const;
export type TenantTier = (typeof TENANT_TIERS)[number];

export interface TenantContext {
  readonly orgId: string;
  readonly userId: string;
  readonly role: string;
  readonly tier: TenantTier;
}

export interface TenantEnvelope {
  readonly orgId: string;
  readonly userId: string;
  readonly requestId: string;
}

export type CurrentMemberLookup = (
  userId: string,
  orgId: string,
) => Promise<{ role: string } | null>;

export type TenantTierLookup = (orgId: string) => Promise<TenantTier>;

function requirePart(value: string, label: string): string {
  if (!value || value.includes(":")) throw new Error(`Invalid tenant ${label}.`);
  return value;
}

/** Build a tenant-prefixed key for KV, caches and other per-company state. */
export function tenantKey(context: Pick<TenantContext, "orgId">, ...parts: string[]): string {
  return ["org", requirePart(context.orgId, "organization"), ...parts.map((part) => requirePart(part, "key part"))].join(":");
}

/** Build a stable company/user name for future Durable Object state. */
export function tenantObjectName(context: Pick<TenantContext, "orgId" | "userId">): string {
  return tenantKey(context, "user", context.userId);
}

/** Carry only trusted tenant identity needed by future background work. */
export function tenantEnvelope(
  context: Pick<TenantContext, "orgId" | "userId">,
  requestId: string,
): TenantEnvelope {
  return {
    orgId: requirePart(context.orgId, "organization"),
    userId: requirePart(context.userId, "user"),
    requestId: requirePart(requestId, "request"),
  };
}

export function isTenantContext(value: unknown): value is TenantContext {
  if (typeof value !== "object" || value === null) return false;
  const context = value as Record<string, unknown>;
  return (
    typeof context.orgId === "string" && context.orgId.length > 0 &&
    typeof context.userId === "string" && context.userId.length > 0 &&
    typeof context.role === "string" && context.role.length > 0 &&
    (context.tier === "shared" || context.tier === "dedicated")
  );
}

/** Resolve one trusted context; identity and role are never taken from tool input. */
export async function resolveTenantContext(
  claims: JWTPayload & { organizationId?: unknown },
  findCurrentMember: CurrentMemberLookup,
  findTier: TenantTierLookup = async () => "shared",
): Promise<TenantContext | Response> {
  const userId = claims.sub;
  const orgId = claims.organizationId;
  if (typeof userId !== "string" || userId.length === 0) {
    return new Response(JSON.stringify({ error: "forbidden", error_description: "The access token does not identify a user." }), { status: 403, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
  }
  if (typeof orgId !== "string" || orgId.length === 0) {
    return new Response(JSON.stringify({ error: "forbidden", error_description: "The access token does not identify a company." }), { status: 403, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
  }
  const member = await findCurrentMember(userId, orgId);
  if (!member || typeof member.role !== "string" || member.role.length === 0) {
    return new Response(JSON.stringify({ error: "forbidden", error_description: "The user is not a member of this company." }), { status: 403, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
  }
  return { orgId, userId, role: member.role, tier: await findTier(orgId) };
}
