import type { BrowserContext, Page } from "@playwright/test";

/** Opens Clover without a sign-in, so that its windows ask for a key at once. */
export const keysOnly = (target: BrowserContext | Page) =>
  target.addInitScript(() => {
    Object.assign(globalThis, {
      cloverSignIn: { clientId: "", app: "", helper: "" },
    });
  });
