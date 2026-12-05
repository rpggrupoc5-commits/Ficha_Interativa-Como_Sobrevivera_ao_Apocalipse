export const GRUPO_TRILHA = 'trilha_radio_v1';
export const GRUPO_PLAYLIST = 'playlist_radio_v1';
const LIMITE_FAIXAS = 30;
const VALIDADE_TRILHA = 8 * 60 * 60 * 1000;
export const ID_AUDIO = /^a_[a-f0-9]{32}$/;
export const MAX_AUDIO = 20 * 1024 * 1024;
export const TAMANHO_PARTE = 480 * 1024;
export const FORMATOS_AUDIO = new Map([
    ['mp3', 'audio/mpeg'], ['wav', 'audio/wav'], ['ogg', 'audio/ogg'],
    ['m4a', 'audio/mp4'], ['aac', 'audio/aac'], ['flac', 'audio/flac'], ['opus', 'audio/ogg']
]);

export function formatoAudio(arquivo) {
    const extensao = arquivo.name.split('.').at(-1)?.toLowerCase();
    const tipo = FORMATOS_AUDIO.get(extensao);
    if (!tipo) throw new Error('Formato não aceito: ' + arquivo.name + '. Use um arquivo de áudio válido.');
    if (arquivo.size < 1 || arquivo.size > MAX_AUDIO) throw new Error(arquivo.name + ' precisa ter até 20 MB.');
    return tipo;
}

export function ehRegistroDaTrilha(doc) {
    return doc.senderUid === 'MESTRE' && [GRUPO_TRILHA, GRUPO_PLAYLIST].includes(doc.grupoId);
}

function decodificar(doc) {
    try { return JSON.parse(doc.texto); } catch { return null; }
}

function horario(doc) {
    return doc.criadoEm?.toMillis?.() ?? Number(doc.criadoEmMs || 0);
}

function maisRecente(a, b) {
    return horario(b) - horario(a) || String(b.id).localeCompare(String(a.id));
}

export function trilhasMaisRecentes(lista) {
    const porDestinatario = new Map();
    for (const doc of lista.filter(doc => ehRegistroDaTrilha(doc) && doc.grupoId === GRUPO_TRILHA).sort(maisRecente)) {
        if (porDestinatario.has(doc.recipientUid)) continue;
        const dados = decodificar(doc);
        if (!dados || typeof dados.sessao !== 'string' || !['tocando', 'pausado', 'parado'].includes(dados.modo)) continue;
        if (dados.modo !== 'parado' && (typeof dados.audio !== 'string' || !ID_AUDIO.test(dados.audio) || !Number.isFinite(dados.posicao) || dados.posicao < 0)) continue;
        porDestinatario.set(doc.recipientUid, {
            ...dados, id: doc.id, uid: doc.recipientUid, horario: horario(doc),
            expirou: Date.now() - horario(doc) > VALIDADE_TRILHA
        });
    }
    return porDestinatario;
}

function posicaoAtual(sinal) {
    return (sinal.posicao || 0) + (sinal.modo === 'tocando' ? Math.max(0, Date.now() - sinal.horario) / 1000 : 0);
}

function montarPlayer(painel, baixarAudio, aoTerminar = () => {}) {
    const janela = painel.querySelector('[data-trilha-player]');
    const status = painel.querySelector('[data-trilha-player-status]');
    const controleVolume = painel.querySelector('[data-trilha-volume]');
    const audio = document.createElement('audio');
    audio.controls = true;
    audio.preload = 'auto';
    audio.setAttribute('aria-label', 'Reproduzir trilha');
    janela.replaceChildren(audio);
    let sinal = null, faixa = '', url = '', versao = 0, pedido = '';
    let permitir = false;

    try { controleVolume.value = localStorage.getItem('volume-trilha-radio') ?? controleVolume.defaultValue; } catch {}
    function ajustarVolume() {
        audio.volume = Number(controleVolume.value) / 100;
        try { localStorage.setItem('volume-trilha-radio', controleVolume.value); } catch {}
    }
    ajustarVolume();
    controleVolume.addEventListener('input', ajustarVolume);

    function liberar() {
        versao++;
        pedido = '';
        faixa = '';
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
        if (url) URL.revokeObjectURL(url);
        url = '';
    }

    function sincronizar(forcar = false) {
        if (!permitir || !sinal || faixa !== sinal.audio || audio.readyState < 1) return;
        const posicao = posicaoAtual(sinal);
        const proximaPosicao = forcar && sinal.posicao === 0 && posicao <= 3 ? 0 : posicao;
        const duracao = Number.isFinite(audio.duration) ? audio.duration : Infinity;
        if (forcar || Math.abs(audio.currentTime - proximaPosicao) > 2) {
            audio.currentTime = Math.max(0, Math.min(proximaPosicao, duracao));
        }
        if (sinal.modo !== 'tocando') {
            audio.pause();
            return;
        }
        if (proximaPosicao >= duracao) return;
        const atual = sinal;
        audio.play().catch(erro => {
            if (atual !== sinal || erro.name === 'AbortError') return;
            status.textContent = erro.name === 'NotAllowedError'
                ? 'Toque em Play para liberar o áudio neste navegador.'
                : 'Não foi possível reproduzir esse formato neste navegador.';
        });
    }

    audio.addEventListener('loadedmetadata', () => sincronizar(true));
    audio.addEventListener('playing', () => { status.textContent = ''; });
    audio.addEventListener('error', () => {
        if (faixa) status.textContent = 'O arquivo não pôde ser reproduzido neste navegador.';
    });
    audio.addEventListener('ended', () => {
        if (sinal?.modo === 'tocando' && sinal.audio === faixa) aoTerminar(sinal);
    });

    async function preparar() {
        if (!permitir || !sinal || !sinal.audio || pedido === sinal.audio) return;
        if (faixa === sinal.audio) { sincronizar(); return; }
        liberar();
        const id = pedido = sinal.audio;
        const tentativa = versao;
        status.textContent = 'Carregando áudio…';
        try {
            const blob = await baixarAudio(id);
            if (tentativa !== versao || !permitir || sinal?.audio !== id) return;
            faixa = id;
            url = URL.createObjectURL(blob);
            audio.src = url;
            status.textContent = '';
        } catch (erro) {
            if (tentativa === versao) {
                status.textContent = 'Não foi possível carregar a faixa. Confira a conexão e tente retomar.';
                console.error('Falha ao abrir a faixa:', erro);
            }
        } finally {
            if (tentativa === versao) pedido = '';
        }
    }

    return {
        atualizar(proximo, ativo) {
            const mudouSessao = sinal && proximo?.sessao !== sinal.sessao;
            sinal = proximo;
            permitir = ativo;
            janela.hidden = !proximo || proximo.modo === 'parado' || !ativo;
            if (janela.hidden) {
                if (faixa || pedido) liberar();
                status.textContent = '';
                return;
            }
            if (mudouSessao && faixa === proximo.audio) sincronizar(true);
            else preparar();
        },
        retomar() { preparar(); }
    };
}

export function configurarTrilhaJogador(painel, { mudarDock, abrirChat, indicar, baixarAudio }) {
    const texto = painel.querySelector('[data-trilha-jogador-status]');
    const ouvir = painel.querySelector('[data-trilha-ouvir]');
    const fechar = painel.querySelector('[data-trilha-fechar-player]');
    const player = montarPlayer(painel, baixarAudio);
    let sinal = null, playerAberto = false, pausaLocal = false;

    function exibir() {
        painel.hidden = !sinal;
        painel.toggleAttribute('data-trilha-aceita', playerAberto);
        if (sinal) texto.textContent = sinal.modo === 'pausado' ? 'O Mestre pausou a trilha.' : 'Trilha do Mestre.';
        ouvir.textContent = !playerAberto ? 'Reabrir player' : pausaLocal ? 'Retomar trilha' : 'Pausar trilha';
        ouvir.disabled = sinal?.modo === 'pausado' && !playerAberto;
        indicar(Boolean(sinal));
        mudarDock(playerAberto && Boolean(sinal));
    }

    ouvir.addEventListener('click', () => {
        if (!sinal) return;
        if (!playerAberto) {
            playerAberto = true;
            pausaLocal = false;
            player.atualizar(sinal, true);
        } else if (pausaLocal) {
            pausaLocal = false;
            player.atualizar(sinal, true);
            player.retomar();
        } else {
            pausaLocal = true;
            player.atualizar({ ...sinal, modo: 'pausado' }, true);
        }
        painel.toggleAttribute('data-trilha-pausa-local', pausaLocal);
        exibir();
    });

    fechar.addEventListener('click', () => {
        playerAberto = pausaLocal = false;
        painel.removeAttribute('data-trilha-pausa-local');
        player.atualizar(sinal, false);
        exibir();
    });
    painel.querySelector('[data-trilha-chat]').addEventListener('click', abrirChat);

    return {
        atualizar(proximo) {
            if (!proximo || proximo.expirou || proximo.modo === 'parado') proximo = null;
            if (proximo?.id === sinal?.id) return;
            if (proximo?.sessao !== sinal?.sessao) {
                playerAberto = Boolean(proximo);
                pausaLocal = false;
                painel.removeAttribute('data-trilha-pausa-local');
            }
            sinal = proximo;
            exibir();
            if (playerAberto && pausaLocal) player.atualizar({ ...sinal, modo: 'pausado' }, true);
            else player.atualizar(sinal, playerAberto);
        },
        dockAtivo: () => playerAberto && Boolean(sinal)
    };
}

export function configurarTrilhaMestre(painel, consoleRadio, { enviar, gravarPlaylist, apagarPlaylist, enviarArquivo, baixarAudio, lerNome }) {
    const form = painel.querySelector('form');
    const arquivos = painel.querySelector('[data-trilha-arquivos]');
    const escolha = painel.querySelector('[data-trilha-destino]');
    const listaJogadores = painel.querySelector('[data-trilha-jogadores]');
    const nome = painel.querySelector('[data-trilha-nome]');
    const salvas = painel.querySelector('[data-trilha-playlists]');
    const status = painel.querySelector('[data-trilha-mestre-status]');
    const andamento = consoleRadio.querySelector('[data-trilha-faixa]');
    const iniciar = painel.querySelector('[data-trilha-iniciar]');
    const pausar = consoleRadio.querySelector('[data-trilha-pausar]');
    const proxima = consoleRadio.querySelector('[data-trilha-proxima]');
    const parar = consoleRadio.querySelector('[data-trilha-parar]');
    const excluir = painel.querySelector('[data-trilha-excluir]');
    const fila = painel.querySelector('[data-trilha-fila]');
    const total = painel.querySelector('[data-trilha-total]');
    const filaVazia = painel.querySelector('[data-trilha-fila-vazia]');
    const moldura = consoleRadio.querySelector('[data-trilha-moldura]');
    const tela = consoleRadio.querySelector('[data-trilha-player]');
    const nova = painel.querySelector('[data-trilha-nova]');
    let faixasEditadas = [];
    let nomeCarregado = '';
    let jogadores = [], registros = [], playlists = [], atual = null, ocupado = false;
    const player = montarPlayer(consoleRadio, baixarAudio, sinal => {
        if (ocupado || atual?.sinal.id !== sinal.id) return;
        executar(temProxima() ? avancar : encerrar);
    });

    function destinatarios() {
        return escolha.value === 'todos' ? jogadores.map(jogador => jogador.uid)
            : [...listaJogadores.querySelectorAll('input:checked')].map(campo => campo.value);
    }

    function renderizarFila() {
        fila.replaceChildren();
        filaVazia.hidden = faixasEditadas.length > 0;
        total.textContent = faixasEditadas.length ? '· ' + faixasEditadas.length : '';
        for (const [indice, faixa] of faixasEditadas.entries()) {
            const item = document.createElement('li');
            const nomeFaixa = document.createElement('span');
            nomeFaixa.textContent = (indice + 1) + '. ' + faixa.nome;
            const remover = document.createElement('button');
            remover.type = 'button';
            remover.textContent = 'Remover';
            remover.setAttribute('aria-label', 'Remover faixa ' + (indice + 1));
            remover.addEventListener('click', () => {
                if (ocupado) return;
                faixasEditadas.splice(indice, 1);
                renderizarFila();
                (fila.children[Math.min(indice, fila.children.length - 1)]?.querySelector('button') || arquivos).focus();
            });
            item.append(nomeFaixa, remover);
            fila.append(item);
        }
    }

    arquivos.addEventListener('change', () => {
        const selecionados = [...arquivos.files];
        arquivos.value = '';
        if (!selecionados.length) return;
        executar(() => {
            if (faixasEditadas.length + selecionados.length > LIMITE_FAIXAS) {
                throw new Error('A playlist comporta até ' + LIMITE_FAIXAS + ' faixas.');
            }
            for (const arquivo of selecionados) formatoAudio(arquivo);
            faixasEditadas.push(...selecionados.map(arquivo => ({ nome: arquivo.name, arquivo })));
            renderizarFila();
            status.textContent = 'Faixas na lista: ' + faixasEditadas.length + '.';
        });
    });

    async function lerFaixas() {
        if (!faixasEditadas.length) throw new Error('Selecione pelo menos um arquivo de áudio.');
        const ids = [];
        for (const [indice, faixa] of faixasEditadas.entries()) {
            if (!faixa.id) {
                status.textContent = 'Enviando faixa ' + (indice + 1) + ' de ' + faixasEditadas.length + '…';
                faixa.id = await enviarArquivo(faixa.arquivo);
                delete faixa.arquivo;
            }
            ids.push(faixa.id);
        }
        return ids;
    }

    async function abrirFaixas(ids) {
        return Promise.all(ids.map(async (id, indice) => ({ id, nome: await lerNome(id).catch(() => 'Faixa ' + (indice + 1)) })));
    }

    function temProxima() { return Boolean(atual && atual.indice + 1 < atual.faixas.length); }

    function atualizarBotoes() {
        listaJogadores.hidden = escolha.value !== 'escolher';
        nova.disabled = arquivos.disabled = nome.disabled = ocupado;
        consoleRadio.dataset.trilhaEstado = atual?.sinal.modo || 'espera';
        consoleRadio.hidden = !atual;
        iniciar.disabled = ocupado || !destinatarios().length;
        pausar.disabled = ocupado || !atual;
        pausar.textContent = atual?.sinal.modo === 'pausado' ? 'Retomar para jogadores' : 'Pausar para jogadores';
        proxima.disabled = ocupado || !temProxima();
        parar.disabled = ocupado || !atual;
        excluir.disabled = ocupado || !salvas.value;
        painel.querySelector('[data-trilha-salvar]').disabled = ocupado;
        painel.querySelector('[data-trilha-carregar]').disabled = ocupado || !salvas.value;
        andamento.textContent = atual ? (atual.sinal.modo === 'pausado' ? 'Pausada' : 'No ar') + ' · Faixa ' + (atual.indice + 1) + ' de ' + atual.faixas.length + ' · ' + atual.destinos.length + (atual.destinos.length === 1 ? ' jogador' : ' jogadores') : 'Nenhuma trilha no ar.';
    }

    async function executar(acao) {
        if (ocupado) return;
        ocupado = true;
        status.textContent = '';
        atualizarBotoes();
        try { await acao(); } catch (erro) {
            console.error('Falha na trilha:', erro);
            status.textContent = erro.code ? 'O rádio não conseguiu salvar ou transmitir. Tente de novo.' : erro.message;
        } finally {
            ocupado = false;
            atualizarBotoes();
        }
    }

    async function transmitir(base, modo, indice, posicao) {
        const sinal = { sessao: base.sessao, modo, audio: base.faixas[indice] || '', posicao };
        const ativos = [...trilhasMaisRecentes(registros).values()].filter(doc => !doc.expirou && doc.modo !== 'parado');
        const anteriores = new Set([...(atual?.destinos || []), ...ativos.map(doc => doc.uid)]);
        const comandos = new Map(base.destinos.map(uid => [uid, sinal]));
        for (const uid of anteriores) {
            if (!comandos.has(uid)) comandos.set(uid, { sessao: base.sessao, modo: 'parado', audio: '', posicao: 0 });
        }
        const retorno = await enviar(comandos, registros);
        atual = modo === 'parado' ? null : { ...base, indice, sinal: { ...sinal, id: retorno.id, horario: retorno.horario } };
        player.atualizar(atual?.sinal || null, Boolean(atual));
        moldura.hidden = tela.hidden;
    }

    async function avancar() { if (temProxima()) await transmitir(atual, 'tocando', atual.indice + 1, 0); }
    async function encerrar() { if (atual) await transmitir(atual, 'parado', atual.indice, 0); }

    form.addEventListener('submit', evento => {
        evento.preventDefault();
        executar(async () => {
            const destinos = destinatarios();
            if (!destinos.length) throw new Error('Escolha quem vai ouvir.');
            const faixas = await lerFaixas();
            await transmitir({ sessao: crypto.randomUUID(), destinos, faixas }, 'tocando', 0, 0);
        });
    });
    nova.addEventListener('click', () => {
        faixasEditadas = [];
        nomeCarregado = '';
        arquivos.value = nome.value = salvas.value = '';
        status.textContent = '';
        renderizarFila();
        atualizarBotoes();
        nome.focus();
    });
    escolha.addEventListener('change', atualizarBotoes);
    listaJogadores.addEventListener('change', atualizarBotoes);
    salvas.addEventListener('change', atualizarBotoes);
    proxima.addEventListener('click', () => executar(avancar));
    parar.addEventListener('click', () => executar(encerrar));
    pausar.addEventListener('click', () => executar(async () => {
        if (!atual) return;
        const modo = atual.sinal.modo === 'tocando' ? 'pausado' : 'tocando';
        await transmitir(atual, modo, atual.indice, posicaoAtual(atual.sinal));
    }));
    painel.querySelector('[data-trilha-salvar]').addEventListener('click', () => executar(async () => {
        const rotulo = nome.value.trim();
        if (!rotulo) throw new Error('Dê um nome para a playlist.');
        const chave = rotulo.toLocaleLowerCase('pt-BR');
        const anterior = playlists.find(p => p.nome.toLocaleLowerCase('pt-BR') === chave);
        const novas = await lerFaixas();
        const faixas = anterior && nomeCarregado !== chave ? [...anterior.faixas, ...novas] : novas;
        if (faixas.length > LIMITE_FAIXAS) throw new Error('A playlist comporta até ' + LIMITE_FAIXAS + ' vídeos. Carregue a lista para ajustar os vídeos.');
        await gravarPlaylist({ nome: rotulo, faixas }, anterior?.documento);
        nomeCarregado = chave;
        faixasEditadas = await abrirFaixas(faixas);
        renderizarFila();
        status.textContent = 'Playlist “' + rotulo + '” salva com ' + faixas.length + (faixas.length === 1 ? ' faixa.' : ' faixas.');
    }));
    painel.querySelector('[data-trilha-carregar]').addEventListener('click', () => executar(async () => {
        const playlist = playlists.find(p => p.documento.id === salvas.value);
        if (!playlist) return;
        faixasEditadas = await abrirFaixas(playlist.faixas);
        nome.value = playlist.nome;
        nomeCarregado = playlist.nome.toLocaleLowerCase('pt-BR');
        arquivos.value = '';
        renderizarFila();
        status.textContent = 'Playlist carregada. Escolha quem vai ouvir e clique em Tocar trilha.';
    }));
    excluir.addEventListener('click', () => {
        const playlist = playlists.find(p => p.documento.id === salvas.value);
        if (!playlist || !confirm('Excluir a playlist “'+playlist.nome+'”?')) return;
        executar(async () => {
            await apagarPlaylist(playlist.documento);
            status.textContent = 'Playlist excluída.';
        });
    });

    atualizarBotoes();
    return {
        jogadores(lista) {
            jogadores = lista;
            const marcados = new Set([...listaJogadores.querySelectorAll('input:checked')].map(campo => campo.value));
            listaJogadores.replaceChildren();
            for (const jogador of jogadores) {
                const label = document.createElement('label');
                const input = document.createElement('input');
                input.type = 'checkbox';
                input.value = jogador.uid;
                input.checked = marcados.has(jogador.uid);
                label.append(input, document.createTextNode(jogador.nome || jogador.email || 'Jogador'));
                listaJogadores.append(label);
            }
            if (!jogadores.length) listaJogadores.textContent = 'Nenhum jogador cadastrado.';
            atualizarBotoes();
        },
        atualizar(lista, uid) {
            registros = lista.filter(ehRegistroDaTrilha);
            playlists = registros.filter(doc => doc.grupoId === GRUPO_PLAYLIST && doc.recipientUid === uid)
                .sort(maisRecente).map(doc => ({ ...decodificar(doc), documento: doc }))
                .filter(p => typeof p.nome === 'string' && Array.isArray(p.faixas) && p.faixas.length > 0 && p.faixas.every(id => ID_AUDIO.test(id)));
            const selecionada = salvas.value;
            salvas.replaceChildren(new Option('Playlists salvas', ''), ...playlists.map(p => new Option(p.nome + ' (' + p.faixas.length + (p.faixas.length === 1 ? ' faixa)' : ' faixas)'), p.documento.id)));
            if (playlists.some(p => p.documento.id === selecionada)) salvas.value = selecionada;
            const ativas = [...trilhasMaisRecentes(registros).values()].filter(s => !s.expirou && s.modo !== 'parado');
            if (!atual && !ocupado && ativas.length) {
                const sinal = ativas.sort((a,b) => b.horario - a.horario)[0];
                atual = { sinal, sessao: sinal.sessao, destinos: ativas.filter(s => s.sessao === sinal.sessao).map(s => s.uid), indice: 0, faixas: [sinal.audio] };
                player.atualizar(sinal, true);
                moldura.hidden = tela.hidden;
            }
            atualizarBotoes();
        },
        reiniciar() {
            atual = null;
            registros = [];
            playlists = [];
            faixasEditadas = [];
            nomeCarregado = '';
            nome.value = arquivos.value = '';
            salvas.replaceChildren(new Option('Playlists salvas', ''));
            renderizarFila();
            player.atualizar(null, false);
            moldura.hidden = true;
            atualizarBotoes();
        }
    };
}
