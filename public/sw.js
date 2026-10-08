self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || data.type !== "pb-new-order") return;
  event.waitUntil(
    self.registration.showNotification(data.title || "Um novo pedido", {
      body: data.body || "Um novo pedido chegou na cozinha. Toque para abrir o painel.",
      tag: "pb-new-order",
      renotify: true,
      requireInteraction: true,
      silent: false,
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => client.url.includes("/admin"));
      if (open) return open.focus();
      return self.clients.openWindow(url);
    }),
  );
});
