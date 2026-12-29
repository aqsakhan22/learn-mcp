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

export function signUpFailureMessage(status: number): string {
  if (status === 409) return "An account with that email already exists.";
  if (status === 400) return "Please check your name, email and password and try again.";
  return "Account creation failed. Please try again.";
}

function renderSignUp(oauthQuery: string, error?: string): Response {
  return htmlResponse(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>Create account</title>
  </head>
  <body>
    <h1>Create account</h1>

    ${error ? `<p>${escapeHtml(error)}</p>` : ""}

    <form method="post" action="/sign-up">
      <input
        type="hidden"
        name="oauth_query"
        value="${escapeHtml(oauthQuery)}"
      >

      <label>
        Name
        <input type="text" name="name" required>
      </label>

      <label>
        Email
        <input type="email" name="email" required>
      </label>

      <label>
        Password
        <input type="password" name="password" minlength="8" required>
      </label>

      <button type="submit">Create account</button>
    </form>
  </body>
</html>`);
}

async function submitSignUp(request: Request): Promise<Response> {
  const form = await request.formData();

  const name = form.get("name");
  const email = form.get("email");
  const password = form.get("password");
  const oauthQuery = form.get("oauth_query");

  if (
    typeof name !== "string" ||
    typeof email !== "string" ||
    typeof password !== "string" ||
    typeof oauthQuery !== "string" ||
    !oauthQuery
  ) {
    return htmlResponse("Name, email, password and OAuth continuation are required.", 400);
  }

  try {
    const signUpResponse = await auth.api.signUpEmail({
      body: {
        name,
        email,
        password,
      },
      asResponse: true,
    });

    if (!signUpResponse.ok) {
      console.warn("Sign-up provider rejected the request.", { status: signUpResponse.status });
      return renderSignUp(oauthQuery, signUpFailureMessage(signUpResponse.status));
    }

    const headers = new Headers({
      location: `/api/auth/oauth2/authorize?${oauthQuery}`,
      "cache-control": "no-store",
    });

    const sessionCookie = signUpResponse.headers.get("set-cookie");

    if (sessionCookie) {
      headers.set("set-cookie", sessionCookie);
    }

    return new Response(null, {
      status: 302,
      headers,
    });
  } catch (error) {
    console.warn("Sign-up provider request failed.", {
      errorType: error instanceof Error ? error.name : "unknown",
    });
    return renderSignUp(oauthQuery, signUpFailureMessage(500));
  }
}

export async function handleSignUp(request: Request): Promise<Response> {
  if (request.method === "GET") {
    const oauthQuery = new URL(request.url).search.slice(1);

    if (!oauthQuery) {
      return htmlResponse("Missing OAuth authorization request.", 400);
    }

    return renderSignUp(oauthQuery);
  }

  if (request.method === "POST") {
    return submitSignUp(request);
  }

  return new Response(null, {
    status: 405,
    headers: { allow: "GET, POST" },
  });
}
