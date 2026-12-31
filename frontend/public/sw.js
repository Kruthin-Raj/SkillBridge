/* Shows SkillBridge notifications while the site is closed. It stores no pages and no data. */

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

const openWindows = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true });
const pathOf = (url) => new URL(url, self.location.origin).pathname;

self.addEventListener('push', (event) => {
  event.waitUntil(
    (async () => {
      let message = {};
      try {
        message = event.data.json();
      } catch {
        // Shown without details below
      }
      const url = message.url || '/notifications';
      const reading = (await openWindows()).some((w) => w.focused && pathOf(w.url) === pathOf(url));
      // Chrome allows this while the page is on the screen. Safari wants to see every message shown.
      if (reading && 'userAgentData' in navigator) return;
      await self.registration.showNotification(message.title || 'SkillBridge', {
        body: message.body || '',
        icon: '/icons/icon-192.png',
        badge: '/icons/badge-96.png',
        // A newer message about the same post takes the place of the older one
        tag: url,
        renotify: true,
        silent: Boolean(message.silent),
        data: { url },
      });
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  // Only pages of this site can be opened
  const target = new URL(event.notification.data?.url || '/', self.location.origin);
  const url = target.origin === self.location.origin ? target.href : self.location.origin;
  event.waitUntil(
    (async () => {
      const [window] = await openWindows();
      if (!window) return self.clients.openWindow(url);
      await window.focus().catch(() => {});
      return window.navigate(url).catch(() => self.clients.openWindow(url));
    })()
  );
});
