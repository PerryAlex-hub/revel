const { version, files } = self.offline;
const name = `revel-${version}`;
const kept = new Set(files);
const patience = 4000;

const find = async (path) => (await caches.open(name)).match(path, { ignoreSearch: true, ignoreVary: true });

// A saved answer reports the address it was saved under, but a page's worker reads its settings from the address it asked for.
const asked = (saved) => new Response(saved.body, { status: saved.status, headers: saved.headers });

async function fresh(request, path) {
  const known = kept.has(path);
  try {
    const answer = await fetch(request, known ? { signal: AbortSignal.timeout(patience) } : undefined);
    if (answer.status < 500 || !known) return answer;
    return (await find(path)) ?? answer;
  } catch (error) {
    const saved = await find(known ? path : "/");
    if (saved && (known || request.mode === "navigate")) return saved;
    throw error;
  }
}

self.addEventListener("install", (event) => {
  const save = async () => {
    const cache = await caches.open(name);
    await cache.addAll(files.map((path) => new Request(path, { cache: path.startsWith("/_next/static/") ? "default" : "reload" })));
  };
  event.waitUntil(save());
});

self.addEventListener("activate", (event) => {
  const tidy = async () => {
    for (const key of await caches.keys()) if (key.startsWith("revel-") && key !== name) await caches.delete(key);
    await self.clients.claim();
  };
  event.waitUntil(tidy());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== "GET" || origin !== location.origin || pathname === "/rooms" || pathname.startsWith("/rooms/")) return;
  if (pathname.startsWith("/_next/static/")) event.respondWith(find(pathname).then((saved) => (saved ? asked(saved) : fetch(request))));
  else if (request.mode === "navigate" || kept.has(pathname)) event.respondWith(fresh(request, pathname));
});
