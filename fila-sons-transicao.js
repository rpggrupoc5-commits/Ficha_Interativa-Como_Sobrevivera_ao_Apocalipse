/* Fila única dos sons de transição (fila-sons-1).
   No celular, login (Som_cofre1/2), entrar/sair da ficha, entrar/sair
   do Painel e a abertura do relógio disparavam independentes e
   embolavam um por cima do outro; no computador rápido a ordem se
   mantinha sozinha. Aqui um som característico só entra quando o
   anterior termina (evento ended), sem cortar nenhum e sem segurar a
   tela: quem chama não espera a fila, só o recarregamento de saída
   aguarda o som de sair (com teto). A abertura do relógio é loop:
   entra na fila como item que só libera quando a tela fecha
   (liberar('abertura')), então o som de entrar nunca toca por cima
   dela. Clique de interface é suprimido enquanto a fila está ocupada
   (quem chama consulta ocupada()). Volume/mudo de cada áudio são os
   já definidos por quem chama; a fila não mexe neles. */
(function () {
  var atual = null;
  var pendentes = [];

  function nomeNaFila(nome) {
    return (atual && atual.nome === nome) ||
      pendentes.some(function (item) { return item.nome === nome; });
  }

  function ocupada() { return !!atual || pendentes.length > 0; }

  function concluir(item) {
    if (atual !== item) return;
    atual = null;
    if (item.resolver) item.resolver();
    processar();
  }

  function processar() {
    if (atual || !pendentes.length) return;
    var item = pendentes.shift();
    atual = item;
    if (item.iniciar) {
      try { item.iniciar(); } catch (e) { /* o dono do som tenta de novo */ }
    } else {
      item.audios.forEach(function (audio) {
        try {
          audio.currentTime = 0;
          var tentativa = audio.play();
          if (tentativa && tentativa.catch) {
            tentativa.catch(function () { concluir(item); });
          }
        } catch (e) { concluir(item); }
      });
    }
    if (item.loop) return; // só libera com liberar(nome), ao fechar a tela
    var principal = item.audios[0];
    if (!principal) { concluir(item); return; }
    var aoTerminar = function () {
      principal.removeEventListener('ended', aoTerminar);
      principal.removeEventListener('error', aoTerminar);
      concluir(item);
    };
    principal.addEventListener('ended', aoTerminar);
    principal.addEventListener('error', aoTerminar);
    // Rede de segurança p/ celular lento: se o ended se perder, a fila
    // anda sozinha depois da duração do som (+ folga), com teto p/ não
    // atrasar a sequência. Não corta o som: só libera o próximo.
    var duracao = isFinite(principal.duration) && principal.duration > 0
      ? principal.duration * 1000 : 6000;
    setTimeout(aoTerminar, Math.min(12000, duracao + 2500));
  }

  function enfileirar(nome, audios, opcoes) {
    opcoes = opcoes || {};
    // Mesmo som já tocando/pendente não duplica (clique repetido, retry).
    if (nome && nomeNaFila(nome)) {
      var existente = (atual && atual.nome === nome) ? atual
        : pendentes.filter(function (i) { return i.nome === nome; })[0];
      return existente ? existente.promessa : Promise.resolve();
    }
    var resolver;
    var promessa = new Promise(function (resolve) { resolver = resolve; });
    pendentes.push({
      nome: nome,
      audios: Array.isArray(audios) ? audios.filter(Boolean) : [audios].filter(Boolean),
      loop: !!opcoes.loop,
      iniciar: opcoes.iniciar || null,
      promessa: promessa,
      resolver: resolver
    });
    processar();
    return promessa;
  }

  // Registra um loop que já está tocando (abertura precoce do <head>)
  // como item atual, sem reiniciar o som.
  function registrarLoop(nome, audios) {
    if (!nome || nomeNaFila(nome) || ocupada()) return false;
    var resolver;
    var promessa = new Promise(function (resolve) { resolver = resolve; });
    atual = {
      nome: nome,
      audios: Array.isArray(audios) ? audios.filter(Boolean) : [audios].filter(Boolean),
      loop: true,
      iniciar: null,
      promessa: promessa,
      resolver: resolver
    };
    return true;
  }

  function liberar(nome) {
    pendentes = pendentes.filter(function (item) {
      if (item.nome === nome) { if (item.resolver) item.resolver(); return false; }
      return true;
    });
    if (atual && atual.nome === nome) concluir(atual);
  }

  window.FilaSonsTransicao = {
    enfileirar: enfileirar,
    registrarLoop: registrarLoop,
    liberar: liberar,
    ocupada: ocupada,
    nomeNaFila: nomeNaFila
  };
})();
