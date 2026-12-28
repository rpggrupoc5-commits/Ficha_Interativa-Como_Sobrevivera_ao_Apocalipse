/* Tela de carregamento do relógio do apocalipse (carregamento-relogio-11).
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

  // Arte completa ja vem como <img> na tela (decodifica durante a leitura
  // da pagina, antes do primeiro quadro): nunca circulo amarelo vazio.
  var arte = document.getElementById('abertura-arte');
  var artePronta = !!(arte && arte.complete && arte.naturalWidth > 0);
  var arteFalhou = false;
  var tentativasArte = 0;
  function tentarArte() {
    if (!arte || artePronta) return;
    tentativasArte++;
    if (arte.decode) arte.decode().then(function () {
      artePronta = true; arteFalhou = false; desenhar(performance.now());
    }).catch(function () {
      if (tentativasArte < 3) setTimeout(tentarArte, 250 * tentativasArte);
      else { arteFalhou = true; desenhar(performance.now()); }
    });
  }
  if (arte && !artePronta) {
    arte.addEventListener('load', function () {
      artePronta = true; arteFalhou = false; desenhar(performance.now());
    });
    arte.addEventListener('error', tentarArte);
    tentarArte();
  }

  var visivel = true;
  var ocultarDepoisDaSaida;
  var pronto = false;
  // Som de carregamento existente, desde o primeiro instante da tela.
  // Navegador pode bloquear autoplay com som antes de qualquer toque:
  // nesse caso fica pendente e o primeiro toque/tecla destrava, sem
  // pular a tela (o toque só liga o som; mínimo/loop continuam valendo).
  // O som principal ja tenta tocar no <head> (som-abertura-auto-1),
  // antes do CSS e do corpo da pagina. Aqui a tela adota esse mesmo
  // elemento (sem duplicar nem reiniciar) e junta o som do relogio
  // sincronizado; se o navegador bloqueou, tenta de novo com espera
  // crescente e no primeiro gesto, sem truque de mudo.
  var precoce = window.__somAberturaPrecoce || null;
  function adotarPrecoce(id, elementoPrecoce) {
    var atual = document.getElementById(id);
    if (!elementoPrecoce || elementoPrecoce === atual) return atual;
    elementoPrecoce.id = id;
    elementoPrecoce.hidden = true;
    if (atual && atual.parentNode) {
      try { atual.pause(); } catch (e) { /* elemento da pagina parado */ }
      atual.parentNode.replaceChild(elementoPrecoce, atual);
    }
    return elementoPrecoce;
  }
  var som = adotarPrecoce('audio-verificacao-acesso', precoce && precoce.som);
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
  var tentativasBloqueadas = 0;
  var proximaTentativaSom = 0;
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
    // Fila única (fila-sons-1): a abertura (loop) só entra depois que o
    // som anterior (cofre/sair) termina, e segura o som de entrar até
    // a tela fechar (pararSom libera). Saindo p/ login, o som da
    // abertura só começa depois do recarregamento, sem embolar com o
    // som de sair.
    var fila = window.FilaSonsTransicao;
    if (window.__saindoParaLoginSemSomAbertura) return;
    if (!fila || fila.nomeNaFila('abertura')) { tentarSomInterno(origem); return; }
    if (!fila.ocupada()) {
      fila.registrarLoop('abertura', sonsAbertura);
      tentarSomInterno(origem);
      return;
    }
    fila.enfileirar('abertura', sonsAbertura, {
      loop: true,
      iniciar: function () { tentarSomInterno(origem); }
    });
  }
  function tentarSomInterno(origem) {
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
    // Bloqueado e sem gesto novo: tenta de novo com espera crescente
    // (600ms, 1,2s, 2,4s, teto 4s), porque a politica pode liberar
    // durante a abertura (app instalado, engajamento, volta do fundo).
    // Gesto sempre tenta na hora. Sem truque de mudo.
    if (somBloqueado && origem !== 'gesto' &&
        performance.now() < proximaTentativaSom &&
        politicaSom() !== 'allowed' &&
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
      tentativasBloqueadas = 0; proximaTentativaSom = 0;
      somGestoDuranteTentativa = false;
      retomarContexto();
      atualizarAvisoSom();
    }, function (erro) {
      somTentando = false;
      somBloqueado = visivel && (!erro || erro.name === 'NotAllowedError');
      if (somBloqueado) {
        tentativasBloqueadas++;
        proximaTentativaSom = performance.now() +
          Math.min(4000, 600 * Math.pow(2, tentativasBloqueadas - 1));
      }
      somPendente = visivel && algumSomPausado();
      atualizarAvisoSom();
      if (somGestoDuranteTentativa && visivel) {
        somGestoDuranteTentativa = false;
        tentarSom('gesto');
      }
    });
  }
  function pararSom() {
    if (window.FilaSonsTransicao) window.FilaSonsTransicao.liberar('abertura');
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

  var conjunto = null;
  var animacoes = [];
  function redimensionar() {
    retirarPonteiros();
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

  function ponteiro(cx, cy, escala, angulo, comp, cauda, largBase, largPonta, corEsq, corDir, tinta) {
    var ctx = tinta || canvas.getContext('2d');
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

  // O carregamento da Central pode ocupar a thread principal por centenas de ms.
  // Desenhe cada ponteiro uma vez e deixe o compositor girá-lo nesse intervalo.
  function retirarPonteiros() {
    animacoes.forEach(function (a) { a.cancel(); });
    animacoes = [];
    if (conjunto) conjunto.remove();
    conjunto = null;
  }
  function animar(el, quadros, opcoes) {
    var a = el.animate(quadros, opcoes);
    animacoes.push(a);
    // Mesmo instante para arte, sombras e ponteiros, inclusive depois de resize.
    a.startTime = inicio;
  }
  function prepararPonteiros(g, dpr) {
    if (!arte || arteFalhou || !arte.animate || !visivel) return false;
    if (conjunto) return true;
    try {
      conjunto = document.createElement('div');
      conjunto.setAttribute('aria-hidden', 'true');
      conjunto.style.cssText = 'position:absolute;pointer-events:none';
      canvas.after(conjunto);
      [arte, conjunto].forEach(function (el) {
        el.style.width = el.style.height = g.lado / dpr + 'px';
        el.style.left = g.x / dpr + 'px';
        el.style.top = g.y / dpr + 'px';
        el.style.transform = 'none';
        el.style.opacity = '1';
        if (!leve) {
          // 1 - (1 - t)^3, a mesma entrada do desenho em Canvas.
          animar(el, { transform: ['scale(.82)', 'scale(1)'] },
            { duration: 1800, easing: 'cubic-bezier(.333333,1,.666667,1)', fill: 'both' });
          animar(el, { opacity: [0, 1] }, { duration: 500, fill: 'both' });
        }
      });
      var pos = angulos(0);
      var formas = [
        [pos.hora, 43200, 228, 30, 20, 13, '#3a3a40', '#0e0e11'],
        [pos.minuto, 3600, 332, 34, 17, 11, '#3a3a40', '#0e0e11'],
        [pos.segundo, 60, 348, 122, 7, 4, '#eb2026', '#b20c14']
      ];
      [true, false].forEach(function (sombra) {
        formas.forEach(function (f) {
          var faixa = document.createElement('canvas');
          faixa.width = 48;
          faixa.height = 480;
          faixa.style.cssText = 'position:absolute;width:4.6875%;height:46.875%;transform-origin:50% 75%';
          faixa.style.left = (512 - 24 + (sombra ? 5 : 0)) / 10.24 + '%';
          faixa.style.top = (512 - 360 + (sombra ? 7 : 0)) / 10.24 + '%';
          var tinta = faixa.getContext('2d');
          if (sombra) tinta.globalAlpha = .35;
          ponteiro(24, 360, 1, 0, f[2], f[3], f[4], f[5],
            sombra ? '#000' : f[6], sombra ? '#000' : f[7], tinta);
          conjunto.appendChild(faixa);
          animar(faixa, { transform: ['rotate(' + f[0] + 'deg)', 'rotate(' + (f[0] + 360) + 'deg)'] },
            { duration: f[1] * 1000 / RITMO, iterations: Infinity });
        });
      });
      var eixo = document.createElement('div');
      eixo.style.cssText = 'position:absolute;inset:47.4609375%;border-radius:50%;background:radial-gradient(closest-side,#26262a 34%,#cd121a 35%)';
      conjunto.appendChild(eixo);
      return true;
    } catch (e) {
      retirarPonteiros();
      return false; // Canvas original em navegadores sem suporte.
    }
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

    // Brilho de fogo lento fica ATRAS da arte (div .abertura-brilho):
    // desenhar o gradiente aqui, no canvas acima do <img>, lavava a
    // arte e tirava brilho/nitidez. Canvas so brasas e ponteiros.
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

    if (!prepararPonteiros(geometria, w / innerWidth)) {
      var entrada = leve ? 1 : 1 - Math.pow(1 - Math.min(1, decorrido / 1.8), 3);
      var lado = geometria.lado * (0.82 + 0.18 * entrada);
      var x = (w - lado) / 2, y = centroY - lado / 2;
      var alfaArte = leve ? 1 : Math.min(1, decorrido / 0.5);
      if (arte && !arteFalhou) {
        // Camada da arte completa, alinhada ao mesmo quadro dos ponteiros.
        var escalaCss = innerWidth ? w / innerWidth : 1;
        arte.style.transform = 'none';
        arte.style.width = (lado / escalaCss) + 'px';
        arte.style.height = (lado / escalaCss) + 'px';
        arte.style.left = (x / escalaCss) + 'px';
        arte.style.top = (y / escalaCss) + 'px';
        arte.style.opacity = alfaArte;
      } else {
        // Reserva final (so se a arte embutida falhar de vez): mostrador
        // detalhado com marcas e nome claro, nunca circulo vazio.
        var rcx = x + lado / 2, rcy = y + lado / 2, rr = lado * 0.40;
        ctx.globalAlpha = alfaArte;
        ctx.beginPath(); ctx.arc(rcx, rcy, rr, 0, 6.283);
        ctx.fillStyle = '#e8b400'; ctx.fill();
        ctx.lineWidth = Math.max(3, lado * 0.025);
        ctx.strokeStyle = '#26262a'; ctx.stroke();
        ctx.strokeStyle = 'rgba(38,38,42,0.85)';
        for (var ti = 0; ti < 60; ti++) {
          var ta = ti * Math.PI / 30, maior = ti % 5 === 0;
          ctx.lineWidth = Math.max(1.5, lado * (maior ? 0.008 : 0.004));
          ctx.beginPath();
          ctx.moveTo(rcx + Math.sin(ta) * rr * (maior ? 0.86 : 0.92), rcy - Math.cos(ta) * rr * (maior ? 0.86 : 0.92));
          ctx.lineTo(rcx + Math.sin(ta) * rr * 0.97, rcy - Math.cos(ta) * rr * 0.97);
          ctx.stroke();
        }
        ctx.fillStyle = '#f5ecd9';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '700 ' + Math.round(lado * 0.058) + 'px Oswald, sans-serif';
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
    ultimoDesenho = performance.now();
  }

  function decorridoQuadro(agora) { return (agora - inicio) / 1000; }
  var rafAgendado = false;
  function garantirAnimacao() {
    if (!visivel || rafAgendado) return;
    rafAgendado = true;
    raf = requestAnimationFrame(function (agora) {
      rafAgendado = false;
      quadro(performance.now());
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
    if (agora - ultimoDesenho >= 6 || ultimoDesenho < inicio) desenhar(agora);
    if (somPendente && agora >= proximaTentativaSom) tentarSom();
    if (podeFechar(inicio, agora, pronto)) { fecharAgora(); return; }
    garantirAnimacao();
  }

  function fecharAgora() {
    if (!visivel) return;
    visivel = false;
    animacoes.forEach(function (a) { a.pause(); });
    clearInterval(vigia); vigia = 0;
    pararSom();
    cancelAnimationFrame(raf);
    rafAgendado = false;
    if (barra) barra.style.width = '100%';
    tela.classList.add('saindo');
    ocultarDepoisDaSaida = setTimeout(function () { tela.hidden = true; retirarPonteiros(); }, 380);
    var cb = aoFechar; aoFechar = null;
    if (cb) cb();
  }

  api.mostrar = function (texto) {
    if (texto && statusEl) statusEl.textContent = texto;
    if (!visivel) {
      clearTimeout(ocultarDepoisDaSaida);
      visivel = true;
      iniciarVigia();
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
      precoce: !!(precoce && precoce.som),
      tentativasBloqueadas: tentativasBloqueadas,
      instalado: instalado()
    };
  };
  window.carregamentoRelogio = api;
  tentarSom();
  garantirAnimacao();
  // Se o navegador atrasa o quadro, mantenha o relógio no tempo atual.
  // Não enfileire rAF extra nem acorde a página depois da abertura.
  var vigia = 0;
  function vigiar() {
    if (!visivel || document.hidden) return;
    var agora = performance.now();
    if (agora - ultimoDesenho < 50) return;
    desenhar(agora);
    garantirAnimacao();
  }
  function iniciarVigia() {
    if (!vigia) vigia = setInterval(vigiar, 50);
  }
  iniciarVigia();
  // Mantenha o intervalo de recuperação de áudio independente do desenho.
  setInterval(function () {
    if (visivel && somPendente) tentarSom();
  }, 250);
})();
