/* Notifications push SOPHAL APEX : affichage et ouverture de l'application. */
self.addEventListener("push", event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data && event.data.text() }; }
  const urgent = data.niveau === "alert" || data.niveau === "action";
  event.waitUntil(self.registration.showNotification(data.title || "SOPHAL APEX", {
    body: data.body || "",
    tag: data.tag || undefined,
    renotify: Boolean(data.tag),
    icon: "/icons/notif-192.png",
    badge: "/icons/notif-96.png",
    vibrate: urgent ? [200, 100, 200, 100, 300] : [120, 60, 120],
    requireInteraction: urgent,
    data: { url: data.url || "/" }
  }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    for (const client of list) {
      if ("focus" in client) { client.postMessage({ type: "engineering-notification", url }); return client.focus(); }
    }
    return self.clients.openWindow(url);
  }));
});
