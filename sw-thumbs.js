// sw-thumbs.js — import at the TOP of sw.js:  importScripts('sw-thumbs.js');
// Thumbnails go network-first, only complete responses are cached,
// and any thumbnails already sitting in old caches (including the broken one) are purged.
const THUMB_CACHE = 'thumbs-v2';

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (!/(^|\.)ytimg\.com$/.test(url.hostname)) return;

  e.respondWith(
    fetch(e.request).then(res => {
      if (res.ok) {                           // opaque/failed responses are never cached
        const copy = res.clone();
        caches.open(THUMB_CACHE).then(c => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match(e.request).then(r => r || Response.error()))
  );
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name === THUMB_CACHE) continue;
      if (name.startsWith('thumbs-')) { await caches.delete(name); continue; }
      const cache = await caches.open(name);
      for (const req of await cache.keys()) {
        if (/ytimg\.com/.test(req.url)) await cache.delete(req);
      }
    }
  })());
});
