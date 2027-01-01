import { estadoPontosVida } from './regras-saude.js?v=iniciativa-rodadas';

// Esquiva e Defesa já possuem ajuda própria na ficha.
const regras = {
    calor: ["Calor","Forte +10%, extremo +20%, mortal +35% a cada 4 h. Proteção reduz à metade. Fora do clima, cai no mesmo ritmo. Afeta Destreza e Percepção e dobra a perda de Sede. Até 49% sem penalidade. A partir de 50% −1 nos dois atributos. A partir de 75% −2 nos dois e −1 Movimento. Em 100% mantém o grau grave e perde 1 PV por hora no total, mesmo com vários perigos em 100%."],
    frio: ["Frio","Forte +10%, extremo +20%, mortal +35% a cada 4 h. Proteção reduz à metade. Fora do clima, cai no mesmo ritmo. Afeta Destreza e Força e dobra a perda de Cansaço. Até 49% sem penalidade. A partir de 50% −1 nos dois atributos. A partir de 75% −2 nos dois e −1 Movimento. Em 100% mantém o grau grave e perde 1 PV por hora no total, mesmo com vários perigos em 100%."],
    veneno: ["Envenenado","Dose leve +30%, média +60%, forte +80%. Antídoto −50%. Descanso −10% a cada 4 h. Afeta Constituição e Destreza. Até 49% sem penalidade. A partir de 50% −1 nos dois atributos. A partir de 75% −2 nos dois e −1 Movimento. Em 100% mantém o grau grave e perde 1 PV por hora no total, mesmo com vários perigos em 100%."],
    doenca: ["Doente","Começa em 20%, 50% ou 80%. Sem tratamento +10% a cada 8 h. Remédio −30%. Descanso com cuidado −10% a cada 4 h. Falha com água suja +20%. Afeta Força e Constituição. Até 49% sem penalidade. A partir de 50% −1 nos dois atributos. A partir de 75% −2 nos dois e −1 Movimento. Em 100% mantém o grau grave e perde 1 PV por hora no total, mesmo com vários perigos em 100%."],
    reposicoes: ['Reposições de movimento', 'Abra para ver quando a Movimentação foi reposta. Limpar o histórico apaga os registros para toda a mesa e mantém os pontos de Movimentação.'],
    abertura: ['Abertura das fichas', 'Marque para exigir sua aprovação na tela inicial. Autorize as entradas em Pedidos. Desmarque para liberar a abertura.'],
    edicao: ['Edição das fichas', 'Bloquear todas deixa as fichas dos jogadores só para consulta. Desbloquear todas permite editar novamente.'],
    acessos: ['Solicitações de acesso', 'Confira a ficha e quem pediu acesso. Aprove a abertura ou escolha se o convidado pode ver ou editar. Recuse pedidos desconhecidos.'],
    transferencias: ['Transferências de itens', 'Confira o item e selecione quem vai receber. Aprovar move o item para o Cofre do destino. Recusar mantém o item na origem.'],
    movimento: ['Movimentação', 'O primeiro número mostra quantos pontos ainda restam. Andar um quadrado gasta um ponto. Atacar, recarregar e se defender também podem gastar pontos.'],
    posicao: ['Posição na iniciativa', 'O número indica a ordem em que você age. Aguarde o Mestre iniciar a rodada e a indicação “Sua vez” antes de agir.'],
    percepcao: ['Percepção', 'Some o D20 à Percepção. Se o total alcançar ou superar a dificuldade do ambiente ou o resultado da Furtividade, você percebe o perigo.'],
    rajada: ['Rajada Fixa', 'Dispara vários tiros de uma vez. Exige uma arma compatível, o talento Rajada Fixa e treinamento na família da arma.'],
    cobertura: ['Tiro de Cobertura', 'Escolha um inimigo para reduzir a chance de ele acertar um aliado no próximo ataque. Exige o talento e treinamento na família da arma.'],
    recarregar: ['Recarregar', 'Completa a carga com munição do mesmo tipo guardada na mochila. O botão mostra o custo em Movimentação.'],
    fome: ['Fome', 'A barrinha desce pelo tempo da história que o Mestre avança, nunca pelo tempo real: −8% a cada 4 horas. Acima de 50% é BEM, sem penalidade. De 26% a 50% é CUIDADO, −1 em Força e Constituição. Com 25% ou menos é PERIGO, −2. Comer sobe na hora: refeição +40%, lanche +15%, e cada item mostra o efeito exato antes de confirmar. No zero, o personagem desmaia e perde 1 PV por hora até todas as barrinhas saírem do zero.'],
    sede: ['Sede', 'A barrinha desce pelo tempo da história que o Mestre avança, nunca pelo tempo real: −15% a cada 4 horas. Acima de 50% é BEM, sem penalidade. De 26% a 50% é CUIDADO, −1 em Destreza e Percepção. Com 25% ou menos é PERIGO, −2. Beber sobe na hora: cantil cheio +50%, em 5 goles de +10%, e cada bebida mostra o efeito exato antes de confirmar. Água suja recupera metade e pede teste de Constituição. No zero, o personagem desmaia e perde 1 PV por hora até todas as barrinhas saírem do zero.'],
    cansaco: ['Cansaço', 'Quem está acordado perde −10% a cada 4 horas de história. Acima de 50% é BEM, sem penalidade. De 26% a 50% é CUIDADO, −1 em Inteligência, Percepção e iniciativa. Com 25% ou menos é PERIGO, −2. Descansar não sobe na hora: o jogador escolhe cochilo ou sono e a barrinha sobe quando o Mestre avança o tempo da história, +25% a cada 2 horas dormidas. Dormir 8 horas enche a barrinha, mas Fome e Sede continuam descendo. Café, guaraná e energético ajudam até 75%, mas nenhum item substitui o sono. No zero, o personagem desmaia e perde 1 PV por hora até todas as barrinhas saírem do zero.'],
    itemMaior: ['Item maior', 'Marque quando a armadura ou o EPI for um item de proteção maior, como um colete pesado. Pela regra do livro, o talento Uso de Equipamentos e EPIs (custo 2) remove 1 ponto de cada penalidade desse item (Destreza, Movimento e Percepção), e mais 1 ponto de cada penalidade para cada item maior adicional equipado. Exemplo: colete com −2 de Destreza e −1 de Movimento passa a −1 e 0 para quem tem o talento. Sem o talento, vale a penalidade cheia.']
};

// O botão de ajuda é independente da ação para poder ser usado mesmo quando ela está bloqueada.
export function prepararAjudas(raiz) {
    for (const alvo of raiz.querySelectorAll('[data-ajuda-regra]')) {
        if (alvo.querySelector('.ajuda-regra')) continue;
        const chave = alvo.dataset.ajudaRegra;
        const botao = document.createElement('button');
        botao.type = 'button';
        botao.className = 'ajuda-regra';
        botao.setAttribute('aria-label', 'Ajuda sobre ' + regras[chave][0]);
        botao.setAttribute('aria-expanded', 'false');
        botao.setAttribute('aria-controls', 'ajuda-curta');
        alvo.append(botao);
    }
}

export function instalarAjuda() {
    prepararAjudas(document);
    const balao = document.createElement('aside');
    balao.id = 'ajuda-curta';
    balao.hidden = true;
    balao.setAttribute('role', 'status');
    document.body.append(balao);
    let aberto;
    function fechar() {
        aberto?.setAttribute('aria-expanded', 'false');
        balao.hidden = true;
        aberto = null;
    }
    document.addEventListener('click', evento => {
        if (balao.contains(evento.target)) return;
        const botao = evento.target.closest('.ajuda-regra');
        const repetido = aberto === botao;
        fechar();
        if (!botao || repetido) return;
        aberto = botao;
        const [titulo, texto] = regras[botao.parentElement.dataset.ajudaRegra];
        const nome = document.createElement('strong');
        nome.textContent = titulo;
        balao.replaceChildren(nome, texto);
        botao.setAttribute('aria-expanded', 'true');
        balao.hidden = false;
        posicionar();
    });
    function posicionar() {
        if (!aberto) return;
        const r = aberto.getBoundingClientRect();
        if (!r.width || r.bottom < 0 || r.top > innerHeight) return fechar();
        balao.style.left = Math.max(6, Math.min(innerWidth - balao.offsetWidth - 6, r.right - balao.offsetWidth)) + 'px';
        balao.style.top = (r.bottom + balao.offsetHeight + 8 < innerHeight
            ? r.bottom + 5 : Math.max(4, r.top - balao.offsetHeight - 5)) + 'px';
    }
    document.addEventListener('keydown', evento => {
        if (aberto && evento.key === 'Escape') {
            evento.stopPropagation();
            fechar();
        }
    }, true);
    document.addEventListener('scroll', posicionar, true);
    window.addEventListener('resize', fechar);
}

// Uma explicação por grupo de controles, sem alterar a condição ao consultar.
let proximaAjudaSaude = 0;
export function instalarAjudaSaude(campo, seletor, nome, veneno) {
    const rotulo = campo.closest('label');
    const grupo = rotulo.parentElement;
    const par = document.createElement('div');
    par.className = 'condicao-com-ajuda';
    rotulo.before(par);
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.className = 'triangulo-saude';
    botao.setAttribute('aria-label', 'Penalidades de ' + nome);
    botao.setAttribute('aria-expanded', 'false');
    par.append(rotulo, botao);

    const painel = document.createElement('aside');
    painel.className = 'ajuda-saude';
    painel.id = 'ajuda-saude-' + ++proximaAjudaSaude;
    painel.hidden = true;
    botao.setAttribute('aria-controls', painel.id);
    grupo.append(painel);
    const titulo = document.createElement('strong');
    titulo.textContent = nome;
    const leve = document.createElement('p');
    const grave = document.createElement('p');
    const nota = document.createElement('p');
    nota.textContent = 'As penalidades se somam às de ferimentos, da outra condição, de condições personalizadas e de equipamento. O Movimento pode chegar a 0.';
    painel.append(titulo, leve, grave, nota);

    function atualizar() {
        if (painel.hidden) return;
        const nivel = campo.checked ? seletor.value : '';
        const escolha = nivel === 'inteligencia' ? 'Inteligência' : nivel === 'vontade' ? 'Vontade' : '';
        for (const [linha, grau, ativo, efeito] of [
            [leve, 'Leve', nivel === 'leve', veneno ? 'Destreza −1, Percepção −1.' : 'Força −1, Constituição −1.'],
            [grave, 'Grave', Boolean(nivel && nivel !== 'leve'), veneno
                ? 'Destreza −2, Constituição −2, Movimento −1.'
                : 'Força −2, Constituição −2, Movimento −1 e −1 em Inteligência ou Vontade, conforme a escolha registrada.']
        ]) {
            linha.classList.toggle('nivel-ativo', ativo);
            const cabecalho = document.createElement('b');
            cabecalho.textContent = grau + (ativo ? ' · Ativo' : '');
            linha.replaceChildren(cabecalho, efeito);
        }
        if (escolha) {
            const registro = document.createElement('b');
            registro.textContent = 'Escolha atual · ' + escolha + ' −1';
            grave.append(registro);
        }
    }
    function mostrar(aberto) {
        painel.hidden = !aberto;
        botao.setAttribute('aria-expanded', String(aberto));
        atualizar();
    }
    botao.addEventListener('click', () => {
        const outro = grupo.querySelector('.triangulo-saude[aria-expanded="true"]');
        if (outro && outro !== botao) {
            outro.setAttribute('aria-expanded', 'false');
            grupo.querySelector('.ajuda-saude:not([hidden])').hidden = true;
        }
        mostrar(painel.hidden);
        if (!painel.hidden) painel.scrollIntoView({ block: 'nearest' });
    });
    botao.addEventListener('keydown', evento => {
        if (evento.key === 'Escape') mostrar(false);
    });
    return atualizar;
}

// O traçado de saúde pode mostrar uma condição. A faixa de ferimentos depende só dos PV.
export function instalarAjudaFerimentos(titulo, indicador, atual, maximo) {
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.className = 'triangulo-saude';
    botao.setAttribute('aria-label', 'Níveis e penalidades de ferimentos');
    botao.setAttribute('aria-expanded', 'false');
    titulo.classList.add('titulo-com-ajuda-pv');
    titulo.append(botao);

    const painel = document.createElement('aside');
    painel.id = 'ajuda-saude-' + ++proximaAjudaSaude;
    painel.className = 'ajuda-saude ajuda-ferimentos';
    painel.hidden = true;
    botao.setAttribute('aria-controls', painel.id);
    indicador.before(painel);
    const resumo = document.createElement('strong');
    painel.append(resumo);
    const linhas = [
        ['Bem', 'Acima de 75%', 100],
        ['Atenção', 'Acima de 50% até 75%', 75],
        ['Cuidado', 'Acima de 25% até 50%', 50],
        ['Perigo', 'De 0% até 25%', 25]
    ].map(([nome, faixa, exemplo]) => {
        const { classe, ferimentos } = estadoPontosVida(exemplo, 100);
        const linha = document.createElement('p');
        const cabecalho = document.createElement('b');
        cabecalho.textContent = nome + ' · ' + faixa;
        linha.append(cabecalho, ferimentos
            ? 'Movimento −' + Math.abs(ferimentos.movimento) + ' e −' + Math.abs(ferimentos.atributos) + ' nos demais atributos básicos.'
            : 'Sem penalidade por ferimentos.');
        painel.append(linha);
        return { classe, linha, nome };
    });
    const nota = document.createElement('p');
    nota.textContent = 'Vale a proporção exata dos PV, sem arredondar. As penalidades se somam às das condições e do equipamento. O Movimento pode chegar a 0.';
    painel.append(nota);

    function atualizar() {
        if (painel.hidden) return;
        const estado = estadoPontosVida(atual.value, maximo.value);
        resumo.textContent = estado.detalhe;
        for (const { classe, linha, nome } of linhas) {
            const ativo = classe === estado.classe;
            linha.classList.toggle('nivel-ativo', ativo);
            if (ativo) resumo.textContent = 'Nível atual · ' + nome;
        }
    }
    function mostrar(aberto) {
        painel.hidden = !aberto;
        botao.setAttribute('aria-expanded', String(aberto));
        atualizar();
        if (aberto) painel.scrollIntoView({ block: 'nearest' });
    }
    botao.addEventListener('click', () => mostrar(painel.hidden));
    botao.addEventListener('keydown', evento => {
        if (evento.key === 'Escape') mostrar(false);
    });
    atual.addEventListener('input', atualizar);
    maximo.addEventListener('input', atualizar);
    return atualizar;
}

export function instalarAjudaCondicao(titulo, lista) {
    const secao = titulo.closest('details');
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.className = 'triangulo-saude';
    botao.setAttribute('aria-label', 'Como criar uma condição e aplicar penalidades');
    titulo.classList.add('titulo-ajuda-condicao');
    titulo.append(botao);

    const ajuda = document.createElement('aside');
    ajuda.className = 'ajuda-saude ajuda-condicao';
    ajuda.id = 'ajuda-saude-' + ++proximaAjudaSaude;
    botao.setAttribute('aria-controls', ajuda.id);
    const passos = secao ? [
        'Toque em + Adicionar condição. Troque o nome e saia do campo para salvar.',
        'Toque em + Efeito, escolha o atributo e digite um valor negativo.',
        'Toque em ✓ para salvar o efeito. Repita para cada atributo.'
    ] : [
        'Toque em + Adicionar e dê um nome à condição.',
        'Escolha o atributo e digite um valor negativo. A ficha já mostra o efeito.',
        'Para afetar outro atributo, toque em + Efeito em atributo. Toque em Salvar ficha para gravar.'
    ];
    const cabecalho = document.createElement('strong');
    cabecalho.textContent = 'Condição personalizada';
    ajuda.append(cabecalho);
    passos.forEach((passo, indice) => {
        const linha = document.createElement('p');
        linha.textContent = (indice + 1) + '. ' + passo;
        ajuda.append(linha);
    });
    const exemplo = document.createElement('p');
    exemplo.className = 'exemplo-condicao';
    exemplo.textContent = 'Exemplo · Torção no pé. Escolha Movimento e digite −2. Se tinha 8, fica com 6.';
    const nota = document.createElement('p');
    nota.textContent = 'Os efeitos se somam. Um valor positivo dá bônus. Configure Envenenado e Doente em Pontos de Vida para evitar aplicar a mesma penalidade duas vezes.';
    ajuda.append(exemplo, nota);
    lista.before(ajuda);

    function mostrar(aberta) {
        botao.setAttribute('aria-expanded', String(aberta));
        ajuda.hidden = !aberta;
        if (aberta) {
            if (secao) secao.open = true;
            ajuda.scrollIntoView({ block: 'nearest' });
        }
    }
    mostrar(false);
    botao.addEventListener('click', evento => {
        evento.preventDefault();
        mostrar(ajuda.hidden);
    });
    botao.addEventListener('keydown', evento => {
        if (evento.key === 'Escape') mostrar(false);
    });
    secao?.addEventListener('toggle', () => {
        if (!secao.open) mostrar(false);
    });
}
