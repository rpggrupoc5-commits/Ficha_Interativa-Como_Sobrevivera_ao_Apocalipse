/* Service worker leve do PWA: sem cache de arquivos do app.
   Serve para instalação como aplicativo (standalone/WebAPK), condição em
   que o Chrome libera autoplay com som. Não intercepta respostas: tudo
   continua vindo da rede, sem risco de servir versão velha. */
self.addEventListener('install', function (event) {
  event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});
self.addEventListener('fetch', function () {
  // Sem respondWith: navegador busca na rede normalmente.
});
