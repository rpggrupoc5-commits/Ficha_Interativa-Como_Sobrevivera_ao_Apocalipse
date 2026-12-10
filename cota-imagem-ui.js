export async function consultarCotaImagem(conta, pedido) {
    const token = await conta?.getIdToken();
    if (!token) throw new Error('Entre na sua conta para consultar as tentativas.');
    const resposta = await fetch('/api/gerar-imagem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify(pedido),
        signal: AbortSignal.timeout(18000)
    });
    const dados = await resposta.json();
    if (!resposta.ok) throw new Error(dados.mensagem || 'Não foi possível consultar as tentativas.');
    return dados;
}

export function tempoParaTentar(novaTentativa, agora) {
    const segundos = Math.max(0, Math.ceil((novaTentativa - agora) / 1000));
    return [Math.floor(segundos / 3600), Math.floor(segundos / 60) % 60, segundos % 60]
        .map(valor => String(valor).padStart(2, '0')).join(':');
}

export function criarPainelExtraImagem(fichaId, obterConta) {
    const painel = document.createElement('details');
    painel.className = 'gm-saude-ficha';
    painel.innerHTML = `
        <summary>Tentativas de imagem por IA</summary>
        <p class="mt-2" data-ia-resumo role="status"></p>
        <form class="mt-2 flex flex-wrap items-end gap-2">
            <label class="flex flex-col">Tentativas extras
                <input class="w-24" name="quantidade" type="number" min="1" max="170" step="1" required>
            </label>
            <button class="btn-metal rounded px-3 py-2" type="submit">Liberar tentativas</button>
        </form>`;

    const resumo = painel.querySelector('[data-ia-resumo]');
    const form = painel.querySelector('form');
    const quantidade = form.elements.quantidade;
    const botao = form.querySelector('button');
    let revisao = 0;
    function exibir(dados, mensagem = '') {
        resumo.textContent = mensagem + ' Gerações solicitadas hoje: ' + dados.usadasHoje
            + '. Extras disponíveis: ' + dados.extras + '.';
    }
    painel.addEventListener('toggle', async () => {
        if (!painel.open) return;
        const atual = ++revisao;
        resumo.textContent = 'Consultando tentativas…';
        try {
            const dados = await consultarCotaImagem(obterConta(), { acao: 'consultar-ficha', fichaId });
            if (atual === revisao) exibir(dados);
        } catch (erro) {
            if (atual === revisao) resumo.textContent = erro.message;
        }
    });
    form.addEventListener('submit', async evento => {
        evento.preventDefault();
        ++revisao;
        botao.disabled = true;
        try {
            const dados = await consultarCotaImagem(obterConta(), { acao: 'liberar', fichaId, quantidade: quantidade.valueAsNumber });
            quantidade.value = '';
            exibir(dados, 'Tentativas liberadas.');
        } catch (erro) {
            resumo.textContent = erro.message;
        } finally {
            botao.disabled = false;
        }
    });
    return painel;
}
