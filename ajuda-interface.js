// Esquiva e Defesa já possuem ajuda própria na ficha.
const regras = {
    abertura: ['Abertura das fichas', 'Marque para exigir sua aprovação na tela inicial. Autorize as entradas em Pedidos. Desmarque para liberar a abertura.'],
    edicao: ['Edição das fichas', 'Bloquear todas deixa as fichas dos jogadores só para consulta. Desbloquear todas permite editar novamente.'],
    acessos: ['Solicitações de acesso', 'Confira a ficha e quem pediu acesso. Aprove a abertura ou escolha se o convidado pode ver ou editar. Recuse pedidos desconhecidos.'],
    transferencias: ['Transferências de itens', 'Confira o item e selecione quem vai receber. Aprovar move o item para o Cofre do destino. Recusar mantém o item na origem.'],
    movimento: ['Movimentação', 'O primeiro número mostra quantos pontos ainda restam. Andar um quadrado gasta um ponto. Atacar, recarregar e se defender também podem gastar pontos.'],
    posicao: ['Posição na iniciativa', 'O número indica a ordem em que você age. Aguarde o Mestre iniciar a rodada e a indicação “Sua vez” antes de agir.'],
    percepcao: ['Percepção', 'Some o D20 à Percepção. Se o total alcançar ou superar a dificuldade do ambiente ou o resultado da Furtividade, você percebe o perigo.'],
    rajada: ['Rajada Fixa', 'Dispara vários tiros de uma vez. Exige uma arma compatível, o talento Rajada Fixa e treinamento na família da arma.'],
    cobertura: ['Tiro de Cobertura', 'Escolha um inimigo para reduzir a chance de ele acertar um aliado no próximo ataque. Exige o talento e treinamento na família da arma.'],
    recarregar: ['Recarregar', 'Completa a carga com munição do mesmo tipo guardada na mochila. O botão mostra o custo em Movimentação.']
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
