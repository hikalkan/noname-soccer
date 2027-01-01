// Retire the offline scope on the old /play/ installation. Do not cache the new game.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if (key.startsWith('Noname Soccer-sw-cache-')) await caches.delete(key);
  }
  await self.clients.claim();
  await self.registration.unregister();
})()));
