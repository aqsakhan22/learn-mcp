import { auth } from "./auth.js";


async function listUserOrganizations(request: Request) {
  try {
    return await auth.api.listOrganizations({
      headers: request.headers,
    });
  } catch {
    return null;
  }
}
function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function htmlResponse(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

async function renderConsent(
  request: Request,
  oauthQuery: string,
): Promise<Response> {
  const organizations = await listUserOrganizations(request);

  if (!organizations) {
    return htmlResponse("Sign-in is required.", 401);
  }

  if (organizations.length === 0) {
    return htmlResponse(
      "No company is available for this account.",
      403,
    );
  }

  const options = organizations
    .map(
      (organization) =>
        `<option value="${escapeHtml(organization.id)}">${escapeHtml(
          organization.name,
        )}</option>`,
    )
    .join("");

  return htmlResponse(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>Authorize access</title>
  </head>

  <body>
    <h1>Authorize access</h1>

    <p>Choose the company this AI client may access.</p>

    <form method="post" action="/consent">
      <input
        type="hidden"
        name="oauth_query"
        value="${escapeHtml(oauthQuery)}"
      >

      <label>
        Company
        <select name="organization_id" required>
          ${options}
        </select>
      </label>

      <p>Allow this AI client to access your MCP server?</p>

      <button type="submit" name="decision" value="approve">
        Approve
      </button>

      <button type="submit" name="decision" value="deny">
        Deny
      </button>
    </form>
  </body>
</html>`);
}

async function submitConsent(request: Request): Promise<Response> {
  const form = await request.formData();

  const oauthQuery = form.get("oauth_query");
  const decision = form.get("decision");
  const organizationId = form.get("organization_id");

  if (
    typeof oauthQuery !== "string" ||
  !oauthQuery ||
  typeof organizationId !== "string" ||
  !organizationId ||
  (decision !== "approve" && decision !== "deny")
  ) 
  {
    return htmlResponse("Invalid consent request.", 400);
  }

  const organizations = await listUserOrganizations(request);

if (!organizations) {
  return htmlResponse("Sign-in is required.", 401);
}

if (
  !organizations.some(
    (organization) => organization.id === organizationId,
  )
) {
  return htmlResponse(
    "That company is not available for this account.",
    403,
  );
}

const activeOrganizationResponse =
  await auth.api.setActiveOrganization({
    headers: request.headers,
    body: {
      organizationId,
    },
    asResponse: true,
  });

if (!activeOrganizationResponse.ok) {
  return htmlResponse(
    "The company selection could not be applied.",
    403,
  );
}

const sessionCookie =
  activeOrganizationResponse.headers.get("set-cookie");

const consentCookie =
  sessionCookie ?? request.headers.get("cookie") ?? "";

  const response = await auth.handler(
    new Request(new URL("/api/auth/oauth2/consent", request.url), {
      method: "POST",
     headers: {
  "content-type": "application/json",
 cookie: consentCookie,
  origin: new URL(request.url).origin,
},
      body: JSON.stringify({
        accept: decision === "approve",
        oauth_query: oauthQuery,
      }),
    }),
  );

  if (!response.ok) {
    return response;
  }

  const result = await response.json() as {
    redirect?: boolean;
    url?: string;
  };

  if (result.redirect === true && typeof result.url === "string") {
  const headers = new Headers({
    location: result.url,
    "cache-control": "no-store",
  });

  if (sessionCookie) {
    headers.set("set-cookie", sessionCookie);
  }

  return new Response(null, {
    status: 302,
    headers,
  });
}

  return htmlResponse("OAuth consent did not return a redirect.", 500);
}

export async function handleConsent(request: Request): Promise<Response> {
  if (request.method === "GET") {
    const oauthQuery = new URL(request.url).search.slice(1);

    if (!oauthQuery) {
      return htmlResponse("Missing OAuth consent request.", 400);
    }

    return await renderConsent(request, oauthQuery);
  }

  if (request.method === "POST") {
    return submitConsent(request);
  }

  return new Response(null, {
    status: 405,
    headers: { allow: "GET, POST" },
  });
}
