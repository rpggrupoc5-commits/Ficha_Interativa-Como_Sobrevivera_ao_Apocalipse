const CHAVES_COLUNAS = ['sem_talento', 'estudante_de_medicina', 'medico_formado'];
let carregamento;

export function colunaMedicina(talentos = []) {
    if (talentos.some(talento => talento?.talentoId === 52)) return 2;
    return talentos.some(talento => talento?.talentoId === 51) ? 1 : 0;
}

export function resolverTesteMedicina(tabela, indice, talentos, inteligencia, dado) {
    const procedimento = tabela.procedimentos[indice];
    if (!Number.isInteger(indice) || !procedimento) throw new Error('Escolha um procedimento médico.');
    if (!Number.isInteger(inteligencia)) throw new Error('Preencha a Inteligência do personagem antes de rolar.');
    if (!Number.isInteger(dado) || dado < 1 || dado > 20) throw new Error('Resultado inválido no d20.');
    const coluna = colunaMedicina(talentos);
    const dificuldade = procedimento[CHAVES_COLUNAS[coluna]];
    const total = inteligencia + dado;
    return { procedimento: procedimento.nome, coluna: tabela.colunas[coluna], dificuldade, dado,
        inteligencia, total, sucesso: total >= dificuldade };
}

function carregarTabelaMedicina() {
    carregamento ??= fetch('./tabela-procedimentos-medicos-central.json?v=1').then(async resposta => {
        if (!resposta.ok) throw new Error('Tabela indisponível. Reabra o painel para tentar novamente.');
        return resposta.json();
    }).catch(erro => {
        carregamento = null;
        throw erro;
    });
    return carregamento;
}

export function criarPainelMedicina(rolar) {
    const painel = document.createElement('details');
    painel.className = 'painel-medicina';
    painel.innerHTML = `
        <summary><i class="fa-solid fa-kit-medical" aria-hidden="true"></i><span>Procedimentos médicos</span><i class="fa-solid fa-chevron-down medicina-seta" aria-hidden="true"></i></summary>
        <div class="medicina-corpo">
            <p data-coluna></p>
            <p>Inteligência + 1d20. O Mestre decide o efeito do sucesso.</p>
            <div class="medicina-tabela" role="region" aria-label="Tabela de dificuldades por talento" tabindex="0"></div>
            <label>Procedimento<select disabled><option value="">Escolha um procedimento</option></select></label>
            <button type="button" class="btn-verde" disabled><img class="arma-dado-percentual" src="dado-d20-3d.png?v=branco-neve" alt="" width="26" height="25"> Rolar Medicina</button>
            <p class="medicina-resultado" role="status"></p>
        </div>`;
    const lista = painel.querySelector('select');
    const botao = painel.querySelector('button');
    const destaque = painel.querySelector('[data-coluna]');
    const status = painel.querySelector('[role="status"]');
    const regiao = painel.querySelector('.medicina-tabela');
    let tabela;
    let cabecalhos = [];
    let editavel = false;
    let coluna = 0;
    let ocupado = false;

    function atualizar() {
        if (tabela) {
            destaque.textContent = 'Coluna do personagem · ' + tabela.colunas[coluna];
            regiao.dataset.coluna = String(coluna);
            cabecalhos.forEach((celula, indice) => {
                if (indice === coluna) celula.setAttribute('aria-current', 'true');
                else celula.removeAttribute('aria-current');
            });
        }
        lista.disabled = !tabela || ocupado;
        botao.disabled = lista.disabled || !editavel || lista.value === '';
    }

    function montarTabela() {
        const grade = document.createElement('table');
        const legenda = grade.createCaption();
        legenda.textContent = 'Dificuldade por procedimento';
        const cabecalho = grade.createTHead().insertRow();
        function cabecalhoDaCelula(linha, texto, escopo) {
            const celula = document.createElement('th');
            celula.scope = escopo;
            celula.textContent = texto;
            linha.append(celula);
            return celula;
        }
        cabecalhoDaCelula(cabecalho, 'Procedimento', 'col');
        cabecalhos = tabela.colunas.map(titulo => cabecalhoDaCelula(cabecalho, titulo, 'col'));
        const corpo = grade.createTBody();
        tabela.procedimentos.forEach((procedimento, indice) => {
            const linha = corpo.insertRow();
            cabecalhoDaCelula(linha, procedimento.nome, 'row');
            for (const chave of CHAVES_COLUNAS) linha.insertCell().textContent = procedimento[chave];
            lista.add(new Option(procedimento.nome, indice));
        });
        regiao.replaceChildren(grade);
    }

    painel.addEventListener('toggle', async () => {
        if (!painel.open || tabela) return;
        status.textContent = 'Carregando a tabela…';
        try {
            const dados = await carregarTabelaMedicina();
            if (!tabela) {
                tabela = dados;
                montarTabela();
            }
            status.textContent = '';
            atualizar();
        } catch (erro) {
            status.textContent = erro.message;
        }
    });
    lista.onchange = atualizar;
    botao.onclick = async () => {
        if (botao.disabled) return;
        const indice = Number(lista.value);
        ocupado = true;
        status.textContent = 'Rolando Medicina…';
        atualizar();
        try {
            status.textContent = await rolar(tabela, indice);
        } catch (erro) {
            console.error('Teste de Medicina:', erro);
            status.textContent = erro.message || 'Não foi possível registrar o teste.';
        } finally {
            ocupado = false;
            atualizar();
        }
    };
    return {
        painel,
        renderizar(talentos, podeRolar) {
            const proximaColuna = colunaMedicina(talentos);
            if (coluna === proximaColuna && editavel === podeRolar) return;
            coluna = proximaColuna;
            editavel = podeRolar;
            atualizar();
        }
    };
}
