/* Tela de carregamento do relógio do apocalipse (carregamento-relogio-6).
   Regras de Campos: fica até o Painel ou a ficha carregarem, sem opção de
   pular, mínimo de 3 segundos mesmo se carregar antes e, se demorar mais
   que o ciclo de 5 segundos, a animação continua em loop (ponteiros reais
   contando o tempo) até carregar. O som é o de carregamento que já existe
   (verificacao_de_acesso.mp3) junto, simultâneo e sincronizado, com o
   som do relógio de Campos (som-relogio-abertura.js) para dar suspense,
   controlado aqui desde o início: tenta tocar
   assim que a tela aparece e, se o navegador bloquear o autoplay sem
   toque, fica pendente e toca no primeiro toque/tecla, sem pular a tela.
   Arte: logo do relógio sem ponteiros, fundo transparente (sem branco nas
   letras), embutida otimizada para celular fraco/Moto G10. */
(function () {
  'use strict';
  var MINIMO_MS = 3000;
  var CICLO_MS = 5000;
  var INICIO_RELOGIO = 11 * 3600 + 57 * 60 + 57; // 11:57:57, igual à arte
  var RITMO = 3; // ponteiros contam um pouco acelerado, como na amostra v4
  // Som do relógio medido bem mais alto que o de abertura (-23 x -31 LUFS):
  // ganho relativo equilibra o suspense sem cobrir nem estourar.
  var GANHO_SOM_RELOGIO = 0.4;
  function volumeSomRelogio(nivel) {
    return Math.min(100, Math.max(0, Number(nivel) || 0)) / 100 * GANHO_SOM_RELOGIO;
  }

  function tempoRestante(inicio, agora) {
    return Math.max(0, MINIMO_MS - (agora - inicio));
  }
  function podeFechar(inicio, agora, pronto) {
    return !!pronto && tempoRestante(inicio, agora) === 0;
  }
  function angulos(segundosDecorridos) {
    var relogio = INICIO_RELOGIO + RITMO * segundosDecorridos;
    return {
      hora: ((relogio / 3600) % 12) * 30,
      minuto: ((relogio / 60) % 60) * 6,
      segundo: (relogio % 60) * 6
    };
  }
  function deveTentarSom(visivel, mudo, pausado) {
    return !!visivel && !mudo && !!pausado;
  }
  // Só eventos que concedem ativação do usuário destravam áudio:
  // pointerdown/touchstart de dedo NÃO concedem; o "up"/click/tecla sim.
  var EVENTOS_ATIVACAO = ['pointerup', 'touchend', 'click', 'keydown'];
  function gestoValido(tipo) { return EVENTOS_ATIVACAO.indexOf(tipo) >= 0; }
  // O relógio (com o nome inteiro ao redor) ocupa só a área livre acima
  // do rodapé: texto de carregamento, aviso de som e barra ficam abaixo,
  // com respiro, sem sobrepor o nome em celular nem em computador.
  function geometriaAbertura(largura, altura, topoRodape) {
    var margemTopo = Math.max(24, altura * 0.03);
    var respiro = Math.max(22, altura * 0.03);
    var limiteInferior = Math.min(altura, topoRodape) - respiro;
    var alturaLivre = Math.max(80, limiteInferior - margemTopo);
    var lado = Math.min(largura * 0.94, alturaLivre);
    return {
      lado: lado,
      x: (largura - lado) / 2,
      y: margemTopo + Math.max(0, (alturaLivre - lado) / 2),
      margemTopo: margemTopo,
      respiro: respiro,
      limiteInferior: limiteInferior
    };
  }
  var api = { MINIMO_MS: MINIMO_MS, CICLO_MS: CICLO_MS,
              tempoRestante: tempoRestante, podeFechar: podeFechar,
              angulos: angulos, deveTentarSom: deveTentarSom,
              EVENTOS_ATIVACAO: EVENTOS_ATIVACAO, gestoValido: gestoValido,
              geometriaAbertura: geometriaAbertura,
              GANHO_SOM_RELOGIO: GANHO_SOM_RELOGIO,
              volumeSomRelogio: volumeSomRelogio };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
    return;
  }

  var ARTE = 'data:image/webp;base64,' +
    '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' ;

  var tela = document.getElementById('tela-abertura');
  if (!tela) return;
  var canvas = document.getElementById('abertura-canvas');
  var statusEl = document.getElementById('abertura-status');
  var barra = document.getElementById('abertura-progresso');
  var ctx = canvas.getContext('2d');

  var leve = false;
  try {
    for (var i = 0; i < localStorage.length; i++) {
      var chave = localStorage.key(i);
      if (chave && chave.indexOf('desempenho-v1:') === 0 &&
          localStorage.getItem(chave) === 'leve') leve = true;
    }
  } catch (e) { /* armazenamento bloqueado: segue completo */ }
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) leve = true;
  tela.classList.toggle('abertura-leve', leve);

  var arte = new Image();
  var artePronta = false;
  var arteFalhou = false;
  arte.onload = function () { artePronta = true; desenhar(performance.now()); };
  arte.onerror = function () { arteFalhou = true; desenhar(performance.now()); };
  arte.src = ARTE;
  if (arte.decode) arte.decode().then(function () {
    artePronta = true; desenhar(performance.now());
  }).catch(function () { /* onload/onerror decidem; reserva cobre a falha */ });

  var visivel = true;
  var pronto = false;
  // Som de carregamento existente, desde o primeiro instante da tela.
  // Navegador pode bloquear autoplay com som antes de qualquer toque:
  // nesse caso fica pendente e o primeiro toque/tecla destrava, sem
  // pular a tela (o toque só liga o som; mínimo/loop continuam valendo).
  var som = document.getElementById('audio-verificacao-acesso');
  var somRelogio = document.getElementById('audio-relogio-abertura');
  if (somRelogio && window.SOM_RELOGIO_ABERTURA && !somRelogio.src) {
    somRelogio.src = window.SOM_RELOGIO_ABERTURA;
  }
  var sonsAbertura = [som, somRelogio].filter(Boolean);
  function algumSomPausado() {
    return sonsAbertura.some(function (a) { return a.paused; });
  }
  var avisoSom = document.getElementById('abertura-som');
  var somPendente = false;
  var somTentando = false;
  var somGestoDuranteTentativa = false;
  var somBloqueado = false;
  var ultimaTentativaSom = 0;
  var contextoAudio = null;
  function politicaSom() {
    try {
      if (navigator.getAutoplayPolicy && som) return navigator.getAutoplayPolicy(som);
      if (navigator.getAutoplayPolicy) return navigator.getAutoplayPolicy('mediaelement');
    } catch (e) { /* navegador sem a API: play() decide */ }
    return 'desconhecida';
  }
  function instalado() {
    try {
      return !!(matchMedia('(display-mode: standalone)').matches ||
                matchMedia('(display-mode: fullscreen)').matches ||
                navigator.standalone);
    } catch (e) { return false; }
  }
  function atualizarAvisoSom() {
    if (avisoSom) avisoSom.hidden = !(visivel && somBloqueado && algumSomPausado());
  }
  function aplicarVolumeSom() {
    if (!som) return true;
    var nivel = 100, mudo = false;
    try {
      var prefs = JSON.parse(localStorage.getItem('gm-volume-sistema-v1')) || {};
      var pref = prefs['verificar-acesso'];
      if (pref) {
        if (Number.isFinite(Number(pref.nivel))) nivel = Math.min(100, Math.max(0, Number(pref.nivel)));
        mudo = pref.mudo === true;
      }
    } catch (e) { /* sem preferência salva: volume cheio */ }
    som.volume = nivel / 100;
    som.muted = mudo || nivel === 0;
    if (somRelogio) {
      somRelogio.volume = volumeSomRelogio(nivel);
      somRelogio.muted = som.muted;
    }
    return som.muted;
  }
  function retomarContexto() {
    // Web Audio tem a mesma trava: resume() dentro do gesto, sem atrasar
    // o play() do elemento (que vai primeiro, síncrono, no handler).
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!contextoAudio) contextoAudio = new AC();
      if (contextoAudio.state !== 'running') {
        var r = contextoAudio.resume();
        if (r && r.catch) r.catch(function () {});
      }
    } catch (e) { /* elemento de áudio é o caminho principal */ }
  }
  function tentarSom(origem) {
    if (!som) return;
    if (somTentando) {
      if (origem === 'gesto') somGestoDuranteTentativa = true;
      return;
    }
    ultimaTentativaSom = performance.now();
    var mudo = aplicarVolumeSom();
    if (!deveTentarSom(visivel, mudo, algumSomPausado())) {
      if (!visivel || mudo) { somPendente = false; somBloqueado = false; }
      atualizarAvisoSom();
      return;
    }
    // Bloqueado e sem gesto novo: não martelar play() rejeitado; só volta
    // a tentar se a política liberar (instalado/MEI/permissão do site).
    if (somBloqueado && origem !== 'gesto' && politicaSom() !== 'allowed' &&
        !(navigator.userActivation && navigator.userActivation.hasBeenActive)) {
      somPendente = true;
      atualizarAvisoSom();
      return;
    }
    // Os dois juntos: quem já toca marca a posição de quem entra, para
    // abertura e relógio ficarem sincronizados; ambos em loop, sem duplicar.
    var tocando = sonsAbertura.filter(function (a) { return !a.paused; })[0];
    sonsAbertura.forEach(function (a) {
      a.loop = true;
      if (a.paused && tocando && isFinite(tocando.currentTime)) {
        try { a.currentTime = tocando.currentTime; } catch (e) {}
      }
    });
    somTentando = true;
    var promessas = sonsAbertura.filter(function (a) { return a.paused; })
      .map(function (a) {
        try { return a.play() || Promise.resolve(); }
        catch (e) { return Promise.reject(e); }
      });
    Promise.all(promessas).then(function () {
      somTentando = false; somPendente = false; somBloqueado = false;
      somGestoDuranteTentativa = false;
      atualizarAvisoSom();
    }, function (erro) {
      somTentando = false;
      somBloqueado = visivel && (!erro || erro.name === 'NotAllowedError');
      somPendente = visivel && algumSomPausado();
      atualizarAvisoSom();
      if (somGestoDuranteTentativa && visivel) {
        somGestoDuranteTentativa = false;
        tentarSom('gesto');
      }
    });
  }
  function pararSom() {
    somPendente = false;
    somBloqueado = false;
    atualizarAvisoSom();
    sonsAbertura.forEach(function (a) {
      try { a.pause(); a.currentTime = 0; } catch (e) { /* já parado */ }
    });
  }
  EVENTOS_ATIVACAO.forEach(function (evento) {
    document.addEventListener(evento, function () {
      if (!visivel) return;
      tentarSom('gesto'); // síncrono no gesto: ativação não expira
      retomarContexto();
    }, { capture: true, passive: true });
  });
  addEventListener('pageshow', function () {
    if (visivel) { garantirAnimacao(); tentarSom(); }
  });
  addEventListener('focus', function () {
    if (visivel) { garantirAnimacao(); tentarSom(); }
  });
  document.addEventListener('visibilitychange', function () {
    if (visivel && !document.hidden) { garantirAnimacao(); tentarSom(); }
  });
  sonsAbertura.forEach(function (a) {
    ['canplay', 'loadeddata', 'canplaythrough'].forEach(function (evento) {
      a.addEventListener(evento, function () { if (visivel) tentarSom(); });
    });
    a.addEventListener('playing', function () {
      if (!algumSomPausado()) { somPendente = false; somBloqueado = false; }
      atualizarAvisoSom();
    });
  });
  var inicio = performance.now();
  var aoFechar = null;
  var raf = 0;
  var brasas = [];
  // Fluidez (24/12): caches para nao medir layout nem recriar gradiente
  // a cada quadro; qualidade adaptativa so reduz se o aparelho engasgar.
  var topoRodapeCache = null;
  var fundoCache = null;
  var arteEscalada = null;
  var arteEscaladaLado = 0;
  var ultimoQuadro = 0;
  var ultimoDesenho = 0;
  var quadrosLentos = 0;
  var nivelQualidade = 0; // 0 cheio, 1 medio, 2 leve automatico
  var ultimoProgBarra = -1;
  for (var b = 0; b < 46; b++) {
    brasas.push({ x: Math.random(), y: Math.random(),
                  v: 0.012 + Math.random() * 0.025,
                  r: 1 + Math.random() * 2.2, f: Math.random() * 6.28 });
  }

  function redimensionar() {
    topoRodapeCache = null;
    fundoCache = null;
    arteEscalada = null;
    arteEscaladaLado = 0;
    var tetoDpr = leve ? 1 : (nivelQualidade === 0 ? 1.5 : nivelQualidade === 1 ? 1.25 : 1);
    var dpr = Math.min(window.devicePixelRatio || 1, tetoDpr);
    canvas.width = Math.round(innerWidth * dpr);
    canvas.height = Math.round(innerHeight * dpr);
    canvas.style.width = innerWidth + 'px';
    canvas.style.height = innerHeight + 'px';
  }
  addEventListener('resize', function () { redimensionar(); desenhar(performance.now()); });
  redimensionar();

  function ponteiro(cx, cy, escala, angulo, comp, cauda, largBase, largPonta, corEsq, corDir) {
    var a = angulo * Math.PI / 180;
    var ux = Math.sin(a), uy = -Math.cos(a), nx = Math.cos(a), ny = Math.sin(a);
    function p(along, side) {
      return [cx + (ux * along + nx * side) * escala,
              cy + (uy * along + ny * side) * escala];
    }
    var ponta = p(comp, 0), ombro = comp - 34;
    var esq = [ponta, p(ombro, largPonta), p(-cauda, largBase), p(-cauda, 0)];
    var dir = [ponta, p(-cauda, 0), p(-cauda, -largBase), p(ombro, -largPonta)];
    [[esq, corEsq], [dir, corDir]].forEach(function (parte) {
      ctx.beginPath();
      parte[0].forEach(function (pt, idx) {
        if (idx) ctx.lineTo(pt[0], pt[1]); else ctx.moveTo(pt[0], pt[1]);
      });
      ctx.closePath();
      ctx.fillStyle = parte[1];
      ctx.fill();
    });
  }

  function topoRodapeCanvas(w, h) {
    if (topoRodapeCache !== null) return topoRodapeCache;
    // Mede o rodapé real (texto + aviso de som + barra). O aviso entra na
    // conta mesmo escondido, para o relógio não pular quando ele aparece.
    try {
      var escalaCss = innerWidth ? w / innerWidth : 1;
      var barraEl = barra && barra.parentElement;
      if (!barraEl || !statusEl) return h * 0.82;
      var gap = parseFloat(getComputedStyle(tela).rowGap) || 14;
      var alturaAviso = 38;
      if (avisoSom && !avisoSom.hidden) {
        alturaAviso = Math.max(alturaAviso, avisoSom.getBoundingClientRect().height);
      }
      var topoCss = barraEl.getBoundingClientRect().top - gap - alturaAviso -
                    gap - statusEl.getBoundingClientRect().height;
      topoRodapeCache = topoCss * escalaCss;
      return topoRodapeCache;
    } catch (e) {
      return h * 0.82;
    }
  }

  function desenhar(agora) {
    var w = canvas.width, h = canvas.height;
    var decorrido = (agora - inicio) / 1000;
    var ciclo = ((agora - inicio) % CICLO_MS) / 1000;
    ctx.clearRect(0, 0, w, h);

    var geometria = geometriaAbertura(w, h, topoRodapeCanvas(w, h));
    var centroY = geometria.y + geometria.lado / 2;

    // Fundo escuro com brilho de fogo lento atrás da logo (sem círculo
    // piscando). Pre-renderizado uma vez; o pulso varia so a opacidade.
    var pulso = leve ? 0.5 : 0.5 + 0.5 * Math.sin(decorrido * 2.2 - 1.2);
    if (!fundoCache) {
      fundoCache = document.createElement('canvas');
      fundoCache.width = w; fundoCache.height = h;
      var fctx = fundoCache.getContext('2d');
      var fundo = fctx.createRadialGradient(w / 2, centroY, 10, w / 2, centroY, Math.max(w, h) * 0.72);
      fundo.addColorStop(0, 'rgba(255,110,30,0.30)');
      fundo.addColorStop(0.45, 'rgba(42,26,14,0.55)');
      fundo.addColorStop(1, 'rgba(17,18,16,0)');
      fctx.fillStyle = fundo;
      fctx.fillRect(0, 0, w, h);
    }
    ctx.globalAlpha = 0.72 + 0.28 * pulso;
    ctx.drawImage(fundoCache, 0, 0);
    ctx.globalAlpha = 1;

    if (!leve) {
      ctx.fillStyle = 'rgba(255,150,40,0.75)';
      var totalBrasas = nivelQualidade === 0 ? brasas.length : nivelQualidade === 1 ? 30 : 18;
      for (var bi = 0; bi < totalBrasas; bi++) { var br = brasas[bi];
        var y = ((br.y - br.v * decorrido) % 1 + 1) % 1;
        var x = br.x + Math.sin(decorrido * 0.9 + br.f) * 0.012;
        ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(decorrido * 1.1 + br.f));
        ctx.beginPath();
        ctx.arc(x * w, y * h, br.r * (w / 720 + 0.6), 0, 6.283);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    {
      var entrada = leve ? 1 : 1 - Math.pow(1 - Math.min(1, decorrido / 1.8), 3);
      var lado = geometria.lado * (0.82 + 0.18 * entrada);
      var x = (w - lado) / 2, y = centroY - lado / 2;
      ctx.globalAlpha = leve ? 1 : Math.min(1, decorrido / 0.5);
      if (artePronta) {
        var ladoFinal = Math.round(geometria.lado);
        if (!arteEscalada || arteEscaladaLado !== ladoFinal) {
          arteEscalada = document.createElement('canvas');
          arteEscalada.width = ladoFinal; arteEscalada.height = ladoFinal;
          arteEscalada.getContext('2d').drawImage(arte, 0, 0, ladoFinal, ladoFinal);
          arteEscaladaLado = ladoFinal;
        }
        ctx.drawImage(arteEscalada, x, y, lado, lado);
      } else {
        // Reserva: mesmo se a arte embutida falhar neste aparelho, o
        // relógio aparece e os ponteiros giram — nunca tela parada.
        var rcx = x + lado / 2, rcy = y + lado / 2, rr = lado * 0.40;
        ctx.beginPath(); ctx.arc(rcx, rcy, rr, 0, 6.283);
        ctx.fillStyle = '#e8b400'; ctx.fill();
        ctx.lineWidth = Math.max(3, lado * 0.025);
        ctx.strokeStyle = '#26262a'; ctx.stroke();
        ctx.fillStyle = '#26262a';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '700 ' + Math.round(lado * 0.052) + 'px Oswald, sans-serif';
        ctx.fillText('COMO SOBREVIVER', rcx, y + lado * 0.055);
        ctx.fillText('AO APOCALIPSE', rcx, y + lado * 0.945);
      }
      // Ponteiros reais sobre o centro da arte (512,512 de 1024).
      var escala = lado / 1024;
      var cx = x + lado / 2, cy = y + lado / 2;
      var ang = angulos(decorrido); // LEVE também gira: só brasas/brilho param
      // Sombra como copia deslocada translucida: mesmo visual, sem o
      // shadowBlur que engasgava aparelho fraco.
      var sx = cx + 5 * escala, sy = cy + 7 * escala;
      ctx.globalAlpha = (leve ? 1 : Math.min(1, decorrido / 0.5)) * 0.35;
      ponteiro(sx, sy, escala, ang.hora, 228, 30, 20, 13, '#000000', '#000000');
      ponteiro(sx, sy, escala, ang.minuto, 332, 34, 17, 11, '#000000', '#000000');
      ponteiro(sx, sy, escala, ang.segundo, 348, 122, 7, 4, '#000000', '#000000');
      ctx.globalAlpha = leve ? 1 : Math.min(1, decorrido / 0.5);
      ponteiro(cx, cy, escala, ang.hora, 228, 30, 20, 13, '#3a3a40', '#0e0e11');
      ponteiro(cx, cy, escala, ang.minuto, 332, 34, 17, 11, '#3a3a40', '#0e0e11');
      ponteiro(cx, cy, escala, ang.segundo, 348, 122, 7, 4, '#eb2026', '#b20c14');
      ctx.beginPath(); ctx.arc(cx, cy, 26 * escala, 0, 6.283);
      ctx.fillStyle = '#cd121a'; ctx.fill();
      ctx.beginPath(); ctx.arc(cx, cy, 9 * escala, 0, 6.283);
      ctx.fillStyle = '#26262a'; ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Barrinha: avança no ciclo e repete junto com a animação até carregar.
    if (barra) {
      var prog = pronto ? 100 : Math.min(96, 12 + (ciclo / 5) * 84);
      var progInteiro = Math.round(prog);
      if (progInteiro !== ultimoProgBarra) {
        ultimoProgBarra = progInteiro;
        barra.style.width = progInteiro + '%';
        barra.parentElement.setAttribute('aria-valuenow', progInteiro);
      }
    }
    ultimoDesenho = agora;
  }

  function decorridoQuadro(agora) { return (agora - inicio) / 1000; }
  var rafAgendado = false;
  function garantirAnimacao() {
    if (!visivel || rafAgendado) return;
    rafAgendado = true;
    raf = requestAnimationFrame(function (agora) {
      rafAgendado = false;
      quadro(agora);
    });
  }
  function quadro(agora) {
    if (!visivel) return;
    // Se os quadros vierem lentos seguidos, reduz DPR/brasas sozinho
    // (visual igual, so resolucao interna menor) ate fluir.
    if (ultimoQuadro && agora - ultimoQuadro > 34 && decorridoQuadro(agora) > 0.6) {
      if (++quadrosLentos >= 12 && nivelQualidade < 2) {
        nivelQualidade++; quadrosLentos = 0; redimensionar();
      }
    } else if (quadrosLentos > 0) quadrosLentos--;
    ultimoQuadro = agora;
    // Se o carregamento falhar e aparecer "Tentar novamente", libera a
    // tela de transição para a pessoa poder tentar de novo.
    var tentar = document.getElementById('transicao-recarregar');
    if (tentar && !tentar.hidden) { fecharAgora(); return; }
    desenhar(agora);
    if (somPendente && agora - ultimaTentativaSom > 1000) tentarSom();
    if (podeFechar(inicio, agora, pronto)) { fecharAgora(); return; }
    garantirAnimacao();
  }

  function fecharAgora() {
    if (!visivel) return;
    visivel = false;
    pararSom();
    cancelAnimationFrame(raf);
    rafAgendado = false;
    if (barra) barra.style.width = '100%';
    tela.classList.add('saindo');
    setTimeout(function () { tela.hidden = true; }, 380);
    var cb = aoFechar; aoFechar = null;
    if (cb) cb();
  }

  api.mostrar = function (texto) {
    if (texto && statusEl) statusEl.textContent = texto;
    if (!visivel) {
      visivel = true;
      pronto = false;
      inicio = performance.now();
      tela.hidden = false;
      tela.classList.remove('saindo');
      redimensionar();
      garantirAnimacao();
    }
    tentarSom();
  };
  api.encerrar = function (callback) {
    // Painel/ficha carregou: só sai depois do mínimo de 3 segundos.
    pronto = true;
    aoFechar = callback || aoFechar;
    if (podeFechar(inicio, performance.now(), pronto)) fecharAgora();
  };
  api.estaVisivel = function () { return visivel; };
  api.tentarSom = tentarSom;
  api.somPendente = function () { return somPendente; };
  api.estadoSom = function () {
    return {
      tocando: sonsAbertura.length > 0 && !algumSomPausado(),
      relogioTocando: !!(somRelogio && !somRelogio.paused),
      bloqueado: somBloqueado,
      pendente: somPendente,
      politica: politicaSom(),
      ativacao: !!(navigator.userActivation && navigator.userActivation.hasBeenActive),
      instalado: instalado()
    };
  };
  window.carregamentoRelogio = api;
  tentarSom();
  garantirAnimacao();
  // Vigia: se o navegador pausar o rAF (aba oculta, aparelho fraco,
  // volta do segundo plano), redesenha e religa em até 250ms.
  setInterval(function () {
    if (!visivel) return;
    // So redesenha se o rAF realmente travou; antes desenhava por cima
    // a cada 250ms e competia com a animacao.
    if (performance.now() - ultimoDesenho > 300) desenhar(performance.now());
    garantirAnimacao();
    if (somPendente) tentarSom();
  }, 250);
})();
