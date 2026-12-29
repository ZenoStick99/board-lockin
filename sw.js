self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: "Board Lock-in", body: event.data ? event.data.text() : "You have a new update." };
  }

  const title = String(payload.title || "Z LOCK-IN").slice(0, 90);
  const options = {
    body: String(payload.body || "You have a new update.").slice(0, 500),
    icon: "./assets/z-lockin-notification.svg",
    badge: "./assets/z-lockin-notification.svg",
    tag: "board-lockin-" + Date.now(),
    renotify: false,
    data: { url: String(payload.url || "./") }
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const rawUrl = event.notification.data && event.notification.data.url ? event.notification.data.url : "./";
  const target = new URL(rawUrl, self.registration.scope);
  const scope = new URL(self.registration.scope);
  if (target.origin !== scope.origin || !target.href.startsWith(scope.href)) return;

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (client.url.startsWith(scope.href) && "focus" in client) {
        await client.navigate(target.href);
        return client.focus();
      }
    }
    if (self.clients.openWindow) return self.clients.openWindow(target.href);
  })());
});