/* Atualização automática segura (atualizacao-automatica-1).
   Compara a versão embutida nesta página com versao.json buscado sem
   cache. Se houver versão nova, limpa só Cache Storage (nunca conta,
   fichas ou configurações locais) e recarrega uma única vez, apenas
   em momento seguro. */
(function () {
  'use strict';
  var CHAVE_TENTATIVA = 'apocalipse-atualizacao-tentada';
  var INTERVALO_MS = 5 * 60 * 1000;
  var pendente = null;
  var verificando = false;
  var aviso = null;

  function versaoAtual() {
    var meta = document.querySelector('meta[name="apocalipse-versao"]');
    return meta ? meta.getAttribute('content') : '';
  }
  function editando() {
    var el = document.activeElement;
    return Boolean(el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)));
  }
  function modalAberto() {
    if (document.querySelector('dialog[open]')) return true;
    return Array.prototype.some.call(document.querySelectorAll('[aria-modal="true"]'), function (el) {
      return !el.hidden && !el.classList.contains('hidden') && el.getClientRects().length > 0;
    });
  }
  function audioTocando() {
    return Array.prototype.some.call(document.querySelectorAll('audio'), function (a) {
      return !a.paused && !a.ended && a.currentTime > 0 && a.id !== 'audio-verificacao-acesso' && a.id !== 'audio-relogio-abertura';
    });
  }
  function combateAtivo() {
    var estado = document.getElementById('gm-combate-estado');
    var texto = estado ? estado.textContent.trim().toLowerCase() : '';
    return Boolean(texto && !/fora de combate|combate encerrado|consultando/.test(texto));
  }
  function ocupado() {
    try { if (typeof window.__apocalipseOcupado === 'function' && window.__apocalipseOcupado()) return true; } catch (e) {}
    return editando() || modalAberto() || audioTocando() || combateAtivo();
  }
  function mostrarAviso(texto) {
    if (!aviso) {
      aviso = document.createElement('div');
      aviso.id = 'aviso-atualizacao';
      aviso.setAttribute('role', 'status');
      aviso.style.cssText = 'position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:2147483647;max-width:min(92vw,520px);padding:10px 14px;border:1px solid #d8a84e;border-radius:10px;background:rgba(20,16,10,.96);color:#fff3d6;font:600 14px system-ui,sans-serif;text-align:center;box-shadow:0 8px 28px rgba(0,0,0,.5)';
      document.body.appendChild(aviso);
    }
    aviso.textContent = texto;
  }
  function limparCaches() {
    if (!('caches' in window)) return Promise.resolve();
    // Preserva só o shell da versão nova (se o service worker novo já
    // o pré-carregou): a recarga abre direto na animação, sem splash
    // longo. Shell antigo sai para nunca servir a página velha.
    var manter = pendente ? 'apocalipse-shell-' + pendente : null;
    return caches.keys().then(function (nomes) {
      return Promise.all(nomes.map(function (nome) {
        return nome === manter ? Promise.resolve(false) : caches.delete(nome);
      }));
    }).catch(function () {});
  }
  function atualizarServiceWorker() {
    if (!('serviceWorker' in navigator)) return Promise.resolve();
    return navigator.serviceWorker.getRegistration().then(function (reg) {
      if (!reg) return undefined;
      if (reg.waiting) reg.waiting.postMessage({ tipo: 'ativar-agora' });
      return reg.update().catch(function () {});
    }).catch(function () {});
  }
  function aplicar() {
    if (!pendente) return;
    if (ocupado()) {
      mostrarAviso('Nova versão encontrada. Ela será aplicada automaticamente quando você terminar o que está fazendo.');
      setTimeout(aplicar, 5000);
      return;
    }
    var destino = pendente;
    try { sessionStorage.setItem(CHAVE_TENTATIVA, destino); } catch (e) {}
    mostrarAviso('Atualizando o aplicativo…');
    Promise.all([limparCaches(), atualizarServiceWorker()]).then(function () {
      var url = new URL(location.href);
      url.searchParams.set('__atualizado', destino);
      location.replace(url.toString());
    });
  }
  function verificar() {
    if (verificando || !navigator.onLine) return Promise.resolve(false);
    verificando = true;
    return fetch('versao.json?agora=' + Date.now(), { cache: 'no-store', headers: { 'Cache-Control': 'no-cache' } })
      .then(function (r) { if (!r.ok) throw new Error('versao'); return r.json(); })
      .then(function (dados) {
        var nova = dados && dados.versao;
        if (!nova || nova === versaoAtual()) return false;
        var tentada = null;
        try { tentada = sessionStorage.getItem(CHAVE_TENTATIVA); } catch (e) {}
        if (tentada === nova) {
          mostrarAviso('Há uma nova versão, mas o navegador manteve arquivos antigos. Feche e reabra o aplicativo.');
          return false;
        }
        pendente = nova;
        aplicar();
        return true;
      })
      .catch(function () { return false; })
      .then(function (r) { verificando = false; return r; });
  }
  function registrar() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('sw.js?v=som-abertura-auto-1', { updateViaCache: 'none' })
      .then(function (reg) {
        reg.addEventListener('updatefound', function () { setTimeout(verificar, 1000); });
        return reg.update().catch(function () {});
      }).catch(function () {});
    navigator.serviceWorker.addEventListener('controllerchange', function () { setTimeout(verificar, 500); });
  }
  window.__apocalipseVerificarAtualizacao = verificar;
  if (typeof module !== 'undefined' && module.exports) module.exports = { verificar: verificar, ocupado: ocupado };
  registrar();
  verificar();
  addEventListener('focus', verificar);
  addEventListener('online', verificar);
  addEventListener('pageshow', verificar);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) verificar(); });
  setInterval(verificar, INTERVALO_MS);
})();
