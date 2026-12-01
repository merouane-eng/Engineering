const base = new URL(self.registration.scope);

self.addEventListener("push", event => {
  let payload = {};
  try { payload = event.data?.json() || {}; }
  catch { payload.body = event.data?.text(); }
  const target = new URL(payload.url || base.href, base);
  const url = target.origin === base.origin && target.pathname.startsWith(base.pathname) ? target.href : base.href;
  event.waitUntil(self.registration.showNotification(payload.title || "Stock & Project Management", {
    body: payload.body || payload.message || "Une nouvelle activité nécessite votre attention.",
    icon: new URL("brand-mark.svg", base).href,
    badge: new URL("icon-192.svg", base).href,
    tag: payload.tag || payload.id || "engineering-stock-notification",
    data: {url}
  }));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const url = event.notification.data?.url || base.href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({type: "window"});
    const current = windows.find(client => client.url === url);
    if (current) return current.focus();
    return self.clients.openWindow(url);
  })());
});
