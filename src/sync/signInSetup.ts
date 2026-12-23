import type { SignInSetup } from "./signIn.ts";

// Clover's registration as a GitHub App, and the address of its sign-in helper.
// None of this is secret: the app's secret is stored at Cloudflare only. While
// one is empty, Clover offers keys and no sign-in. See docs/github-sign-in.md.
const published: SignInSetup = {
  clientId: "Iv23liIUYR1vMo8GryI5",
  // The last part of the app's address, github.com/apps/<app>.
  app: "clover-notebook",
  helper: "https://clover-sign-in.slaker.workers.dev",
};

// The browser tests bring their own, so that they never depend on the real ones.
const testing = (globalThis as { cloverSignIn?: SignInSetup }).cloverSignIn;
export const signInSetup = testing ?? published;
export const canSignIn = Object.values(signInSetup).every(Boolean);
