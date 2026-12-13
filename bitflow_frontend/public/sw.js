/*
 * public/sw.js — BitFlow's service worker (registered in production by components/PwaRegister.tsx).
 * Offline: Academy and learning-path pages are network-first and kept for offline reading; build assets and Academy
 * figures are cache-first (build asset names change with every build). Nothing else is cached: no API, admin, auth
 * or assessment responses. Signing out clears every cache (hooks/useAuth.tsx).
 * Push: pushes carry no payload (lib/push-server.ts); on one we ask /api/push/pending what to show, and always show
 * something, even offline or signed out.
 */
const CACHE = "bitflow-v1";
const OFFLINE = "/offline.html";
const READABLE = /^\/(academy|learn)(\/|$)/;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.add(OFFLINE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "clear") event.waitUntil(caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))));
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const asset = url.pathname.startsWith("/_next/static/") || (req.destination === "image" && url.pathname.startsWith("/academy/"));
  if (asset) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    })));
    return;
  }
  if (req.mode !== "navigate") return;

  if (READABLE.test(url.pathname)) {
    event.respondWith(fetch(req).then((res) => {
      if (res.ok && !res.redirected) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then((hit) => hit || caches.match(OFFLINE))));
    return;
  }
  event.respondWith(fetch(req).catch(() => caches.match(OFFLINE)));
});

self.addEventListener("push", (event) => {
  const fallback = { title: "BitFlow", body: "There's something new for you.", url: "/dashboard" };
  event.waitUntil(
    fetch("/api/push/pending", { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : fallback))
      .catch(() => fallback)
      .then((d) => self.registration.showNotification(d.title || fallback.title, {
        body: d.body || fallback.body,
        icon: "/bitflow_logo_64.png",
        badge: "/bitflow_logo_64.png",
        tag: "bitflow",
        data: { url: typeof d.url === "string" && d.url.startsWith("/") && !d.url.startsWith("//") ? d.url : fallback.url },
      })),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/dashboard", self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
    const open = wins.find((w) => w.url === url);
    return open ? open.focus() : self.clients.openWindow(url);
  }));
});
