// Service worker for the EXAM COMMUNITY web app.
// It deliberately has NO fetch handler: it never caches a page. The site is gated
// per request, and a cached copy would hand the app to a browser that has no key.
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { title: 'EXAM COMMUNITY', body: event.data ? event.data.text() : '' };
  }
  const title = (data && data.title) || 'EXAM COMMUNITY';
  const options = {
    body: (data && data.body) || '',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    dir: 'rtl',
    lang: 'ar',
    data: { link: (data && data.link) || '/' },
  };
  if (data && data.id) options.tag = String(data.id);
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const link = (event.notification.data && event.notification.data.link) || '/';
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windows) {
        if ('focus' in client) {
          await client.focus();
          return;
        }
      }
      if (self.clients.openWindow) await self.clients.openWindow(link);
    })()
  );
});
