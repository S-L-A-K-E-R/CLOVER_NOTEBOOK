import { createServer } from "node:http";
import { readFileSync, readdirSync } from "node:fs";
import { extname, join } from "node:path";
import type { AddressInfo } from "node:net";

const types: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".wasm": "application/wasm",
  ".woff2": "font/woff2",
};

// Serves dist/ like GitHub Pages: browsers may keep every file for ten minutes,
// and a new release removes the files of the one before. Releases differ only in
// the name of the main script and of the offline cache.
export async function serveReleases() {
  const main = readdirSync("dist/assets").find((name) =>
    /^index-.+\.js$/.test(name),
  )!;
  const site = {
    url: "",
    release: 1,
    // Lets a test change a file, for example into what an old release sent.
    edit: (_path: string, text: string) => text,
    mainScript: () => `index-Release${site.release}.js`,
    close: () => {
      server.closeAllConnections();
      return new Promise((done) => server.close(done));
    },
  };
  const server = createServer((request, response) => {
    let path = new URL(request.url!, "http://localhost").pathname;
    if (path === "/") path = "/index.html";
    const name = path.replace(site.mainScript(), main);
    const type = types[extname(path)] ?? "application/octet-stream";
    try {
      if (path.endsWith(main)) throw Error("Not in this release");
      let body: string | Buffer = readFileSync(join("dist", name));
      if (/\.(html|js)$/.test(path))
        body = site.edit(
          path,
          body
            .toString()
            .replaceAll(main, site.mainScript())
            .replace(/"clover-shell-\w+"/, `"clover-shell-${site.release}"`),
        );
      response.writeHead(200, {
        "Content-Type": type,
        "Cache-Control": "max-age=600",
      });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  site.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  return site;
}
