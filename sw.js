/* Service Worker — permite abrir e usar o app sem internet.

   CORREÇÃO v7: a versão anterior guardava no cache QUALQUER resposta,
   inclusive erros 404. Como o arquivo videos-publicados.json ainda não
   existia quando o app foi instalado, o 404 dele ficou gravado — e o app
   continuava recebendo "não existe" mesmo depois do arquivo ser publicado.
   Agora só respostas bem-sucedidas entram no cache.                       */
const VERSAO = 'desbugando-v12';
const CASCO = [
  './', './index.html', './estilo.css', './app.js',
  './manifest.webmanifest', './icone-192.png', './icone-512.png',
  './indice.json', './videos-publicados.json', './simulado-final.json',
  './matematica-9ano-vol1.json', './matematica-9ano-vol2.json',
  './matematica-9ano-vol3.json', './matematica-9ano-vol4.json',
  './matematica-9ano-vol5.json'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(VERSAO)
      // addAll falha inteiro se um arquivo faltar; add individual é tolerante
      .then(c => Promise.all(CASCO.map(u => c.add(u).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;

  // Dados: rede primeiro (para o conteúdo novo chegar), cache como reserva.
  const eDado = url.pathname.endsWith('.json');

  if (eDado) {
    e.respondWith(
      fetch(e.request).then(r => {
        if (r.ok) caches.open(VERSAO).then(c => c.put(e.request, r.clone()));
        return r;
      }).catch(() => caches.match(e.request))
    );
    return;
  }

  // Casco: cache primeiro, com atualização em segundo plano.
  e.respondWith(
    caches.match(e.request).then(resp => resp || fetch(e.request).then(r => {
      if (r.ok) {
        const copia = r.clone();
        caches.open(VERSAO).then(c => c.put(e.request, copia));
      }
      return r;
    }).catch(() => caches.match('./index.html')))
  );
});
