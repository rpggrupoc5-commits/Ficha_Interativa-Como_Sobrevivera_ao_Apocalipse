/* Resumo das Regras — consulta rápida (livro SIGLAS-v27 + app). */
(function () {
  'use strict';
  var CATEGORIAS = [
    { nome: 'Dados e testes', itens: [
      ['Dados do jogo', 'Usam-se d4, d6, d8, d10, d12, d20 e d100. “2d6+1” quer dizer: role dois dados de 6 lados, some e acrescente 1.', 'Ficha: dados vermelhos D20/D100 nos atributos', 20],
      ['Teste de atributo', 'Atributo atual + 1d20. Se alcançar a Dificuldade, conseguiu. Exemplo: Destreza 14 + 9 no dado = 23 contra Dificuldade 20: sucesso.', 'Ficha: botão D20 do atributo', 50],
      ['Dificuldade', 'É o número que o teste precisa alcançar. Quem define é o Mestre, conforme a situação.', 'Painel: o Mestre pede o teste', 50],
      ['Falha automática', 'Tirar 1 no d20 de um teste de atributo é sempre falha, mesmo com atributo alto.', 'Ficha: resultado da rolagem D20', 54],
      ['AÇÃO%', 'Chance de acertar um ataque: Força ou Destreza atual × 3. Exemplo: Destreza 14 × 3 = 42%. Role 1d100 e tire até esse valor.', 'Ficha: coluna AÇÃO% e dado D100', 47],
      ['Siglas e termos (Tabela 1)', 'Explicação simples de siglas como PDM, EPI, PP e PV, para quem nunca jogou.', 'Livro, logo depois do sumário', 4]
    ]},
    { nome: 'Atributos e personagem', itens: [
      ['Atributos', 'FOR, DES, CON, INT, PER, VON e CAR, rolados com 4d6 na criação. Penalidades de ferimento e equipamento reduzem o valor atual.', 'Ficha: tabela de atributos', 44],
      ['Pontos de Vida (PV)', 'É a saúde do personagem. Estados: Bem (acima de 75%), Atenção (50–75%), Cuidado (25–50%) e Perigo (25% ou menos).', 'Ficha: PV atual/máximo no topo', 42],
      ['Fases da vida', 'A idade define o dado de PV, características e os Pontos de Talento iniciais.', 'Ficha: idade e nível', 43],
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
      ['Talento Corrida', 'Custo 1, sem pré-requisito: +2 quadrados além do dobro. Exemplo: Movimentação 6 corre 12, com o talento corre 14. Continua sem poder atacar correndo.', 'Ficha: Catálogo de talentos', 95],
      ['Talento Corrida Aprimorada', 'Custo 3. Pré-requisitos: Corrida, Atletismo, Defesa Aprimorada, Esquiva Aprimorada e treinamento na arma usada. Permite correr e atacar: o custo do ataque desconta quadrados e a chance tem −10%, já descontado na ficha.', 'Ficha: Catálogo de talentos e Arsenal', 95]
    ]},
    { nome: 'Ataque e dano', itens: [
      ['Atacar', 'Pague o custo em Movimentação da arma e role 1d100 até a AÇÃO%. Acertou, role o dano da arma. Exemplo: AÇÃO% 42, tirou 30: acertou.', 'Ficha: Arsenal, Rolar ataque', 61],
      ['Sem treinamento', 'Pode tentar usar quase tudo, mas sem o talento de treinamento a arma tem penalidade na AÇÃO%. Ataque desarmado sem treino: −10%; com Treinamento de Combate Desarmado: +5%.', 'Ficha: Arsenal mostra a chance final', 61],
      ['Penalidades de ação', 'Cobertura, distância e movimento reduzem a AÇÃO% do ataque. O Mestre aplica conforme a cena.', 'Ficha: ajustes antes de rolar', 74],
      ['Armas brancas', '30 armas com custo e dano próprios, de 2 a 5 de Movimentação. Exemplo: faca custa 2 e causa 1d4; katana custa 4 e causa 1d10+1.', 'Ficha: Arsenal', 57],
      ['Armas de fogo', 'Pistolas, revólveres, submetralhadoras, espingardas, carabinas, rifles, fuzis, metralhadoras e lançadores, cada família com custo, tiros por turno e dano.', 'Ficha: Arsenal', 62],
      ['Rajada Fixa', 'Só submetralhadora (5 tiros, custo 4, área 6×6), espingarda automática (3, custo 5, 4×4), fuzil automático (5, custo 5, 9×9) e metralhadora (10, custo 6, 9×9). Exige talento da família + Rajada Fixa. No máximo 3 tiros por criatura; estrutura pode receber todos.', 'Ficha: Arsenal, botão Rajada Fixa', 66],
      ['Explosivos', 'Atingem todos na área com uma rolagem. Lança-granadas: 5d4, área 4×4, custo 5. Lança-mísseis: 5d6 por míssil, área 9×9, custo 6; o de 4 mísseis dispara todos: 4 mísseis = 20d6.', 'Ficha: Arsenal', 63],
      ['Tiro de Cobertura', 'Talento: custo 2 + 1 munição, sem rolar acerto, exige arma carregada e treinamento na família. O inimigo tem −10% no próximo ataque contra o aliado protegido. Aliados diferentes acumulam até −20%.', 'Ficha: Arsenal', 66]
    ]},
    { nome: 'Esquiva, defesa e armaduras', itens: [
      ['Esquiva', 'Custa 2 de Movimentação: role 1d100 até a Destreza atual em %. Exemplo: Destreza 14, esquiva com 14 ou menos. Pode reagir fora da sua vez, gastando do saldo da rodada.', 'Ficha: botão de Esquiva', 94],
      ['Esquiva Aprimorada', 'Talento custo 2, pré-requisito Artes Marciais: a Esquiva passa a ser metade da AÇÃO% de Destreza. Exemplo: Destreza 14, AÇÃO% 42, esquiva 21%. Melhora só a Esquiva.', 'Ficha: Catálogo de talentos', 96],
      ['Teste de Defesa', 'Custa 2 de Movimentação: role 1d100 até a Destreza atual em %. Se passar, o dano atinge primeiro os PP do item de proteção, depois os PV. Não é igual à Esquiva.', 'Ficha: Rolar Defesa', 70],
      ['Defesa Aprimorada', 'Talento custo 2: o Teste de Defesa passa a ser metade da AÇÃO% de Destreza. Melhora só o Teste de Defesa, não remove penalidade de equipamento.', 'Ficha: Catálogo de talentos', 96],
      ['Pontos de Proteção (PP)', 'São como PV temporários do item de proteção: o dano confirmado pelo Teste de Defesa gasta os PP antes dos PV do personagem.', 'Ficha: Equipamento', 70],
      ['Armaduras e EPIs', '17 itens com peso, PP, proteção e penalidades. Item maior penaliza mais; confira o cartão de cada item.', 'Ficha: Equipamento', 71],
      ['Uso de Equipamentos e EPIs', 'Talento custo 2: um item maior de proteção perde 1 ponto de cada penalidade. Cada item maior adicional custa +1 Ponto de Talento.', 'Ficha: Catálogo de talentos', 96]
    ]},
    { nome: 'Armas, munição e recarga', itens: [
      ['Escala de munições', '18 munições oficiais: o calibre define o dano base. Exemplos: .22 LR 1d4, 9 mm 1d6+1, .357 Magnum 1d10+1, calibre 12 3d6+1, .50 BMG 7d6+2.', 'Ficha: Arsenal e Mochila', 64],
      ['Pente e munição reserva', 'Pente é a munição dentro da arma; reserva é a que está fora, na mochila, compartilhada por tipo de munição entre as armas.', 'Ficha: Arsenal e Mochila', 68],
      ['Recarregar', 'Custa a mesma Movimentação de um ataque normal da arma e transfere da reserva até encher o pente ou acabar a reserva. Fuzil seletivo recarrega por 2. Sem reserva ou sem Movimentação, não recarrega.', 'Ficha: Arsenal, Recarregar', 68],
      ['Tiros por turno', 'Cada arma tem limite de tiros/ataques por turno. O limite zera no começo da rodada, junto com a Movimentação.', 'Ficha: Arsenal', 62]
    ]},
    { nome: 'Surpresa', itens: [
      ['Emboscada', 'Quem prepara a emboscada age primeiro só na primeira rodada. Para perceber: Atributo contra Atributo — quem se esgueira rola Destreza atual + 1d20 e o total vira a Dificuldade; o alvo rola Percepção atual + 1d20. Empate percebe.', 'Painel e ficha: aba Iniciativa', 35],
      ['Surpreendido', 'Perde o primeiro turno e não pode esquivar durante toda a primeira rodada, mas pode fazer Teste de Defesa (o equipamento defende), descontando 2 da Movimentação da rodada seguinte por teste.', 'Aba Iniciativa', 35],
      ['Perigo ambiental', 'Contra armadilha ou perigo do cenário, o Mestre define a Dificuldade do teste de Percepção.', 'Painel do Mestre', 35]
    ]},
    { nome: 'Saúde e sobrevivência', itens: [
      ['Ferimentos', 'Em Cuidado: −1 nos atributos e −1 de Movimento. Em Perigo: −3 nos atributos e −2 de Movimento. Força/Destreza alteradas mudam a AÇÃO% junto.', 'Ficha: PV e estado no topo', 78],
      ['Movimento zero', 'O Movimento pode cair a 0: a pessoa está consciente, mas não consegue se mover. Não existe mínimo de 1.', 'Ficha: saldo de Movimentação', 78],
      ["Calor","Forte +10%, extremo +20%, mortal +35% a cada 4 h. Proteção reduz à metade. Fora do clima, cai no mesmo ritmo. Afeta Destreza e Percepção e dobra a perda de Sede. Até 49% sem penalidade. A partir de 50% −1 nos dois atributos. A partir de 75% −2 nos dois e −1 Movimento. Em 100% mantém o grau grave e perde 1 PV por hora no total, mesmo com vários perigos em 100%.","Relógio → História → Perigos",85],
      ["Frio","Forte +10%, extremo +20%, mortal +35% a cada 4 h. Proteção reduz à metade. Fora do clima, cai no mesmo ritmo. Afeta Destreza e Força e dobra a perda de Cansaço. Até 49% sem penalidade. A partir de 50% −1 nos dois atributos. A partir de 75% −2 nos dois e −1 Movimento. Em 100% mantém o grau grave e perde 1 PV por hora no total, mesmo com vários perigos em 100%.","Relógio → História → Perigos",85],
      ["Envenenado","Dose leve +30%, média +60%, forte +80%. Antídoto −50%. Descanso −10% a cada 4 h. Afeta Constituição e Destreza. Até 49% sem penalidade. A partir de 50% −1 nos dois atributos. A partir de 75% −2 nos dois e −1 Movimento. Em 100% mantém o grau grave e perde 1 PV por hora no total, mesmo com vários perigos em 100%.","Relógio → História → Perigos",86],
      ["Doente","Começa em 20%, 50% ou 80%. Sem tratamento +10% a cada 8 h. Remédio −30%. Descanso com cuidado −10% a cada 4 h. Falha com água suja +20%. Afeta Força e Constituição. Até 49% sem penalidade. A partir de 50% −1 nos dois atributos. A partir de 75% −2 nos dois e −1 Movimento. Em 100% mantém o grau grave e perde 1 PV por hora no total, mesmo com vários perigos em 100%.","Relógio → História → Perigos",86],
      ['Envenenado e Doente', 'Estados leve e grave com penalidades oficiais da tabela do livro; podem existir ao mesmo tempo que ferimentos.', 'Ficha: condições de saúde', 79],
      ['Condições personalizadas', 'O Mestre pode criar condições próprias com bônus/penalidades por atributo; os efeitos somam na ficha.', 'Painel e ficha: condições', 80],
      ['Fome, Sede e Cansaço', 'Três barrinhas de 0 a 100% descem pelo tempo da história que o Mestre avança, nunca pelo tempo real. A cada 4 horas: Sede −15%, Fome −8% e Cansaço −10% para quem está acordado. Acima de 50% é Bem, sem penalidade; acima de 25% até 50% é Cuidado, −1; 25% ou menos é Perigo, −2. Fome pune Força/Constituição, Sede pune Destreza/Percepção e Cansaço pune Inteligência/Percepção/iniciativa. No zero a pessoa desmaia e perde 1 PV por hora no total; acorda só com todas as barrinhas acima de zero.', 'Ficha: barrinhas abaixo dos PV, botões COMER/BEBER/DESCANSAR', 81],
      ['Comer, beber e descansar', 'Refeição +40% de Fome; lanche +15%. Cantil cheio +50% de Sede, em 5 goles de +10%. Cochilo de 2 horas +25% de Cansaço; dormir recupera +25% a cada 2 horas e 8 horas enche. Água suja recupera metade da limpa e pede teste de Constituição; falhando, Doente +20% com Perigos ligados ou Doente leve com Perigos desligados. Itens podem afetar várias barrinhas ao mesmo tempo, com benefícios e malefícios mostrados antes de confirmar.', 'Ficha: COMER/BEBER/DESCANSAR a partir da mochila', 81],
      ['Relógio do Apocalipse (História)', 'O Mestre avança o tempo da história em +15 min, +30 min, +1 h, +4 h, +8 h, +24 h ou tempo manual, com prévia antes de confirmar. O relógio mostra Dia, período e hora, tem contagens de cena, histórico, desfazer e reinícios separados de tempo e barrinhas. A regra começa desligada e o Mestre liga em Central → Relógio do Apocalipse → História. No papel, use a trilha de 24 horas e confira a cada 4 horas.', 'Central: Relógio do Apocalipse, aba História', 84],
      ['Itens de Sobrevivência', 'Cada item mostra família, benefícios, malefícios e o efeito exato em Fome, Sede e Cansaço antes de confirmar. Dá para consumir em porções proporcionais, por exemplo chocolate em 4 pedaços ou garrafa de 1 litro em 4 partes de 250 ml. Recipiente reutilizável não some ao esvaziar: fica vazio para encher de novo, sem misturar conteúdos diferentes. Dá para transferir de um recipiente maior para menores, como garrafão de 20 litros no cofre enchendo garrafas de 1 litro na mochila. Estimulantes como café, guaraná e energético rendem menos na repetição e item nenhum substitui o sono: consumível só recupera Cansaço até 75%.', 'Ficha: mochila, COMER/BEBER e transferências', 83],
      ['Teste de Medicina', 'Inteligência + 1d20 contra a Dificuldade do procedimento na tabela. Talentoso em medicina tem Dificuldade menor.', 'Ficha: talentos de medicina', 111]
    ]},
    { nome: 'Talentos', itens: [
      ['Como funcionam os talentos', 'Quase qualquer personagem pode tentar quase tudo. Talento comum reduz a Dificuldade do teste em 5, sem sucesso automático. Cada talento diz onde o bônus se aplica e benefícios parecidos não acumulam sozinhos.', 'Ficha: Catálogo de talentos', 89],
      ['Pontos de Talento', 'Iniciais por idade: 13–18 anos = 4, 19–49 = 6, 50+ = 8. Depois +2 por nível. Talentos custam 1, 2 ou 3 e os pontos podem ser guardados.', 'Ficha: saldo de Pontos de Talento', 89],
      ['Aprender talento (Aprendiz)', 'Aprende-se com livro, mentor ou treino na história, um por vez, respeitando os pré-requisitos.', 'Ficha: Catálogo de talentos', 92],
      ['Catálogo de talentos', '104 talentos por categoria, cada um com custo, onde se aplica, bônus e pré-requisito. Na ficha dá para buscar pela lupa.', 'Ficha: Catálogo de talentos', 96],
      ['Inspiração Técnica e Tática', 'Gastam Movimentação (Técnica 2, Tática 3) e somam com o treinamento: exemplo 45% + 5% + 5% = 55%, até o teto de 100%.', 'Ficha: Arsenal e talentos', 96],
      ['Criar talentos', 'Jogador e Mestre podem criar, modificar e substituir talentos juntos, mantendo custo e equilíbrio.', 'Ficha: talentos manuais', 113],
      ['Editar a ficha', 'Talento aprendido nunca é esquecido na história, mas a ficha continua editável: jogador e Mestre podem remover talento colocado por engano, com os pontos devolvidos.', 'Ficha: botão Remover do talento', 96]
    ]},
    { nome: 'Central do Mestre (app)', itens: [
      ['Central do Mestre', 'Sistema oficial do jogo: fichas dos jogadores e PDMs, iniciativa, loot e cofre, rádio, dados e histórico. A automação aplica as regras deste resumo.', 'Painel do Mestre e ficha do jogador', 115],
      ['Novo turno fora de combate', 'Fora de combate, o Novo turno funciona normalmente. Durante o combate ele fica indisponível ao jogador, porque a Movimentação só volta na virada da rodada.', 'Ficha: aba Iniciativa', 35]
    ]},
    { nome: 'Como usar o Painel do Mestre', itens: [
      ['Entrar no Painel e sair', '1) Na tela do cadeado, digite e-mail e senha e clique em ENTRAR. 2) No Painel de Personagens, escolha um sobrevivente para abrir a ficha, ou entre na Central do Mestre. 3) PAINEL volta para a lista de personagens sem sair da conta. 4) SAIR encerra a sessão e volta para o login. Cuidado: SAIR não é o mesmo que PAINEL; se só quer trocar de personagem, use PAINEL.', 'Login, Painel de Personagens e barra superior', 'Sistema'],
      ['Personagens, contas e PDMs', '1) Em Fichas e PDMs, veja jogadores e personagens do Mestre. 2) CRIAR PDM cria um personagem controlado pelo Mestre. 3) Em Contas de Jogadores, confira quem tem acesso e as solicitações pendentes, aprovando ou recusando. 4) ATUALIZAR CONTAS recarrega a lista. Cuidado: aprove só solicitação de quem você conhece; acesso errado abre ficha alheia.', 'Central: Fichas e PDMs, Contas de Jogadores', 'Sistema'],
      ['Editar a ficha de um jogador', '1) Abra o personagem pelo Painel ou pela Central. 2) Altere PV, atributos, talentos, Arsenal ou mochila. 3) Clique em SALVAR FICHA e confira a confirmação. Cuidado: a ficha é editável mesmo com talento aprendido; remover talento colocado por engano devolve os pontos.', 'Ficha aberta pelo Painel, botão SALVAR FICHA', 'Sistema'],
      ['Iniciar e encerrar combate', '1) Na aba Iniciativa/Combate da mesa, escolha os participantes. 2) Clique em Iniciar combate. 3) Role as iniciativas ou peça para cada jogador rolar a sua. 4) Avance a vez com Avançar a vez e vire a rodada com Encerrar rodada. 5) No fim, Encerrar combate limpa as coberturas ativas. Cuidado: durante o combate o jogador não usa Novo turno; a Movimentação volta na virada da rodada.', 'Central: Combate da mesa · Iniciativa', 'Sistema'],
      ['Iniciativa dos PDMs e grupo', '1) Para inimigos iguais, use Rolar uma vez para o grupo de PDMs iguais: menor Destreza atual do grupo + um único 1d20. 2) Para inimigos diferentes, role separado com Rolar PDMs. 3) Empate: use Desempatar a vez só entre os empatados. Cuidado: grupo age junto; se quer cada um no seu tempo, role separado.', 'Central: Iniciativa, Rolar PDMs', 'Sistema'],
      ['Pedir teste aos jogadores', '1) Escolha o jogador e o atributo. 2) Defina a Dificuldade e envie o pedido. 3) No aparelho do jogador toca o som de teste e pisca o símbolo da aba até ele rolar. 4) O resultado chega no Painel e no histórico. Cuidado: se o jogador não responder, confira se ele está na ficha certa e com som liberado no aparelho.', 'Central: Mensagens e pedidos, pedir teste', 'Sistema'],
      ['Teste de Percepção e emboscada', '1) Em Percepção e emboscada, marque quem está escondido e quem tenta perceber. 2) Clique em Preparar teste de Percepção. 3) Quem se esgueira rola Destreza + 1d20 e o total vira a Dificuldade; o alvo rola Percepção + 1d20. Empate percebe. 4) Para perigo do ambiente, informe a Dificuldade direto. Cuidado: surpreendido não esquiva na primeira rodada, mas pode fazer Teste de Defesa.', 'Central: Percepção e Furtividade', 'Sistema'],
      ['Alertar jogadores', '1) Clique em ALERTAR JOGADORES no topo da Central. 2) Escolha quem deve receber o alerta. 3) Confirme e confira o recibo do último alerta. Cuidado: navegador não força som nem vibração antes do primeiro toque do jogador na tela; se não tocar, peça para ele tocar na ficha uma vez.', 'Central: ALERTAR JOGADORES', 'Sistema'],
      ['Rádio de campanha do Mestre', '1) Na Central de rádio, ligue Brilho, Luz e Som conforme quiser. 2) Ajuste LUZ e VOLUME nos controles do aparelho. 3) Mensagens do rádio mostra o que chegou no canal de escuta. 4) Chiado liga/desliga o ruído de fundo. Cuidado: este é o rádio do Mestre; o walkie-talkie dos jogadores é outra parte do sistema.', 'Central: Rádio de campanha RC-04', 'Sistema'],
      ['Walk Talk: falar com os jogadores', '1) Abra o Walk Talk e escolha o canal geral ou uma conversa privada. 2) Grave/envie a mensagem de voz ou texto para o destinatário escolhido. 3) Atender responde quando um jogador chama; o botão pisca com mensagem nova. 4) Ajuste o Volume do rádio comunicador e Som ligado. Cuidado: confira o destinatário antes de enviar; conversa privada não vai para o grupo.', 'Central e ficha: Walk Talk', 'Sistema'],
      ['Rádio Apocalipse: música para a mesa', '1) Escolha a estação na lista ou no Catálogo Radio Browser. 2) Escolha disco de vinil girando ou fita cassete como capa. 3) Iniciar rádio transmite para todos; a vinheta toca no início e a cada 30 minutos. 4) Encerrar rádio para a transmissão. Cuidado: todos ouvem a mesma estação escolhida pelo Mestre; o rádio pessoal do jogador é separado.', 'Central: Rádio Apocalipse, Emissoras', 'Sistema'],
      ['Playlists da mesa', '1) Em Playlists da mesa, crie uma Nova playlist ou escolha uma salva. 2) Adicione áudios/vídeos e organize a fila de reprodução. 3) Reproduzir para jogadores envia para a mesa; Pausar para jogadores segura sem encerrar. 4) Salvar playlist guarda para reusar. Cuidado: confira o volume antes de reproduzir para não assustar a mesa.', 'Central: Playlists da mesa', 'Sistema'],
      ['SoundPads de ambiente', '1) Em Compartilhar mídia, abra os SoundPads de ambiente. 2) Toque em ▶ Prévia para ouvir só no seu aparelho. 3) Use + para montar a cena com vários sons. 4) Transmita a cena para os jogadores e pare com ■ Parar tudo. 5) Salve cenas e favoritos para reusar. Cuidado: prévia não é transmissão; confira se a cena foi mesmo enviada.', 'Central: Compartilhar mídia, SoundPads', 'Sistema'],
      ['Compartilhar mídia e links', '1) Em Compartilhar mídia, cole o link público do arquivo ou vídeo do YouTube. 2) Escolha quem recebe: todos, selecionados ou só você. 3) Envie e confira na lista de áudios, vídeos e links. 4) Links de Drives guarda atalhos usados na campanha. Cuidado: link privado não abre para o jogador; use link público/compartilhado.', 'Central: Compartilhar mídia, Links de Drives', 'Sistema'],
      ['Gerador de Itens (loot)', '1) Abra GERADOR DE ITENS (LOOT) e clique numa categoria. 2) Sorteie um item e confira a descrição. 3) Escolha a imagem do item. 4) Envie ao Cofre ou direto para o personagem que vai receber. 5) Gerar arma, munição e armadura personalizadas ficam nos geradores próprios, com peso e totais calculados. Cuidado: itens oficiais são protegidos; os personalizados são seus e podem ser excluídos.', 'Central: Gerador de Itens, Cofre', 'Sistema'],
      ['Cofre e transferências', '1) No COFRE DE ARMAZENAMENTO ficam itens guardados da mesa. 2) Escolha o item e o personagem que vai receber. 3) Confirme a transferência e confira o histórico de acessos e transferências. Cuidado: confira o destinatário antes de confirmar; item enviado sai do cofre.', 'Central: Cofre de Armazenamento', 'Sistema'],
      ['Relógio, cronômetro e alarme', '1) O relógio pequeno no topo abre o relógio grande. 2) Alterne entre analógico e digital. 3) Use cronômetro para contar tempo de cena e alarme com as sirenes para avisar a mesa. Cuidado: com a tela apagada o navegador pode atrasar o alarme; para garantia total, só aplicativo nativo.', 'Topo da Central e da ficha: Relógio', 'Sistema'],
      ['Aparência, LEVE e COMPLETO', '1) Em Aparência da Central, escolha fonte, cor das letras, cor dos botões e tamanho do texto; cada opção tem ícone. 2) Modo de desempenho: COMPLETO tem animações, onda e sons de clique; LEVE para o onda e silencia cliques para celular fraco, sem apagar funções. 3) As escolhas salvam neste aparelho. Cuidado: LEVE não é versão feia, é a mesma tela mais leve; se algo sumir, confira o modo.', 'Central e ficha: Aparência', 'Sistema'],
      ['Dados e histórico da mesa', '1) Em Rolagem de Dados, escolha o dado e a quantidade e clique em ROLAR. 2) Escolha quem vê a rolagem: pública, restrita ou só selecionados. 3) Em Dados e histórico da mesa, confira rolagens anteriores e limpe quando precisar. Cuidado: rolagem restrita não aparece para os outros jogadores.', 'Central: Rolagem de Dados, histórico', 'Sistema'],
      ['Botão REGRAS do Painel', '1) Clique em REGRAS abaixo de ALERTAR JOGADORES/SAIR. 2) Use a lupa para buscar por nome, como corrida, rádio ou salvar. 3) Clique no item para abrir a explicação e a página do livro ou o passo a passo do sistema. Cuidado: é consulta rápida; a regra completa continua no livro.', 'Central: botão REGRAS', 'Sistema']
    ]},
    { nome: 'Como usar a Ficha do Jogador', itens: [
      ['Entrar na ficha e salvar', '1) Entre com e-mail e senha na tela do cadeado. 2) Escolha seu sobrevivente no Painel de Personagens. 3) Depois de alterar qualquer coisa, clique em SALVAR FICHA e confira a confirmação. 4) PAINEL volta à lista sem sair; SAIR encerra a sessão. Cuidado: fechar sem salvar pode perder a alteração.', 'Barra superior da ficha', 'Sistema'],
      ['Atributos e dados vermelhos', '1) A tabela mostra VALOR e AÇÃO% de cada atributo. 2) Clique no dado vermelho D20 para teste de atributo. 3) Clique no D100 para ataque com aquele atributo. 4) O nome embaixo do dado diz qual é. Cuidado: penalidade de ferimento/equipamento já entra no valor atual e na AÇÃO%.', 'Ficha: ATRIBUTOS, coluna JOGUE', 'Sistema'],
      ['PV, estado e condições', '1) PV atual/máximo fica no topo, com o estado Bem, Atenção, Cuidado ou Perigo. 2) Em Condição de Saúde, marque Envenenado/Doente leve ou grave. 3) As penalidades entram sozinhas nos atributos e no Movimento. Cuidado: em Perigo o Movimento pode cair a 0; isso é regra, não erro da ficha.', 'Ficha: topo e Condição de Saúde', 'Sistema'],
      ['Talentos: comprar e remover', '1) Abra o Catálogo de talentos e busque pela lupa. 2) Confira custo, pré-requisito e explicação de cada talento. 3) Adquirir talento desconta os Pontos de Talento. 4) Para corrigir engano, use Remover: os pontos voltam. Cuidado: não dá para remover talento que é pré-requisito de outro que você já tem.', 'Ficha: TALENTOS, Catálogo de talentos', 'Sistema'],
      ['Arsenal: atacar', '1) Na aba ARSENAL, escolha a arma. 2) Confira MUNIÇÃO, calibre, dano e mochila no cartão. 3) Clique em Rolar ataque no dado vermelho. 4) Acertando, a ficha pede/rola o dano. Cuidado: sem treinamento na família da arma, a penalidade já entra na chance mostrada.', 'Ficha: ARSENAL, Rolar ataque', 'Sistema'],
      ['Arsenal: recarregar e munição', '1) O pente mostra a munição dentro da arma; a reserva fica na mochila, por tipo. 2) Clique em RECARREGAR: custa a mesma Movimentação de um tiro da arma e enche o pente com a reserva. 3) Os botões − e + ajustam a munição quando o Mestre mandar. Cuidado: sem reserva ou sem Movimentação, não recarrega.', 'Ficha: ARSENAL, MUNIÇÃO −/+', 'Sistema'],
      ['Adicionar arma e equipamento', '1) Clique em + ARMA ou ADICIONAR ARMA. 2) Escolha arma branca ou de fogo, família, dano e munição. 3) Salve com SALVAR ARMA e confira o cartão. 4) EDITAR corrige; × exclui. Cuidado: arma fora da tabela oficial só entra com confirmação do Mestre.', 'Ficha: ARSENAL, ADICIONAR ARMA', 'Sistema'],
      ['Equipamento, armaduras e EPIs', '1) Em Equipamento, equipe a proteção na parte do corpo certa. 2) Confira PP, peso e penalidades no cartão. 3) Rolar Defesa · D100 faz o Teste de Defesa: passando, o dano gasta os PP antes dos PV. Cuidado: Teste de Defesa não é Esquiva; são talentos separados.', 'Ficha: Equipamento, Rolar Defesa', 'Sistema'],
      ['Esquiva', '1) Quando atacarem você, clique no dado D100 da Esquiva. 2) Custa 2 de Movimentação da rodada, mesmo fora da sua vez. 3) Tire até a sua chance de esquiva para não ser atingido. Cuidado: surpreendido não esquiva na primeira rodada.', 'Ficha: ESQUIVA', 'Sistema'],
      ['Iniciativa na ficha', '1) Na aba INICIATIVA, clique em Rolar minha iniciativa quando o Mestre iniciar o combate. 2) A ordem aparece na lista; sua vez é destacada. 3) Atrasar a vez espera outro agir sem perder Movimentação. 4) Novo turno só funciona fora de combate. Cuidado: pedido enviado depois que sua vez passou é recusado sem gastar nada.', 'Ficha: INICIATIVA', 'Sistema'],
      ['Correr na ficha', '1) Na sua vez, na aba INICIATIVA, clique em Correr: o botão já mostra os quadrados. 2) Ande e faça ações defensivas; cada custo desconta quadrados sozinho. 3) Encerrar corrida devolve metade dos quadrados restantes como Movimentação. Cuidado: atacar correndo só com Corrida Aprimorada e treinamento na arma, com −10% já descontado.', 'Ficha: INICIATIVA, botão Correr', 'Sistema'],
      ['Mochila e peso', '1) Na MOCHILA ficam itens, munição reserva e suprimentos. 2) Adicione item com nome, quantidade e peso; o total calcula sozinho. 3) Confira o peso total e os espaços para não passar do limite. Cuidado: peso demais penaliza Movimento e atributos.', 'Ficha: MOCHILA', 'Sistema'],
      ['Diário do personagem', '1) Abra o DIÁRIO e escreva o que aconteceu na sessão. 2) Salve para guardar junto da ficha. 3) Reabra quando quiser reler anotações, pistas e combinados. Cuidado: diário é anotação sua; regra e dano quem decide é o Mestre.', 'Ficha: DIÁRIO', 'Sistema'],
      ['Walk Talk do jogador', '1) Abra o Walk Talk e escolha canal geral ou conversa privada. 2) Envie voz ou texto; Atender responde chamada do Mestre. 3) A onda azul mostra a conversa ativa e o botão pisca com mensagem nova. 4) Ajuste volume e chiado nos ajustes do Walk Talk. Cuidado: confira se está no canal certo antes de falar.', 'Ficha: Walk Talk', 'Sistema'],
      ['Rádio do jogador', '1) Na aba Rádio, ouça a Rádio Apocalipse escolhida pelo Mestre, com disco ou fita girando. 2) Seu rádio pessoal fica ao lado do Walk Talk e só você ouve. 3) Voltar para a ficha para o rádio pessoal. Cuidado: a estação da mesa quem escolhe é o Mestre; a sua é só para você.', 'Ficha: Rádio', 'Sistema'],
      ['Testes pedidos pelo Mestre', '1) Quando o Mestre pede um teste, toca o som e pisca o símbolo da aba. 2) Abra a aba que está piscando. 3) Role o dado pedido; o resultado vai para o Mestre sozinho. Cuidado: se não tocar som, toque uma vez na tela para liberar o áudio do navegador.', 'Ficha: aba piscando, Mensagens e pedidos', 'Sistema'],
      ['Imagens do personagem e itens', '1) Toque na foto/espaço de imagem do personagem para trocar. 2) Gerar imagem por IA cria uma imagem por espaço, com limite de tempo entre gerações. 3) Itens podem ter arte própria no cartão. Cuidado: confira a imagem em zoom antes de salvar; mão e rosto errados aparecem aí.', 'Ficha: foto do personagem, Arte do item', 'Sistema'],
      ['Aparência e modo LEVE', '1) Em Aparência, escolha cores, fonte e tamanho do texto. 2) COMPLETO: animações, onda e cliques ligados. 3) LEVE: para celular fraco, onda parada e cliques silenciosos, funções iguais. 4) A escolha salva neste aparelho. Cuidado: se o app parecer travado, teste o LEVE antes de achar que quebrou.', 'Ficha: Aparência, Modo de desempenho', 'Sistema'],
      ['Relógio da ficha', '1) O relógio pequeno no topo abre o grande. 2) Alterne analógico/digital, use cronômetro e alarme com sirenes. Cuidado: alarme com tela apagada pode atrasar no navegador.', 'Ficha: Relógio no topo', 'Sistema'],
      ['Botão REGRAS da ficha', '1) Clique em REGRAS na barra superior, perto de PAINEL/SALVAR FICHA/SAIR. 2) Busque na lupa por corrida, esquiva, rádio ou salvar. 3) Abra o item para ver explicação, página do livro ou passo a passo do sistema. Cuidado: resumo é consulta rápida; vale a regra completa do livro e a palavra do Mestre.', 'Ficha: botão REGRAS', 'Sistema']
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
      '<p class="rr-aviso">Consulta rápida (livro SIGLAS-v27): regras do livro com a página, e guia passo a passo de como usar o Painel do Mestre e a Ficha do Jogador.</p>' +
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
    // O diálogo fica montado. Guarde as referências uma vez para as próximas buscas.
    var grupos = Array.from(dlg.querySelectorAll('.rr-categoria'), function (cat) {
      return { cat: cat, itens: Array.from(cat.querySelectorAll('.rr-item')) };
    });
    function filtrar() {
      var termo = normalizar(busca.value.trim());
      limpar.hidden = !termo;
      var achou = false;
      grupos.forEach(function (grupo) {
        var cat = grupo.cat;
        var visiveis = 0;
        grupo.itens.forEach(function (item) {
          var mostra = !termo || item.getAttribute('data-busca').indexOf(termo) !== -1;
          if (item.hidden === mostra) item.hidden = !mostra;
          if (mostra) visiveis++;
        });
        if (cat.hidden !== (visiveis === 0)) cat.hidden = visiveis === 0;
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
