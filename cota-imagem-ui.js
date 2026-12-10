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
    painel.className = 'gm-ficha-controle gm-ficha-creditos';
    painel.innerHTML = `
        <summary><i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i><span>Créditos de imagem por IA</span></summary>
        <div class="gm-ficha-controle-corpo">
            <dl class="gm-ficha-creditos-saldos">
                <div><dt>Tentativas usadas hoje</dt><dd data-ia-usadas>—</dd></div>
                <div><dt>Extras disponíveis</dt><dd data-ia-extras>—</dd></div>
            </dl>
            <form class="gm-ficha-creditos-form">
                <label>Tentativas extras
                    <input name="quantidade" type="number" min="1" max="170" step="1" value="1" required>
                </label>
                <button type="submit"><i class="fa-solid fa-plus" aria-hidden="true"></i> Liberar tentativas</button>
            </form>
            <p class="gm-ficha-controle-status" data-ia-resumo role="status"></p>
        </div>`;

    const resumo = painel.querySelector('[data-ia-resumo]');
    const usadas = painel.querySelector('[data-ia-usadas]');
    const extras = painel.querySelector('[data-ia-extras]');
    const form = painel.querySelector('form');
    const quantidade = form.elements.quantidade;
    const botao = form.querySelector('button');
    let revisao = 0;
    function exibir(dados, mensagem = '') {
        usadas.textContent = dados.usadasHoje;
        extras.textContent = dados.extras;
        resumo.textContent = mensagem;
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
            quantidade.value = '1';
            exibir(dados, 'Tentativas liberadas.');
        } catch (erro) {
            resumo.textContent = erro.message;
        } finally {
            botao.disabled = false;
        }
    });
    return painel;
}
