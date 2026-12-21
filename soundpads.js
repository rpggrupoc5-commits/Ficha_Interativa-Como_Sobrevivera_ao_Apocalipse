import { sons } from './ambiente/catalogo.js?v=244';
import { criarMixer, padrao, periodos } from './mixer-ambiente.js?v=248';

export const GRUPO_AMBIENTE = 'ambiente_v1';
export const ehAmbiente = m => m.senderUid === 'MESTRE' && m.grupoId === GRUPO_AMBIENTE;
export const RECIBO = 'ambiente_recibo_v1';
export const registroAmbiente = m => ehAmbiente(m) || m.grupoId === RECIBO;

export function recebimentos(comandos, registros, estados = new Map(), porComando) {
    const recebidas = new Set(), simuladas = new Set();
    for (const m of registros) {
        if (m.grupoId !== RECIBO) continue;
        let dados;
        try { dados = JSON.parse(m.texto); } catch { continue; }
        const ficha = comandos.get(dados?.comando);
        if (!ficha || dados.ficha !== ficha.id) continue;
        if ((m.senderUid === ficha.uid && m.recipientUid === 'MESTRE') ||
            (m.senderUid === 'MESTRE' && m.recipientUid === ficha.uid)) {
            recebidas.add(ficha.id);
            if (!estados.has(ficha.id)) estados.set(ficha.id, new Set());
            estados.get(ficha.id).add(dados.estado);
            if (porComando) {
                if (!porComando.has(dados.comando)) porComando.set(dados.comando, new Set());
                porComando.get(dados.comando).add(dados.estado);
            }
        } else if (m.senderUid === 'MESTRE') {
            simuladas.add(ficha.id);
        }
    }
    const lista = [...comandos.values()];
    return {
        nomes: lista.filter(f => recebidas.has(f.id)).map(f => f.nome),
        simulacoes: lista.filter(f => simuladas.has(f.id)).map(f => f.nome),
        pendentes: lista.filter(f => !recebidas.has(f.id)).map(f => f.nome)
    };
}

const catalogo = new Map(sons.map(s => [s.id, s]));
const normalizar = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const obter = id => document.getElementById('sp-' + id);

export function cenaValida(cena) {
    return typeof cena?.nome === 'string' && cena.nome.length <= 60
        && Array.isArray(cena.mix) && cena.mix.length > 0 && cena.mix.length <= 32
        && cena.mix.every(p => Array.isArray(p) && catalogo.has(p[0])
            && (p.length === 2 || (p.length === 3 && (p[2] === -1 || periodos.includes(p[2]))))
            && Number.isInteger(p[1]) && p[1] >= 0 && p[1] <= 100);
}

function ler(chave, padrao) {
    try { return JSON.parse(localStorage.getItem(chave)) ?? padrao; }
    catch { return padrao; }
}

export function situacaoAmbiente(e, expirou) {
    if (!e) return expirou ? 'Sem resposta · ficha possivelmente fechada ou offline' : 'Confirmando entrega (até 12 s)';
    if (e.has('terminou')) return 'Reprodução concluída';
    if (e.has('iniciou')) return 'Tocando';
    if (e.has('falhou')) return 'Falha no áudio';
    if (e.has('limite')) return 'Limite de sons atingido';
    if (e.has('mudo')) return 'Sem volume';
    if (e.has('toque')) return 'Aguardando toque para ativar o som';
    return expirou ? 'Recebido sem confirmação de áudio' : 'Carregando áudio';
}

// A ordem dos documentos de uma consulta não é garantida. Resolva as
// paradas antes de iniciar qualquer áudio, inclusive na primeira conexão.
export function enviosAmbiente(registros, ficha, agora = Date.now()) {
    const paradas = new Map(), envios = [];
    for (const msg of registros) {
        if (!ehAmbiente(msg)) continue;
        let cena;
        try { cena = JSON.parse(msg.texto); } catch { continue; }
        if (!cena?.ficha || (ficha && ficha !== cena.ficha)) continue;
        const idade = agora - (msg.criadoEm?.toMillis?.() ?? msg.criadoEmMs);
        if (idade >= 28800000) continue;
        if (cena.pararSom && cena.comando) {
            if (!paradas.has(cena.comando)) paradas.set(cena.comando, []);
            paradas.get(cena.comando).push(cena);
        } else if (cenaValida(cena)) envios.push({ msg, cena, idade });
    }
    for (const { msg, cena } of envios) {
        const ordens = paradas.get(msg.id);
        if (ordens) cena.mix = cena.mix.filter(([som]) =>
            !ordens.some(p => p.ficha === cena.ficha && p.pararSom === som));
    }
    return envios.sort((a, b) => a.msg.criadoEmMs - b.msg.criadoEmMs);
}

export function criarSoundPads(publicar, confirmar, recarregar, pararSom) {
    const grade = obter('grade'), cat = obter('cat'), busca = obter('busca');
    const nome = obter('nome'), salvas = obter('salvas'), previa = obter('previa');
    const alvo = obter('alvo'), fichas = obter('fichas'), enviar = obter('enviar'), parar = obter('parar');
    const volume = obter('volume'), mudo = obter('mudo'), aviso = obter('aviso');
    let destinos = [], chave, cenas = [], timer, prazo, expirou = false, ocupado = false;
    const ativar = obter('ativar'), retorno = obter('recibos');
    let comandos = new Map(), registrosAtuais = [], carregando = false;
    const recebidos = new Map(), monitorados = new Map();
    let emTransmissao = new Map(), vencimento;
    const painelAoVivo = obter('transmitidos');
    function sincronizarPainel(registros) {
        const ambiente = registros.filter(registroAmbiente);
        recibos(ambiente);
        const grupos = new Map(), porComando = new Map();
        const envios = enviosAmbiente(ambiente);
        const alvos = new Map(envios.map(({ msg, cena }) =>
            [msg.id, { id: cena.ficha, uid: msg.recipientUid }]));
        recebimentos(alvos, registrosAtuais, new Map(), porComando);
        let proximo = Infinity;
        for (const { msg, cena, idade } of envios) {
            const recibo = porComando.get(msg.id);
            if (recibo?.has('terminou')) continue;
            for (const [som, , t] of cena.mix) {
                const item = catalogo.get(som);
                if (item.faltando) continue;
                const umaVez = (t ?? padrao(item)) === 0;
                const duracao = umaVez && !recibo?.has('toque') ? 300000 : 28800000;
                if (idade >= duracao) continue;
                proximo = Math.min(proximo, duracao - Math.max(idade, 0));
                const canal = (cena.avulso ? 'extra:' : 'monitor:') + som;
                const lote = msg.criadoEmMs + ':' + canal;
                if (!grupos.has(lote)) grupos.set(lote, {
                    som, canal, nome: cena.avulso ? 'Avulso' : cena.nome, envios: []
                });
                grupos.get(lote).envios.push({ comando: msg.id, ficha: cena.ficha, uid: msg.recipientUid });
            }
        }
        clearTimeout(vencimento);
        if (Number.isFinite(proximo)) vencimento = setTimeout(() => sincronizarPainel(ambiente), proximo + 100);
        // Mensagens de rádio não devem substituir o botão durante um toque.
        const alterou = grupos.size !== emTransmissao.size || [...grupos].some(([id, grupo]) => {
            const anterior = emTransmissao.get(id);
            return !anterior || anterior.envios.length !== grupo.envios.length ||
                grupo.envios.some((e, i) => e.comando !== anterior.envios[i].comando);
        });
        emTransmissao = grupos;
        if (alterou) mostrarTransmissoes();
    }
    function mostrarTransmissoes() {
        const linhas = [];
        for (const [lote, grupo] of emTransmissao) {
            const { som, nome, envios } = grupo;
            const linha = document.createElement('div');
            linha.dataset.som = som;
            const rotulo = document.createElement('span'), detalhe = document.createElement('small');
            rotulo.textContent = catalogo.get(som).nome;
            detalhe.textContent = nome + ' · ' + envios.length + (envios.length === 1 ? ' ficha' : ' fichas');
            rotulo.append(detalhe);
            const botao = document.createElement('button');
            botao.type = 'button';
            botao.textContent = '■ Parar';
            botao.setAttribute('aria-label', 'Parar ' + catalogo.get(som).nome + ' · ' + detalhe.textContent);
            botao.onclick = () => interromper(lote);
            linha.append(rotulo, botao);
            linhas.push(linha);
        }
        painelAoVivo.replaceChildren(...linhas);
        obter('no-ar').hidden = !linhas.length;
    }
    async function interromper(lote) {
        const grupo = emTransmissao.get(lote);
        if (ocupado || !grupo || !chave) return;
        const { som, canal, envios } = grupo;
        const sessao = chave;
        ocupado = enviar.disabled = parar.disabled = true;
        status('Parando ' + catalogo.get(som).nome + '…');
        try {
            await pararSom(som, envios);
            if (chave !== sessao) return;
            if (envios.some(e => monitorados.get(canal)?.has(e.comando))) {
                mixer.remover(canal, true);
                monitorados.delete(canal);
            }
            emTransmissao.delete(lote);
            mostrarTransmissoes();
            if (envios.some(e => comandos.has(e.comando)) &&
                ![...emTransmissao.values()].some(g => g.envios.some(e => comandos.has(e.comando)))) {
                comandos.clear();
                recibos(registrosAtuais);
            }
            status(catalogo.get(som).nome + ' · Parada enviada para ' + envios.length +
                (envios.length === 1 ? ' ficha.' : ' fichas.'));
        } catch (erro) { status('Falha ao parar o som. ' + erro.message); }
        finally { ocupado = parar.disabled = false; enviar.disabled = carregando; }
    }
    function recibos(registros) {
        registrosAtuais = registros.filter(r => r.grupoId === RECIBO);
        retorno.hidden = !comandos.size;
        if (retorno.hidden) return;
        const estados = new Map();
        const { nomes, simulacoes } = recebimentos(comandos, registrosAtuais, estados);
        const detalhes = [];
        for (const f of comandos.values()) {
            const e = estados.get(f.id);
            if (!e && simulacoes.includes(f.nome)) continue;
            detalhes.push(situacaoAmbiente(e, expirou) + ' · ' + f.nome);
            if (e?.has('falhou') && e.has('iniciou')) detalhes.push('Falha em parte da cena · ' + f.nome);
        }
        retorno.textContent = [
            'Receberam ' + nomes.length + ' de ' + comandos.size + (nomes.length ? ' · ' + nomes.join(', ') : ''),
            ...detalhes,
            simulacoes.length ? 'Simulação do Mestre · ' + simulacoes.join(', ') : '',
        ].filter(Boolean).join('\n');
    }
    const mix = new Map(), niveis = new Map(), tempos = new Map();
    const tempo = id => tempos.get(id) ?? padrao(catalogo.get(id));
    const faixasDaCena = () => [...mix].map(([id, valor]) => [id, valor, tempo(id)]);
    const curto = t => t === -1 ? 'Contínua' : !t ? '1 vez' : t < 60 ? t + ' s' : t / 60 + ' min';
    const janela = document.createElement('dialog');
    janela.id = 'sp-tempos';
    janela.setAttribute('aria-labelledby', 'sp-titulo-tempos');
    janela.innerHTML = '<header><strong id="sp-titulo-tempos"></strong><button type="button" aria-label="Fechar programação">×</button></header><p>Pausa após o fim do som</p><div></div>';
    document.body.append(janela);
    janela.querySelector('button').onclick = () => janela.close();
    function programar(id, t) {
        tempos.set(id, t);
        mixer.programar(id, t);
        atualizar();
    }
    function abrirTempos(som) {
        janela.querySelector('strong').textContent = som.nome;
        const lista = janela.querySelector('div');
        lista.replaceChildren();
        for (const t of [0, -1, ...periodos.slice(1)]) {
            const botao = document.createElement('button');
            botao.type = 'button';
            botao.dataset.tempo = t;
            botao.textContent = t === 0 ? 'Sem repetição' : t === -1 ? 'Contínua'
                : 'A cada ' + (t < 60 ? t + ' segundos' : t === 60 ? '1 minuto' : t / 60 + ' minutos');
            botao.setAttribute('aria-pressed', String(tempo(som.id) === t));
            botao.onclick = () => {
                programar(som.id, t);
                janela.close();
            };
            lista.append(botao);
        }
        janela.showModal();
        lista.querySelector('[aria-pressed=true]').focus();
    }
    const status = texto => { obter('estado').textContent = texto; };
    function avisar(texto) {
        aviso.textContent = texto;
        aviso.hidden = false;
        clearTimeout(timer);
        timer = setTimeout(() => { aviso.hidden = true; }, 4600);
    }
    const monitor = obter('monitor');
    let escutar = ler('monitor-soundpads-v1', true) !== false;
    const mixer = criarMixer(catalogo, atualizar, texto => chave ? status(texto) : avisar(texto), bloqueado => {
        ativar.hidden = !bloqueado;
        if (bloqueado) {
            aviso.hidden = true;
            document.querySelector('.wt-painel').close();
        }
    });
    function ajustarMonitor() {
        monitor.setAttribute('aria-pressed', String(escutar));
        monitor.querySelector('span').textContent = escutar ? 'Monitor ligado' : 'Monitor desligado';
        mixer.monitor(escutar);
        indicarMonitor();
    }
    function indicarMonitor() {
        const sons = [...mixer.ativos.values()].filter(f => f.monitor);
        obter('escuta-info').textContent = !sons.length ? 'Ouça no painel o que transmitir.'
            : (escutar ? 'No painel · ' : 'Sem retorno local · ') + sons.map(f => catalogo.get(f.somId).nome).join(' + ');
    }
    monitor.onclick = () => {
        escutar = !escutar;
        mixer.liberar();
        ajustarMonitor();
        atualizar();
        try { localStorage.setItem('monitor-soundpads-v1', JSON.stringify(escutar)); } catch {}
    };
    ajustarMonitor();
    ativar.onclick = mixer.liberar;
    document.addEventListener('pointerup', () => { if (recebidos.size) mixer.liberar(); });
    const preferencias = ler('volume-ambiente-v1', {});
    volume.value = preferencias.volume ?? 65;
    let silenciado = preferencias.mudo === true;
    function ajustar() {
        mixer.volume(silenciado ? 0 : volume.valueAsNumber / 100);
        volume.previousElementSibling.textContent = volume.value + '%';
        mudo.textContent = silenciado ? 'Ativar' : 'Silenciar';
        mudo.setAttribute('aria-pressed', String(silenciado));
        try {
            localStorage.setItem('volume-ambiente-v1', JSON.stringify({ volume: volume.value, mudo: silenciado }));
        } catch {}
    }
    ajustar();
    volume.oninput = ajustar;
    mudo.onclick = () => { silenciado = !silenciado; ajustar(); };

    const montagem = obter('montagem'), listaMix = obter('mix'), ativos = obter('ativos');
    const abas = obter('abas');
    let favoritos = new Set(), chaveFavoritos;
    function ouvindo(id) {
        return mixer.ativos.has(id) || (escutar && (mixer.ativos.has('monitor:' + id) || mixer.ativos.has('extra:' + id)));
    }
    function sincronizar(linha) {
        const id = linha.dataset.id, som = catalogo.get(id);
        if (!som || som.faltando) return;
        const ativo = mixer.ativos.has(id), incluido = mix.has(id), t = tempo(id);
        linha.classList.toggle('sp-tocando', ouvindo(id));
        const play = linha.querySelector('.sp-play');
        play.textContent = ativo ? '■' : '▶';
        const repetir = linha.querySelector('.sp-repetir');
        repetir.title = t ? 'Desligar repetição' : 'Repetir continuamente';
        repetir.setAttribute('aria-pressed', String(t !== 0));
        linha.querySelector('small').textContent = curto(t);
        linha.querySelector('.sp-tempo').setAttribute('aria-label', 'Programar ' + som.nome + ' · ' + curto(t));
        const estrela = linha.querySelector('.sp-favorito');
        estrela.textContent = favoritos.has(id) ? '★' : '☆';
        const add = linha.querySelector('.sp-add');
        if (add) add.textContent = incluido ? '✓' : '+';
        for (const [botao, estado, acao] of [
            [play, ativo, ativo ? 'Parar' : 'Ouvir'],
            [estrela, favoritos.has(id), favoritos.has(id) ? 'Desfavoritar' : 'Favoritar'],
            [add, incluido, incluido ? 'Remover da cena' : 'Incluir na cena']
        ]) {
            if (!botao) continue;
            botao.setAttribute('aria-pressed', String(estado));
            botao.title = acao + ' ' + som.nome;
            botao.setAttribute('aria-label', botao.title);
        }
    }
    function atualizar() {
        indicarMonitor();
        const faixas = [...mixer.ativos.values()];
        const emPrevia = faixas.some(f => !f.monitor);
        const n = new Set(faixas.filter(f => !f.monitor || escutar).map(f => f.somId)).size;
        previa.textContent = emPrevia ? '■ Fim da prévia' : '▶ Prévia';
        previa.setAttribute('aria-pressed', String(emPrevia));
        ativos.textContent = n === 1 ? '1 ativo' : n + ' ativos';
        ativos.setAttribute('aria-label', 'Mostrar sons ativos · ' + n);
        ativos.classList.toggle('sp-ligado', n > 0);
        if (cat.value === 'Tocando') listarSons();
        for (const linha of grade.children) sincronizar(linha);
        if (montagem.open) for (const linha of listaMix.children) sincronizar(linha);
    }

    const biblioteca = document.createElement('dialog');
    biblioteca.id = 'sp-biblioteca';
    biblioteca.setAttribute('aria-labelledby', 'sp-titulo-lista');
    biblioteca.innerHTML = '<header><strong id="sp-titulo-lista">Cenas salvas</strong><button type="button" aria-label="Fechar">×</button></header><div></div><button type="button" id="sp-nova">+ Nova cena</button>';
    const pergunta = document.createElement('dialog');
    pergunta.id = 'sp-pergunta';
    pergunta.setAttribute('aria-labelledby', 'sp-titulo-excluir');
    pergunta.setAttribute('aria-describedby', 'sp-detalhe');
    pergunta.innerHTML = '<strong id="sp-titulo-excluir"></strong><p id="sp-detalhe"></p><div><button type="button" autofocus>Cancelar</button><button type="button" class="sp-excluir">Excluir</button></div>';
    document.body.append(biblioteca, pergunta);
    biblioteca.querySelector('header button').onclick = () => biblioteca.close();
    function lerCenas() {
        const locais = chave ? ler(chave, []) : [];
        return Array.isArray(locais) ? locais.filter(cenaValida) : [];
    }
    salvas.onclick = () => {
        cenas = lerCenas();
        listar();
        biblioteca.showModal();
    };
    obter('nova').onclick = () => abrirCena();
    function perguntar(titulo, detalhe, acao) {
        pergunta.querySelector('strong').textContent = titulo;
        obter('detalhe').textContent = detalhe;
        const [cancelar, excluir] = pergunta.querySelectorAll('button');
        cancelar.onclick = () => pergunta.close();
        excluir.onclick = () => {
            pergunta.close();
            acao();
        };
        pergunta.showModal();
    }
    function lixeira(rotulo, acao) {
        const botao = document.createElement('button');
        botao.type = 'button';
        botao.className = 'sp-excluir';
        botao.title = rotulo;
        botao.setAttribute('aria-label', rotulo);
        botao.innerHTML = '<i class="fa-solid fa-trash-can" aria-hidden="true"></i>';
        botao.onclick = acao;
        return botao;
    }
    function selecionar(id) {
        if (mix.has(id)) {
            return perguntar('Excluir som da cena?', 'Retirar “' + catalogo.get(id).nome + '” da montagem? O som continua no catálogo.', () => {
                mix.delete(id);
                mixer.remover(id);
                mostrarMix();
                status('Som retirado da montagem. Salve a cena para guardar a alteração.');
            });
        }
        if (mix.size >= mixer.limite()) return status('Limite de ' + mixer.limite() + ' sons na cena.');
        mix.set(id, niveis.get(id) ?? 70);
        mostrarMix();
    }
    function mostrarMix() {
        obter('contagem').textContent = mix.size === 1 ? '1 som na cena' : mix.size + ' sons na cena';
        const topo = listaMix.scrollTop;
        listaMix.replaceChildren();
        if (montagem.open) {
            for (const id of mix.keys()) listaMix.append(cartao(catalogo.get(id), true));
            if (!mix.size) listaMix.textContent = 'Use + no catálogo para incluir sons.';
            listaMix.scrollTop = topo;
        }
        atualizar();
    }
    montagem.ontoggle = mostrarMix;

    function favoritar(id) {
        if (!chaveFavoritos) return status('Aguarde a conexão com a Central.');
        if (favoritos.has(id)) favoritos.delete(id);
        else favoritos.add(id);
        try { localStorage.setItem(chaveFavoritos, JSON.stringify([...favoritos])); }
        catch { status('Não foi possível guardar os favoritos neste navegador.'); }
        if (cat.value === 'Favoritos') listarSons();
        atualizar();
    }

    function cartao(som, naCena = false) {
        const { id } = som;
        const linha = document.createElement('div');
        linha.dataset.id = id;
        linha.setAttribute('role', 'listitem');
        linha.innerHTML = `<strong><i aria-hidden="true" class="fa-solid fa-${som.icone}"></i> ${som.nome}</strong>
            <button type="button" class="sp-favorito"></button>
            <button type="button" class="sp-avulso" title="Transmitir ${som.nome}" aria-label="Transmitir ${som.nome} agora"><i class="fa-solid fa-tower-broadcast" aria-hidden="true"></i></button>
            <button type="button" class="sp-play"></button>
            <button type="button" class="sp-repetir" aria-label="Repetir ${som.nome}">
                <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M21 4v6h-6M3 20v-6h6M21 10A9 9 0 0 0 5 6M3 14a9 9 0 0 0 16 4"/></svg>
            </button>
            <button type="button" class="sp-tempo" aria-haspopup="dialog">
                <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></svg><small></small>
            </button>
            <label><i class="fa-solid fa-volume-high" aria-hidden="true"></i><input type="range" min="0" max="100" aria-label="Volume de ${som.nome}"><span></span></label>`;
        if (naCena) linha.append(lixeira('Excluir ' + som.nome + ' da cena', () => selecionar(id)));
        else {
            const add = document.createElement('button');
            add.type = 'button';
            add.className = 'sp-add';
            add.onclick = () => selecionar(id);
            linha.append(add);
        }
        if (som.faltando) {
            linha.querySelector('label').replaceChildren('Indisponível');
            for (const botao of linha.querySelectorAll('button')) {
                botao.disabled = true;
                botao.textContent = '–';
            }
            return linha;
        }
        linha.querySelector('.sp-avulso').onclick = () => transmitir(false, id);
        linha.querySelector('.sp-favorito').onclick = () => favoritar(id);
        linha.querySelector('.sp-repetir').onclick = () => programar(id, tempo(id) ? 0 : -1);
        linha.querySelector('.sp-tempo').onclick = () => abrirTempos(som);
        const nivel = linha.querySelector('input');
        exibirVolume(linha, niveis.get(id) ?? 70);
        nivel.oninput = () => {
            const valor = nivel.valueAsNumber;
            niveis.set(id, valor);
            if (mix.has(id)) mix.set(id, valor);
            mixer.ajustarFaixa(id, valor);
            exibirVolume(linha, valor);
            const outra = (naCena ? grade : listaMix).querySelector('[data-id="' + id + '"]');
            if (outra) exibirVolume(outra, valor);
        };
        linha.querySelector('.sp-play').onclick = () => {
            if (mixer.ativos.has(id)) mixer.remover(id, true);
            else mixer.tocar(id, nivel.valueAsNumber, tempo(id));
        };
        return linha;
    }
    function exibirVolume(linha, valor) {
        linha.querySelector('input').value = valor;
        linha.querySelector('label span').textContent = valor + '%';
    }

    const categorias = ['Todos', 'Tocando', ...new Set(sons.map(s => s.categoria))];
    let inicio = 0, porPagina = 1, quantidade = 32;
    for (const categoria of [...categorias, 'Favoritos']) {
        cat.add(new Option(categoria === 'Todos' ? 'Todas as categorias' : categoria, categoria));
        const aba = document.createElement('button');
        aba.type = 'button';
        aba.textContent = (categoria === 'Favoritos' ? '★ ' : categoria === 'Tocando' ? '▶ ' : '') + categoria;
        if (categoria === 'Favoritos') {
            aba.title = 'Favoritos';
            aba.setAttribute('aria-label', 'Favoritos');
            aba.id = 'sp-favoritos';
        }
        aba.onclick = () => filtrar(categoria);
        abas.append(aba);
    }
    function paginar(indice) {
        inicio = Math.max(0, Math.min(indice, categorias.length - porPagina));
        for (const [i, aba] of Array.from(abas.children).entries()) {
            aba.hidden = i < categorias.length && (i < inicio || i >= inicio + porPagina);
            aba.setAttribute('aria-pressed', String(i === cat.selectedIndex));
        }
        obter('anterior').disabled = inicio === 0;
        obter('proxima').disabled = inicio + porPagina >= categorias.length;
    }
    new ResizeObserver(([entrada]) => {
        const largura = entrada.contentRect.width;
        if (!largura) return;
        const compacto = largura < 400;
        obter('favoritos').textContent = compacto ? '★' : '★ Favoritos';
        porPagina = Math.max(1, Math.floor((largura - (compacto ? 42 : 104)) / (compacto ? 80 : 124)));
        paginar(cat.value === 'Favoritos' ? inicio : Math.floor(cat.selectedIndex / porPagina) * porPagina);
    }).observe(abas);
    obter('anterior').onclick = () => paginar(inicio - porPagina);
    obter('proxima').onclick = () => paginar(inicio + porPagina);
    function filtrar(categoria) {
        cat.value = categoria;
        if (categoria !== 'Favoritos' && (cat.selectedIndex < inicio || cat.selectedIndex >= inicio + porPagina)) {
            inicio = Math.max(0, cat.selectedIndex - Math.floor(porPagina / 2));
        }
        paginar(inicio);
        desenhar();
    }
    ativos.onclick = () => {
        busca.value = '';
        filtrar('Tocando');
    };
    cat.onchange = () => filtrar(cat.value);
    busca.oninput = desenhar;

    function listarSons() {
        const termo = normalizar(busca.value.trim());
        const filtrados = sons.filter(s => {
            if (!normalizar(s.nome).includes(termo)) return false;
            if (cat.value === 'Favoritos') return favoritos.has(s.id);
            if (cat.value === 'Tocando') return ouvindo(s.id);
            return cat.value === 'Todos' || s.categoria === cat.value;
        });
        const topo = grade.scrollTop;
        const presentes = new Map(Array.from(grade.querySelectorAll('[data-id]'), el => [el.dataset.id, el]));
        const itens = filtrados.slice(0, quantidade).map(som => presentes.get(som.id) ?? cartao(som));
        grade.replaceChildren(...itens);
        if (!filtrados.length) {
            grade.textContent = !termo && cat.value === 'Favoritos' ? 'Marque a estrela de um som para encontrá-lo aqui.'
                : !termo && cat.value === 'Tocando' ? 'Nenhum som ativo.' : 'Nenhum som encontrado com esses filtros.';
        }
        if (filtrados.length > quantidade) {
            const mais = document.createElement('button');
            mais.type = 'button';
            mais.textContent = 'Mostrar mais sons';
            mais.onclick = () => {
                quantidade += 32;
                listarSons();
                atualizar();
            };
            grade.append(mais);
        }
        grade.scrollTop = topo;
    }
    function desenhar() {
        quantidade = 32;
        if (cat.value !== 'Tocando') listarSons();
        grade.scrollTop = 0;
        atualizar();
    }
    document.querySelector('[data-trilha-categoria="ambiente"]').addEventListener('click', async () => {
        desenhar();
        if (carregando) return;
        carregando = enviar.disabled = true;
        try { await recarregar(); }
        catch {
            destinos = [];
            fichas.replaceChildren();
            status('Falha ao atualizar fichas. Abra os SoundPads de novo.');
        } finally {
            carregando = false;
            enviar.disabled = ocupado;
        }
    });
    function listar() {
        const lista = biblioteca.querySelector('div');
        lista.replaceChildren();
        if (!cenas.length) lista.textContent = 'Nenhuma cena salva neste navegador.';
        for (const cena of cenas) {
            const linha = document.createElement('div');
            const abrir = document.createElement('button');
            abrir.type = 'button';
            abrir.textContent = cena.nome;
            abrir.onclick = () => abrirCena(cena);
            linha.append(abrir, lixeira('Excluir cena ' + cena.nome, () => {
                perguntar('Excluir cena salva?', 'Excluir “' + cena.nome + '” deste navegador? A montagem atual será mantida.', () => {
                    if (!chave) return;
                    const atuais = lerCenas();
                    const indice = atuais.findIndex(c => c.nome === cena.nome && JSON.stringify(c.mix) === JSON.stringify(cena.mix));
                    if (indice < 0) {
                        biblioteca.close();
                        return status('A lista mudou. Abra as cenas salvas novamente.');
                    }
                    const novas = atuais.filter((_, i) => i !== indice);
                    try { localStorage.setItem(chave, JSON.stringify(novas)); }
                    catch {
                        biblioteca.close();
                        return status('Não foi possível excluir a cena neste navegador.');
                    }
                    cenas = novas;
                    listar();
                    status('Cena excluída · ' + cena.nome);
                });
            }));
            lista.append(linha);
        }
    }
    function abrirCena(cena) {
        biblioteca.close();
        pararPrevia();
        mix.clear();
        niveis.clear();
        tempos.clear();
        montagem.open = false;
        grade.replaceChildren();
        nome.value = cena?.nome || '';
        for (const [id, valor, t] of cena?.mix || []) {
            if (catalogo.get(id).faltando) continue;
            tempos.set(id, t ?? padrao(catalogo.get(id)));
            niveis.set(id, valor);
            mix.set(id, valor);
        }
        mostrarMix();
        desenhar();
        const faltando = cena?.mix.filter(([id]) => catalogo.get(id).faltando).map(([id]) => catalogo.get(id).nome);
        status(faltando?.length ? 'Faixas indisponíveis · ' + faltando.join(', ') : 'Use Prévia para ouvir só neste aparelho.');
    };
    obter('salvar').onclick = () => {
        if (!chave) return status('Aguarde a conexão com a Central.');
        if (!mix.size || !nome.value.trim()) return status('Inclua sons com + e dê um nome à cena.');
        const cena = { nome: nome.value.trim(), mix: faixasDaCena() };
        const novas = [cena, ...lerCenas().filter(c => c.nome !== cena.nome)];
        try { localStorage.setItem(chave, JSON.stringify(novas)); }
        catch { return status('Não foi possível salvar neste navegador.'); }
        cenas = novas;
        listar();
        status('Cena salva neste navegador · ' + cena.nome);
    };
    function pararPrevia() {
        for (const [id, faixa] of mixer.ativos) if (!faixa.monitor) mixer.remover(id, true);
    }
    previa.onclick = () => {
        if ([...mixer.ativos.values()].some(f => !f.monitor)) {
            pararPrevia();
            return status('Prévia encerrada.');
        }
        if (!mix.size) return status('Use + para incluir sons na cena.');
        for (const faixa of faixasDaCena().slice(0, mixer.limite())) mixer.tocar(...faixa);
        const quantidade = Math.min(mix.size, mixer.limite());
        status('Prévia local · ' + quantidade + (quantidade === 1 ? ' som' : ' sons'));
    };
    alvo.onchange = () => { fichas.hidden = alvo.value === 'todas'; };
    async function transmitir(fim, avulso) {
        if (ocupado || (!fim && carregando)) return;
        if (!fim) mixer.liberar();
        const selecionadas = new Set([...fichas.querySelectorAll(':checked')].map(el => el.value));
        const lista = alvo.value === 'todas' ? destinos : destinos.filter(f => selecionadas.has(f.id));
        if (!fim && !lista.length) return status('Selecione ao menos uma ficha vinculada.');
        if (!fim && !avulso && !mix.size) return status('Adicione sons com + antes de transmitir.');
        if (!fim && !avulso && mix.size > mixer.limite()) return status('No modo leve, selecione até quatro sons.');
        const cena = avulso
            ? { avulso: true, nome: catalogo.get(avulso).nome, mix: [[avulso, niveis.get(avulso) ?? 70, tempo(avulso)]] }
            : { nome: nome.value.trim() || 'Ambiente da mesa', mix: faixasDaCena() };
        ocupado = enviar.disabled = parar.disabled = true;
        status(fim ? 'Encerrando…' : 'Transmitindo…');
        try {
            const sessao = chave;
            const enviados = await publicar(fim ? [] : lista, cena);
            if (!sessao || chave !== sessao) return;
            comandos = enviados;
            clearTimeout(prazo);
            expirou = false;
            if (!fim) prazo = setTimeout(() => {
                expirou = true;
                recibos(registrosAtuais);
            }, 12000);
            recibos(registrosAtuais);
            if (!avulso) {
                monitorados.clear();
                mixer.parar(fim);
            }
            else mixer.remover(avulso);
            status(fim ? 'Ambiente encerrado.' : cena.nome + ' · Enviado para ' + lista.length + (lista.length === 1 ? ' ficha.' : ' fichas.'));
            if (!fim) for (const [id, valor, t] of cena.mix) {
                const canal = (avulso ? 'extra:' : 'monitor:') + id;
                monitorados.set(canal, new Set(enviados.keys()));
                mixer.tocar(id, valor, t, { chave: canal, monitor: true });
            }
        } catch (erro) { status('Falha no envio. ' + erro.message); }
        finally { ocupado = parar.disabled = false; enviar.disabled = carregando; }
    }
    enviar.onclick = () => transmitir(false);
    parar.onclick = () => transmitir(true);

    function encerrar() {
        for (const r of recebidos.values()) clearTimeout(r.timer);
        recebidos.clear();
        mixer.parar();
        aviso.hidden = true;
        obter('cena').textContent = '';
    }
    return {
        sincronizarPainel,
        destinos(lista, uid) {
            chave = 'cenas-ambiente-v1:' + uid;
            chaveFavoritos = 'favoritos-ambiente-v1:' + uid;
            const salvos = ler(chaveFavoritos, []);
            favoritos = new Set(Array.isArray(salvos) ? salvos.filter(id => catalogo.has(id)) : []);
            if (cat.value === 'Favoritos') desenhar();
            else atualizar();
            cenas = lerCenas();
            destinos = lista.sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
            const marcadas = new Set([...fichas.querySelectorAll(':checked')].map(el => el.value));
            fichas.replaceChildren();
            for (const f of destinos) {
                const label = document.createElement('label'), input = document.createElement('input');
                input.type = 'checkbox';
                input.value = f.id;
                input.checked = marcadas.has(f.id);
                label.append(input, ' ' + f.nome);
                fichas.append(label);
            }
        },
        receber(registros, ficha, aoVivo = false) {
            const atuais = new Map();
            for (const envio of enviosAmbiente(registros, ficha)) {
                const { msg, cena } = envio;
                if (!cena.avulso) atuais.clear();
                if (cena.mix.length) atuais.set(msg.id, envio);
            }
            // Snapshots incluem a cena inteira. Só iniciar comandos realmente novos.
            for (const [id, anterior] of recebidos) {
                if (!atuais.has(id)) {
                    clearTimeout(anterior.timer);
                    anterior.retirar();
                }
            }
            for (const [id, { msg, cena, idade }] of atuais) {
                const anterior = recebidos.get(id);
                if (anterior) {
                    for (const [som, k] of anterior.chaves) {
                        if (cena.mix.some(([outro]) => outro === som)) continue;
                        mixer.remover(k, true);
                        anterior.chaves.delete(som);
                    }
                    continue;
                }
                const faixas = cena.mix.filter(([som, , t]) => !catalogo.get(som).faltando &&
                    (aoVivo || idade < 15000 || (t ?? padrao(catalogo.get(som))) !== 0));
                const chaves = new Map();
                const retirar = () => {
                    recebidos.delete(id);
                    for (const k of chaves.values()) mixer.remover(k, true);
                    if (!recebidos.size) encerrar();
                };
                recebidos.set(id, { retirar, chaves, timer: setTimeout(retirar, 28800000 - Math.max(idade, 0)), cena });
                if (!faixas.length) continue;
                avisar((cena.avulso ? 'Som · ' : 'Ambiente · ') + cena.nome);
                const enviados = new Set();
                const relatar = estado => {
                    if (enviados.has(estado)) return;
                    enviados.add(estado);
                    confirmar(msg, ficha, estado).catch(() => {
                        enviados.delete(estado);
                        avisar('Falha ao confirmar o recebimento.');
                    });
                };
                relatar('recebido');
                for (const [som, valor, t] of faixas.slice(0, mixer.limite())) {
                    const k = cena.avulso ? 'extra:' + som : som;
                    chaves.set(som, k);
                    mixer.tocar(som, valor, t, { chave: k, relatar });
                }
            }
            obter('cena').textContent = recebidos.values().next().value?.cena.nome || '';
        },
        limpar() {
            pergunta.close();
            biblioteca.close();
            janela.close();
            encerrar();
            clearTimeout(prazo);
            clearTimeout(vencimento);
            monitorados.clear();
            emTransmissao.clear();
            mostrarTransmissoes();
            comandos.clear();
            recibos([]);
            chave = chaveFavoritos = null;
            favoritos.clear();
            montagem.open = false;
            grade.replaceChildren();
            busca.value = '';
            cat.selectedIndex = 0;
            paginar(0);
            destinos = [];
            cenas = [];
            mix.clear();
            niveis.clear();
            tempos.clear();
            nome.value = '';
            fichas.replaceChildren();
            listar();
            mostrarMix();
        }
    };
}
