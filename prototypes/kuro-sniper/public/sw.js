const CACHE = 'qura-sniper-v050';
self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  const response = await fetch(new URL('precache-manifest.json', self.registration.scope));
  const urls = await response.json();
  await cache.addAll(urls.map(url => new URL(url, self.registration.scope).href));
  await self.skipWaiting();
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  const old = (await caches.keys()).filter(key => key.startsWith('qura-sniper-'));
  for (const key of old.slice(0, -2)) if (key !== CACHE) await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    async function cached() {
      let saved = await cache.match(event.request, {ignoreSearch: true});
      // A root navigation may not have its own entry; prefer this build's index
      // before considering an older cache kept for still-open previous tabs.
      if (!saved && event.request.mode === 'navigate') saved = await cache.match(new URL('index.html', self.registration.scope));
      return saved || await caches.match(event.request, {ignoreSearch: true});
    }
    try {
      const response = await fetch(event.request);
      if (response.ok) {
        await cache.put(event.request, response.clone());
        return response;
      }
      return await cached() || response;
    } catch {
      return await cached() || Response.error();
    }
  })());
});
