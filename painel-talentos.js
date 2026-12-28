import { confirmar } from './confirmar.js';
import { TALENTO_USO_EPIS, custoTalento, saldoPontosTalento, totalPontosTalento, validarCompraTalento } from './regras-talentos.js?v=talentos-1';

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
    const opcoesDoCatalogo = new Map();
    let ocupado = false;

    function rotulo(talentoId, valor, dados) {
        if (talentoId === TALENTO_USO_EPIS) return dados.protecoes.find(item => item.id === Number(valor))?.nome || '';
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

    function formatarCusto(talento, registros) {
        const custo = custoTalento(talento, registros);
        return `${custo} ${custo === 1 ? 'ponto' : 'pontos'}`;
    }

    function renderizarDetalhes(dados = obterDados()) {
        const talento = dados.catalogo.find(item => item.id === Number(selecionar.value));
        const detalhes = campo('detalhes');
        const escolhaAnterior = escolha.value;
        const opcoes = talento?.id === TALENTO_USO_EPIS ? dados.protecoes.filter(item => item.item_maior_defesa_aprimorada).map(item => [item.id, item.nome])
            : talento?.id === 99 ? dados.atributos : [];
        escolha.parentElement.hidden = opcoes.length === 0;
        escolha.replaceChildren(new Option('Selecione', ''), ...opcoes.map(([id, nome]) => new Option(nome, id)));
        if (opcoes.some(([id]) => String(id) === escolhaAnterior)) escolha.value = escolhaAnterior;
        escolha.disabled = idioma.disabled = !dados.editavel || ocupado;
        idioma.parentElement.hidden = talento?.id !== 88;
        detalhes.hidden = !talento;
        if (talento) {
            campo('custo').textContent = formatarCusto(talento, dados.registros);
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
            opcoesDoCatalogo.clear();
            lista.replaceChildren();
            const categorias = new Map();
            for (const talento of dados.catalogo) {
                if (!categorias.has(talento.categoria)) {
                    const grupo = document.createElement('section');
                    const titulo = document.createElement('h5');
                    titulo.textContent = talento.categoria;
                    grupo.append(titulo);
                    categorias.set(talento.categoria, grupo);
                    lista.append(grupo);
                }
                const opcao = document.createElement('button');
                opcao.type = 'button';
                opcao.value = talento.id;
                opcao.dataset.busca = [talento.nome, talento.categoria, talento.resumo].map(normalizar).join('\n');
                const nome = document.createElement('strong');
                const pagina = document.createElement('small');
                pagina.textContent = 'Livro p. ' + talento.pagina_livro;
                const resumo = document.createElement('span');
                resumo.textContent = talento.resumo;
                opcao.append(nome, pagina, resumo);
                if (talento.pre_requisito) {
                    const requisito = document.createElement('small');
                    requisito.textContent = 'Pré-requisito: ' + talento.pre_requisito;
                    opcao.append(requisito);
                }
                opcao.onclick = () => escolher(opcao.value);
                opcoesDoCatalogo.set(talento.id, opcao);
                categorias.get(talento.categoria).append(opcao);
            }
        }
        for (const talento of dados.catalogo) {
            const opcao = opcoesDoCatalogo.get(talento.id);
            const rotulo = `${talento.nome} · ${formatarCusto(talento, dados.registros)}`;
            if (opcao.firstChild.textContent !== rotulo) opcao.firstChild.textContent = rotulo;
            if (selecionar.value === opcao.value) selecionar.textContent = rotulo;
        }
        const saldo = saldoPontosTalento(dados.idade, dados.nivel, dados.registros);
        campo('saldo').textContent = saldo === null ? 'Preencha idade e nível para ver o saldo.'
            : `${saldo} de ${totalPontosTalento(dados.idade, dados.nivel)} pontos disponíveis`;
        if (dados.erroCatalogo) campo('saldo').textContent += ' Catálogo indisponível. Recarregue para tentar novamente.';
        exibirAdquiridos(dados.registros.map(registro => {
            const talento = dados.catalogo.find(item => item.id === registro.talentoId);
            const complemento = rotulo(registro.talentoId, registro.escolha, dados);
            return {
                id: registro.id,
                manual: registro.talentoId === 0 ? registro : null,
                nome: [registro.nome || talento?.nome || 'Talento ' + registro.talentoId, complemento].filter(Boolean).join(' · '),
                detalhes: `${registro.custo} pt · nível ${registro.nivel}` + (talento ? ' · Livro p. ' + talento.pagina_livro : registro.talentoId === 0 ? ' · Talento personalizado' : ''),
                podeRemover: dados.editavel && !ocupado && (Boolean(talento) || registro.talentoId === 0)
            };
        }), async (id, nome) => {
            if (await confirmar('Remover ' + nome + ' e devolver os pontos?')) void executar(() => remover(id));
        });
        renderizarDetalhes(dados);
    }

    const dialogo = campo('dialogo');
    const lista = campo('lista');
    const busca = campo('busca');
    const limpar = campo('limpar');
    const normalizar = texto => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
    let posicaoAntesDaBusca = null;

    function filtrar() {
        const termo = normalizar(busca.value);
        if (termo && posicaoAntesDaBusca === null) posicaoAntesDaBusca = lista.scrollTop;
        let encontrou = false;
        for (const opcao of opcoesDoCatalogo.values()) {
            const visivel = opcao.dataset.busca.includes(termo);
            if (opcao.hidden === visivel) opcao.hidden = !visivel;
            if (visivel) encontrou = true;
        }
        for (const grupo of lista.children) {
            const oculto = !grupo.querySelector('button:not([hidden])');
            if (grupo.hidden !== oculto) grupo.hidden = oculto;
        }
        campo('vazio').hidden = !termo || encontrou;
        limpar.hidden = !busca.value;
        if (termo) lista.scrollTop = 0;
        else if (posicaoAntesDaBusca !== null) {
            lista.scrollTop = posicaoAntesDaBusca;
            posicaoAntesDaBusca = null;
        }
    }

    busca.oninput = filtrar;
    busca.onkeydown = evento => {
        if (evento.key === 'Enter') evento.preventDefault();
    };
    limpar.onclick = () => {
        busca.value = '';
        filtrar();
        busca.focus();
    };
    selecionar.onclick = () => {
        busca.value = '';
        filtrar();
        dialogo.showModal();
        const atual = opcoesDoCatalogo.get(Number(selecionar.value));
        if (atual) atual.focus();
        else lista.scrollTop = 0;
    };
    campo('fechar').onclick = () => dialogo.close();
    function escolher(valor) {
        selecionar.value = valor;
        selecionar.textContent = opcoesDoCatalogo.get(Number(valor)).firstChild.textContent;
        retorno.textContent = '';
        dialogo.close();
        renderizarDetalhes();
        selecionar.focus();
    }
    verArtes.onclick = () => escolher('15');
    btnComprar.onclick = () => {
        const id = Number(selecionar.value);
        const opcao = id === TALENTO_USO_EPIS ? Number(escolha.value) : id === 88 ? idioma.value.trim() : escolha.value;
        void executar(() => comprar(id, opcao));
    };
    return renderizar;
}

const LINHAS_INICIAIS = 20;

export function ocupacaoTabelaTalentos(manuais, adquiridos) {
    const ocupados = manuais.filter(Boolean).length + adquiridos;
    return { ocupados, total: Math.max(LINHAS_INICIAIS, manuais.length, ocupados) };
}

export function configurarTabelaTalentos(lista, adicionar, aoEditar, editarManual) {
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
        remover.className = 'btn-perigo talentos-remover-manual';
        remover.textContent = '×';
        remover.disabled = adicionar.disabled;
        remover.onclick = () => {
            capacidade = Math.max(LINHAS_INICIAIS, lista.querySelectorAll('.talentos-linha:not([hidden])').length - 1);
            linha.remove();
            atualizarLinhas();
            aoEditar();
        };
        const configurar = document.createElement('button');
        configurar.type = 'button';
        configurar.className = 'btn-metal rounded px-2';
        configurar.textContent = 'Configurar';
        configurar.disabled = adicionar.disabled;
        configurar.onclick = () => editarManual({ nome: input.value, rascunho: input.value, indice: Array.from(camposManuais()).indexOf(input) });
        linha.append(input, configurar, remover);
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
            lista.prepend(...registros.map(({ id, nome, detalhes, podeRemover, manual }) => {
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
                remover.className = 'btn-perigo rounded px-2';
                remover.textContent = 'Remover';
                remover.disabled = !podeRemover;
                remover.setAttribute('aria-label', 'Remover ' + nome);
                remover.onclick = () => removerRegistro(id, nome);
                registro.append(descricao);
                if (manual) {
                    const editar = document.createElement('button');
                    editar.type = 'button';
                    editar.textContent = 'Editar';
                    editar.className = 'btn-metal rounded px-2';
                    editar.disabled = !podeRemover;
                    editar.onclick = () => editarManual(manual);
                    registro.append(editar);
                }
                registro.append(remover);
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

export function configurarEditorTalentoManual(dialogo, atributos, salvar) {
    const form = dialogo.querySelector('form');
    const lista = form.querySelector('[data-efeitos]');
    const status = form.querySelector('[role="status"]');
    const campos = form.elements;
    let registro;
    let salvando = false;

    function adicionarEfeito(atributo = '', valor = '') {
        const linha = document.createElement('div');
        linha.className = 'talento-efeito';
        const seletor = document.createElement('select');
        seletor.required = true;
        seletor.setAttribute('aria-label', 'Atributo afetado');
        seletor.append(new Option('Escolha o atributo', ''), ...atributos.map(([id, nome]) => new Option(nome, id)));
        seletor.value = atributo;
        const pontos = document.createElement('input');
        pontos.type = 'number';
        pontos.step = '1';
        pontos.required = true;
        pontos.value = valor;
        pontos.setAttribute('aria-label', 'Bônus ou penalidade');
        const remover = document.createElement('button');
        remover.type = 'button';
        remover.className = 'btn-perigo';
        remover.textContent = '×';
        remover.setAttribute('aria-label', 'Remover efeito');
        remover.onclick = () => linha.remove();
        linha.append(seletor, pontos, remover);
        lista.append(linha);
    }

    form.querySelector('[data-adicionar-efeito]').onclick = () => adicionarEfeito();
    campos.outrosAtivo.onchange = () => { campos.outros.parentElement.hidden = !campos.outrosAtivo.checked; };
    form.querySelector('[data-cancelar]').onclick = () => { if (!salvando) dialogo.close(); };
    dialogo.addEventListener('cancel', evento => { if (salvando) evento.preventDefault(); });
    form.onsubmit = async evento => {
        evento.preventDefault();
        if (salvando) return;
        salvando = true;
        campos.salvar.disabled = true;
        status.textContent = 'Salvando…';
        try {
            const efeitos = Array.from(lista.children, linha => ({
                atributo: linha.querySelector('select').value, valor: Number(linha.querySelector('input').value)
            }));
            await salvar({ ...registro, nome: campos.nome.value, custo: campos.custo.value, efeitos,
                outros: campos.outrosAtivo.checked ? campos.outros.value : '' });
            dialogo.close();
        } catch (erro) {
            status.textContent = erro.message || 'Não foi possível salvar o talento.';
        } finally {
            salvando = false;
            campos.salvar.disabled = false;
        }
    };

    return dados => {
        registro = dados;
        form.reset();
        lista.replaceChildren();
        status.textContent = '';
        campos.nome.value = dados.nome || '';
        campos.custo.value = dados.custo ?? '';
        campos.outros.value = dados.outros || '';
        campos.outrosAtivo.checked = Boolean(dados.outros);
        campos.outrosAtivo.onchange();
        dados.efeitos?.forEach(({ atributo, valor }) => adicionarEfeito(atributo, valor));
        dialogo.showModal();
    };
}
