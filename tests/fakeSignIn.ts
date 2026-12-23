import { createHash } from "node:crypto";
import helper from "../helper/sign-in.js";
import type { FakeGitHub } from "./fakeGitHub.ts";

const site = "https://clover-notebook.github.io";
const env = { GITHUB_CLIENT_ID: "client", GITHUB_CLIENT_SECRET: "secret" };

// The sign-in pages of github.com, and the real helper talking to them. Codes and
// refresh tokens work once, and only the latest token opens the repository.
export class FakeSignIn {
  setup = {
    clientId: env.GITHUB_CLIENT_ID,
    app: "clover-test",
    helper: "https://helper.test/",
  };
  github: FakeGitHub;
  lifetime = 28_800;
  // Set to have GitHub refuse every refresh token, as when the user removes Clover.
  revoked = false;
  requests: string[] = [];
  #codes = new Map<string, string>();
  #refresh = "";
  #count = 0;
  constructor(github: FakeGitHub) {
    this.github = github;
  }

  // The user approves Clover. Returns the address GitHub sends them to.
  approve(address: string) {
    const query = new URL(address).searchParams;
    const code = "code" + ++this.#count;
    this.#codes.set(code, query.get("code_challenge")!);
    const back = new URL(query.get("redirect_uri")!);
    back.searchParams.set("code", code);
    back.searchParams.set("state", query.get("state")!);
    return back.href;
  }

  #exchange(body: Record<string, string>) {
    if (body.client_id !== "client" || body.client_secret !== "secret")
      return { error: "incorrect_client_credentials" };
    if (body.grant_type === "refresh_token") {
      if (this.revoked || body.refresh_token !== this.#refresh)
        return { error: "bad_refresh_token" };
    } else {
      const hash = createHash("sha256").update(body.code_verifier);
      if (this.#codes.get(body.code) !== hash.digest("base64url"))
        return { error: "bad_verification_code" };
      this.#codes.delete(body.code);
    }
    const n = ++this.#count;
    this.github.token = "ghu_" + n;
    this.#refresh = "ghr_" + n;
    return {
      access_token: this.github.token,
      expires_in: this.lifetime,
      refresh_token: this.#refresh,
    };
  }

  // Ask the helper, as the published site would.
  async ask(init: RequestInit, origin = site, settings: object = env) {
    this.requests.push(String(init.body));
    const real = globalThis.fetch;
    globalThis.fetch = async (_, request) =>
      Response.json(this.#exchange(JSON.parse(String(request!.body))));
    try {
      return await helper.fetch(
        new Request(this.setup.helper, {
          method: init.method,
          body: init.body,
          headers: { Origin: origin },
        }),
        settings,
      );
    } finally {
      globalThis.fetch = real;
    }
  }
}
