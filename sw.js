// Usa a internet quando tem (pega atualizações) e a cópia salva quando não tem
const CACHE = "meu-dia-v2";
const ARQUIVOS = ["./", "index.html", "style.css", "script.js", "sync.js", "inicio.js", "manifest.json", "icone-192.png", "icone-512.png"];

self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS))));

self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(
    fetch(e.request).then(resposta => {
      const copia = resposta.clone();
      if (resposta.ok) caches.open(CACHE).then(c => c.put(e.request, copia));
      return resposta;
    }).catch(() => caches.match(e.request))
  );
});
