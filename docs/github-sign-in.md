# Set up “Sign in with GitHub”

These steps were done on 2026-12-23, and the button is on the live site. They are kept here for moving or repeating the setup. They take about 15 minutes, once. Everything is free. While a value in `signInSetup.ts` is empty, the button stays hidden.

There are two parts. The **GitHub app** is Clover’s name badge at GitHub. The **helper** is a tiny program at Cloudflare that finishes a sign-in, because GitHub asks for a secret that a public website can’t hide. The helper stores nothing, and code never passes through it.

> **The secret:** in part 3, GitHub shows a _client secret_. Copy it straight from GitHub to Cloudflare. Never put it in a chat, an email or this repository. If it ever leaks, delete it on GitHub, create a new one and repeat step 3.

## 1. Put the helper on Cloudflare

1. Create a free account at [dash.cloudflare.com](https://dash.cloudflare.com/sign-up). It does not need a domain or a payment card.
2. Open **Workers & Pages**, create an application and pick the simplest starting point, a “Hello World” Worker. Name it `clover-sign-in` and deploy it.
3. Choose **Edit code**, delete what is there, paste all of [helper/sign-in.js](../helper/sign-in.js) and deploy again.
4. Copy the Worker’s address. Clover’s is `https://clover-sign-in.slaker.workers.dev`.

Opening that address shows `{"error":"wrong_site"}`. That is correct: it only answers Clover.

## 2. Create the GitHub app

1. Open [this form, already filled in](https://github.com/organizations/clover-notebook/settings/apps/new?name=Clover+Notebook&url=https%3A%2F%2Fide.clover-notebook.net%2F&callback_urls%5B%5D=https%3A%2F%2Fide.clover-notebook.net%2F&setup_url=https%3A%2F%2Fide.clover-notebook.net%2F&setup_on_update=true&request_oauth_on_install=false&public=true&webhook_active=false&contents=write).
2. Check these points, then choose **Create GitHub App**:
   - **Callback URL** and **Setup URL** are both `https://ide.clover-notebook.net/`, with the slash at the end.
   - **Expire user authorization tokens** is on.
   - **Webhook → Active** is off.
   - **Repository permissions → Contents** is **Read and write**. Metadata is added by itself.
   - **Repository creation** is **Read and write**, for **New repository** in Clover. It can’t delete or change repositories. Set it by hand, because the form does not. Nothing else is needed.
   - It can be installed on **Any account**.
3. If the name is taken, choose another. People see it when they sign in.

## 3. Connect the two

1. On the app’s page at GitHub, copy the **Client ID**. It is not secret.
2. At Cloudflare, open the Worker, then **Settings → Variables and Secrets → Add**. Add `GITHUB_CLIENT_ID` as text, with that ID.
3. At GitHub, choose **Generate a new client secret** and copy it.
4. At Cloudflare, add `GITHUB_CLIENT_SECRET` with the type **Secret**, paste it and choose **Deploy**. From now on nobody can read it there.

## 4. Turn the button on

Three values go into `src/sync/signInSetup.ts`. None of them is secret, so they can be sent in a chat:

- `clientId`: the Client ID
- `app`: the last part of the app’s public address, `github.com/apps/…`
- `helper`: the Worker’s address

The same pull request adds the button to the README and to “What’s new”. After it is merged, sign in on the live site with a real account and try both sync and opening a repository.

## Good to know

- **Limits:** the free plan answers [100,000 requests a day](https://developers.cloudflare.com/workers/platform/limits/). A signed-in browser needs about one every 8 hours of use. If the limit is reached, new sign-ins wait until midnight UTC. Keys keep working.
- **Changing the helper:** a merged change to `helper/sign-in.js` does not reach Cloudflare by itself. Paste the new version as in part 1.
- **Moving the site:** change `site` in the helper, paste the helper at Cloudflare again, and change the homepage, callback and setup addresses in the GitHub app.
- **Turning it off:** empty the three values. People can still use a key.
- **Workflow files:** GitHub refuses commits that change `.github/workflows` without another permission, which Clover does not ask for.
