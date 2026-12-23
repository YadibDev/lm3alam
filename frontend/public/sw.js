// Only for the notifications of the phone or computer (src/app/notifications/notices.ts).
// It keeps no page and no file: the website always comes from the server.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url ?? '/';
  event.waitUntil(
    (async () => {
      const [page] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      if (!page) return self.clients.openWindow(url);
      page.postMessage({ open: url });
      return page.focus();
    })(),
  );
});
