self.oninstall = (e) =>
  e.waitUntil(caches.open(version).then((c) => c.addAll(files)));
self.onactivate = (e) =>
  e.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter((k) => k.startsWith("flaks-") && k !== version)
              .map((k) => caches.delete(k)),
          ),
        ),
    ]),
  );
self.onfetch = (e) => {
  if (!e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(
    caches.open(version).then(async (c) => {
      if (e.request.url.endsWith("/data.json"))
        try {
          const r = await fetch(e.request, { cache: "no-store" });
          if (r.ok) {
            await c.put(e.request, r.clone());
            return r;
          }
        } catch {}
      return (
        (await c.match(e.request, { ignoreSearch: true })) || fetch(e.request)
      );
    }),
  );
};
