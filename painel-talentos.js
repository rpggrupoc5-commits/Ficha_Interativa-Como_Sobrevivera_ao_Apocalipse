import { custoTalento, saldoPontosTalento, totalPontosTalento } from './regras-talentos.js';

export function configurarPainelTalentos(painel, { obterDados, comprar, remover }) {
    const campo = nome => painel.querySelector(`[data-talentos-${nome}]`);
    const selecionar = campo('catalogo');
    const escolha = campo('escolha');
    const idioma = campo('idioma');
    const btnComprar = campo('comprar');
    const retorno = campo('status');
    let catalogoAnterior;
    let ocupado = false;

    function rotulo(talentoId, valor, dados) {
        if (talentoId === 19) return dados.protecoes.find(item => item.id === Number(valor))?.nome || '';
        if (talentoId === 99) return dados.atributos.find(([id]) => id === valor)?.[1] || '';
        return valor || '';
    }

    async function executar(acao) {
        if (ocupado) return;
        ocupado = true;
        retorno.textContent = '';
        renderizar();
        try {
            retorno.textContent = await acao();
        } catch (erro) {
            console.error('Talentos:', erro);
            retorno.textContent = erro.message || 'Não foi possível atualizar os talentos.';
        } finally {
            ocupado = false;
            renderizar();
        }
    }

    function renderizarDetalhes(dados = obterDados()) {
        const talento = dados.catalogo.find(item => item.id === Number(selecionar.value));
        const detalhes = campo('detalhes');
        const escolhaAnterior = escolha.value;
        const opcoes = talento?.id === 19 ? dados.protecoes.filter(item => item.item_maior_defesa_aprimorada).map(item => [item.id, item.nome])
            : talento?.id === 99 ? dados.atributos : [];
        escolha.parentElement.hidden = opcoes.length === 0;
        escolha.replaceChildren(new Option('Selecione', ''), ...opcoes.map(([id, nome]) => new Option(nome, id)));
        if (opcoes.some(([id]) => String(id) === escolhaAnterior)) escolha.value = escolhaAnterior;
        escolha.disabled = idioma.disabled = !dados.editavel || ocupado;
        idioma.parentElement.hidden = talento?.id !== 88;
        detalhes.hidden = !talento;
        if (talento) {
            const custo = custoTalento(talento, dados.registros);
            campo('custo').textContent = `${custo} ${custo === 1 ? 'ponto' : 'pontos'}`;
            campo('aplicacao').textContent = talento.onde_se_aplica;
            campo('beneficio').textContent = talento.bonus;
            campo('requisito').textContent = talento.pre_requisito || 'Nenhum';
        }
        btnComprar.disabled = !talento || !dados.editavel || ocupado;
    }

    function renderizar() {
        const dados = obterDados();
        if (dados.catalogo !== catalogoAnterior) {
            catalogoAnterior = dados.catalogo;
            selecionar.replaceChildren(new Option('Escolha um talento', ''));
            const categorias = new Map();
            for (const talento of dados.catalogo) {
                if (!categorias.has(talento.categoria)) {
                    const grupo = document.createElement('optgroup');
                    grupo.label = talento.categoria;
                    categorias.set(grupo.label, grupo);
                    selecionar.append(grupo);
                }
                categorias.get(talento.categoria).append(new Option(talento.nome, talento.id));
            }
        }
        const saldo = saldoPontosTalento(dados.idadeInicial, dados.nivel, dados.registros);
        campo('saldo').textContent = saldo === null ? 'Preencha idade e nível para ver o saldo.'
            : `${saldo} de ${totalPontosTalento(dados.idadeInicial, dados.nivel)} pontos disponíveis`;
        if (dados.erroCatalogo) campo('saldo').textContent += ' Catálogo indisponível. Recarregue para tentar novamente.';
        campo('anteriores').parentElement.hidden = !dados.anteriores.length;
        campo('anteriores').replaceChildren(...dados.anteriores.map(nome => {
            const li = document.createElement('li');
            li.textContent = nome;
            return li;
        }));
        campo('adquiridos').replaceChildren(...dados.registros.map(registro => {
            const li = document.createElement('li');
            const descricao = document.createElement('span');
            const talento = dados.catalogo.find(item => item.id === registro.talentoId);
            const complemento = rotulo(registro.talentoId, registro.escolha, dados);
            descricao.textContent = [talento?.nome || 'Talento ' + registro.talentoId, complemento,
                `${registro.custo} pt · nível ${registro.nivel}`].filter(Boolean).join(' · ');
            const botao = document.createElement('button');
            botao.type = 'button';
            botao.className = 'btn-metal rounded px-3 py-2';
            botao.textContent = 'Remover';
            botao.disabled = !dados.editavel || ocupado || !talento;
            botao.onclick = () => {
                if (confirm('Remover ' + talento.nome + ' e devolver os pontos?')) void executar(() => remover(registro.id));
            };
            li.append(descricao, botao);
            return li;
        }));
        campo('vazio').hidden = dados.registros.length > 0;
        renderizarDetalhes(dados);
    }

    selecionar.onchange = () => renderizarDetalhes();
    btnComprar.onclick = () => {
        const id = Number(selecionar.value);
        const opcao = id === 19 ? Number(escolha.value) : id === 88 ? idioma.value.trim() : escolha.value;
        void executar(() => comprar(id, opcao));
    };
    return renderizar;
}
