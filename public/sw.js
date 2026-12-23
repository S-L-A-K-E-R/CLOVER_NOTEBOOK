// Same-origin application shell. Compiler binaries have a separate verified cache.
const shell = /*PRECACHE*/ [];
const cacheName = "clover-shell-dev-placeholder";
self.addEventListener("install", (event) => {
  if (shell.length)
    event.waitUntil(
      caches.open(cacheName).then((cache) => cache.addAll(shell)),
    );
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
