
const APP_SHELL_CACHE = "z-lockin-shell-v3";
const APP_SHELL_URLS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./assets/z-lockin-notification.svg"
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(APP_SHELL_CACHE);
    await cache.addAll(APP_SHELL_URLS.map((path) => new Request(new URL(path, self.registration.scope).href, { cache: "reload" })));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith("z-lockin-shell-") && name !== APP_SHELL_CACHE).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  // Never cache authentication, Supabase/API traffic, or other dynamic data.
  if (url.pathname.includes("/auth/") || url.hostname.includes("supabase")) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      const cache = await caches.open(APP_SHELL_CACHE);
      const cachedPage = (await cache.match("./index.html")) || (await cache.match("./"));
      const networkPage = fetch(request).then(async (response) => {
        if (response && response.ok) await cache.put("./index.html", response.clone());
        return response;
      });
      try {
        // On repeat visits, don't leave mobile users waiting on a slow connection.
        // The live page refreshes the cache in the background when the network responds.
        if (cachedPage) {
          const timeoutFallback = new Promise((resolve) => setTimeout(() => resolve(cachedPage), 1500));
          return await Promise.race([networkPage, timeoutFallback]);
        }
        return await networkPage;
      } catch (_) {
        return cachedPage || Response.error();
      }
    })());
    return;
  }

  if (url.pathname.endsWith("/manifest.webmanifest") || url.pathname.endsWith("/assets/z-lockin-notification.svg")) {
    event.respondWith((async () => {
      const cache = await caches.open(APP_SHELL_CACHE);
      return (await cache.match(request)) || fetch(request);
    })());
  }
});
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