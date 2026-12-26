// Retires the offline worker that the previous game installed on this address.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('ring-raiders')).map((k) => caches.delete(k)))).then(() => self.registration.unregister())));
