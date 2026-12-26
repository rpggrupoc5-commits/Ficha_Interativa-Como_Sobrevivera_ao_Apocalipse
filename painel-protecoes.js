import { areaProtecao } from './regras-defesa.js?v=armaduras-personalizadas-1';

const GRADE_REFERENCIA = 4;
let carregarArte;

function posicaoReferencia(id) {
    const indice = Math.min(id, GRADE_REFERENCIA ** 2) - 1;
    return [indice % GRADE_REFERENCIA, Math.floor(indice / GRADE_REFERENCIA)];
}

export async function obterImagemReferenciaProtecao(id) {
    // Armadura personalizada não tem foto de referência; o item vai sem imagem.
    if (Number.isInteger(id) && id >= 1000) return '';
    if (!Number.isInteger(id) || id < 1 || id > 17) throw new Error('Escolha uma proteção do catálogo.');
    if (!carregarArte) {
        const arte = new Image();
        arte.src = './marca/armaduras-referencia.jpg';
        carregarArte = arte.decode().then(() => arte).catch(erro => {
            carregarArte = null;
            throw erro;
        });
    }
    const arte = await carregarArte;
    const largura = arte.naturalWidth / GRADE_REFERENCIA;
    const altura = arte.naturalHeight / GRADE_REFERENCIA;
    const [coluna, linha] = posicaoReferencia(id);
    const tela = document.createElement('canvas');
    tela.width = largura;
    tela.height = altura;
    tela.getContext('2d').drawImage(arte, coluna * largura, linha * altura, largura, altura, 0, 0, largura, altura);
    return tela.toDataURL('image/jpeg', .92);
}

function prepararFoto(foto, item) {
    foto.hidden = Boolean(item.personalizada);
    if (item.personalizada) return;
    const [coluna, linha] = posicaoReferencia(item.id);
    const passo = 100 / (GRADE_REFERENCIA - 1);
    foto.style.setProperty('--foto-x', coluna * passo + '%');
    foto.style.setProperty('--foto-y', linha * passo + '%');
    foto.setAttribute('aria-label', 'Imagem de referência: ' + item.nome);
}

export function configurarPainelProtecoes(painel, painelDefesa, { obterDados, equipar, desequipar, reparar, descontar, defender, localDaProtecao, destinosDaProtecao, mover }) {
    const campo = nome => painel.querySelector(`[data-protecao-${nome}]`);
    const campoDefesa = nome => painelDefesa.querySelector(`[data-defesa-${nome}]`);
    const catalogo = campo('catalogo');
    const alvo = campo('alvo');
    const dano = campo('dano');
    const retorno = campo('status');
    const adicionar = campo('equipar');
    const testar = campoDefesa('testar');
    const alvoDefesa = campoDefesa('alvo');
    const danoDefesa = campoDefesa('dano');
    const retornoDefesa = campoDefesa('status');
    const danoDiretoDefesa = campoDefesa('descontar');
    const aplicarDano = campo('descontar');
    const lista = campo('lista');
    const fotoCatalogo = campo('foto');
    const referencia = campo('referencia');
    const detalhes = campo('detalhes');
    const orientacao = campo('orientacao');
    let catalogoAnterior;
    let ocupado = false;
    const destinosSelecionados = new Map();

    function botao(texto, callback, variante) {
        const controle = document.createElement('button');
        controle.type = 'button';
        controle.className = variante + ' rounded px-3 py-2';
        controle.textContent = texto;
        controle.onclick = callback;
        return controle;
    }

    async function executar(acao, status = retorno) {
        if (ocupado) return;
        ocupado = true;
        status.textContent = 'Aplicando…';
        renderizar();
        try {
            status.textContent = await acao();
            return true;
        } catch (erro) {
            console.error('Proteção:', erro);
            status.textContent = erro.code === 'permission-denied'
                ? 'O Firebase recusou a gravação. Confira com o Mestre se a ficha está liberada para edição.'
                : erro.message || 'Não foi possível atualizar a proteção.';
            return false;
        } finally {
            ocupado = false;
            renderizar();
        }
    }

    function motivoDefesa(dados, id) {
        if (!dados.editavel) return 'A ficha está em modo de consulta.';
        if (dados.motivoRodada) return dados.motivoRodada;
        const protecao = dados.protecoes[id];
        if (!protecao?.equipada || protecao.pp <= 0) return 'Escolha uma proteção equipada e com PP disponíveis.';
        if ((dados.naSurpresa ? dados.maximoMovimento - dados.defesaNaSurpresa : dados.movimento) < 2) return dados.correndo ? 'Você precisa de 2 quadrados da corrida para rolar a Defesa.' : 'Você precisa de 2 Pontos de Movimentação para rolar a Defesa.';
        if (!Number.isFinite(dados.chance)) return 'Preencha a Destreza na ficha para calcular a chance de Defesa.';
        return '';
    }

    function renderizarDetalhes(dados = obterDados()) {
        const item = dados.catalogo.find(item => item.id === Number(catalogo.value));
        referencia.hidden = !item;
        if (item) {
            prepararFoto(fotoCatalogo, item);
            detalhes.textContent = [item.protege_contra, item.peso_kg.toLocaleString('pt-BR') + ' kg',
                item.pp_max + ' PP', item.penalidade_texto].filter(Boolean).join(' · ');
        }
        adicionar.disabled = !item || !dados.editavel || ocupado;
        aplicarDano.disabled = !dados.editavel || !alvo.value || ocupado;
        danoDiretoDefesa.disabled = !dados.editavel || !alvoDefesa.value || ocupado;
        testar.disabled = ocupado || Boolean(motivoDefesa(dados, Number(alvoDefesa.value)));
        orientacao.textContent = 'O desconto vai até 0 PP, sem gastar Movimentação.';
        campoDefesa('orientacao').textContent = motivoDefesa(dados, Number(alvoDefesa.value))
            || 'Deixe o dano em branco para rolar apenas o D100.';
    }

    function criarCartao(item, dados) {
        const protecao = dados.protecoes[item.id];
        const li = document.createElement('li');
        li.dataset.protecaoItem = String(item.id);
        const foto = document.createElement('span');
        foto.className = 'protecao-foto';
        foto.setAttribute('aria-hidden', 'true');
        prepararFoto(foto, item);

        const info = document.createElement('div');
        info.className = 'protecao-info';
        const nome = document.createElement('strong');
        nome.textContent = item.nome;
        const pontos = document.createElement('span');
        pontos.textContent = protecao.pp + '/' + item.pp_max + ' PP · ' +
            (protecao.pp === 0 ? 'Inutilizável' : protecao.equipada ? 'Equipada' : 'Desequipada');
        const local = document.createElement('span');
        local.className = 'protecao-dica';
        local.textContent = localDaProtecao(item).nome;
        info.append(nome, pontos, local);
        li.append(foto, info);

        const acoes = document.createElement('div');
        acoes.className = 'protecao-acoes';
        if (dados.editavel && protecao.equipada) {
            const rolar = botao('Rolar Defesa', () => void rolarDefesa(item.id, retorno), 'btn-verde');
            const dado = document.createElement('img');
            dado.className = 'arma-dado-percentual';
            dado.src = 'dado-percentual-3d.png?v=branco-neve';
            dado.alt = '';
            dado.width = 26;
            dado.height = 25;
            rolar.prepend(dado, ' ');
            rolar.setAttribute('aria-label', 'Rolar Defesa com ' + item.nome + ' · D100');
            const motivo = motivoDefesa(dados, item.id);
            rolar.title = motivo || 'Rola o D100 sem aplicar dano.';
            rolar.disabled = ocupado || Boolean(motivo);
            if (motivo) {
                const aviso = document.createElement('small');
                aviso.textContent = motivo;
                li.append(aviso);
            }
            acoes.append(rolar);
            const remover = botao('Desequipar', () => void executar(() => desequipar(item.id)), 'btn-perigo');
            remover.disabled = ocupado;
            acoes.append(remover);
        }
        if (dados.editavel && protecao.pp < item.pp_max) {
            const consertar = botao('Restaurar PP', () => void executar(() => reparar(item.id)), 'btn-verde');
            consertar.disabled = ocupado;
            acoes.append(consertar);
        }
        if (acoes.childElementCount) li.append(acoes);
        if (dados.editavel) {
            const grupo = document.createElement('div');
            grupo.className = 'protecao-destino';
            const rotulo = document.createElement('label');
            rotulo.textContent = 'Destino do item';
            const seletor = document.createElement('select');
            seletor.append(new Option('Escolha o destino', ''));
            const destinos = destinosDaProtecao(item);
            for (const destino of destinos) {
                const opcao = new Option(destino.motivo ? destino.nome + ' · ' + destino.motivo : destino.nome, destino.id);
                opcao.disabled = Boolean(destino.motivo);
                seletor.append(opcao);
            }
            seletor.disabled = ocupado || !destinos.some(destino => !destino.motivo);
            const anterior = destinosSelecionados.get(item.id);
            if (destinos.some(destino => destino.id === anterior && !destino.motivo)) seletor.value = anterior;
            const colocar = botao('Colocar item', () => {
                const escolhido = seletor.value;
                if (!escolhido) return;
                void executar(() => mover(item.id, escolhido));
            }, 'btn-verde');
            colocar.disabled = seletor.disabled || !seletor.value;
            seletor.onchange = () => {
                destinosSelecionados.set(item.id, seletor.value);
                colocar.disabled = !seletor.value;
            };
            rotulo.append(seletor);
            grupo.append(rotulo, colocar);
            li.append(grupo);
        }
        return li;
    }

    function renderizar() {
        const dados = obterDados();
        const registrados = dados.catalogo.filter(item => dados.protecoes[item.id]?.equipada);
        const disponiveis = dados.catalogo.filter(item => !dados.protecoes[item.id]?.equipada);
        const assinatura = disponiveis.map(item => item.id).join(',');
        if (catalogoAnterior !== assinatura) {
            catalogoAnterior = assinatura;
            const selecionado = catalogo.value;
            catalogo.replaceChildren(new Option(disponiveis.length ? 'Escolha uma proteção' : 'Nenhuma proteção disponível', ''), ...disponiveis.map(item =>
                new Option(item.nome + ' · ' + areaProtecao(item) + (item.personalizada ? ' · personalizada' : ''), item.id)));
            if (disponiveis.some(item => String(item.id) === selecionado)) catalogo.value = selecionado;
        }
        const utilizaveis = registrados.filter(item => dados.protecoes[item.id].equipada && dados.protecoes[item.id].pp > 0);
        for (const seletor of [alvo, alvoDefesa]) {
            const selecionado = seletor.value;
            const instrucao = utilizaveis.length ? 'Escolha a proteção atingida' : 'Nenhuma proteção equipada com PP disponíveis';
            seletor.replaceChildren(new Option(instrucao, ''), ...utilizaveis.map(item => {
                const protecao = dados.protecoes[item.id];
                return new Option(item.nome + ' · ' + protecao.pp + '/' + item.pp_max + ' PP', item.id);
            }));
            if (utilizaveis.some(item => String(item.id) === selecionado)) seletor.value = selecionado;
            else if (utilizaveis.length === 1) seletor.value = String(utilizaveis[0].id);
        }
        lista.replaceChildren(...registrados.map(item => criarCartao(item, dados)));
        lista.hidden = registrados.length === 0;
        const avisoSurpresa = dados.naSurpresa ? ' · Desconto na próxima rodada: ' + dados.defesaNaSurpresa : '';
        const chance = Number.isFinite(dados.chance) ? ' · Defesa ' + dados.chance.toLocaleString('pt-BR') + '%' : '';
        campoDefesa('disponivel').textContent = `${dados.correndo ? 'Quadrados da corrida' : 'Movimentação'}: ${dados.movimento} · Custo da Defesa: 2${chance}${avisoSurpresa}`;
        renderizarDetalhes(dados);
    }

    async function rolarDefesa(id, status, entrada) {
        if (ocupado) return;
        const motivo = motivoDefesa(obterDados(), id);
        if (motivo) {
            status.textContent = motivo;
            return;
        }
        const digitado = entrada?.value ?? '';
        const valor = Math.abs(Number(digitado));
        if (entrada?.validity.badInput || !Number.isSafeInteger(valor)) {
            status.textContent = 'Informe o dano em pontos inteiros ou deixe o campo em branco.';
            entrada?.focus();
            return;
        }
        if (await executar(() => defender(id, valor), status) && entrada?.value === digitado) entrada.value = '';
    }

    async function aplicarDanoDireto(seletor, entrada, status) {
        if (ocupado) return;
        const digitado = entrada.value;
        const valor = Math.abs(Number(digitado));
        if (!Number.isSafeInteger(valor) || valor === 0) {
            status.textContent = 'Informe o dano em pontos inteiros. Exemplo: 5.';
            entrada.focus();
            return;
        }
        if (await executar(() => descontar(Number(seletor.value), valor), status) && entrada.value === digitado) entrada.value = '';
    }

    catalogo.onchange = alvo.onchange = alvoDefesa.onchange = () => renderizarDetalhes();
    adicionar.onclick = async () => {
        const itemId = Number(catalogo.value);
        if (await executar(() => equipar(itemId))) {
            catalogo.value = '';
            renderizarDetalhes();
        }
    };
    testar.onclick = () => void rolarDefesa(Number(alvoDefesa.value), retornoDefesa, danoDefesa);
    aplicarDano.onclick = () => void aplicarDanoDireto(alvo, dano, retorno);
    danoDiretoDefesa.onclick = () => void aplicarDanoDireto(alvoDefesa, danoDefesa, retornoDefesa);
    for (const [entrada, naFicha] of [[dano, false], [danoDefesa, true]]) {
        entrada.addEventListener('keydown', evento => {
            if (evento.key !== 'Enter') return;
            evento.preventDefault();
            const botaoDano = naFicha ? danoDiretoDefesa : aplicarDano;
            if (!botaoDano.disabled) botaoDano.click();
        });
    }
    return renderizar;
}
