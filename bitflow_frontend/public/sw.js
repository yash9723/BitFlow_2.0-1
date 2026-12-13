/*
 * public/sw.js — BitFlow's service worker (registered in production by components/PwaRegister.tsx).
 * Offline: Academy and learning-path pages are network-first and kept for offline reading; build assets and Academy
 * figures are cache-first (build asset names change with every build). Nothing else is cached: no API, admin, auth
 * or assessment responses (chapter HTML is the same for everyone). Pages opened with in-app links arrive as RSC
 * fetches, not navigations, so components/PwaRegister.tsx asks us to keep those too ("keep" messages).
 * Push: pushes carry no payload (lib/push-server.ts); on one we ask /api/push/pending what to show, and always show
 * something, even offline or signed out.
 */
const CACHE = "bitflow-v1";
const OFFLINE = "/offline.html";
const READABLE = /^\/(academy|learn)(\/|$)/;
const ASSET = /\/_next\/static\/[^"'\\\s)]+/g;   // build file paths in a page's HTML and its inline RSC data

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.add(OFFLINE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const offline = () => caches.match(OFFLINE).then((hit) => hit || new Response("You're offline.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } }));

self.addEventListener("message", (event) => {
  const path = event.data && event.data.keep;
  if (typeof path === "string" && READABLE.test(path)) {
    // The page and the build files it names (CSS, scripts): the first page loads them before we're in control.
    event.waitUntil(fetch(path, { credentials: "same-origin" }).then(async (res) => {
      if (!res.ok || res.redirected) return;
      const c = await caches.open(CACHE);
      await c.put(path, res.clone());
      const assets = new Set((await res.text()).match(ASSET) || []);
      await Promise.all([...assets].map((a) => c.match(a).then((hit) => hit || c.add(a)).catch(() => {})));
    }).catch(() => {}));
  }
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
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || offline())));
    return;
  }
  event.respondWith(fetch(req).catch(offline));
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
