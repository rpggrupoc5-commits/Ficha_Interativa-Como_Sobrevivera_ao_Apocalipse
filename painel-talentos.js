import { custoTalento, saldoPontosTalento, totalPontosTalento, validarCompraTalento } from './regras-talentos.js';

export function configurarPainelTalentos(painel, { obterDados, comprar, remover, exibirAdquiridos }) {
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
        exibirAdquiridos(dados.registros.map(registro => {
            const talento = dados.catalogo.find(item => item.id === registro.talentoId);
            const complemento = rotulo(registro.talentoId, registro.escolha, dados);
            return {
                id: registro.id,
                nome: [talento?.nome || 'Talento ' + registro.talentoId, complemento].filter(Boolean).join(' · '),
                detalhes: `${registro.custo} pt · nível ${registro.nivel}`,
                podeRemover: dados.editavel && !ocupado && Boolean(talento)
            };
        }), (id, nome) => {
            if (confirm('Remover ' + nome + ' e devolver os pontos?')) void executar(() => remover(id));
        });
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

const LINHAS_INICIAIS = 20;

export function ocupacaoTabelaTalentos(manuais, adquiridos) {
    const ocupados = manuais.filter(Boolean).length + adquiridos;
    return { ocupados, total: Math.max(LINHAS_INICIAIS, manuais.length, ocupados) };
}

export function configurarTabelaTalentos(lista, adicionar, aoEditar) {
    let catalogoAnterior = '';
    let adquiridos = 0;
    let capacidade = LINHAS_INICIAIS;
    const camposManuais = () => lista.querySelectorAll('.talentos-linha-manual input');

    function criarLinha(classe) {
        const linha = document.createElement('li');
        linha.className = 'talentos-linha ' + classe;
        const numero = document.createElement('span');
        numero.setAttribute('aria-hidden', 'true');
        linha.append(numero);
        return linha;
    }

    function atualizarLinhas() {
        const campos = Array.from(camposManuais());
        const total = Math.max(capacidade, adquiridos + campos.filter(campo => campo.value).length);
        while (campos.length + adquiridos < total) campos.push(adicionarCampo());
        let vaziosOcultos = campos.length + adquiridos - total;
        for (const campo of campos.reverse()) {
            const ocultar = !campo.value && vaziosOcultos > 0;
            campo.parentElement.hidden = ocultar;
            if (ocultar) vaziosOcultos--;
        }

        const visiveis = Array.from(lista.children).filter(linha => !linha.hidden);
        lista.style.setProperty('--linhas-talentos', Math.ceil(visiveis.length / 2));
        visiveis.forEach((linha, indice) => {
            const numero = indice + 1;
            linha.firstElementChild.textContent = numero + '.';
            linha.querySelector('input')?.setAttribute('aria-label', 'Talento manual ' + numero);
            const remover = linha.querySelector('.talentos-remover-manual');
            if (remover) {
                remover.hidden = numero <= LINHAS_INICIAIS;
                remover.setAttribute('aria-label', 'Remover linha ' + numero);
            }
        });
    }

    function adicionarCampo(valor = '') {
        const linha = criarLinha('talentos-linha-manual');
        const input = document.createElement('input');
        input.type = 'text';
        input.maxLength = 100;
        input.value = valor;
        input.disabled = adicionar.disabled;
        input.addEventListener('input', aoEditar);
        const remover = document.createElement('button');
        remover.type = 'button';
        remover.className = 'btn-metal talentos-remover-manual';
        remover.textContent = '×';
        remover.disabled = adicionar.disabled;
        remover.onclick = () => {
            capacidade = Math.max(LINHAS_INICIAIS, lista.querySelectorAll('.talentos-linha:not([hidden])').length - 1);
            linha.remove();
            atualizarLinhas();
            aoEditar();
        };
        linha.append(input, remover);
        lista.append(linha);
        return input;
    }

    adicionar.onclick = () => {
        capacidade = lista.querySelectorAll('.talentos-linha:not([hidden])').length + 1;
        atualizarLinhas();
        Array.from(camposManuais()).findLast(campo => !campo.parentElement.hidden && !campo.value)?.focus();
        aoEditar();
    };

    return {
        carregar(valores) {
            capacidade = Math.max(LINHAS_INICIAIS, valores.length);
            camposManuais().forEach(campo => campo.parentElement.remove());
            valores.forEach(adicionarCampo);
            atualizarLinhas();
        },
        exibirAdquiridos(registros, removerRegistro) {
            const assinatura = JSON.stringify(registros);
            if (catalogoAnterior === assinatura) return;
            catalogoAnterior = assinatura;
            adquiridos = registros.length;
            lista.querySelectorAll('.talentos-linha-catalogo').forEach(linha => linha.remove());
            lista.prepend(...registros.map(({ id, nome, detalhes, podeRemover }) => {
                const linha = criarLinha('talentos-linha-catalogo');
                const registro = document.createElement('div');
                registro.className = 'talentos-registro';
                const descricao = document.createElement('div');
                const titulo = document.createElement('strong');
                titulo.textContent = nome;
                const meta = document.createElement('small');
                meta.textContent = detalhes;
                descricao.append(titulo, meta);
                const remover = document.createElement('button');
                remover.type = 'button';
                remover.className = 'btn-metal rounded px-2';
                remover.textContent = 'Remover';
                remover.disabled = !podeRemover;
                remover.setAttribute('aria-label', 'Remover ' + nome);
                remover.onclick = () => removerRegistro(id, nome);
                registro.append(descricao, remover);
                linha.append(registro);
                return linha;
            }));
            atualizarLinhas();
        },
        ler() {
            const valores = Array.from(camposManuais(), campo => campo.value);
            while (valores.length && valores.at(-1) === '') valores.pop();
            // As posições vazias ao final preservam as linhas extras na ficha salva.
            while (capacidade > LINHAS_INICIAIS && valores.length < capacidade) valores.push('');
            return valores;
        },
        permitir(podeEditar) {
            adicionar.disabled = !podeEditar;
            lista.querySelectorAll('.talentos-linha-manual :is(input, button)').forEach(controle => {
                controle.disabled = !podeEditar;
            });
        }
    };
}
