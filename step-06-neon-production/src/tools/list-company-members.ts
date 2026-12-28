import { getOrgAdapter } from "better-auth/plugins";
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/server";

import { auth } from "../auth.js";
import type { TrustedMcpContext } from "../mcp-auth.js";

const listCompanyMembersOutputSchema = z.object({
  members: z.array(
    z.object({
      userId: z.string(),
      name: z.string(),
      email: z.string(),
      role: z.string(),
    }),
  ),
  total: z.number().int().nonnegative(),
});

function errorResult(message: string) {
  return {
    content: [{ type: "text" as const, text: message }],
    isError: true,
  };
}

export function registerListCompanyMembersTool(
  server: McpServer,
  requestContext?: TrustedMcpContext,
): void {
  server.registerTool(
    "list_company_members",
    {
      title: "List company members",
      description:
        "List members of the authenticated company. Only company admins may use this tool.",
      inputSchema: z.object({}),
      outputSchema: listCompanyMembersOutputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async () => {
      if (!requestContext || requestContext.role !== "admin") {
        return errorResult("Forbidden (403): only company admins may list company members.");
      }

      const authContext = await auth.$context;
      const organizationAdapter = getOrgAdapter(
        authContext as unknown as Parameters<typeof getOrgAdapter>[0],
      );
      const result = await organizationAdapter.listMembers({
        organizationId: requestContext.companyId,
      });
      const members = result.members.map((member) => ({
        userId: member.userId,
        name: member.user.name,
        email: member.user.email,
        role: member.role,
      }));

      return {
        content: [{ type: "text", text: JSON.stringify({ members, total: result.total }) }],
        structuredContent: { members, total: result.total },
      };
    },
  );
}
