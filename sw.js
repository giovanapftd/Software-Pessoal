// Usa a internet quando tem (pega atualizações) e a cópia salva quando não tem
const CACHE = "meu-dia-v10";
const ARQUIVOS = ["./", "index.html", "style.css", "script.js", "sync.js", "inicio.js", "manifest.json", "icone-192.png", "icone-512.png"];

self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS))));

self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(
    fetch(e.request, { cache: "no-cache" }).then(resposta => {
      const copia = resposta.clone();
      if (resposta.ok) caches.open(CACHE).then(c => c.put(e.request, copia));
      return resposta;
    }).catch(() => caches.match(e.request))
  );
});

// Notificação enviada pelo servidor (funciona com o app fechado)
self.addEventListener("push", e => {
  const { titulo, texto } = e.data.json();
  e.waitUntil(self.registration.showNotification(titulo, { body: texto, icon: "icone-192.png" }));
});

// Tocar na notificação abre o app
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: "window" }).then(abertas =>
    abertas.length ? abertas[0].focus() : clients.openWindow("./")));
});
