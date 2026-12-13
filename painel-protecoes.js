import { areaProtecao } from './regras-defesa.js';

export function configurarPainelProtecoes(painel, { obterDados, equipar, desequipar, reparar, defender }) {
    const campo = nome => painel.querySelector(`[data-protecao-${nome}]`);
    const catalogo = campo('catalogo');
    const alvo = campo('alvo');
    const dano = campo('dano');
    const retorno = campo('status');
    const adicionar = campo('equipar');
    const testar = campo('testar');
    const lista = campo('lista');
    let catalogoAnterior;
    let ocupado = false;

    function botao(texto, callback) {
        const controle = document.createElement('button');
        controle.type = 'button';
        controle.className = 'btn-metal rounded px-3 py-2';
        controle.textContent = texto;
        controle.onclick = callback;
        return controle;
    }

    async function executar(acao) {
        if (ocupado) return;
        ocupado = true;
        retorno.textContent = '';
        renderizar();
        try {
            retorno.textContent = await acao();
        } catch (erro) {
            console.error('Proteção:', erro);
            retorno.textContent = erro.message || 'Não foi possível atualizar a proteção.';
        } finally {
            ocupado = false;
            renderizar();
        }
    }

    function renderizarDetalhes() {
        const dados = obterDados();
        const item = dados.catalogo.find(item => item.id === Number(catalogo.value));
        campo('detalhes').textContent = item ? [item.protege_contra, item.peso_kg.toLocaleString('pt-BR') + ' kg',
            item.pp_max + ' PP', item.penalidade_texto].join(' · ') : '';
        adicionar.disabled = !item || !dados.editavel || ocupado;
        testar.disabled = !alvo.value || !dados.editavel || ocupado || dados.movimento < 2;
    }

    function renderizar() {
        const dados = obterDados();
        if (catalogoAnterior !== dados.catalogo) {
            catalogoAnterior = dados.catalogo;
            catalogo.replaceChildren(new Option('Escolha uma proteção', ''), ...dados.catalogo.map(item =>
                new Option(item.nome + ' · ' + areaProtecao(item.id), item.id)));
        }
        const selecionado = alvo.value;
        const registrados = dados.catalogo.filter(item => dados.protecoes[item.id]);
        const utilizaveis = registrados.filter(item => dados.protecoes[item.id].equipada && dados.protecoes[item.id].pp > 0);
        alvo.replaceChildren(new Option('Escolha a proteção atingida', ''), ...utilizaveis.map(item => new Option(item.nome, item.id)));
        if (utilizaveis.some(item => String(item.id) === selecionado)) alvo.value = selecionado;
        lista.replaceChildren(...registrados.map(item => {
            const protecao = dados.protecoes[item.id];
            const li = document.createElement('li');
            const info = document.createElement('span');
            info.textContent = item.nome + ' · ' + protecao.pp + '/' + item.pp_max + ' PP · ' +
                (!protecao.equipada ? 'Desequipada' : protecao.pp === 0 ? 'Inutilizável' : 'Equipada');
            li.append(info);
            if (dados.editavel && protecao.equipada) {
                const remover = botao('Desequipar', () => void executar(() => desequipar(item.id)));
                remover.disabled = ocupado;
                li.append(remover);
            }
            if (dados.mestre && protecao.pp < item.pp_max) {
                const consertar = botao('Reparar', () => void executar(() => reparar(item.id)));
                consertar.disabled = ocupado;
                li.append(consertar);
            }
            return li;
        }));
        campo('disponivel').textContent = `Movimentação restante: ${dados.movimento}. Custo do teste: 2.`;
        renderizarDetalhes();
    }

    catalogo.onchange = alvo.onchange = renderizarDetalhes;
    adicionar.onclick = () => void executar(() => equipar(Number(catalogo.value)));
    testar.onclick = () => {
        if (!dano.reportValidity()) return;
        const id = Number(alvo.value);
        const valor = Number(dano.value);
        void executar(() => defender(id, valor));
    };
    return renderizar;
}
