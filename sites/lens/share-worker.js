// Receives a screenshot shared from another app, holds it in memory and gives it to the
// page once. It stores nothing, uploads nothing and leaves every other request alone.
let held = null;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const home = new URL("./", self.registration.scope);
  if (request.method !== "POST" || new URL(request.url).href !== new URL("share", home).href) return;
  event.respondWith((async () => {
    const file = (await request.formData()).get("screen");
    held = file instanceof File && file.type.startsWith("image/") ? file : null;
    return Response.redirect(new URL("?shared", home), 303);
  })());
});

self.addEventListener("message", (event) => {
  if (event.data !== "give") return;
  event.ports[0].postMessage(held);
  held = null;
});
