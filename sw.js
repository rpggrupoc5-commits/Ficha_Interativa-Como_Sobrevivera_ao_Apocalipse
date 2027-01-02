/* Service worker do PWA (abertura-direta-1).
   Objetivo de Campos: abrir direto na animação do relógio, sem tela
   parada. O splash que o Android/Chrome mostra antes da página num
   app instalado não pode ser desligado pelo site; o que dá para fazer
   é encurtá-lo ao mínimo: este worker guarda o "shell" da abertura
   (página + scripts da animação e do som) em cache e serve a página
   na hora (stale-while-revalidate), enquanto a rede confirma a versão
   em segundo plano. A atualização automática (atualizacao.js) compara
   versao.json sem cache e recarrega uma vez se houver versão nova,
   limpando o shell antigo — nunca fica versão velha presa.
   Também mantém o aviso do alarme (notificação e clique focando o app). */
var VERSAO = '2027.01.02-ajustar-perigo-1';
var CACHE = 'apocalipse-shell-' + VERSAO;
var SHELL = [
  './',
  './index.html',
  './pv-coracao.css?v=painel-pv-3',
  './sobrevivencia.css?v=ajustar-perigo-1',
  './vidro-fume.css?v=ficha-luz-1',
  './resumo-regras.css?v=texto-preto-1',
  './fontes/apocalipse-display.css?v=prata-fogo-2',
  './fontes/apocalipse-prata-fogo.woff2?v=2',
  './manifest.webmanifest?v=icone-cheio-1',
  './som-relogio-abertura.js?v=som-relogio-1',
  './fila-sons-transicao.js?v=fila-sons-1',
  './carregamento-relogio.js?v=carregamento-relogio-15',
  './atualizacao.js?v=fila-sons-1',
  './relogio-widget.js?v=historia-vidro-2',
  './verificacao_de_acesso.mp3'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE)
      .then(function (cache) {
        return Promise.all(SHELL.map(function (url) {
          return cache.add(new Request(url, { cache: 'reload' })).catch(function () {});
        }));
      })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (nomes) {
        return Promise.all(nomes.map(function (nome) {
          return nome === CACHE ? Promise.resolve(false) : caches.delete(nome);
        }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('message', function (event) {
  if (event.data && event.data.tipo === 'ativar-agora') self.skipWaiting();
});

function guardar(cache, pedido, resposta) {
  if (resposta && resposta.ok) {
    var copia = resposta.clone();
    cache.put(pedido, copia).catch(function () {});
  }
  return resposta;
}

self.addEventListener('fetch', function (event) {
  var pedido = event.request;
  if (pedido.method !== 'GET') return;
  var url;
  try { url = new URL(pedido.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/versao.json')) return;
  if (pedido.headers.get('range')) return;

  var navegacao = pedido.mode === 'navigate';
  var estatico = /\.(?:js|css|png|jpg|jpeg|webp|svg|woff2?|mp3)$/.test(url.pathname);
  if (!navegacao && !estatico) return;

  event.respondWith(
    caches.open(CACHE).then(function (cache) {
      var chave = navegacao ? './index.html' : pedido;
      return cache.match(chave, { ignoreSearch: navegacao }).then(function (emCache) {
        var rede = fetch(pedido).then(function (resposta) {
          return guardar(cache, chave, resposta);
        }).catch(function () { return emCache; });
        if (emCache) {
          event.waitUntil(rede.catch(function () {}));
          return emCache;
        }
        return rede;
      });
    })
  );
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
