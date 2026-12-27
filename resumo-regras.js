/* Resumo das Regras — consulta rápida (livro SIGLAS-v5 + app). */
(function () {
  'use strict';
  var CATEGORIAS = [
    { nome: 'Dados e testes', itens: [
      ['Dados do jogo', 'Usam-se d4, d6, d8, d10, d12, d20 e d100. “2d6+1” quer dizer: role dois dados de 6 lados, some e acrescente 1.', 'Ficha: dados vermelhos D20/D100 nos atributos', 20],
      ['Teste de atributo', 'Atributo atual + 1d20. Se alcançar a Dificuldade, conseguiu. Exemplo: Destreza 14 + 9 no dado = 23 contra Dificuldade 20: sucesso.', 'Ficha: botão D20 do atributo', 46],
      ['Dificuldade', 'É o número que o teste precisa alcançar. Quem define é o Mestre, conforme a situação.', 'Painel: o Mestre pede o teste', 46],
      ['Falha automática', 'Tirar 1 no d20 de um teste de atributo é sempre falha, mesmo com atributo alto.', 'Ficha: resultado da rolagem D20', 50],
      ['AÇÃO%', 'Chance de acertar um ataque: Força ou Destreza atual × 3. Exemplo: Destreza 14 × 3 = 42%. Role 1d100 e tire até esse valor.', 'Ficha: coluna AÇÃO% e dado D100', 43],
      ['Siglas e termos (Tabela 1)', 'Explicação simples de siglas como PDM, EPI, PP e PV, para quem nunca jogou.', 'Livro, logo depois do sumário', 4]
    ]},
    { nome: 'Atributos e personagem', itens: [
      ['Atributos', 'FOR, DES, CON, INT, PER, VON e CAR, rolados com 4d6 na criação. Penalidades de ferimento e equipamento reduzem o valor atual.', 'Ficha: tabela de atributos', 40],
      ['Pontos de Vida (PV)', 'É a saúde do personagem. Estados: Bem (acima de 75%), Atenção (50–75%), Cuidado (25–50%) e Perigo (25% ou menos).', 'Ficha: PV atual/máximo no topo', 38],
      ['Fases da vida', 'A idade define o dado de PV, características e os Pontos de Talento iniciais.', 'Ficha: idade e nível', 39],
      ['Papel do Mestre', 'O Mestre descreve o mundo, define Dificuldades e consequências. Os jogadores dizem o que tentam fazer.', 'Central do Mestre', 17]
    ]},
    { nome: 'Iniciativa e rodada', itens: [
      ['Iniciativa', 'Destreza atual + 1d20. Maior resultado age primeiro e a ordem fica fixa até o fim do combate. Exemplo: Destreza 14 + 12 = 26.', 'Ficha e Painel: aba Iniciativa', 32],
      ['Empate na iniciativa', 'Empatados agem juntos naquela rodada e os dois completam a ação, mesmo se um cair. Na rodada seguinte, só os empatados rolam de novo entre si.', 'Aba Iniciativa', 32],
      ['Atrasar a vez', 'Pode esperar e agir depois de outro na mesma rodada, sem perder Movimentação. Na rodada seguinte volta à posição original. Se a rodada acabar sem agir, perde a vez.', 'Aba Iniciativa', 32],
      ['Iniciativa de grupo', 'Para vários inimigos iguais: menor Destreza atual do grupo + um único 1d20, todos agem juntos. Exemplo: Destrezas 12, 11, 10, 9 e 8, rolou 14: iniciativa do grupo 22. O Mestre pode rolar separado se preferir.', 'Painel: iniciativa dos PDMs', 33],
      ['A rodada', 'No começo de cada rodada a Movimentação de todos volta ao máximo. Andar, atacar, esquivar e defender gastam do mesmo saldo.', 'Aba Iniciativa: saldo de Movimentação', 35],
      ['Entrar no meio do combate', 'Quem entra depois rola iniciativa e entra na posição do resultado. Só age naquela rodada se a posição dele ainda não passou.', 'Aba Iniciativa', 32]
    ]},
    { nome: 'Movimentação e corrida', itens: [
      ['Movimentação', 'São os pontos para agir na rodada (normalmente 6). Andar custa 1 por quadrado. Exemplo: andar 3, atirar com pistola (2) e sobra 1.', 'Ficha: saldo no topo e aba Iniciativa', 24],
      ['Custos das ações', 'Cada ação tem custo em Movimentação, de 1 a 6: pegar algo 1, esquivar 2, Teste de Defesa 2, armas conforme a tabela.', 'Ficha: custos mostrados nos botões', 28],
      ['Grid de batalha', 'Mapa tático em quadrados: 1 ponto de Movimentação anda 1 quadrado. Áreas como 9×9 são contadas nas casas do grid.', 'Mesa/grid do Mestre', 30],
      ['Correr', 'Corrida: só em combate e só começando na sua vez. Anda o dobro dos quadrados da Movimentação que sobrou: sobrou 6, corre 12; gastou 2 antes, corre 8. Correndo só ações defensivas (esquivar, defender, recarregar, pegar algo) e cada custo desconta quadrados: 12 − 1 − 2 = 9.', 'Ficha: botão Correr na aba Iniciativa', 31],
      ['Encerrar a corrida', 'Ao encerrar antes, os quadrados que sobraram voltam como metade em Movimentação, arredondando para baixo e nunca mais do que tinha antes de correr. Exemplo: sobraram 6 quadrados, voltam 3.', 'Ficha: botão Encerrar corrida', 31],
      ['Talento Corrida', 'Custo 1, sem pré-requisito: +2 quadrados além do dobro. Exemplo: Movimentação 6 corre 12, com o talento corre 14. Continua sem poder atacar correndo.', 'Ficha: Catálogo de talentos', 84],
      ['Talento Corrida Aprimorada', 'Custo 3. Pré-requisitos: Corrida, Atletismo, Defesa Aprimorada, Esquiva Aprimorada e treinamento na arma usada. Permite correr e atacar: o custo do ataque desconta quadrados e a chance tem −10%, já descontado na ficha.', 'Ficha: Catálogo de talentos e Arsenal', 84]
    ]},
    { nome: 'Ataque e dano', itens: [
      ['Atacar', 'Pague o custo em Movimentação da arma e role 1d100 até a AÇÃO%. Acertou, role o dano da arma. Exemplo: AÇÃO% 42, tirou 30: acertou.', 'Ficha: Arsenal, Rolar ataque', 57],
      ['Sem treinamento', 'Pode tentar usar quase tudo, mas sem o talento de treinamento a arma tem penalidade na AÇÃO%. Ataque desarmado sem treino: −10%; com Treinamento de Combate Desarmado: +5%.', 'Ficha: Arsenal mostra a chance final', 57],
      ['Penalidades de ação', 'Cobertura, distância e movimento reduzem a AÇÃO% do ataque. O Mestre aplica conforme a cena.', 'Ficha: ajustes antes de rolar', 70],
      ['Armas brancas', '30 armas com custo e dano próprios, de 2 a 5 de Movimentação. Exemplo: faca custa 2 e causa 1d4; katana custa 4 e causa 1d10+1.', 'Ficha: Arsenal', 53],
      ['Armas de fogo', 'Pistolas, revólveres, submetralhadoras, espingardas, carabinas, rifles, fuzis, metralhadoras e lançadores, cada família com custo, tiros por turno e dano.', 'Ficha: Arsenal', 58],
      ['Rajada Fixa', 'Só submetralhadora (5 tiros, custo 4, área 6×6), espingarda automática (3, custo 5, 4×4), fuzil automático (5, custo 5, 9×9) e metralhadora (10, custo 6, 9×9). Exige talento da família + Rajada Fixa. No máximo 3 tiros por criatura; estrutura pode receber todos.', 'Ficha: Arsenal, botão Rajada Fixa', 62],
      ['Explosivos', 'Atingem todos na área com uma rolagem. Lança-granadas: 5d4, área 4×4, custo 5. Lança-mísseis: 5d6 por míssil, área 9×9, custo 6; o de 4 mísseis dispara todos: 4 mísseis = 20d6.', 'Ficha: Arsenal', 59],
      ['Tiro de Cobertura', 'Talento: custo 2 + 1 munição, sem rolar acerto, exige arma carregada e treinamento na família. O inimigo tem −10% no próximo ataque contra o aliado protegido. Aliados diferentes acumulam até −20%.', 'Ficha: Arsenal', 62]
    ]},
    { nome: 'Esquiva, defesa e armaduras', itens: [
      ['Esquiva', 'Custa 2 de Movimentação: role 1d100 até a Destreza atual em %. Exemplo: Destreza 14, esquiva com 14 ou menos. Pode reagir fora da sua vez, gastando do saldo da rodada.', 'Ficha: botão de Esquiva', 83],
      ['Esquiva Aprimorada', 'Talento custo 2, pré-requisito Artes Marciais: a Esquiva passa a ser metade da AÇÃO% de Destreza. Exemplo: Destreza 14, AÇÃO% 42, esquiva 21%. Melhora só a Esquiva.', 'Ficha: Catálogo de talentos', 83],
      ['Teste de Defesa', 'Custa 2 de Movimentação: role 1d100 até a Destreza atual em %. Se passar, o dano atinge primeiro os PP do item de proteção, depois os PV. Não é igual à Esquiva.', 'Ficha: Rolar Defesa', 66],
      ['Defesa Aprimorada', 'Talento custo 2: o Teste de Defesa passa a ser metade da AÇÃO% de Destreza. Melhora só o Teste de Defesa, não remove penalidade de equipamento.', 'Ficha: Catálogo de talentos', 83],
      ['Pontos de Proteção (PP)', 'São como PV temporários do item de proteção: o dano confirmado pelo Teste de Defesa gasta os PP antes dos PV do personagem.', 'Ficha: Equipamento', 66],
      ['Armaduras e EPIs', '17 itens com peso, PP, proteção e penalidades. Item maior penaliza mais; confira o cartão de cada item.', 'Ficha: Equipamento', 67],
      ['Uso de Equipamentos e EPIs', 'Talento custo 2: um item maior de proteção perde 1 ponto de cada penalidade. Cada item maior adicional custa +1 Ponto de Talento.', 'Ficha: Catálogo de talentos', 83]
    ]},
    { nome: 'Armas, munição e recarga', itens: [
      ['Escala de munições', '18 munições oficiais: o calibre define o dano base. Exemplos: .22 LR 1d4, 9 mm 1d6+1, .357 Magnum 1d10+1, calibre 12 3d6+1, .50 BMG 7d6+2.', 'Ficha: Arsenal e Mochila', 60],
      ['Pente e munição reserva', 'Pente é a munição dentro da arma; reserva é a que está fora, na mochila, compartilhada por tipo de munição entre as armas.', 'Ficha: Arsenal e Mochila', 64],
      ['Recarregar', 'Custa a mesma Movimentação de um ataque normal da arma e transfere da reserva até encher o pente ou acabar a reserva. Fuzil seletivo recarrega por 2. Sem reserva ou sem Movimentação, não recarrega.', 'Ficha: Arsenal, Recarregar', 64],
      ['Tiros por turno', 'Cada arma tem limite de tiros/ataques por turno. O limite zera no começo da rodada, junto com a Movimentação.', 'Ficha: Arsenal', 58]
    ]},
    { nome: 'Surpresa', itens: [
      ['Emboscada', 'Quem prepara a emboscada age primeiro só na primeira rodada. Para perceber: Atributo contra Atributo — quem se esgueira rola Destreza atual + 1d20 e o total vira a Dificuldade; o alvo rola Percepção atual + 1d20. Empate percebe.', 'Painel e ficha: aba Iniciativa', 35],
      ['Surpreendido', 'Perde o primeiro turno e não pode esquivar durante toda a primeira rodada, mas pode fazer Teste de Defesa (o equipamento defende), descontando 2 da Movimentação da rodada seguinte por teste.', 'Aba Iniciativa', 35],
      ['Perigo ambiental', 'Contra armadilha ou perigo do cenário, o Mestre define a Dificuldade do teste de Percepção.', 'Painel do Mestre', 35]
    ]},
    { nome: 'Saúde e sobrevivência', itens: [
      ['Ferimentos', 'Em Cuidado: −1 nos atributos e −1 de Movimento. Em Perigo: −3 nos atributos e −2 de Movimento. Força/Destreza alteradas mudam a AÇÃO% junto.', 'Ficha: PV e estado no topo', 74],
      ['Movimento zero', 'O Movimento pode cair a 0: a pessoa está consciente, mas não consegue se mover. Não existe mínimo de 1.', 'Ficha: saldo de Movimentação', 74],
      ['Envenenado e Doente', 'Estados leve e grave com penalidades oficiais da tabela do livro; podem existir ao mesmo tempo que ferimentos.', 'Ficha: condições de saúde', 75],
      ['Condições personalizadas', 'O Mestre pode criar condições próprias com bônus/penalidades por atributo; os efeitos somam na ficha.', 'Painel e ficha: condições', 76],
      ['Teste de Medicina', 'Inteligência + 1d20 contra a Dificuldade do procedimento na tabela. Talentoso em medicina tem Dificuldade menor.', 'Ficha: talentos de medicina', 100]
    ]},
    { nome: 'Talentos', itens: [
      ['Como funcionam os talentos', 'Quase qualquer personagem pode tentar quase tudo. Talento comum reduz a Dificuldade do teste em 5, sem sucesso automático. Cada talento diz onde o bônus se aplica e benefícios parecidos não acumulam sozinhos.', 'Ficha: Catálogo de talentos', 79],
      ['Pontos de Talento', 'Iniciais por idade: 13–18 anos = 4, 19–49 = 6, 50+ = 8. Depois +2 por nível. Talentos custam 1, 2 ou 3 e os pontos podem ser guardados.', 'Ficha: saldo de Pontos de Talento', 79],
      ['Aprender talento (Aprendiz)', 'Aprende-se com livro, mentor ou treino na história, um por vez, respeitando os pré-requisitos.', 'Ficha: Catálogo de talentos', 81],
      ['Catálogo de talentos', '104 talentos por categoria, cada um com custo, onde se aplica, bônus e pré-requisito. Na ficha dá para buscar pela lupa.', 'Ficha: Catálogo de talentos', 85],
      ['Inspiração Técnica e Tática', 'Gastam Movimentação (Técnica 2, Tática 3) e somam com o treinamento: exemplo 45% + 5% + 5% = 55%, até o teto de 100%.', 'Ficha: Arsenal e talentos', 85],
      ['Criar talentos', 'Jogador e Mestre podem criar, modificar e substituir talentos juntos, mantendo custo e equilíbrio.', 'Ficha: talentos manuais', 102],
      ['Editar a ficha', 'Talento aprendido nunca é esquecido na história, mas a ficha continua editável: jogador e Mestre podem remover talento colocado por engano, com os pontos devolvidos.', 'Ficha: botão Remover do talento', 85]
    ]},
    { nome: 'Central do Mestre (app)', itens: [
      ['Central do Mestre', 'Sistema oficial do jogo: fichas dos jogadores e PDMs, iniciativa, loot e cofre, rádio, dados e histórico. A automação aplica as regras deste resumo.', 'Painel do Mestre e ficha do jogador', 104],
      ['Novo turno fora de combate', 'Fora de combate, o Novo turno funciona normalmente. Durante o combate ele fica indisponível ao jogador, porque a Movimentação só volta na virada da rodada.', 'Ficha: aba Iniciativa', 35]
    ]}
  ];

  function normalizar(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  function montar() {
    if (document.getElementById('resumo-regras-dialogo')) return;
    var dlg = document.createElement('dialog');
    dlg.id = 'resumo-regras-dialogo';
    dlg.setAttribute('aria-labelledby', 'resumo-regras-titulo');
    var html = '<div class="rr-topo"><h2 id="resumo-regras-titulo">Resumo das Regras</h2>' +
      '<button type="button" class="rr-fechar" aria-label="Fechar resumo das regras">×</button></div>' +
      '<p class="rr-aviso">Consulta rápida das regras do livro e do app. A regra completa está no livro — cada item mostra a página.</p>' +
      '<div class="rr-busca"><span class="rr-lupa" aria-hidden="true">🔍</span>' +
      '<input type="search" id="resumo-regras-busca" placeholder="Buscar regra pelo nome ou palavra…" aria-label="Buscar no resumo das regras">' +
      '<button type="button" class="rr-limpar" aria-label="Limpar busca" hidden>×</button></div>' +
      '<div class="rr-lista">';
    CATEGORIAS.forEach(function (cat) {
      html += '<section class="rr-categoria"><h3>' + cat.nome + '</h3>';
      cat.itens.forEach(function (it) {
        html += '<article class="rr-item" data-busca="' + normalizar(cat.nome + ' ' + it[0] + ' ' + it[1] + ' ' + it[2]) + '">' +
          '<button type="button" class="rr-cabeca" aria-expanded="false"><span class="rr-nome">' + it[0] + '</span>' +
          '<span class="rr-pagina">Livro p. ' + it[3] + '</span><span class="rr-chevron" aria-hidden="true">▾</span></button>' +
          '<div class="rr-corpo" hidden><p>' + it[1] + '</p>' +
          '<p class="rr-onde"><strong>Na ficha/app:</strong> ' + it[2] + ' · <strong>Livro:</strong> página ' + it[3] + '</p></div></article>';
      });
      html += '</section>';
    });
    html += '<p class="rr-vazio" hidden>Nenhuma regra encontrada com essa palavra. Tente outro nome, como “corrida”, “esquiva” ou “recarregar”.</p></div>';
    dlg.innerHTML = html;
    document.body.appendChild(dlg);

    var busca = dlg.querySelector('#resumo-regras-busca');
    var limpar = dlg.querySelector('.rr-limpar');
    var vazio = dlg.querySelector('.rr-vazio');
    dlg.querySelector('.rr-fechar').addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (e) {
      var cabeca = e.target.closest('.rr-cabeca');
      if (!cabeca) return;
      var corpo = cabeca.parentElement.querySelector('.rr-corpo');
      var aberto = cabeca.getAttribute('aria-expanded') === 'true';
      cabeca.setAttribute('aria-expanded', String(!aberto));
      corpo.hidden = aberto;
    });
    function filtrar() {
      var termo = normalizar(busca.value.trim());
      limpar.hidden = !termo;
      var achou = false;
      dlg.querySelectorAll('.rr-categoria').forEach(function (cat) {
        var visiveis = 0;
        cat.querySelectorAll('.rr-item').forEach(function (item) {
          var mostra = !termo || item.getAttribute('data-busca').indexOf(termo) !== -1;
          item.hidden = !mostra;
          if (mostra) visiveis++;
        });
        cat.hidden = visiveis === 0;
        if (visiveis) achou = true;
      });
      vazio.hidden = achou;
    }
    busca.addEventListener('input', filtrar);
    limpar.addEventListener('click', function () { busca.value = ''; filtrar(); busca.focus(); });
  }

  function abrir() {
    montar();
    var dlg = document.getElementById('resumo-regras-dialogo');
    if (typeof dlg.showModal === 'function') dlg.showModal();
    else dlg.setAttribute('open', '');
    var busca = dlg.querySelector('#resumo-regras-busca');
    if (busca) busca.focus();
  }

  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-abrir-resumo-regras]')) abrir();
  });

  window.ResumoRegras = { categorias: CATEGORIAS, abrir: abrir };
})();
