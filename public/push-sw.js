/* FitDuo – Web Push im Service Worker (wird per importScripts eingebunden).
   Zeigt eingehende Mitteilungen an und öffnet beim Antippen die passende Stelle. */

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'FitDuo', body: event.data ? event.data.text() : '' };
  }
  const scope = self.registration.scope;
  event.waitUntil(
    (async () => {
      await self.registration.showNotification(data.title || 'FitDuo', {
        body: data.body || '',
        tag: data.tag || undefined,
        icon: scope + 'pwa-192.png',
        badge: scope + 'pwa-192.png',
        data: { url: data.url || scope },
        lang: 'de',
      });
      // Offene App-Fenster aktualisieren ihre Mitteilungsliste
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const w of wins) w.postMessage({ type: 'fitduo-push' });
    })(),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const scope = self.registration.scope;
  let url = (event.notification.data && event.notification.data.url) || scope;
  // nur Ziele innerhalb der App öffnen
  try {
    const u = new URL(url, scope);
    url = u.href.startsWith(scope) ? u.href : scope;
  } catch {
    url = scope;
  }
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const w of wins) {
        if (w.url.startsWith(scope)) {
          await w.focus();
          w.postMessage({ type: 'fitduo-navigate', url });
          return;
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
