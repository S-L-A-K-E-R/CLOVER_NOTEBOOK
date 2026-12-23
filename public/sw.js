// Same-origin application shell. Compiler binaries have a separate verified cache.
const shell = /*PRECACHE*/ [];
const cacheName = "clover-shell-dev-placeholder";

// The scripts and styles a page needs to start.
const startupFiles = async (page) =>
  Array.from(
    (await page.text()).matchAll(/"\.\/(assets\/[^"]+)"/g),
    (m) => m[1],
  );

// Whether an earlier version kept a page together with the files it needs.
async function starts(key) {
  const cache = await caches.open(key);
  const page = await cache.match("./");
  if (!page) return false;
  for (const file of await startupFiles(page))
    if (!(await cache.match(file, { ignoreVary: true }))) return false;
  return true;
}

async function install() {
  // Browsers keep files for ten minutes. A name in assets/ changes with its
  // content, but the other files must come from the server: an old page asks
  // for scripts that a new release has removed, so Clover would never start.
  const cache = await caches.open(cacheName);
  await cache.addAll(
    shell.map((file) =>
      file.startsWith("assets/")
        ? file
        : new Request(file, { cache: "reload" }),
    ),
  );
  for (const file of await startupFiles(await cache.match("./")))
    if (!shell.includes(file)) {
      await caches.delete(cacheName);
      throw Error("The page is from another release: " + file);
    }
  // A new version normally waits until no tab uses the old one. If the old one
  // cannot start, replace it now.
  for (const key of await caches.keys())
    if (
      key.startsWith("clover-shell-") &&
      key !== cacheName &&
      !(await starts(key))
    )
      await self.skipWaiting();
}
self.addEventListener("install", (event) => {
  if (shell.length) event.waitUntil(install());
});
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith("clover-shell-") && key !== cacheName)
          await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);

// For browsers without WebAssembly JSPI, pair a worker's blocking request
// with its own tab's response. Each ticket can be consumed only once.
const tickets = new Map();
function request(id) {
  if (!tickets.has(id)) {
    let resolve;
    const promise = new Promise((r) => {
      resolve = r;
    });
    const timer = setTimeout(() => {
      resolve({ input: null });
      tickets.delete(id);
    }, 120000);
    tickets.set(id, { promise, resolve, timer });
  }
  return tickets.get(id);
}
self.addEventListener("message", (e) => {
  if (e.data?.ticket && /^[a-f0-9-]{36}$/.test(e.data.ticket))
    request(e.data.ticket).resolve(e.data.answer);
});
self.addEventListener("fetch", (e) => {
  const url = e.request.url;
  const bridge = self.registration.scope + "__clover_input__/";
  if (url.startsWith(bridge)) {
    e.respondWith(
      (async () => {
        const id = url.slice(bridge.length),
          slot = request(id);
        const reply = await slot.promise;
        clearTimeout(slot.timer);
        tickets.delete(id);
        return Response.json(reply, {
          headers: { "Cache-Control": "no-store" },
        });
      })(),
    );
  } else if (
    shell.length &&
    e.request.method === "GET" &&
    url.startsWith(self.registration.scope)
  ) {
    e.respondWith(
      (async () => {
        const cache = await caches.open(cacheName);
        const kept = await cache.match(e.request, {
          ignoreSearch: true,
          ignoreVary: true,
        });
        if (kept) return kept;
        const response = await fetch(e.request);
        // What only some files need, such as the code that draws diagrams, is
        // not part of the shell. Keep it once it was used.
        if (
          response.ok &&
          url.startsWith(self.registration.scope + "assets/on-demand/")
        )
          e.waitUntil(cache.put(e.request, response.clone()).catch(() => {}));
        return response;
      })(),
    );
  }
});
