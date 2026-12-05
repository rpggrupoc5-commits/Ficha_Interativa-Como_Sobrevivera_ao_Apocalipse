export const GRUPO_TRILHA = 'trilha_radio_v1';
export const GRUPO_PLAYLIST = 'playlist_radio_v1';
const LIMITE_FAIXAS = 30;
const VALIDADE_TRILHA = 8 * 60 * 60 * 1000;
const ID_VIDEO = /^[\w-]{11}$/;

export function videoDoYoutube(link) {
    try {
        const url = new URL(link.trim());
        if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.port) return null;
        const partes = url.pathname.split('/').filter(Boolean);
        const host = url.hostname.toLowerCase();
        if (host === 'youtu.be') return ID_VIDEO.test(partes[0] || '') ? partes[0] : null;
        if (!['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'www.youtube-nocookie.com'].includes(host)) return null;
        const id = partes[0] === 'watch' ? url.searchParams.get('v')
            : ['shorts', 'live', 'embed', 'v'].includes(partes[0]) ? partes[1] : null;
        return id && ID_VIDEO.test(id) ? id : null;
    } catch { return null; }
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
        if (dados.modo !== 'parado' && (typeof dados.video !== 'string' || !ID_VIDEO.test(dados.video) || !Number.isFinite(dados.posicao) || dados.posicao < 0)) continue;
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

let apiPendente;
function carregarYoutube() {
    if (window.YT?.Player) return Promise.resolve(window.YT);
    if (apiPendente) return apiPendente;
    apiPendente = new Promise((resolver, rejeitar) => {
        const script = document.createElement('script');
        const anterior = window.onYouTubeIframeAPIReady;
        const tempo = setTimeout(falhar, 11000);
        function limpar() {
            clearTimeout(tempo);
            window.onYouTubeIframeAPIReady = anterior;
        }
        function falhar() {
            limpar();
            script.remove();
            rejeitar(new Error('O YouTube não carregou. Confira a conexão e tente de novo.'));
        }
        window.onYouTubeIframeAPIReady = () => {
            limpar();
            resolver(window.YT);
            anterior?.();
        };
        script.src = 'https://www.youtube.com/iframe_api';
        script.async = true;
        script.onerror = falhar;
        document.head.append(script);
    }).catch(erro => { apiPendente = null; throw erro; });
    return apiPendente;
}

function montarPlayer(painel, { aoTerminar = () => {} } = {}) {
    const janela = painel.querySelector('[data-trilha-player]');
    const status = painel.querySelector('[data-trilha-player-status]');
    const controleVolume = painel.querySelector('[data-trilha-volume]');
    let sinal, player, preparando, disponivel = false, aceitou = false, visivel = false, videoAtual = '';
    let versao = 0;
    let reproducaoBloqueada = false;
    try { controleVolume.value = localStorage.getItem('volume-trilha-radio') ?? controleVolume.defaultValue; } catch {}

    function ajustarVolume() {
        player?.setVolume?.(Number(controleVolume.value));
        try { localStorage.setItem('volume-trilha-radio', controleVolume.value); } catch {}
    }
    controleVolume.addEventListener('input', ajustarVolume);

    function destruir() {
        versao++;
        player?.destroy?.();
        player = null;
        preparando = null;
        disponivel = false;
        videoAtual = '';
        janela.replaceChildren();
    }

    function sincronizar() {
        if (!disponivel || !sinal || !player) return;
        const mesmaFaixa = videoAtual === sinal.video;
        if (!visivel || document.hidden || !aceitou || sinal.modo !== 'tocando' || reproducaoBloqueada) {
            player.pauseVideo();
            if (!mesmaFaixa && aceitou) {
                player.cueVideoById({ videoId: sinal.video, startSeconds: posicaoAtual(sinal) });
                videoAtual = sinal.video;
            }
            return;
        }
        const inicio = posicaoAtual(sinal);
        if (!mesmaFaixa) {
            videoAtual = sinal.video;
            player.loadVideoById({ videoId: sinal.video, startSeconds: inicio });
        } else {
            if (Math.abs((player.getCurrentTime() || 0) - inicio) > 2) player.seekTo(inicio, true);
            player.playVideo();
        }
    }

    async function preparar() {
        if (player || preparando || !sinal || !aceitou) return;
        const tentativa = ++versao;
        preparando = carregarYoutube();
        try {
            const youtube = await preparando;
            if (versao !== tentativa || !sinal || !aceitou) return;
            const iframe = document.createElement('iframe');
            const dados = new URLSearchParams({ enablejsapi: '1', playsinline: '1', origin: location.origin });
            iframe.src = 'https://www.youtube.com/embed/' + sinal.video + '?' + dados;
            iframe.title = 'Vídeo do YouTube da trilha';
            iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
            iframe.referrerPolicy = 'strict-origin-when-cross-origin';
            iframe.allowFullscreen = true;
            janela.replaceChildren(iframe);
            videoAtual = sinal.video;
            player = new youtube.Player(iframe, { events: {
                onReady: () => {
                    if (versao !== tentativa) return;
                    disponivel = true;
                    ajustarVolume();
                    sincronizar();
                },
                onAutoplayBlocked: () => {
                    if (versao !== tentativa) return;
                    reproducaoBloqueada = true;
                    status.textContent = 'Toque em ▶ no vídeo para liberar a reprodução.';
                },
                onError: () => {
                    if (versao !== tentativa) return;
                    status.textContent = 'Este vídeo não pôde tocar aqui. Pode estar privado, indisponível ou bloquear a reprodução incorporada.';
                },
                onStateChange: evento => {
                    if (versao !== tentativa) return;
                    if (evento.data === 1) {
                        reproducaoBloqueada = false;
                        status.textContent = '';
                    }
                    if (evento.data === 0 && sinal?.modo === 'tocando') aoTerminar(sinal);
                }
            } });
        } catch (erro) {
            if (versao === tentativa) status.textContent = erro.message;
        } finally {
            if (versao === tentativa) preparando = null;
        }
    }

    const observador = new IntersectionObserver(entradas => {
        visivel = entradas.some(entrada => entrada.isIntersecting && entrada.intersectionRatio >= .51);
        sincronizar();
    }, { threshold: [.51] });
    observador.observe(janela);
    document.addEventListener('visibilitychange', sincronizar);

    return {
        atualizar(proximo, permitir) {
            const anterior = sinal;
            sinal = proximo;
            aceitou = permitir;
            if (!sinal || sinal.modo === 'parado' || !permitir) {
                janela.hidden = true;
                status.textContent = '';
                destruir();
                return;
            }
            if (anterior?.video !== sinal.video) {
                reproducaoBloqueada = false;
                status.textContent = '';
            }
            janela.hidden = false;
            preparar();
            sincronizar();
        },
        retomar() {
            reproducaoBloqueada = false;
            preparar();
            sincronizar();
        }
    };
}

export function configurarTrilhaJogador(painel, { mudarDock, abrirChat, indicar }) {
    const texto = painel.querySelector('[data-trilha-jogador-status]');
    const ouvir = painel.querySelector('[data-trilha-ouvir]');
    const fechar = painel.querySelector('[data-trilha-fechar-player]');
    const player = montarPlayer(painel);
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

export function configurarTrilhaMestre(painel, consoleRadio, { enviar, gravarPlaylist, apagarPlaylist }) {
    const form = painel.querySelector('form');
    const links = painel.querySelector('[data-trilha-links]');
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
    const adicionar = painel.querySelector('[data-trilha-adicionar]');
    const nova = painel.querySelector('[data-trilha-nova]');
    let faixasEditadas = [];
    let nomeCarregado = '';
    let jogadores = [], registros = [], playlists = [], atual = null, ocupado = false;
    const player = montarPlayer(consoleRadio, {
        aoTerminar: sinal => {
            if (ocupado || atual?.sinal.id !== sinal.id) return;
            executar(temProxima() ? avancar : encerrar);
        }
    });

    function destinatarios() {
        return escolha.value === 'todos' ? jogadores.map(jogador => jogador.uid)
            : [...listaJogadores.querySelectorAll('input:checked')].map(campo => campo.value);
    }

    function renderizarFila() {
        fila.replaceChildren();
        filaVazia.hidden = faixasEditadas.length > 0;
        total.textContent = faixasEditadas.length ? '· ' + faixasEditadas.length : '';
        for (const [indice, id] of faixasEditadas.entries()) {
            const item = document.createElement('li');
            const video = document.createElement('a');
            video.textContent = 'Vídeo ' + (indice + 1);
            video.href = 'https://www.youtube.com/watch?v=' + id;
            video.target = '_blank';
            video.rel = 'noopener noreferrer';
            video.title = 'Abrir no YouTube';
            const remover = document.createElement('button');
            remover.type = 'button';
            remover.textContent = 'Remover';
            remover.setAttribute('aria-label', 'Remover vídeo ' + (indice + 1));
            remover.addEventListener('click', () => {
                if (ocupado) return;
                faixasEditadas.splice(indice, 1);
                renderizarFila();
                (fila.children[Math.min(indice, fila.children.length - 1)]?.querySelector('button') || links).focus();
            });
            item.append(video, remover);
            fila.append(item);
        }
    }

    function adicionarPendentes() {
        const linhas = links.value.split(/\r?\n/).map(link => link.trim()).filter(Boolean);
        if (!linhas.length) return 0;
        if (faixasEditadas.length + linhas.length > LIMITE_FAIXAS) {
            throw new Error('A playlist comporta até ' + LIMITE_FAIXAS + ' vídeos.');
        }
        const videos = linhas.map((link, indice) => {
            const id = videoDoYoutube(link);
            if (!id) throw new Error('O link da linha ' + (indice + 1) + ' precisa apontar para um vídeo do YouTube.');
            return id;
        });
        faixasEditadas.push(...videos);
        links.value = '';
        renderizarFila();
        return videos.length;
    }

    function lerFaixas() {
        adicionarPendentes();
        if (!faixasEditadas.length) throw new Error('Adicione pelo menos um vídeo.');
        return [...faixasEditadas];
    }

    function temProxima() { return Boolean(atual && atual.indice + 1 < atual.faixas.length); }

    function atualizarBotoes() {
        listaJogadores.hidden = escolha.value !== 'escolher';
        adicionar.disabled = nova.disabled = links.disabled = nome.disabled = ocupado;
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
        const sinal = { sessao: base.sessao, modo, video: base.faixas[indice] || '', posicao };
        const ativos = [...trilhasMaisRecentes(registros).values()].filter(doc => !doc.expirou && doc.modo !== 'parado');
        const anteriores = new Set([...(atual?.destinos || []), ...ativos.map(doc => doc.uid)]);
        const comandos = new Map(base.destinos.map(uid => [uid, sinal]));
        for (const uid of anteriores) {
            if (!comandos.has(uid)) comandos.set(uid, { sessao: base.sessao, modo: 'parado', video: '', posicao: 0 });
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
            const faixas = lerFaixas();
            await transmitir({ sessao: crypto.randomUUID(), destinos, faixas }, 'tocando', 0, 0);
        });
    });
    adicionar.addEventListener('click', () => executar(() => {
        const quantidade = adicionarPendentes();
        status.textContent = quantidade ? 'Vídeos na lista: ' + faixasEditadas.length + '.' : 'Cole um link do YouTube.';
    }));
    nova.addEventListener('click', () => {
        faixasEditadas = [];
        nomeCarregado = '';
        links.value = nome.value = salvas.value = '';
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
        const novas = lerFaixas();
        const faixas = anterior && nomeCarregado !== chave ? [...anterior.faixas, ...novas] : novas;
        if (faixas.length > LIMITE_FAIXAS) throw new Error('A playlist comporta até ' + LIMITE_FAIXAS + ' vídeos. Carregue a lista para ajustar os vídeos.');
        await gravarPlaylist({ nome: rotulo, faixas }, anterior?.documento);
        nomeCarregado = chave;
        faixasEditadas = faixas;
        renderizarFila();
        status.textContent = 'Playlist “' + rotulo + '” salva com ' + faixas.length + (faixas.length === 1 ? ' vídeo.' : ' vídeos.');
    }));
    painel.querySelector('[data-trilha-carregar]').addEventListener('click', () => {
        const playlist = playlists.find(p => p.documento.id === salvas.value);
        if (!playlist) return;
        nome.value = playlist.nome;
        nomeCarregado = playlist.nome.toLocaleLowerCase('pt-BR');
        links.value = '';
        faixasEditadas = [...playlist.faixas];
        renderizarFila();
        status.textContent = 'Playlist carregada. Escolha quem vai ouvir e clique em Tocar trilha.';
    });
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
                .filter(p => typeof p.nome === 'string' && Array.isArray(p.faixas) && p.faixas.every(id => ID_VIDEO.test(id)));
            const selecionada = salvas.value;
            salvas.replaceChildren(new Option('Playlists salvas', ''), ...playlists.map(p => new Option(p.nome + ' (' + p.faixas.length + (p.faixas.length === 1 ? ' vídeo)' : ' vídeos)'), p.documento.id)));
            if (playlists.some(p => p.documento.id === selecionada)) salvas.value = selecionada;
            const ativas = [...trilhasMaisRecentes(registros).values()].filter(s => !s.expirou && s.modo !== 'parado');
            if (!atual && !ocupado && ativas.length) {
                const sinal = ativas.sort((a,b) => b.horario - a.horario)[0];
                atual = { sinal, sessao: sinal.sessao, destinos: ativas.filter(s => s.sessao === sinal.sessao).map(s => s.uid), indice: 0, faixas: [sinal.video] };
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
            nome.value = links.value = '';
            salvas.replaceChildren(new Option('Playlists salvas', ''));
            renderizarFila();
            player.atualizar(null, false);
            moldura.hidden = true;
            atualizarBotoes();
        }
    };
}
