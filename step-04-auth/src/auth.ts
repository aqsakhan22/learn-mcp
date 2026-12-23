import { cimd } from "@better-auth/cimd";
import { fetchClientMetadataResource } from "./oauth-network.js";
import { mcp } from "@better-auth/mcp";
import { betterAuth } from "better-auth";
import { organization, jwt } from "better-auth/plugins";
import { env } from "cloudflare:workers";

const baseURL = env.BETTER_AUTH_URL ?? "http://localhost:5173";



function getActiveOrganizationId(
  session: unknown,
): string | undefined {
  if (typeof session !== "object" || session === null) {
    return undefined;
  }

  const organizationId = (
    session as { activeOrganizationId?: unknown }
  ).activeOrganizationId;

  return typeof organizationId === "string" &&
    organizationId.length > 0
    ? organizationId
    : undefined;
}



export const auth = betterAuth({
  database: env.AUTH_DB,
  baseURL,
  secret: process.env.BETTER_AUTH_SECRET,
   emailAndPassword: {
    enabled: true,
    disableSignUp: false,
  },
  disabledPaths: ["/token"],
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          await auth.api.createOrganization({
            body: {
              name: "Personal Company",
              slug: `personal-${user.id}`,
              userId: user.id,
              keepCurrentActiveOrganization: true,
            },
          });
        },
      },
    },
  },
  plugins: [
    organization({ creatorRole: "admin" }),
    jwt({ disableSettingJwtHeader: true }),
    mcp({
      loginPage: "/sign-in",
      consentPage: "/consent",
      postLogin: {
        page: "/consent",
        shouldRedirect: ({ session }) => !session.activeOrganizationId,
       consentReferenceId: ({ session }) => {


  const organizationId = getActiveOrganizationId(session);
  return organizationId;
},
      },
     
      customAccessTokenClaims: ({ referenceId }) => {

  return referenceId
    ? { organizationId: referenceId }
    : {};
},

      resource: `${baseURL}/mcp`,
      allowDynamicClientRegistration: true,
      allowUnauthenticatedClientRegistration: true,
    }),
    cimd({
      fetchClientMetadataResource,
      metadataProfile: "mcp-2026-07-28",
    }),
  ],
});
