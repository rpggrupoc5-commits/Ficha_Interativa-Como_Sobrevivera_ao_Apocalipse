import { custoTalento, saldoPontosTalento, totalPontosTalento, validarCompraTalento } from './regras-talentos.js';

export function configurarPainelTalentos(painel, { obterDados, comprar, remover }) {
    const campo = nome => painel.querySelector(`[data-talentos-${nome}]`);
    const selecionar = campo('catalogo');
    const escolha = campo('escolha');
    const idioma = campo('idioma');
    const btnComprar = campo('comprar');
    const retorno = campo('status');
    const estadoEsquiva = campo('esquiva-status');
    const verArtes = campo('ver-artes');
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
        const mostrandoEsquiva = talento?.id === 16;
        const adquirida = mostrandoEsquiva && dados.registros.some(registro => registro.talentoId === 16);
        const motivo = mostrandoEsquiva && !adquirida ? validarCompraTalento({ ...dados, talento }) : '';
        estadoEsquiva.hidden = !mostrandoEsquiva;
        estadoEsquiva.textContent = adquirida ? 'Ativa. O bônus já aparece na Esquiva da ficha.'
            : motivo || 'Ao adquirir este talento, a ficha recalcula a Esquiva automaticamente.';
        verArtes.hidden = !mostrandoEsquiva || adquirida || dados.registros.some(registro => registro.talentoId === 15);
        btnComprar.disabled = !talento || !dados.editavel || ocupado || adquirida || Boolean(motivo);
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

    selecionar.onchange = () => {
        retorno.textContent = '';
        renderizarDetalhes();
    };
    verArtes.onclick = () => {
        selecionar.value = '15';
        selecionar.onchange();
        selecionar.focus();
    };
    btnComprar.onclick = () => {
        const id = Number(selecionar.value);
        const opcao = id === 19 ? Number(escolha.value) : id === 88 ? idioma.value.trim() : escolha.value;
        void executar(() => comprar(id, opcao));
    };
    return renderizar;
}

export function configurarTalentosManuais(lista, adicionar, aoEditar) {
    const colunas = ['talentos-coluna', 'talentos-coluna', 'talentos-extras'].map(classe => {
        const coluna = document.createElement('div');
        coluna.className = classe;
        return coluna;
    });
    lista.replaceChildren(...colunas);

    function atualizarNumeracao() {
        lista.querySelectorAll('input').forEach((campo, indice) => {
            const linha = campo.parentElement;
            linha.querySelector('span').textContent = (indice + 1) + '.';
            campo.setAttribute('aria-label', 'Talento manual ' + (indice + 1));
            linha.querySelector('button')?.setAttribute('aria-label', 'Remover talento manual ' + (indice + 1));
        });
    }

    function adicionarCampo(indice, valor = '') {
        const linha = document.createElement('div');
        linha.className = 'talentos-linha';
        const numero = document.createElement('span');
        numero.textContent = (indice + 1) + '.';
        numero.setAttribute('aria-hidden', 'true');
        const input = document.createElement('input');
        input.type = 'text';
        input.maxLength = 100;
        input.value = valor;
        input.disabled = adicionar.disabled;
        input.setAttribute('aria-label', 'Talento manual ' + (indice + 1));
        input.addEventListener('input', aoEditar);
        linha.append(numero, input);
        if (indice >= 20) {
            const remover = document.createElement('button');
            remover.type = 'button';
            remover.className = 'btn-metal';
            remover.textContent = '×';
            remover.disabled = adicionar.disabled;
            remover.setAttribute('aria-label', 'Remover talento manual ' + (indice + 1));
            remover.onclick = () => {
                linha.remove();
                atualizarNumeracao();
                aoEditar();
            };
            linha.append(remover);
        }
        colunas[indice < 10 ? 0 : indice < 20 ? 1 : 2].append(linha);
        return input;
    }

    adicionar.onclick = () => adicionarCampo(lista.querySelectorAll('input').length).focus();
    return {
        carregar(valores) {
            colunas.forEach(coluna => coluna.replaceChildren());
            for (let indice = 0; indice < Math.max(20, valores.length); indice++) adicionarCampo(indice, valores[indice]);
        },
        ler() {
            const valores = [...lista.querySelectorAll('input')].map(campo => campo.value);
            while (valores.length && valores.at(-1) === '') valores.pop();
            return valores;
        },
        permitir(podeEditar) {
            adicionar.disabled = !podeEditar;
            lista.querySelectorAll('input, button').forEach(controle => { controle.disabled = !podeEditar; });
        }
    };
}
