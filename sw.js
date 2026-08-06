/* Service Worker — deixa o app abrir e funcionar sem internet.
   Estratégia: cache-first para o casco e para os dados (conteúdo estável,
   versionado); o vídeo, que exige rede, degrada de forma explícita na tela. */
const VERSAO = 'desbugando-v3-plano';
const CASCO = [
  './', './index.html', './estilo.css', './app.js',
  './manifest.webmanifest', './icone-192.png', './icone-512.png',
  './indice.json', './videos-publicados.json',
  './matematica-9ano-vol1.json', './matematica-9ano-vol2.json',
  './matematica-9ano-vol3.json', './matematica-9ano-vol4.json',
  './matematica-9ano-vol5.json'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSAO).then(c => c.addAll(CASCO)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    caches.match(e.request).then(resp => resp || fetch(e.request).then(r => {
      const copia = r.clone();
      caches.open(VERSAO).then(c => c.put(e.request, copia));
      return r;
    }).catch(() => caches.match('./index.html')))
  );
});
