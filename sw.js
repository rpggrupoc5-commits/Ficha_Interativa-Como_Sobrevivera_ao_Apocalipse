/* Service worker leve do PWA (atualizacao-automatica-1): sem cache de arquivos
   do app. Serve para instalação como aplicativo (standalone/WebAPK),
   condição em que o Chrome libera autoplay com som, e para o aviso
   do alarme: notificação no horário (onde o navegador suporta o
   agendamento) e clique no aviso focando/abindo o app já na aba do
   alarme. Não intercepta respostas: tudo continua vindo da rede,
   sem risco de servir versão velha. */
self.addEventListener('install', function (event) {
  event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (nomes) { return Promise.all(nomes.map(function (nome) { return caches.delete(nome); })); })
      .then(function () { return self.clients.claim(); })
  );
});
self.addEventListener('message', function (event) {
  if (event.data && event.data.tipo === 'ativar-agora') self.skipWaiting();
});
self.addEventListener('fetch', function () {
  // Sem respondWith: navegador busca na rede normalmente.
});
self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then(function (janelas) {
        for (var i = 0; i < janelas.length; i++) {
          var janela = janelas[i];
          if ('focus' in janela) {
            janela.postMessage({ alarme: true });
            return janela.focus();
          }
        }
        if (self.clients.openWindow) return self.clients.openWindow('./');
        return undefined;
      })
  );
});
