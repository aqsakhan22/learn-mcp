import { describe, expect, it } from "vitest";

import {
  resolveTenantContext,
  tenantEnvelope,
  tenantKey,
  tenantObjectName,
} from "../src/tenant.js";

describe("trusted tenant context helpers", () => {
  const context = { orgId: "company-a", userId: "user-a", role: "member", tier: "shared" as const };

  it("derives identity from verified claims and the current membership role", async () => {
    const result = await resolveTenantContext(
      { sub: "user-a", organizationId: "company-a", role: "attacker", tier: "dedicated" },
      async (userId, orgId) => {
        expect(userId).toBe("user-a");
        expect(orgId).toBe("company-a");
        return { role: "admin" };
      },
      async () => "shared",
    );
    expect(result).toEqual({ orgId: "company-a", userId: "user-a", role: "admin", tier: "shared" });
  });

  it("rejects a removed member and missing company claim", async () => {
    const removed = await resolveTenantContext({ sub: "user-a", organizationId: "company-a" }, async () => null);
    expect(removed).toBeInstanceOf(Response);
    expect((removed as Response).status).toBe(403);

    const missingCompany = await resolveTenantContext({ sub: "user-a" }, async () => ({ role: "member" }));
    expect(missingCompany).toBeInstanceOf(Response);
    expect((missingCompany as Response).status).toBe(403);
  });

  it("creates tenant-scoped keys, object names and background envelopes", () => {
    expect(tenantKey(context, "settings")).toBe("org:company-a:settings");
    expect(tenantObjectName(context)).toBe("org:company-a:user:user-a");
    expect(tenantEnvelope(context, "request-a")).toEqual({ orgId: "company-a", userId: "user-a", requestId: "request-a" });
  });

  it("rejects delimiters that could escape a tenant namespace", () => {
    expect(() => tenantKey({ orgId: "company:a" }, "settings")).toThrow();
    expect(() => tenantEnvelope(context, "request:a")).toThrow();
  });
});
