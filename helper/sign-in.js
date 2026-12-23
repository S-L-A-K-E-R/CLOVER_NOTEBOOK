// The only part of Clover that runs on a server: a Cloudflare Worker that turns
// the code GitHub gives after a sign-in into a key for the browser. GitHub asks
// for the app's secret in this step, and a public website can't keep one.
//
// It stores nothing, logs nothing and never sees a file. Requests carry only a
// sign-in code or a refresh token. How to set it up: docs/github-sign-in.md.

const site = "https://clover-notebook.github.io";
const maxLength = 2000;

const headers = {
  "Access-Control-Allow-Origin": site,
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "POST",
  "Access-Control-Max-Age": "86400",
  "Cache-Control": "no-store",
  Vary: "Origin",
};
const answer = (body, status = 200) => Response.json(body, { status, headers });
const isText = (value) =>
  typeof value === "string" && value.length > 0 && value.length < maxLength;

// What GitHub should be asked for, or undefined if the request makes no sense.
async function readRequest(request) {
  const text = await request.text();
  if (text.length > maxLength) return;
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return;
  }
  if (isText(body?.code) && isText(body.verifier))
    return { code: body.code, code_verifier: body.verifier };
  if (isText(body?.refresh))
    return { grant_type: "refresh_token", refresh_token: body.refresh };
}

export default {
  async fetch(request, env) {
    if (request.headers.get("Origin") !== site)
      return answer({ error: "wrong_site" }, 403);
    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers });
    if (request.method !== "POST")
      return answer({ error: "wrong_method" }, 405);
    if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET)
      return answer({ error: "not_set_up" }, 500);
    const wanted = await readRequest(request);
    if (!wanted) return answer({ error: "wrong_request" }, 400);

    let result;
    try {
      const response = await fetch(
        "https://github.com/login/oauth/access_token",
        {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            client_id: env.GITHUB_CLIENT_ID,
            client_secret: env.GITHUB_CLIENT_SECRET,
            ...wanted,
          }),
        },
      );
      result = await response.json();
    } catch {
      return answer({ error: "github_unavailable" }, 502);
    }
    // GitHub reports a refused code with status 200.
    if (!isText(result?.access_token))
      return answer({ error: String(result?.error ?? "unknown") }, 400);
    return answer({
      token: result.access_token,
      expiresIn: result.expires_in,
      refresh: result.refresh_token,
    });
  },
};
