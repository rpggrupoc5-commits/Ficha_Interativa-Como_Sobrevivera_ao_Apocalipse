/* Widget relógio vivo da Central do Mestre (relogio-widget-2).
   Pedido de Campos: como um widget no canto superior da Central, com
   opção de escolher entre ANALÓGICO (ponteiros reais) e DIGITAL (modelo
   DOOMSDAY TIMER, visor vermelho HH:MM e :SSs), marcando a hora REAL
   do computador/celular. Toque no relógio troca o modo; a escolha fica
   salva no aparelho (localStorage). No modo LEVE atualiza 1x por
   segundo, sem giro contínuo, para não pesar em aparelho fraco. */
(function () {
  'use strict';
  function dois(n) { return (n < 10 ? '0' : '') + n; }
  function angulosData(data) {
    var s = data.getSeconds() + data.getMilliseconds() / 1000;
    var m = data.getMinutes() + s / 60;
    var h = (data.getHours() % 12) + m / 60;
    return { hora: h * 30, minuto: m * 6, segundo: s * 6 };
  }
  function textoHora(data) {
    return dois(data.getHours()) + ':' + dois(data.getMinutes()) + ':' + dois(data.getSeconds());
  }
  function textoDigital(data) {
    return { hm: dois(data.getHours()) + ':' + dois(data.getMinutes()),
              seg: ':' + dois(data.getSeconds()) + 's' };
  }
  var CHAVE_MODO = 'relogio-widget-modo';
  function modoSalvo() {
    try { return localStorage.getItem(CHAVE_MODO) === 'digital' ? 'digital' : 'analogico'; }
    catch (e) { return 'analogico'; }
  }
  function salvarModo(modo) {
    try { localStorage.setItem(CHAVE_MODO, modo); } catch (e) {}
  }

  function formatarCronometro(ms) {
    ms = Math.max(0, Math.floor(ms || 0));
    var cs = Math.floor(ms / 10) % 100, seg = Math.floor(ms / 1000) % 60;
    var min = Math.floor(ms / 60000), hor = Math.floor(min / 60); min = min % 60;
    return (hor ? dois(hor) + ':' : '') + dois(min) + ':' + dois(seg) + '.' + dois(cs);
  }
  var CHAVE_ALARME = 'relogio-alarme-v1';
  function normalizarAlarme(c) {
    c = c || {};
    var hora = /^\d{2}:\d{2}$/.test(c.hora || '') ? c.hora : '07:00';
    var sirene = [1,2,3,4].indexOf(+c.sirene) >= 0 ? +c.sirene : 1;
    var volume = Math.min(100, Math.max(0, isFinite(+c.volume) ? +c.volume : 80));
    return { hora: hora, ativo: !!c.ativo, repetir: c.repetir !== false,
             sirene: sirene, volume: volume };
  }
  function alarmeSalvo() {
    try { return normalizarAlarme(JSON.parse(localStorage.getItem(CHAVE_ALARME) || '{}')); }
    catch (e) { return normalizarAlarme({}); }
  }
  function salvarAlarme(c) {
    try { localStorage.setItem(CHAVE_ALARME, JSON.stringify(normalizarAlarme(c))); } catch (e) {}
  }
  function deveTocarAlarme(c, data, ultimoDisparo) {
    c = normalizarAlarme(c);
    if (!c.ativo) return false;
    var hm = dois(data.getHours()) + ':' + dois(data.getMinutes());
    var chave = data.getFullYear() + '-' + dois(data.getMonth()+1) + '-' + dois(data.getDate()) + ' ' + hm;
    return hm === c.hora && ultimoDisparo !== chave ? chave : false;
  }
  var api = { formatarCronometro: formatarCronometro,
              normalizarAlarme: normalizarAlarme, alarmeSalvo: alarmeSalvo,
              salvarAlarme: salvarAlarme, deveTocarAlarme: deveTocarAlarme,
              CHAVE_ALARME: CHAVE_ALARME, angulosData: angulosData, textoHora: textoHora, textoDigital: textoDigital,
              modoSalvo: modoSalvo, salvarModo: salvarModo, CHAVE_MODO: CHAVE_MODO };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
    return;
  }
  var ARTE_ANALOGICO = 'data:image/webp;base64,' +
    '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';
  var ARTE_DIGITAL = 'data:image/webp;base64,' +
    'UklGRvpbAABXRUJQVlA4WAoAAAAQAAAAfwEAfwEAQUxQSMACAAABgOS2kSRJ//+0zzMdYTtQvUTEBPCNrf6yWvrvTdJrt0dTdkbzVkVzV0TzV0' +
    'N7dkLbtkE790CbN0D7ZycXY5OTkcnNtORpUPI1JHkbkPwNRx4HI59DkdeByO8w5HkQ8j0FOR+B3LdPCXqnDI1TjqYpS8eUpl1K1Ctl6pRStUnJ' +
    'eqRsHVK69ihhb5SxM0rZFiXtibJ2RGn7obzdUOJWKHUflLsLSt4DZe+A0t9P+W+nBu6mDm6mFu6lHm6lJu6kLm6kNu6jPm6jRu6iTm6iVu6hXl' +
    '6ZmrmDurmB2jmf+jmdGnpb6uhkaulc6ulVqakzqasTqa33pL5Oo8bOos5eklo7h3p7RWruDam7E6i996P+Xo8a/Frq8OWoxXejHl+Nmnwz6vLF' +
    'qM33oj5fixp9K+r0pajVzwn1+krU7BtRt58QavfzQf1+OqjhzwZ1/Mmglr8vUc/flajp70nU9U8EavvnAfX92xA1/rcYdf7nv5//PgxROX6LoX' +
    'B8G0Ld+DxA2fhEQNV4T0LReFdCzXhfQsl4MlAxng0UjKcD9eL5QLl4QlAtboRicSXUiucEpeJSqBS3QqG4FurEvVAmLoYqcTMUiauhRtwNJeJy' +
    'qBAvXiCuh/pwP5SHEavDDVEcrojaMGhpuCQqw7CFYdy6cE+UhZGrwtBF4aqoCYOXhNErwm1REMavBwuWgxWrwZLF4MqoBYuWglUrwbKFYN06sH' +
    'AZWLkKLF0E1q4Bi5eA1SvA8gVg/fgwMDwsjA4Tg8PG2HAyMswMDDvjwtCwsDQqXI0JY0PC2ohwNx4MDgeLo8HlWDA6FKyOBLfjwPAw8DwIfA8B' +
    '6yPAfftI0DpCNI4cTSNLw8jTLDI1ilxNIluDyNccMjaGnE0hbDtI3ApSt4HoDaCAq1HDpSjjOlRyEZq5AA0djKYORGXHoLwvRpH/Hc3+E74wBF' +
    'ZQOCAUWQAA0B0BnQEqgAGAAT5VJo9Fo6IhIqiVjABwColobsakLeVcpi4K8Y/rT/Hp8U+4xn+IHrX+v/y/8R/12/lHKZ7M3Sw/8z+IFu/JJ9z/' +
    'KjuRuOeC/wv7K/5H90PmQrr93/tf+O/1/94/bX5Zf87x06q/YP1Z/Nf2v/n/4L/Q/s98uf9P/2v8t7o/0R/0/z/+gH9U/+V/f/9R8Hv+B+2Pux' +
    '/xP/Q/7vsC/q3+g/9v+u93H/U/+j/Ve7D+wf7b9o/9R8gn85/uf/z9sr/y+xN+7XsCft5/6/Z2/7P7f/CT/Xf+N+03/V+Rf+kf5X/7f6r3AP//' +
    '7XH8A//XFY/3H8cfMr/Df6T/Eftj6E/jn1f+V/un7V/3v3MNJ/Y39Q+qn8m/AP7D/B/vJ7Z/73xJ+Wv+Z6hH5F/P/81+a/99+PeEr1w/B9Aj3C' +
    '+sf8X/A/5b9qvUt/4fSL7P/8P3Af6L/Xv+r5Y3hM+i+wF/SP8L/7P8t7tP9n/9P9L58f0H/R/+//U/AV/OP7n/4f8r2lf3H///u4/tP//2vsNp' +
    'LNzuZd/SILhUP2dY8V8OkHIidLVh4edFiVNolhtL925qQ5RpCO1JjHCoUOeFVxKuJVsdpLNslJkPwpabp+5tt1/qOjSX06k3LZZ7pvarnPo4Dp' +
    'G47cQSfQCdy/NIKpVp8gVpyX0HqqCaDb49jJs5VXSNjFcpaDP2vTWTIFZ6C8cO2LPEES0T2bfnMYmXMz8GOSLhQtsraMS4dp839w0z8+frTXQG' +
    'GFBxJCtmPMPCUro50hv/vpZy7d8YJgQmFuKEAY06rWxrbxdqtkybyvcs1OIyt160NARsIVOUQbLfChnZYHBEgpoO/xWkcbyb2i1DQrCpfOO+46' +
    'AzW5loTpLKKq8nSOF1madc6LZrvXsHONX4jzrqTPnlF2hzIouVsntnNtXqYcrFJU23/sDxYlnTWWIoLSIMPmER0KOGu1e9qVL5cydldGwVPaRT' +
    'LOhOe4vREEYq56CK/PI9gXUxf9Q1EjEXN0EQ/8nKkzvrbp32GDcGBObWBKHuaclzPUzp3KBsoLqGvUyMpiMn8SYkTBYjoTgPhYm5vqir5bKPXm' +
    '8tttnzlkMtwrYiQhE3eEPPNUMMmz5vl+Epg9FYSxGYu5DMng79Mm4zmxfahfOeNrnuY0DOz+eg8gY/JKIWf2UAB+vDhaUFNOCDaRM4BvMKXOmt' +
    '9exHtJ4dA6GAKGlC6RZMHJq/182EROusardiJT6Mq5qlyK0PMetyne4rNql5IhexYF+wjTXYBTxuK/AJ0ui+hH/ECa/Cd5gadnyePGfqudaTAv' +
    '4x6YqLOF8tgrmXGV5IPmE8kinF0J5fEhdorPOfBwygmCoYGfl+fCqd6ojZzWebLR0vgyKRIWAMa3cd3IZ4ifrKZS/6yelURXwztO6xA6Vwlxi1' +
    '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';

  function iniciar() {
    var caixa = document.getElementById('relogio-widget');
    if (!caixa) return;
    var canvasPequeno = caixa.querySelector('canvas');
    var modo = modoSalvo();
    var artes = {};
    ['analogico', 'digital'].forEach(function (nome) {
      var img = new Image();
      img.onload = function () { desenharTodos(new Date()); };
      img.src = nome === 'digital' ? ARTE_DIGITAL : ARTE_ANALOGICO;
      artes[nome] = img;
    });

    /* ---------- desenho (pequeno livre e grande no modal) ---------- */
    function ponteiro(ctx, cx, cy, raio, anguloGraus, comp, cauda, larg, cor) {
      var a = (anguloGraus - 90) * Math.PI / 180;
      var px = Math.cos(a), py = Math.sin(a), nx = -py, ny = px;
      ctx.beginPath();
      ctx.moveTo(cx - px * cauda + nx * larg * 0.5, cy - py * cauda + ny * larg * 0.5);
      ctx.lineTo(cx + px * comp * 0.82 + nx * larg * 0.32, cy + py * comp * 0.82 + ny * larg * 0.32);
      ctx.lineTo(cx + px * comp, cy + py * comp);
      ctx.lineTo(cx + px * comp * 0.82 - nx * larg * 0.32, cy + py * comp * 0.82 - ny * larg * 0.32);
      ctx.lineTo(cx - px * cauda - nx * larg * 0.5, cy - py * cauda - ny * larg * 0.5);
      ctx.closePath();
      ctx.fillStyle = cor;
      ctx.shadowColor = 'rgba(0,0,0,.45)';
      ctx.shadowBlur = raio * 0.03; ctx.shadowOffsetY = raio * 0.015;
      ctx.fill(); ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    }
    function desenharEm(canvas, agora) {
      if (!canvas) return;
      var leve = document.documentElement.classList.contains('simples');
      var dpr = Math.min(window.devicePixelRatio || 1, leve ? 1 : 2);
      var ladoCss = canvas.clientWidth || 72;
      var lado = Math.max(48, Math.round(ladoCss * dpr));
      if (canvas.width !== lado) { canvas.width = lado; canvas.height = lado; }
      var ctx = canvas.getContext('2d');
      var cx = lado / 2, cy = lado / 2, raio = lado / 2;
      ctx.clearRect(0, 0, lado, lado);
      var arte = artes[modo];
      if (arte && arte.complete && arte.naturalWidth) ctx.drawImage(arte, 0, 0, lado, lado);
      else { ctx.beginPath(); ctx.arc(cx, cy, raio * 0.98, 0, 7); ctx.fillStyle = '#e8b400'; ctx.fill(); }
      if (modo === 'digital') {
        var t = textoDigital(agora);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ff3b1f';
        ctx.shadowColor = 'rgba(255,60,20,.9)'; ctx.shadowBlur = lado * 0.035;
        ctx.font = '700 ' + Math.round(lado * 0.155) + 'px "Courier New", monospace';
        ctx.fillText(t.hm, lado * 0.5, lado * 0.498);
        ctx.font = '700 ' + Math.round(lado * 0.082) + 'px "Courier New", monospace';
        ctx.fillText(t.seg, lado * 0.517, lado * 0.675);
        ctx.shadowBlur = 0;
      } else {
        var ang = angulosData(agora);
        ponteiro(ctx, cx, cy, raio, ang.hora, raio * 0.52, raio * 0.10, raio * 0.085, '#15151a');
        ponteiro(ctx, cx, cy, raio, ang.minuto, raio * 0.76, raio * 0.12, raio * 0.065, '#15151a');
        ponteiro(ctx, cx, cy, raio, ang.segundo, raio * 0.82, raio * 0.26, raio * 0.028, '#d81e26');
        ctx.beginPath(); ctx.arc(cx, cy, raio * 0.075, 0, 7); ctx.fillStyle = '#15151a'; ctx.fill();
        ctx.beginPath(); ctx.arc(cx, cy, raio * 0.038, 0, 7); ctx.fillStyle = '#d81e26'; ctx.fill();
      }
    }

    /* ---------- modal Ver Relógio ---------- */
    var modal = document.createElement('div');
    modal.id = 'relogio-modal';
    modal.hidden = true;
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Relógio, cronômetro e alarme');
    modal.innerHTML =
      '<div class="relogio-painel">' +
      '<button type="button" class="relogio-fechar" data-fechar aria-label="Fechar relógio">✕</button>' +
      '<h2>⏰ Relógio</h2>' +
      '<canvas class="relogio-grande" width="524" height="524" aria-hidden="true"></canvas>' +
      '<div class="relogio-hora-grande">--:--:--</div>' +
      '<div class="relogio-abas" role="tablist">' +
      '<button type="button" data-aba="relogio" aria-pressed="true">Relógio</button>' +
      '<button type="button" data-aba="cronometro" aria-pressed="false">Cronômetro</button>' +
      '<button type="button" data-aba="alarme" aria-pressed="false">Alarme</button></div>' +
      '<section data-pagina="relogio"><div class="relogio-modos">' +
      '<button type="button" data-modo="analogico">Analógico</button>' +
      '<button type="button" data-modo="digital">Digital</button></div>' +
      '<p class="relogio-nota">Hora real deste aparelho. A escolha fica salva aqui.</p></section>' +
      '<section data-pagina="cronometro" hidden>' +
      '<div class="relogio-crono">00:00.00</div>' +
      '<div class="relogio-acoes">' +
      '<button type="button" class="relogio-verde" data-crono="alternar">Iniciar</button>' +
      '<button type="button" data-crono="volta">Volta</button>' +
      '<button type="button" class="relogio-vermelho" data-crono="zerar">Zerar</button></div>' +
      '<ol class="relogio-voltas"></ol></section>' +
      '<section data-pagina="alarme" hidden>' +
      '<label class="relogio-campo">Hora do alarme <input type="time" data-alarme-hora></label>' +
      '<label class="relogio-campo">Alarme ligado <input type="checkbox" data-alarme-ativo></label>' +
      '<label class="relogio-campo">Repetir todo dia <input type="checkbox" data-alarme-repetir></label>' +
      '<div class="relogio-sirenes">' +
      '<button type="button" data-sirene="1">Sirene 1</button>' +
      '<button type="button" data-sirene="2">Sirene 2</button>' +
      '<button type="button" data-sirene="3">Sirene 3</button>' +
      '<button type="button" data-sirene="4">Sirene 4</button></div>' +
      '<label class="relogio-campo">Volume do alarme <span data-alarme-volume-texto></span></label>' +
      '<input type="range" min="0" max="100" step="1" data-alarme-volume aria-label="Volume do alarme">' +
      '<div class="relogio-acoes">' +
      '<button type="button" class="relogio-verde" data-alarme-testar>▶ Testar toque</button>' +
      '<button type="button" class="relogio-vermelho" data-alarme-parar>■ Parar</button></div>' +
      '<p class="relogio-status" data-alarme-status role="status"></p>' +
      '<p class="relogio-nota">Arraste o volume e ouça a sirene aumentando e diminuindo. ' +
      'O alarme toca com o app aberto; com o app fechado o navegador pode não deixar tocar.</p></section>' +
      '</div>';
    document.body.appendChild(modal);
    var canvasGrande = modal.querySelector('.relogio-grande');
    var horaGrande = modal.querySelector('.relogio-hora-grande');

    function desenharTodos(agora) {
      desenharEm(canvasPequeno, agora);
      if (!modal.hidden) {
        desenharEm(canvasGrande, agora);
        horaGrande.textContent = textoHora(agora);
      }
      caixa.setAttribute('aria-label', 'Ver relógio, cronômetro e alarme. Hora do aparelho: ' + textoHora(agora));
    }
    function aplicarModo() {
      caixa.setAttribute('data-modo', modo);
      modal.querySelectorAll('[data-modo]').forEach(function (b) {
        b.setAttribute('aria-pressed', b.getAttribute('data-modo') === modo ? 'true' : 'false');
      });
      desenharTodos(new Date());
    }
    function mostrarAba(nome) {
      modal.querySelectorAll('[data-aba]').forEach(function (b) {
        b.setAttribute('aria-pressed', b.getAttribute('data-aba') === nome ? 'true' : 'false');
      });
      modal.querySelectorAll('[data-pagina]').forEach(function (p) {
        p.hidden = p.getAttribute('data-pagina') !== nome;
      });
      if (nome !== 'alarme') pararPrevia();
    }
    function abrir(aba) {
      modal.hidden = false;
      mostrarAba(aba || 'relogio');
      aplicarModo(); atualizarCronometro(); atualizarAlarmeUI();
      var fechar = modal.querySelector('[data-fechar]');
      if (fechar) fechar.focus();
    }
    function fechar() { modal.hidden = true; pararPrevia(); caixa.focus(); }
    caixa.addEventListener('click', function () { abrir('relogio'); });
    modal.addEventListener('click', function (ev) { if (ev.target === modal) fechar(); });
    modal.querySelector('[data-fechar]').addEventListener('click', fechar);
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && !modal.hidden) fechar();
    });
    modal.querySelectorAll('[data-aba]').forEach(function (b) {
      b.addEventListener('click', function () { mostrarAba(b.getAttribute('data-aba')); });
    });
    modal.querySelectorAll('[data-modo]').forEach(function (b) {
      b.addEventListener('click', function () {
        modo = b.getAttribute('data-modo'); salvarModo(modo); aplicarModo();
      });
    });

    /* ---------- cronômetro ---------- */
    var crono = { rodando: false, inicio: 0, acumulado: 0, voltas: [] };
    var cronoTexto = modal.querySelector('.relogio-crono');
    var cronoBotao = modal.querySelector('[data-crono="alternar"]');
    var voltasLista = modal.querySelector('.relogio-voltas');
    function cronoMs() {
      return crono.acumulado + (crono.rodando ? Date.now() - crono.inicio : 0);
    }
    function atualizarCronometro() {
      cronoTexto.textContent = formatarCronometro(cronoMs());
      cronoBotao.textContent = crono.rodando ? 'Pausar' : (crono.acumulado ? 'Continuar' : 'Iniciar');
    }
    modal.querySelector('[data-crono="alternar"]').addEventListener('click', function () {
      if (crono.rodando) { crono.acumulado = cronoMs(); crono.rodando = false; }
      else { crono.inicio = Date.now(); crono.rodando = true; }
      atualizarCronometro();
    });
    modal.querySelector('[data-crono="volta"]').addEventListener('click', function () {
      if (!cronoMs()) return;
      crono.voltas.push(cronoMs());
      var li = document.createElement('li');
      li.textContent = 'Volta ' + crono.voltas.length + ' — ' + formatarCronometro(cronoMs());
      voltasLista.prepend(li);
    });
    modal.querySelector('[data-crono="zerar"]').addEventListener('click', function () {
      crono = { rodando: false, inicio: 0, acumulado: 0, voltas: [] };
      voltasLista.innerHTML = ''; atualizarCronometro();
    });

    /* ---------- alarme + sirenes ---------- */
    var alarme = alarmeSalvo();
    var ultimoDisparo = '';
    var audio = null, previa = false, carregandoSirenes = null;
    var campoHora = modal.querySelector('[data-alarme-hora]');
    var campoAtivo = modal.querySelector('[data-alarme-ativo]');
    var campoRepetir = modal.querySelector('[data-alarme-repetir]');
    var campoVolume = modal.querySelector('[data-alarme-volume]');
    var volumeTexto = modal.querySelector('[data-alarme-volume-texto]');
    var alarmeStatus = modal.querySelector('[data-alarme-status]');
    function atualizarAlarmeUI() {
      campoHora.value = alarme.hora;
      campoAtivo.checked = alarme.ativo;
      campoRepetir.checked = alarme.repetir;
      campoVolume.value = alarme.volume;
      volumeTexto.textContent = alarme.volume + '%';
      modal.querySelectorAll('[data-sirene]').forEach(function (b) {
        b.setAttribute('aria-pressed', +b.getAttribute('data-sirene') === alarme.sirene ? 'true' : 'false');
      });
      alarmeStatus.textContent = alarme.ativo
        ? 'Alarme ligado para ' + alarme.hora + (alarme.repetir ? ', todo dia.' : ', uma vez.')
        : 'Alarme desligado.';
    }
    function gravarAlarme() { alarme = normalizarAlarme(alarme); salvarAlarme(alarme); atualizarAlarmeUI(); }
    campoHora.addEventListener('change', function () { alarme.hora = campoHora.value; gravarAlarme(); });
    campoAtivo.addEventListener('change', function () { alarme.ativo = campoAtivo.checked; gravarAlarme(); });
    campoRepetir.addEventListener('change', function () { alarme.repetir = campoRepetir.checked; gravarAlarme(); });
    modal.querySelectorAll('[data-sirene]').forEach(function (b) {
      b.addEventListener('click', function () {
        alarme.sirene = +b.getAttribute('data-sirene'); gravarAlarme(); tocarSirene(true);
      });
    });
    campoVolume.addEventListener('input', function () {
      alarme.volume = +campoVolume.value;
      volumeTexto.textContent = alarme.volume + '%';
      salvarAlarme(alarme);
      if (audio && !audio.paused) audio.volume = alarme.volume / 100;
      else tocarSirene(true); /* ouvir aumentando/diminuindo ao arrastar */
    });
    function carregarSirenes() {
      if (window.RELOGIO_SIRENES) return Promise.resolve(window.RELOGIO_SIRENES);
      if (!carregandoSirenes) {
        carregandoSirenes = new Promise(function (resolve, reject) {
          var s = document.createElement('script');
          s.src = 'relogio-sirenes.js?v=relogio-widget-2';
          s.onload = function () { resolve(window.RELOGIO_SIRENES); };
          s.onerror = reject;
          document.head.appendChild(s);
        });
      }
      return carregandoSirenes;
    }
    function tocarSirene(ehPrevia) {
      previa = !!ehPrevia;
      return carregarSirenes().then(function (sirenes) {
        pararAudio();
        audio = new Audio(sirenes[alarme.sirene]);
        audio.loop = true;
        audio.volume = alarme.volume / 100;
        return audio.play();
      }).catch(function () {
        alarmeStatus.textContent = 'Toque em Testar toque para ouvir a sirene.';
      });
    }
    function pararAudio() {
      if (audio) { try { audio.pause(); audio.currentTime = 0; } catch (e) {} audio = null; }
    }
    function pararPrevia() { if (previa) { pararAudio(); previa = false; } }
    modal.querySelector('[data-alarme-testar]').addEventListener('click', function () { tocarSirene(true); });
    modal.querySelector('[data-alarme-parar]').addEventListener('click', function () {
      pararAudio(); previa = false; atualizarAlarmeUI();
    });
    function verificarAlarme(agora) {
      var disparo = deveTocarAlarme(alarme, agora, ultimoDisparo);
      if (!disparo) return;
      ultimoDisparo = disparo;
      if (!alarme.repetir) { alarme.ativo = false; salvarAlarme(alarme); }
      abrir('alarme');
      alarmeStatus.textContent = '⏰ Alarme das ' + alarme.hora + '! Toque em Parar.';
      if (navigator.vibrate) navigator.vibrate([300, 150, 300, 150, 600]);
      tocarSirene(false);
    }

    /* ---------- relógio vivo ---------- */
    var ultimoSegundo = -1;
    function quadro() {
      var agora = new Date();
      var painel = document.getElementById('dashboard-mestre');
      var visivel = painel && !painel.classList.contains('hidden') && !document.hidden;
      if (visivel || !modal.hidden) desenharTodos(agora);
      if (agora.getSeconds() !== ultimoSegundo) {
        ultimoSegundo = agora.getSeconds();
        verificarAlarme(agora);
      }
      if (crono.rodando && !modal.hidden) atualizarCronometro();
      if (document.documentElement.classList.contains('simples') || modo === 'digital' || document.hidden) {
        setTimeout(quadro, document.hidden ? 1000 : 200);
      } else {
        requestAnimationFrame(quadro);
      }
    }
    aplicarModo();
    atualizarAlarmeUI();
    quadro();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
