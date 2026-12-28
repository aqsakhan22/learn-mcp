import { auth } from "./auth.js";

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

function renderSignIn(oauthQuery: string, error?: string): Response {
  return htmlResponse(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>Sign in</title>
  </head>
  <body>
    <h1>Sign in</h1>

    ${error ? `<p>${escapeHtml(error)}</p>` : ""}

    <form method="post" action="/sign-in">
      <input
        type="hidden"
        name="oauth_query"
        value="${escapeHtml(oauthQuery)}"
      >

      <label>
        Email
        <input type="email" name="email" required>
      </label>

      <label>
        Password
        <input type="password" name="password" required>
      </label>

      <button type="submit">Sign in</button>
      <p>
  New user?
  <a href="/sign-up?${escapeHtml(oauthQuery)}">Create account</a>
</p>
    </form>
  </body>
</html>`);
}

async function submitSignIn(request: Request): Promise<Response> {
  const form = await request.formData();

  const email = form.get("email");
  const password = form.get("password");
  const oauthQuery = form.get("oauth_query");

  if (
    typeof email !== "string" ||
    typeof password !== "string" ||
    typeof oauthQuery !== "string" ||
    !oauthQuery
  ) {
    return htmlResponse("Email, password and OAuth continuation are required.", 400);
  }

  try {
    const signInResponse = await auth.api.signInEmail({
      body: {
        email,
        password,
        rememberMe: true,
      },
      asResponse: true,
    });

    if (!signInResponse.ok) {
      return renderSignIn(oauthQuery, "Invalid email or password.");
    }

    const location = `/api/auth/oauth2/authorize?${oauthQuery}`;

    const headers = new Headers({
      location,
      "cache-control": "no-store",
    });

    const sessionCookie = signInResponse.headers.get("set-cookie");
    if (sessionCookie) {
      headers.set("set-cookie", sessionCookie);
    }

    return new Response(null, {
      status: 302,
      headers,
    });
  } catch {
    return renderSignIn(oauthQuery, "Sign-in failed.");
  }
}

export async function handleSignIn(request: Request): Promise<Response> {
  if (request.method === "GET") {
    const oauthQuery = new URL(request.url).search.slice(1);

    if (!oauthQuery) {
      return htmlResponse("Missing OAuth authorization request.", 400);
    }

    return renderSignIn(oauthQuery);
  }

  if (request.method === "POST") {
    return submitSignIn(request);
  }

  return new Response(null, {
    status: 405,
    headers: { allow: "GET, POST" },
  });
}
