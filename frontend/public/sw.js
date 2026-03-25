// Service Worker — Апи-Домик
import { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL } from "workbox-precaching";
import { clientsClaim } from "workbox-core";
import { registerRoute, NavigationRoute } from "workbox-routing";

self.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();

// Precache — vite-plugin-pwa подставит список ассетов
precacheAndRoute(self.__WB_MANIFEST);

// SPA — все навигации на index.html
registerRoute(new NavigationRoute(createHandlerBoundToURL("index.html")));

// Push уведомления
self.addEventListener("push", (e) => {
  if (!e.data) return;

  let payload;
  try { payload = e.data.json(); } catch { return; }

  const { title, body, data } = payload;

  e.waitUntil(
    self.registration.showNotification(title ?? "Апи-Домик", {
      body: body ?? "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: data ?? {},
      vibrate: [100, 50, 100],
      tag: "apidome-message",
      renotify: true,
    })
  );
});

// Клик по уведомлению — открывает приложение
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: "window" }).then((clients) => {
      const existing = clients.find((c) => c.url.includes(self.location.origin));
      if (existing) return existing.focus();
      return self.clients.openWindow("/");
    })
  );
});
