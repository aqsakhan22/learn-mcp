import { getOrgAdapter } from "better-auth/plugins";
import type { User } from "better-auth";
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import { env } from "cloudflare:workers";

import { auth } from "../auth.js";
import { forTenant } from "../db.js";
import { tenantKey } from "../tenant.js";
import {
  companySettingsOutputSchema,
  readCompanySettings,
  updateCompanySettings,
  updateCompanySettingsInputSchema,
} from "../company-settings.js";
import type { TrustedMcpContext } from "../mcp-auth.js";

const companySchema = z.object({ id: z.string(), name: z.string(), slug: z.string() });
const listCompaniesOutputSchema = z.object({ reconnectRequired: z.literal(true), companies: z.array(companySchema) });
const invitationInputSchema = z.object({ email: z.string().email(), role: z.enum(["member", "admin"]) }).strict();
const invitationOutputSchema = z.object({ invitationId: z.string(), email: z.string().email(), role: z.string() });
const removeMemberInputSchema = z.object({ email: z.string().email() }).strict();
const removeMemberOutputSchema = z.object({ removed: z.literal(true), email: z.string().email() });

function errorResult(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true };
}

function adminRequired(context: TrustedMcpContext | undefined): string | null {
  if (!context) return "Forbidden (403): trusted company context is required.";
  if (context.role !== "admin") return "Forbidden (403): only company admins may perform this action.";
  return null;
}

function settingsCache(): KVNamespace | undefined {
  return (env as unknown as { SETTINGS?: KVNamespace }).SETTINGS;
}

export function registerCompanyTools(server: McpServer, requestContext?: TrustedMcpContext): void {
  server.registerTool("list_my_companies", {
    title: "List my companies",
    description: "List companies belonging to the signed-in user. Reconnect to work in another company; this tool never switches the company represented by the current token.",
    inputSchema: z.object({}).strict(),
    outputSchema: listCompaniesOutputSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async () => {
    if (!requestContext) return errorResult("Forbidden (403): trusted company context is required.");
    try {
      const context = await auth.$context;
      const organizations = await getOrgAdapter(context as unknown as Parameters<typeof getOrgAdapter>[0]).listOrganizations(requestContext.userId);
      const value = { reconnectRequired: true as const, companies: organizations.map((organization) => ({ id: organization.id, name: organization.name, slug: organization.slug })) };
      return { content: [{ type: "text", text: JSON.stringify(value) }], structuredContent: value };
    } catch {
      return errorResult("Unable to list the user's companies.");
    }
  });

  server.registerTool("get_company_settings", {
    title: "Get company settings",
    description: "Read settings for the authenticated company. Settings are tenant-scoped and never selected by tool input.",
    inputSchema: z.object({}).strict(),
    outputSchema: companySettingsOutputSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async () => {
    if (!requestContext) return errorResult("Forbidden (403): trusted company context is required.");
    const key = tenantKey(requestContext, "settings");
    const kv = settingsCache();
    try {
      const cached = kv ? await kv.get(key, "json") : null;
      const parsed = cached ? companySettingsOutputSchema.parse(cached) : await forTenant({ HYPERDRIVE: env.HYPERDRIVE, HYPERDRIVE_ENTERPRISE: env.HYPERDRIVE_ENTERPRISE }, requestContext, (client) => readCompanySettings(client, requestContext.orgId), { readOnly: false });
      if (kv && !cached) await kv.put(key, JSON.stringify(parsed));
      return { content: [{ type: "text", text: JSON.stringify(parsed) }], structuredContent: parsed };
    } catch {
      return errorResult("Unable to read company settings.");
    }
  });

  server.registerTool("update_company_settings", {
    title: "Update company settings",
    description: "Update settings for the authenticated company. Only the current admin may use this tool; company identity is trusted from the request context.",
    inputSchema: updateCompanySettingsInputSchema,
    outputSchema: companySettingsOutputSchema,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async (input) => {
    const denied = adminRequired(requestContext);
    if (denied) return errorResult(denied);
    const key = tenantKey(requestContext!, "settings");
    try {
      const result = await forTenant({ HYPERDRIVE: env.HYPERDRIVE, HYPERDRIVE_ENTERPRISE: env.HYPERDRIVE_ENTERPRISE }, requestContext!, (client) => updateCompanySettings(client, requestContext!.orgId, input));
      const kv = settingsCache();
      if (kv) await kv.delete(key);
      return { content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: result };
    } catch {
      return errorResult("Unable to update company settings.");
    }
  });

  server.registerTool("invite_member", {
    title: "Invite a member",
    description: "Invite a verified-email account to the authenticated company. Only admins may invite; the server sends no email and the invitee must accept from a signed-in page.",
    inputSchema: invitationInputSchema,
    outputSchema: invitationOutputSchema,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, async (input) => {
    const denied = adminRequired(requestContext);
    if (denied) return errorResult(denied);
    try {
      const context = await auth.$context;
      const adapter = getOrgAdapter(context as unknown as Parameters<typeof getOrgAdapter>[0]);
      const user = await context.adapter.findOne<User>({ model: "user", where: [{ field: "id", value: requestContext!.userId }] });
      if (!user) return errorResult("Unable to identify the authenticated administrator.");
      const invitation = await adapter.createInvitation({ invitation: { email: input.email, role: input.role, organizationId: requestContext!.orgId, teamIds: [] }, user });
      return { content: [{ type: "text", text: JSON.stringify({ invitationId: invitation.id, email: invitation.email, role: invitation.role }) }], structuredContent: { invitationId: invitation.id, email: invitation.email, role: invitation.role } };
    } catch {
      return errorResult("Unable to create the company invitation.");
    }
  });

  server.registerTool("remove_member", {
    title: "Remove a member",
    description: "Remove a member from the authenticated company by verified email. Only admins may remove members; membership is rechecked on the next request.",
    inputSchema: removeMemberInputSchema,
    outputSchema: removeMemberOutputSchema,
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  }, async (input) => {
    const denied = adminRequired(requestContext);
    if (denied) return errorResult(denied);
    try {
      const context = await auth.$context;
      const adapter = getOrgAdapter(context as unknown as Parameters<typeof getOrgAdapter>[0]);
      const member = await adapter.findMemberByEmail({ email: input.email, organizationId: requestContext!.orgId });
      if (!member) return errorResult("Member not found.");
      await adapter.deleteMember({ memberId: member.id, organizationId: requestContext!.orgId });
      const value = { removed: true as const, email: input.email };
      return { content: [{ type: "text", text: JSON.stringify(value) }], structuredContent: value };
    } catch {
      return errorResult("Unable to remove the company member.");
    }
  });
}
