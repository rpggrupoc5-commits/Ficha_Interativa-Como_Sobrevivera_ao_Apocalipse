import { observarMidia, observarRadio } from './onda-portatil.js?v=onda-sempre-1';
import { priorizar } from './prioridade-audio.js';
import { confirmar } from './confirmar.js';
import { acompanharAudio } from './sessao-radio.js?v=radio-volume-vidro-1';
import { criarReprodutorRadioAoVivo, sinaisRadioAoVivo } from './radio-ao-vivo.js?v=radio-volume-vidro-1';
import { montarRadioApocalipse } from './radio-apocalipse.js?v=radio-arte-alta-1';
import { acompanharSomDasCaixas } from './caixas-mestre.js?v=desempenho';
import { configurarLinksDrives, enderecoGoogleMidia, localizarArquivoGoogle } from './links-drives.js?v=4';

export const GRUPO_TRILHA = 'trilha_radio_v1';
export const GRUPO_PLAYLIST = 'playlist_radio_v1';
const PREFIXO_TITULOS_PLAYLIST = 'titulos_playlist_v1_';
export function grupoTitulosPlaylist(id) { return PREFIXO_TITULOS_PLAYLIST + id; }
const CANAIS = ['audio', 'video', 'youtube', 'efeito'];
const TITULOS = { audio: 'Áudios', video: 'Vídeos', youtube: 'YouTube', efeito: 'Efeito avulso' };
export function grupoTrilha(canal) { return canal === 'audio' ? GRUPO_TRILHA : GRUPO_TRILHA + '_' + canal; }
const PREFIXO_CONFIRMACAO = 'trilha_confirmacao_v1_';
export function grupoConfirmacaoTrilha(canal) { return PREFIXO_CONFIRMACAO + canal; }
const ESPERA_INICIO_MS = 15000;
const ESPERA_PROXIMA_MS = 90000;
const ANTECEDENCIA_MS = 1400;
const LIMITE_FAIXAS = 30;
const VALIDADE_TRILHA = 8 * 60 * 60 * 1000;
export const ID_AUDIO = /^a_[a-f0-9]{32}$/;
const ID_YOUTUBE = /^y_([\w-]{11})$/;
const ID_MIDIA_EXTERNA = /^u_([av])_(https:\/\/.+)$/;
const LIMITE_LINK = 1500;
const LIMITE_DADOS_PLAYLIST = 2000;
const AUDIO_SILENCIOSO = 'data:audio/wav;base64,UklGRsQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YaAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA';
const idValido = id => typeof id === 'string' && (ID_AUDIO.test(id) || ID_YOUTUBE.test(id) || !!midiaExterna(id));
export const MAX_ARQUIVO_PADRAO = 20 * 1024 * 1024;
const MAX_MP3 = 200 * 1024 * 1024;
export const TAMANHO_PARTE = 480 * 1024;
export const FORMATOS_AUDIO = new Map([
    ['mp3', 'audio/mpeg'], ['wav', 'audio/wav'], ['ogg', 'audio/ogg'],
    ['m4a', 'audio/mp4'], ['aac', 'audio/aac'], ['flac', 'audio/flac'], ['opus', 'audio/ogg'],
    ['mp4', 'video/mp4'], ['webm', 'video/webm'], ['mov', 'video/quicktime']
]);

export function limiteArquivoTrilha(tipo) {
    return tipo === 'audio/mpeg' ? MAX_MP3 : MAX_ARQUIVO_PADRAO;
}

export function formatoAudio(arquivo) {
    const extensao = arquivo.name.split('.').at(-1)?.toLowerCase();
    const tipo = FORMATOS_AUDIO.get(extensao);
    if (!tipo) throw new Error('Formato não aceito: ' + arquivo.name + '. Para vídeo, use MP4, WebM ou MOV.');
    if (!arquivo.size) throw new Error(arquivo.name + ' está vazio.');
    const limite = limiteArquivoTrilha(tipo);
    if (arquivo.size > limite) {
        const limiteMB = limite / (1024 * 1024);
        throw new Error(arquivo.name + ' passa do limite de ' + limiteMB + ' MB por arquivo.');
    }
    return tipo;
}

export function idYoutube(link) {
    let url;
    try { url = new URL(link.trim()); } catch { return ''; }
    if (url.protocol !== 'https:' || url.port || url.username || url.password) return '';
    const partes = url.pathname.split('/');
    const dominios = ['youtube.com', 'www.youtube.com', 'm.youtube.com'];
    let video;
    if (url.hostname === 'youtu.be') video = partes[1];
    else if (dominios.includes(url.hostname)) {
        video = url.pathname === '/watch' ? url.searchParams.get('v')
            : ['shorts', 'live', 'embed'].includes(partes[1]) ? partes[2] : '';
    }
    return ID_YOUTUBE.test('y_' + video) ? 'y_' + video : '';
}

function urlMidiaPublica(link) {
    let url;
    try { url = new URL(link); } catch { return null; }
    if (url.protocol !== 'https:' || url.port || url.username || url.password
        || !url.hostname.includes('.') || /\.(?:local|localhost)$/.test(url.hostname)
        || /^\d+(?:\.\d+){3}$/.test(url.hostname)) return null;
    return url.href.length <= LIMITE_LINK ? url : null;
}

function midiaExterna(id) {
    if (typeof id !== 'string') return null;
    const partes = ID_MIDIA_EXTERNA.exec(id);
    const url = partes && urlMidiaPublica(partes[2]);
    return url ? { url: enderecoGoogleMidia(url) || url, canal: partes[1] === 'v' ? 'video' : 'audio' } : null;
}

export function idLinkDeMidia(link, canal) {
    const url = urlMidiaPublica(link.trim());
    if (!url) throw new Error('Cole um link público HTTPS para um arquivo de mídia, com até 1.500 caracteres.');
    if (idYoutube(url.href)) throw new Error('Adicione links do YouTube na categoria YouTube.');
    if (canal !== 'audio' && canal !== 'video') throw new Error('Escolha áudio ou vídeo para adicionar este link.');
    url.hash = '';

    const host = url.hostname;
    const google = enderecoGoogleMidia(url);
    if (google) {
        if (google.href.length > LIMITE_LINK) throw new Error('O link convertido excede 1.500 caracteres.');
        return `u_${canal === 'video' ? 'v' : 'a'}_${google.href}`;
    }
    if (host === 'drive.google.com' || host === 'drive.usercontent.google.com') {
        throw new Error('No Google Drive, copie o link de um arquivo individual.');
    } else if (['dropbox.com', 'www.dropbox.com'].includes(host)) {
        if (!/^\/(?:s\/|scl\/fi\/)/.test(url.pathname)) throw new Error('No Dropbox, copie o link de um arquivo individual.');
        url.searchParams.delete('dl');
        url.searchParams.set('raw', '1');
    } else if (host === '1drv.ms' || host === 'onedrive.live.com') {
        url.searchParams.set('download', '1');
    }

    if (url.href.length > LIMITE_LINK) throw new Error('O link convertido excede 1.500 caracteres.');
    return `u_${canal === 'video' ? 'v' : 'a'}_${url.href}`;
}

function descreverMidiaExterna(id, midia) {
    const nome = midia.url.pathname.split('/').at(-1);
    let arquivo = '';
    try { arquivo = decodeURIComponent(nome); } catch {}
    const extensao = arquivo.split('.').at(-1)?.toLowerCase();
    const driveId = localizarArquivoGoogle(midia.url)?.id;
    const rotulo = driveId ? 'Google Drive · ' + driveId.slice(-8) : midia.url.hostname.replace(/^www\./, '');
    return {
        id,
        nome: FORMATOS_AUDIO.has(extensao) ? arquivo : rotulo,
        tipoExterno: midia.canal
    };
}

function testarMidiaExterna(midia) {
    return new Promise((resolver, rejeitar) => {
        const elemento = document.createElement(midia.canal);
        function terminar(erro) {
            clearTimeout(prazo);
            elemento.onloadedmetadata = elemento.onerror = null;
            elemento.removeAttribute('src');
            elemento.load();
            if (erro) rejeitar(erro);
            else resolver();
        }
        const prazo = setTimeout(() => terminar(new Error('O link demorou para responder. Confira se ele abre sem login.')), 12000);
        elemento.onloadedmetadata = () => terminar();
        elemento.onerror = () => terminar(new Error(localizarArquivoGoogle(midia.url)
            ? 'O Drive não disponibilizou o arquivo para tocar ao vivo. Use Ver prévia ou adicione o arquivo do aparelho em Áudios ou Vídeos.'
            : 'O link não abriu como mídia. Confira se ele é público e leva ao arquivo.'));
        elemento.preload = 'metadata';
        elemento.src = midia.url.href;
        elemento.load();
    });
}

let carregamentoYoutube;
function apiYoutube() {
    if (window.YT?.Player) return Promise.resolve(window.YT);
    if (carregamentoYoutube) return carregamentoYoutube;
    carregamentoYoutube = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        const anterior = window.onYouTubeIframeAPIReady;
        function falhou() {
            clearTimeout(prazo);
            window.onYouTubeIframeAPIReady = anterior;
            script.remove();
            carregamentoYoutube = null;
            reject(new Error('Não foi possível abrir o YouTube.'));
        }
        const prazo = setTimeout(falhou, 12000);
        window.onYouTubeIframeAPIReady = () => {
            clearTimeout(prazo);
            window.onYouTubeIframeAPIReady = anterior;
            resolve(window.YT);
            anterior?.();
        };
        script.onerror = falhou;
        script.src = 'https://www.youtube.com/iframe_api';
        document.head.append(script);
    });
    return carregamentoYoutube;
}

export function ehRegistroDaTrilha(doc) {
    if (doc.recipientUid === 'MESTRE' && doc.grupoId?.startsWith(PREFIXO_CONFIRMACAO)) return true;
    return doc.senderUid === 'MESTRE' && (doc.grupoId === GRUPO_PLAYLIST
        || doc.grupoId?.startsWith(PREFIXO_TITULOS_PLAYLIST) || CANAIS.some(canal => grupoTrilha(canal) === doc.grupoId));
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

export function trilhasMaisRecentes(lista, canal) {
    const porDestinatario = new Map();
    for (const doc of lista.filter(doc => doc.senderUid === 'MESTRE' && doc.grupoId === grupoTrilha(canal)).sort(maisRecente)) {
        if (porDestinatario.has(doc.recipientUid)) continue;
        const dados = decodificar(doc);
        if (!dados || typeof dados.sessao !== 'string'
            || !['preparando', 'tocando', 'pausado', 'aguardando', 'finalizando', 'parado'].includes(dados.modo)) continue;
        if (dados.modo !== 'parado' && (!idValido(dados.audio) || !Number.isFinite(dados.posicao) || dados.posicao < 0)) continue;
        porDestinatario.set(doc.recipientUid, {
            ...dados, id: doc.id, uid: doc.recipientUid, horario: horario(doc),
            expirou: Date.now() - horario(doc) > VALIDADE_TRILHA
        });
    }
    return porDestinatario;
}

function posicaoAtual(sinal) {
    const inicio = Number.isFinite(sinal.iniciarEm) ? sinal.iniciarEm : sinal.horario;
    return (sinal.posicao || 0) + (sinal.modo === 'tocando' ? Math.max(0, Date.now() - inicio) / 1000 : 0);
}

function configurarCompactacao(painel, aoMudar = () => {}) {
    const botao = painel.querySelector('[data-trilha-compactar]');
    function definir(compacto, notificar = true) {
        if (painel.hasAttribute('data-trilha-compacto') === compacto) return;
        painel.toggleAttribute('data-trilha-compacto', compacto);
        botao.setAttribute('aria-expanded', String(!compacto));
        botao.textContent = compacto ? 'Expandir' : 'Recolher';
        if (notificar) aoMudar(compacto);
    }
    botao.addEventListener('click', () => definir(!painel.hasAttribute('data-trilha-compacto')));
    return definir;
}

function configurarTransparencia(painel) {
    const controle = painel.querySelector('[data-trilha-transparencia]');
    const valor = painel.querySelector('[data-trilha-transparencia-valor]');
    const chave = controle.id;
    try { controle.value = localStorage.getItem(chave) ?? controle.defaultValue; } catch {}
    function aplicar() {
        const nivel = Number(controle.value);
        painel.style.setProperty('--trilha-opacidade', String((100 - nivel) / 100));
        painel.toggleAttribute('data-trilha-translucido', nivel > 0);
        valor.textContent = nivel + '%';
        controle.setAttribute('aria-valuetext', nivel + '% de transparência');
    }
    aplicar();
    controle.addEventListener('input', aplicar);
    controle.addEventListener('change', () => {
        try { localStorage.setItem(chave, controle.value); } catch {}
    });
}

function configurarMovimento(painel) {
    const mover = painel.querySelector('[data-trilha-mover]');
    const restaurar = painel.querySelector('[data-trilha-restaurar-posicao]');
    const margem = 8;
    let posicao, arrasto;

    function posicionar(x, y) {
        if (painel.hidden) return;
        painel.setAttribute('data-trilha-posicionada', '');
        restaurar.hidden = false;
        const { offsetWidth, offsetHeight } = painel;
        posicao = {
            x: Math.max(margem, Math.min(x, document.documentElement.clientWidth - offsetWidth - margem)),
            y: Math.max(margem, Math.min(y, window.innerHeight - offsetHeight - margem))
        };
        painel.style.setProperty('--trilha-x', posicao.x + 'px');
        painel.style.setProperty('--trilha-y', posicao.y + 'px');
    }

    function ajustar() { if (posicao) posicionar(posicao.x, posicao.y); }
    function restaurarPosicao() {
        posicao = null;
        painel.removeAttribute('data-trilha-posicionada');
        restaurar.hidden = true;
        mover.focus({ preventScroll: true });
    }
    new ResizeObserver(ajustar).observe(painel);
    window.addEventListener('resize', ajustar);
    restaurar.addEventListener('click', restaurarPosicao);

    mover.addEventListener('pointerdown', evento => {
        if (evento.button !== 0 || arrasto) return;
        const rect = mover.getBoundingClientRect();
        arrasto = { id: evento.pointerId, inicialX: evento.clientX, inicialY: evento.clientY,
            botaoX: evento.clientX - rect.left, botaoY: evento.clientY - rect.top };
        mover.setPointerCapture(arrasto.id);
    });
    window.addEventListener('pointermove', evento => {
        if (arrasto?.id !== evento.pointerId) return;
        if (arrasto.x === undefined) {
            if (Math.hypot(evento.clientX - arrasto.inicialX, evento.clientY - arrasto.inicialY) < 5) return;
            const origem = painel.getBoundingClientRect();
            posicionar(origem.left, origem.top);
            const painelFlutuante = painel.getBoundingClientRect();
            const botaoFlutuante = mover.getBoundingClientRect();
            arrasto.x = botaoFlutuante.left - painelFlutuante.left + arrasto.botaoX;
            arrasto.y = botaoFlutuante.top - painelFlutuante.top + arrasto.botaoY;
        }
        posicionar(evento.clientX - arrasto.x, evento.clientY - arrasto.y);
    });
    function soltar(evento) { if (arrasto?.id === evento.pointerId) arrasto = null; }
    window.addEventListener('pointerup', soltar);
    window.addEventListener('pointercancel', soltar);
    mover.addEventListener('keydown', evento => {
        if (evento.key === 'Home') {
            evento.preventDefault();
            restaurarPosicao();
            return;
        }
        const passos = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[evento.key];
        if (!passos) return;
        evento.preventDefault();
        const { left, top } = painel.getBoundingClientRect();
        posicionar(left + passos[0], top + passos[1]);
    });
}

function montarPlayer(painel, baixarAudio, { jogador = false, aoPreparar = () => {}, aoTerminar = () => {}, aoMudarYoutube, entradaVolume } = {}) {
    const janela = painel.querySelector('[data-trilha-player]');
    const status = painel.querySelector('[data-trilha-player-status]');
    const controleVolume = entradaVolume || painel.querySelector('[data-trilha-volume]');
    const botaoMudo = painel.querySelector('[data-trilha-mudo]');
    const liberarReproducao = painel.querySelector('[data-trilha-liberar]');
    const audio = document.createElement('audio');
    const video = document.createElement('video');
    video.playsInline = true;
    audio.setAttribute('aria-label', 'Reproduzir trilha');
    video.setAttribute('aria-label', 'Reproduzir vídeo');
    janela.replaceChildren(audio);
    let sinal = null, faixa = '', url = '', versao = 0, pedido = '';
    let permitir = false;
    let midia = audio, youtube = null, youtubePronto = false, prazoYoutube, carregamentoArquivo, finalizado;
    let youtubeSuspenso = false;
    let acompanhamentoYoutube, ignorarYoutubeAte = 0;
    let audioPreparado = false, preparandoAudio = false;
    let inicioAgendado, iniciouFaixa = false, iniciouAtrasado = false;

    try { controleVolume.value = localStorage.getItem('volume-trilha-radio') ?? controleVolume.defaultValue; } catch {}
    let volume = Number(controleVolume.value);
    let ultimoVolumeAudivel = volume || Number(controleVolume.defaultValue);
    let mudo = false;

    priorizar(audio);
    observarMidia(audio);
    observarMidia(video);
    const sessaoAudio = acompanharAudio(audio, {
        titulo: () => sinal?.nome || 'Trilha da mesa',
        permitido: () => Boolean(permitir && url && midia === audio && faixa === sinal?.audio &&
            (sinal.modo === 'tocando' || (jogador && sinal.modo === 'finalizando'))),
        aoBloquear() {
            liberarReproducao.hidden = false;
            liberarReproducao.textContent = 'Retomar áudio';
            status.textContent = 'O navegador interrompeu o áudio em segundo plano. Toque para continuar a faixa.';
        }
    });

    function ajustarVolume() {
        controleVolume.value = volume;
        if (volume > 0) ultimoVolumeAudivel = volume;
        for (const elemento of [audio, video]) {
            if (elemento.volume !== volume / 100) elemento.volume = volume / 100;
            if (elemento.muted !== mudo) elemento.muted = mudo;
        }
        if (youtubePronto) {
            youtube.setVolume(volume);
            if (mudo) youtube.mute();
            else youtube.unMute();
        }
        if (botaoMudo) {
            botaoMudo.setAttribute('aria-pressed', String(mudo || volume === 0));
            botaoMudo.textContent = mudo || volume === 0 ? 'Reativar som' : 'Silenciar';
        }
        try { localStorage.setItem('volume-trilha-radio', String(volume)); } catch {}
    }
    ajustarVolume();
    controleVolume.addEventListener('input', () => {
        volume = Number(controleVolume.value);
        mudo = false;
        ajustarVolume();
    });
    botaoMudo?.addEventListener('click', () => {
        if (youtubePronto) mudo = youtube.isMuted();
        if (mudo || volume === 0) {
            mudo = false;
            volume ||= ultimoVolumeAudivel;
        } else mudo = true;
        ajustarVolume();
    });

    function indicarReproducao(ativa, elemento = null) {
        if (jogador) return;
        painel.toggleAttribute('data-trilha-reproduzindo', ativa);
        acompanharSomDasCaixas(painel, ativa ? elemento : null);
    }

    function liberar() {
        sessaoAudio.liberar();
        versao++;
        indicarReproducao(false);
        clearTimeout(inicioAgendado);
        iniciouFaixa = iniciouAtrasado = false;
        pedido = '';
        faixa = '';
        liberarReproducao.hidden = true;
        liberarReproducao.textContent = 'Liberar reprodução';
        carregamentoArquivo?.abort();
        carregamentoArquivo = null;
        clearTimeout(prazoYoutube);
        clearInterval(acompanhamentoYoutube);
        youtubePronto = false;
        youtube?.destroy();
        youtube = null;
        midia.pause();
        midia.removeAttribute('src');
        midia.load();
        if (url.startsWith('blob:')) URL.revokeObjectURL(url);
        url = '';
        janela.removeAttribute('data-trilha-video');
        janela.removeAttribute('data-trilha-youtube-player');
    }

    function sincronizar(forcar = false, gesto = false) {
        if (!permitir || !sinal || faixa !== sinal.audio) return;
        clearTimeout(inicioAgendado);
        const posicao = posicaoAtual(sinal);
        if (youtubePronto) {
            if (youtubeSuspenso) {
                youtube.pauseVideo();
                return;
            }
            ignorarYoutubeAte = Date.now() + 1500;
            if (forcar || Math.abs(youtube.getCurrentTime() - posicao) > 1.5) youtube.seekTo(posicao, true);
            if (sinal.modo === 'tocando') youtube.playVideo();
            else {
                liberarReproducao.hidden = true;
                youtube.pauseVideo();
            }
            return;
        }
        if (midia === audio && sessaoAudio.pausado()) return;
        if (ID_YOUTUBE.test(faixa) || !url || (midia.readyState < 1 && !gesto)) return;
        const finalDoMestre = sinal.modo === 'finalizando';
        const podeTocar = sinal.modo === 'tocando' || (jogador && finalDoMestre);
        const espera = sinal.modo === 'tocando' ? (sinal.iniciarEm || 0) - Date.now() : 0;
        if (espera > 0) {
            inicioAgendado = setTimeout(() => sincronizar(true), espera);
            return;
        }
        const manterPosicao = jogador && (finalDoMestre || (iniciouAtrasado && sinal.posicao === 0));
        const proximaPosicao = !sinal.inicio && forcar && sinal.posicao === 0 && posicao <= 3 ? 0 : posicao;
        const duracao = Number.isFinite(midia.duration) ? midia.duration : Infinity;
        if (!manterPosicao && midia.readyState >= 1 && (forcar || Math.abs(midia.currentTime - proximaPosicao) > 2)) {
            midia.currentTime = Math.max(0, Math.min(proximaPosicao, duracao));
        }
        if (!podeTocar) {
            liberarReproducao.hidden = true;
            midia.pause();
            return;
        }
        if (midia.ended || (!manterPosicao && proximaPosicao >= duracao)) {
            liberarReproducao.hidden = true;
            if (jogador && midia.paused) status.textContent = 'A faixa já terminou no Mestre.';
            terminou(duracao);
            return;
        }
        if (!midia.paused && liberarReproducao.hidden) return;
        const atual = sinal;
        midia.play().catch(erro => {
            if (atual !== sinal || erro.name === 'AbortError') return;
            liberarReproducao.hidden = erro.name !== 'NotAllowedError';
            status.textContent = liberarReproducao.hidden
                ? 'Não foi possível reproduzir esse formato neste navegador.'
                : 'O navegador pediu um toque para liberar a reprodução.';
        });
    }

    function ativarComInteracao() {
        if (url && ['tocando', 'finalizando'].includes(sinal?.modo)) {
            sincronizar(false, true);
            return;
        }
        if (youtubePronto && sinal?.modo === 'tocando' && !liberarReproducao.hidden) {
            sincronizar(false, true);
            return;
        }
        if (url || audioPreparado || preparandoAudio) return;
        preparandoAudio = true;
        // O mesmo elemento recebe a próxima faixa depois do gesto normal na ficha.
        audio.src = AUDIO_SILENCIOSO;
        audio.play().then(() => { audioPreparado = true; }).catch(() => {}).finally(() => {
            preparandoAudio = false;
        });
    }

    function terminou(duracao) {
        if (!sinal || !(sinal.modo === 'tocando' || (jogador && sinal.modo === 'finalizando'))
            || sinal.audio !== faixa || finalizado === (sinal.inicio || sinal.id)) return;
        finalizado = sinal.inicio || sinal.id;
        aoTerminar(sinal, Number.isFinite(duracao) ? duracao : posicaoAtual(sinal));
    }

    function posicaoYoutube() {
        if (!youtubePronto || faixa !== sinal?.audio) return null;
        const posicao = youtube.getCurrentTime();
        if (posicao === 0 && sinal.posicao > 0 && Date.now() < ignorarYoutubeAte) return sinal.posicao;
        return Number.isFinite(posicao) && posicao >= 0 ? posicao : null;
    }

    function acompanharYoutube(YT) {
        if (youtubeSuspenso || document.hidden || Date.now() < ignorarYoutubeAte) return;
        const posicao = posicaoYoutube();
        if (posicao === null) return;
        const estado = youtube.getPlayerState();
        if (jogador) {
            if (sinal.modo === 'tocando' && liberarReproducao.hidden
                && (estado === YT.PlayerState.PAUSED
                    || (estado === YT.PlayerState.PLAYING && Math.abs(posicao - posicaoAtual(sinal)) > 1.5))) sincronizar();
            return;
        }
        const modo = estado === YT.PlayerState.PLAYING ? 'tocando'
            : estado === YT.PlayerState.PAUSED ? 'pausado' : null;
        if (modo && sinal.modo !== 'aguardando'
            && (modo !== sinal.modo || Math.abs(posicao - posicaoAtual(sinal)) > 1.5)) {
            aoMudarYoutube?.(sinal, modo, posicao);
        }
    }
    for (const elemento of [audio, video]) {
        elemento.controls = !jogador;
        elemento.disableRemotePlayback = jogador;
        elemento.preload = 'auto';
        if (!jogador) elemento.addEventListener('volumechange', () => {
            if (elemento !== midia || !url) return;
            const volumeNativo = Math.round(elemento.volume * 100);
            if (volumeNativo === volume && elemento.muted === mudo) return;
            volume = volumeNativo;
            mudo = elemento.muted;
            ajustarVolume();
        });
        elemento.addEventListener('loadedmetadata', () => {
            if (elemento !== midia || !url) return;
            status.textContent = 'Arquivo carregado.';
            if (jogador && !iniciouFaixa && sinal?.inicio && sinal.modo === 'tocando' && posicaoAtual(sinal) > 1) {
                iniciouAtrasado = true;
            }
            sincronizar(true);
        });
        elemento.addEventListener('canplay', () => {
            if (elemento === midia && url && sinal?.modo === 'preparando') {
                status.textContent = 'Aguardando início sincronizado.';
                aoPreparar(sinal);
            }
        });
        elemento.addEventListener('error', () => {
            if (elemento !== midia || !url) return;
            if (midiaExterna(faixa)) {
                faixa = '';
                status.textContent = 'O link não abriu como mídia. Confira se ele é público e leva ao arquivo.';
                liberarReproducao.textContent = 'Tentar abrir link novamente';
                liberarReproducao.hidden = false;
            } else status.textContent = 'Este arquivo não pôde ser reproduzido. Para vídeo, tente MP4.';
        });
        for (const evento of ['pause', 'waiting', 'ended', 'error', 'emptied']) {
            elemento.addEventListener(evento, () => {
                if (elemento === midia) indicarReproducao(false);
            });
        }
        elemento.addEventListener('playing', () => {
            if (elemento !== midia || !url) return;
            indicarReproducao(!elemento.paused, elemento);
            iniciouFaixa = true;
            if (elemento === audio) audioPreparado = true;
            liberarReproducao.hidden = true;
            status.textContent = '';
        });
        elemento.addEventListener('ended', () => {
            if (elemento === midia && url) terminou(midia.duration);
        });
    }
    video.disablePictureInPicture = jogador;
    liberarReproducao.addEventListener('click', () => {
        if (midia === audio && iniciouFaixa && url) void sessaoAudio.tocar();
        else ativarComInteracao();
        if (!faixa) preparar();
    });

    function carregarMidia(id, endereco, temVideo) {
        faixa = id;
        url = endereco;
        midia = temVideo ? video : audio;
        janela.toggleAttribute('data-trilha-video', temVideo);
        janela.replaceChildren(midia);
        midia.src = url;
    }

    async function prepararYoutube(id, tentativa) {
        const YT = await apiYoutube();
        if (tentativa !== versao) return;
        faixa = id;
        janela.setAttribute('data-trilha-video', '');
        janela.setAttribute('data-trilha-youtube-player', '');
        const suporte = document.createElement('div');
        janela.replaceChildren(suporte);
        function falhou() {
            if (tentativa !== versao) return;
            indicarReproducao(false);
            clearTimeout(prazoYoutube);
            status.textContent = 'O vídeo está indisponível ou o YouTube bloqueou a reprodução nesta página.';
        }
        prazoYoutube = setTimeout(falhou, 15000);
        youtube = new YT.Player(suporte, {
            videoId: id.slice(2),
            playerVars: { playsinline: 1, origin: location.origin, controls: jogador ? 0 : 1, disablekb: jogador ? 1 : 0, fs: jogador ? 0 : 1 },
            events: {
                onReady(evento) {
                    if (tentativa !== versao) return;
                    clearTimeout(prazoYoutube);
                    evento.target.getIframe().setAttribute('title', 'Vídeo do YouTube');
                    youtubePronto = true;
                    ajustarVolume();
                    status.textContent = 'Vídeo carregado.';
                    sincronizar(true);
                    acompanhamentoYoutube = setInterval(() => acompanharYoutube(YT), 1500);
                },
                onStateChange(evento) {
                    if (tentativa !== versao) return;
                    indicarReproducao(evento.data === YT.PlayerState.PLAYING && !youtubeSuspenso);
                    if (evento.data === YT.PlayerState.ENDED) terminou(youtube.getDuration());
                    else if (evento.data === YT.PlayerState.PLAYING) {
                        liberarReproducao.hidden = true;
                        status.textContent = '';
                        if (youtubeSuspenso || (jogador && sinal?.modo !== 'tocando')) youtube.pauseVideo();
                    }
                    else if (evento.data === YT.PlayerState.PAUSED && jogador && sinal?.modo === 'tocando'
                        && !youtubeSuspenso && !document.hidden && liberarReproducao.hidden) sincronizar();
                    if (!jogador) acompanharYoutube(YT);
                },
                onError: falhou,
                onAutoplayBlocked() {
                    if (tentativa !== versao) return;
                    liberarReproducao.hidden = false;
                    status.textContent = 'O navegador pediu um toque para liberar o vídeo.';
                }
            }
        });
    }

    async function preparar() {
        if (!permitir || !sinal || !sinal.audio || pedido === sinal.audio) return;
        if (faixa === sinal.audio) { sincronizar(); return; }
        liberar();
        const id = pedido = sinal.audio;
        const tentativa = versao;
        status.textContent = 'Carregando mídia…';
        try {
            if (ID_YOUTUBE.test(id)) {
                await prepararYoutube(id, tentativa);
                return;
            }
            const remoto = midiaExterna(id);
            if (remoto) {
                carregarMidia(id, remoto.url.href, remoto.canal === 'video');
                return;
            }
            carregamentoArquivo = new AbortController();
            const blob = await baixarAudio(id, (bytes, total) => {
                if (tentativa === versao) status.textContent = 'Carregando mídia… ' + Math.floor(100 * bytes / total) + '%';
            }, carregamentoArquivo.signal);
            if (tentativa !== versao || !permitir || sinal?.audio !== id) return;
            carregarMidia(id, URL.createObjectURL(blob), blob.type.startsWith('video/'));
        } catch (erro) {
            if (tentativa === versao) {
                status.textContent = 'Não foi possível carregar a faixa. Confira a conexão e tente retomar.';
                liberarReproducao.textContent = 'Tentar carregar novamente';
                liberarReproducao.hidden = false;
                console.error('Falha ao abrir a faixa:', erro);
            }
        } finally {
            if (tentativa === versao) {
                pedido = '';
                carregamentoArquivo = null;
            }
        }
    }

    return {
        atualizar(proximo, ativo, refletir = true) {
            const reiniciarFaixa = sinal && (proximo?.sessao !== sinal.sessao || proximo?.indice !== sinal.indice
                || proximo?.inicio !== sinal.inicio
                || (sinal.modo === 'aguardando' && proximo?.modo === 'tocando'));
            if (reiniciarFaixa) sessaoAudio.liberar();
            if (proximo?.inicio !== sinal?.inicio) iniciouFaixa = iniciouAtrasado = false;
            sinal = proximo;
            permitir = ativo;
            janela.hidden = !proximo || proximo.modo === 'parado' || !ativo;
            if (janela.hidden) {
                if (faixa || pedido) liberar();
                status.textContent = '';
                return;
            }
            if (!refletir && faixa === proximo.audio) return;
            if (proximo.modo === 'preparando' && faixa === proximo.audio && midia.readyState >= 3) aoPreparar(proximo);
            if (reiniciarFaixa && faixa === proximo.audio) sincronizar(true);
            else preparar();
        },
        ativarComInteracao,
        posicaoYoutube,
        suspenderYoutube(suspenso, refletir = true) {
            youtubeSuspenso = suspenso;
            if (suspenso && youtube) indicarReproducao(false);
            if (youtubePronto && refletir) sincronizar(!suspenso);
        }
    };
}

export function configurarTrilhaJogador(painel, { indicar, baixarAudio, confirmar = () => {} }) {
    const titulo = painel.querySelector('h3');
    const volume = painel.querySelector('[data-trilha-volume]');
    const lista = painel.querySelector('[data-trilha-canais-jogador]');
    const modelo = painel.querySelector('template');
    const canais = new Map(CANAIS.map(canal => {
        const elemento = modelo.content.firstElementChild.cloneNode(true);
        elemento.dataset.trilhaCanal = canal;
        elemento.querySelector('strong').textContent = TITULOS[canal];
        lista.append(elemento);
        const estado = { elemento, sinal: null, terminou: '', confirmou: '' };
        function avisar(sinal, fase) {
            if (typeof sinal.inicio !== 'string' || estado.confirmou === sinal.inicio + fase) return;
            const chave = estado.confirmou = sinal.inicio + fase;
            Promise.resolve(confirmar(canal, sinal.inicio, fase)).catch(() => {
                if (estado.confirmou === chave) estado.confirmou = '';
            });
        }
        estado.player = montarPlayer(elemento, baixarAudio, {
            jogador: true,
            entradaVolume: volume,
            aoPreparar: sinal => avisar(sinal, 'pronta'),
            aoTerminar(sinal) {
                if (!sinal.inicio || estado.sinal?.inicio !== sinal.inicio) return;
                estado.terminou = sinal.inicio;
                estado.elemento.hidden = true;
                atualizarVisibilidade();
                avisar(sinal, 'fim');
            }
        });
        return [canal, estado];
    }));
    const radio = painel.querySelector('[data-radio-vivo-recepcao]');
    // A recepção da transmissão do Mestre fica na Rádio da mesa, como antes.
    // Enquanto a rádio própria do jogador está aberta, ela pausa neste
    // aparelho para não misturar os sons e volta ao fechar.
    let radioOverlayAberta = false;
    let radioAplicada = null;
    const nomeRadio = radio?.querySelector('[data-radio-vivo-nome]');
    const apresentacaoRadio = radio && montarRadioApocalipse(
        radio.querySelector('[data-radio-apocalipse-jogador]'));
    let sinalRadioAtual = null;
    const playerRadio = radio && criarReprodutorRadioAoVivo({
        aoReproduzir: observarRadio,
        aoEstado(estado) {
            apresentacaoRadio?.atualizar({
                modo: sinalRadioAtual?.animacao || 'disco', estado,
                nome: sinalRadioAtual?.nome || '', ouvintes: sinalRadioAtual?.ouvintes || 0
            });
        },
        status: radio.querySelector('[data-radio-vivo-status]'),
        liberar: painel.querySelector('.radio-vivo-liberar'),
        entradaVolume: volume,
        avisarVolume: radio.querySelector('[data-radio-vivo-volume-ajuda]')
    });
    function aplicarRadioOverlay() {
        const proxima = radioOverlayAberta ? null : sinalRadioAtual;
        if (radioAplicada === proxima) return;
        radioAplicada = proxima;
        playerRadio?.atualizar(proxima);
        if (proxima && !radioOverlayAberta) playerRadio?.ouvirComInteracao();
    }
    document.addEventListener('radio-jogador-overlay', evento => {
        radioOverlayAberta = Boolean(evento.detail?.aberta);
        aplicarRadioOverlay();
        if (!radioOverlayAberta) playerRadio?.ouvirComInteracao();
        atualizarVisibilidade();
    });
    const definirCompactacao = configurarCompactacao(painel, compacto => {
        for (const { player } of canais.values()) player.suspenderYoutube(compacto);
    });
    function atualizarVisibilidade() {
        const radioAtivo = Boolean(radio && !radio.hidden);
        const ativos = [...canais.values()].filter(estado => !estado.elemento.hidden).length;
        const total = ativos + (radioAtivo ? 1 : 0);
        painel.hidden = total === 0;
        titulo.textContent = total > 1 ? 'Rádio da mesa · ' + total : 'Rádio da mesa';
        indicar(total > 0, radioAtivo && !radioOverlayAberta);
    }
    configurarMovimento(painel);
    configurarTransparencia(painel);
    function ativarAudioDaFicha(evento) {
        if (!evento.isTrusted || evento.target.closest?.('[data-trilha-liberar]')) return;
        for (const { player } of canais.values()) player.ativarComInteracao();
        if (!radioOverlayAberta) playerRadio?.ouvirComInteracao();
    }
    document.addEventListener('click', ativarAudioDaFicha, true);
    document.addEventListener('keydown', evento => {
        if (!evento.repeat && !evento.altKey && !evento.ctrlKey && !evento.metaKey) ativarAudioDaFicha(evento);
    }, true);
    return {
        atualizar(registros, uid) {
            if (radio) {
                const estacao = sinaisRadioAoVivo(registros).get(uid) || null;
                const trocou = sinalRadioAtual?.url !== estacao?.url;
                sinalRadioAtual = estacao;
                radio.hidden = !estacao;
                nomeRadio.textContent = estacao?.nome || '';
                apresentacaoRadio?.atualizar({
                    modo: estacao?.animacao || 'disco',
                    estado: estacao ? (trocou ? 'carregando' : undefined) : 'desligada',
                    nome: estacao?.nome || '', ouvintes: estacao?.ouvintes || 0
                });
                aplicarRadioOverlay();
            }
            for (const [canal, estado] of canais) {
                const proximo = trilhasMaisRecentes(registros || [], canal).get(uid);
                const finalAntigo = proximo?.modo === 'finalizando' && Date.now() - proximo.horario > ESPERA_PROXIMA_MS
                    && proximo.inicio !== estado.sinal?.inicio;
                const sinal = proximo && !proximo.expirou && !finalAntigo && proximo.modo !== 'parado' ? proximo : null;
                if (estado.sinal?.id === sinal?.id) continue;
                estado.sinal = sinal;
                const jaTerminou = Boolean(sinal?.inicio && sinal.inicio === estado.terminou);
                estado.elemento.hidden = !sinal || jaTerminou;
                estado.elemento.dataset.modo = sinal?.modo || '';
                estado.player.atualizar(sinal, Boolean(sinal) && !jaTerminou);
            }
            atualizarVisibilidade();
        }
    };
}

function configurarTrilhaMestre(painel, consoleRadio, reabrir, { canal, destacar, enviar, gravarPlaylist, apagarPlaylist, enviarArquivo, baixarAudio, lerNome, importarArquivoDrive }) {
    const form = painel.querySelector('form');
    const arquivos = painel.querySelector('[data-trilha-arquivos]');
    const escolha = painel.querySelector('[data-trilha-destino]');
    const listaJogadores = painel.querySelector('[data-trilha-jogadores]');
    const nome = painel.querySelector('[data-trilha-nome]');
    const salvas = painel.querySelector('[data-trilha-playlists]');
    const escolhaPlaylist = salvas.options[0].text;
    const status = painel.querySelector('[data-trilha-mestre-status]');
    const andamento = consoleRadio.querySelector('[data-trilha-faixa]');
    const iniciar = painel.querySelector('[data-trilha-iniciar]');
    const pausar = consoleRadio.querySelector('[data-trilha-pausar]');
    const proxima = consoleRadio.querySelector('[data-trilha-proxima]');
    const parar = consoleRadio.querySelector('[data-trilha-parar]');
    const autoAvancar = consoleRadio.querySelector('[data-trilha-avanco]');
    const fechar = consoleRadio.querySelector('[data-trilha-fechar]');
    const compactar = consoleRadio.querySelector('[data-trilha-compactar]');
    const excluir = painel.querySelector('[data-trilha-excluir]');
    const fila = painel.querySelector('[data-trilha-fila]');
    const total = painel.querySelector('[data-trilha-total]');
    const filaVazia = painel.querySelector('[data-trilha-fila-vazia]');
    const moldura = consoleRadio.querySelector('[data-trilha-moldura]');
    const tela = consoleRadio.querySelector('[data-trilha-player]');
    const nova = painel.querySelector('[data-trilha-nova]');
    const editar = painel.querySelector('[data-trilha-carregar]');
    const reproduzir = painel.querySelector('[data-trilha-reproduzir]');
    const blocoSalvas = painel.querySelector('[data-trilha-bloco-salvas]');
    const origem = painel.querySelector('.trilha-editor-origem');
    const blocoSalvar = painel.querySelector('.trilha-salvar-playlist');
    const blocoTransmitir = painel.querySelector('[data-trilha-transmitir]');
    const linkYoutube = painel.querySelector('[data-trilha-youtube]');
    const adicionarYoutube = painel.querySelector('[data-trilha-adicionar-youtube]');
    const envio = painel.querySelector('[data-trilha-envio]');
    const progresso = envio.querySelector('progress');
    const textoEnvio = envio.querySelector('[data-trilha-envio-texto]');
    const percentualEnvio = envio.querySelector('[data-trilha-envio-percentual]');
    let faixasEditadas = [];
    const titulosYoutube = new Map();
    let modoEditor = canal === 'efeito' ? 'efeito' : '';
    let editada = null, alterada = false;
    let jogadores = [], registros = [], playlists = [], atual = null, ocupado = false, fimPendente = null;
    let midiaPronta = '', transicaoSincronia = '', prazoSincronia;
    let retomadaYoutube = null;
    const sufixo = canal === 'audio' ? '' : '-' + canal;
    const chaveFila = 'trilha-radio-fila-ativa' + sufixo;
    const chaveAvanco = 'trilha-radio-avanco-automatico' + sufixo;
    const limiteFaixas = canal === 'efeito' ? 1 : LIMITE_FAIXAS;
    configurarMovimento(consoleRadio);
    configurarTransparencia(consoleRadio);
    function exibirPlayer(mostrar) {
        consoleRadio.toggleAttribute('data-trilha-fechado', !mostrar);
        reabrir.hidden = mostrar || !atual;
    }
    fechar.addEventListener('click', () => {
        if (canal === 'youtube') definirCompactacao(true);
        exibirPlayer(false);
        reabrir.focus({ preventScroll: true });
    });
    reabrir.addEventListener('click', () => {
        destacar(canal);
        exibirPlayer(true);
        if (canal === 'youtube') definirCompactacao(false);
        const foco = consoleRadio.hasAttribute('data-trilha-compacto')
            ? consoleRadio.querySelector('[data-trilha-compactar]') : fechar;
        foco.focus({ preventScroll: true });
    });
    try { autoAvancar.checked = localStorage.getItem(chaveAvanco) !== 'nao'; } catch {}
    autoAvancar.addEventListener('change', () => {
        try { localStorage.setItem(chaveAvanco, autoAvancar.checked ? 'sim' : 'nao'); } catch {}
        sincronizarMesa();
    });
    const player = montarPlayer(consoleRadio, baixarAudio, {
        aoPreparar(sinal) {
            midiaPronta = sinal.inicio;
            sincronizarMesa();
        },
        aoTerminar(sinal, duracao) {
            if (atual?.sinal.id !== sinal.id) return;
            fimPendente = { id: sinal.id, duracao };
            tratarFimDaFaixa();
        },
        aoMudarYoutube(sinal, modo, posicao) {
            if (atual?.sinal.id !== sinal.id) return;
            executar(() => transmitir(atual, modo, atual.indice, posicao, false));
        }
    });
    const definirCompactacao = configurarCompactacao(consoleRadio, compacto => {
        if (canal !== 'youtube') return;
        if (compacto) {
            const sinal = atual?.sinal;
            const posicao = sinal && (player.posicaoYoutube() ?? posicaoAtual(sinal));
            player.suspenderYoutube(true);
            if (sinal?.modo !== 'tocando') return;
            retomadaYoutube = { sessao: atual.sessao, indice: atual.indice, posicao };
            executar(() => transmitir(atual, 'pausado', atual.indice, posicao));
            return;
        }
        const retomada = retomadaYoutube;
        retomadaYoutube = null;
        if (retomada && atual?.sessao === retomada.sessao && atual.indice === retomada.indice) {
            player.suspenderYoutube(false, false);
            executar(() => transmitir(atual, 'tocando', atual.indice, retomada.posicao));
        } else player.suspenderYoutube(false);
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
            const rotulo = document.createElement('strong');
            rotulo.textContent = faixa.titulo || faixa.nomeYoutube || faixa.nome;
            const tipo = document.createElement('small');
            tipo.textContent = ID_YOUTUBE.test(faixa.id) ? 'YouTube'
                : faixa.tipoExterno === 'video' ? 'Vídeo por link'
                : faixa.tipoExterno === 'audio' ? 'Áudio por link'
                : faixa.tipo?.startsWith('video/') ? 'Vídeo do aparelho' : 'Áudio do aparelho';
            nomeFaixa.append(rotulo, tipo);
            const acoes = document.createElement('div');
            acoes.className = 'trilha-fila-acoes';
            if (limiteFaixas > 1) {
                for (const [passo, seta, verbo] of [[-1, '↑', 'Subir'], [1, '↓', 'Descer']]) {
                    const mover = document.createElement('button');
                    const destino = indice + passo;
                    mover.type = 'button';
                    mover.dataset.trilhaMoverFaixa = String(passo);
                    mover.textContent = seta;
                    mover.title = verbo + ' faixa';
                    mover.setAttribute('aria-label', verbo + ' a faixa ' + (indice + 1) + ': ' + faixa.nome);
                    mover.disabled = destino < 0 || destino >= faixasEditadas.length;
                    mover.addEventListener('click', () => {
                        if (ocupado || mover.disabled) return;
                        faixasEditadas.splice(indice, 1);
                        faixasEditadas.splice(destino, 0, faixa);
                        alterada = true;
                        renderizarFila();
                        const botoes = fila.children[destino];
                        (botoes.querySelector('[data-trilha-mover-faixa="' + passo + '"]:not(:disabled)')
                            || botoes.querySelector('button:not(:disabled)')).focus();
                        status.textContent = faixa.nome + ' está na posição ' + (destino + 1) + '.';
                    });
                    acoes.append(mover);
                }
            }
            const remover = document.createElement('button');
            remover.type = 'button';
            remover.textContent = 'Remover';
            remover.setAttribute('aria-label', 'Remover faixa ' + (indice + 1));
            remover.addEventListener('click', async () => {
                if (ocupado || !await confirmar('Deseja realmente remover “' + faixa.nome + '” desta fila?')) return;
                faixasEditadas.splice(indice, 1);
                alterada = true;
                envio.hidden = true;
                renderizarFila();
                atualizarBotoes();
                (fila.children[Math.min(indice, fila.children.length - 1)]?.querySelector('button:not(:disabled)')
                    || (canal === 'youtube' ? linkYoutube : arquivos)).focus();
            });
            acoes.append(remover);
            item.append(nomeFaixa, acoes);
            if (limiteFaixas > 1) {
                const campo = document.createElement('label');
                campo.className = 'trilha-faixa-titulo';
                campo.textContent = 'Nome opcional';
                const input = document.createElement('input');
                input.type = 'text';
                input.maxLength = 100;
                input.setAttribute('aria-label', 'Nome opcional da faixa ' + (indice + 1));
                input.placeholder = faixa.nome;
                input.value = faixa.titulo || faixa.nomeYoutube || '';
                input.addEventListener('input', () => {
                    faixa.titulo = input.value.trim();
                    rotulo.textContent = faixa.titulo || faixa.nomeYoutube || faixa.nome;
                    alterada = true;
                });
                input.addEventListener('keydown', evento => {
                    if (evento.key === 'Enter') evento.preventDefault();
                });
                campo.append(input);
                item.append(campo);
                if (ID_YOUTUBE.test(faixa.id) && !faixa.nomeYoutube && !faixa.titulo) {
                    buscarTituloYoutube(faixa.id).then(titulo => {
                        if (!titulo) return;
                        faixa.nomeYoutube = titulo;
                        if (!faixa.titulo) {
                            if (!input.value) input.value = titulo;
                            rotulo.textContent = titulo;
                        }
                    });
                }
            }
            fila.append(item);
        }
    }

    function buscarTituloYoutube(id) {
        if (!titulosYoutube.has(id)) {
            titulosYoutube.set(id, (async () => {
                try {
                    const resposta = await fetch('/api/titulo-youtube?id=' + id.slice(2), { signal: AbortSignal.timeout(5500) });
                    if (!resposta.ok) return '';
                    const { titulo } = await resposta.json();
                    return typeof titulo === 'string' ? titulo.slice(0, 100) : '';
                } catch { return ''; }
            })());
        }
        return titulosYoutube.get(id);
    }

    function adicionarFaixas(faixas) {
        if (faixasEditadas.length + faixas.length > limiteFaixas) throw new Error(
            canal === 'efeito' ? 'Remova o efeito atual antes de adicionar outro.' : 'A playlist comporta até 30 faixas.'
        );
        faixasEditadas.push(...faixas);
        alterada = true;
        envio.hidden = true;
        renderizarFila();
    }

    arquivos.addEventListener('change', () => {
        const selecionados = [...arquivos.files];
        arquivos.value = '';
        if (!selecionados.length) return;
        executar(() => {
            adicionarFaixas(selecionados.map(arquivo => {
                const tipo = formatoAudio(arquivo);
                if (tipo.startsWith('video/') !== (canal === 'video')) {
                    throw new Error(canal === 'video' ? 'Escolha um vídeo do aparelho.' : 'Escolha um arquivo de áudio.');
                }
                return { nome: arquivo.name, arquivo, tipo };
            }));
        });
    });

    function incluirYoutube() {
        executar(() => {
            const id = idYoutube(linkYoutube.value);
            if (!id) throw new Error('Cole o link de um vídeo individual do YouTube.');
            adicionarFaixas([{ id, nome: 'Vídeo do YouTube · ' + id.slice(2) }]);
            linkYoutube.value = '';
        });
    }
    adicionarYoutube.addEventListener('click', incluirYoutube);
    linkYoutube.addEventListener('keydown', evento => {
        if (evento.key === 'Enter') {
            evento.preventDefault();
            incluirYoutube();
        }
    });

    function mostrarEnvio(texto, valor) {
        envio.hidden = false;
        textoEnvio.textContent = texto;
        progresso.value = valor;
        percentualEnvio.textContent = valor + '%';
    }

    async function lerFaixas() {
        const pendentes = faixasEditadas.filter(faixa => faixa.arquivo);
        const totalBytes = pendentes.reduce((soma, faixa) => soma + faixa.arquivo.size, 0);
        let enviados = 0;
        for (const [indice, faixa] of pendentes.entries()) {
            const rotulo = 'Enviando ' + (indice + 1) + ' de ' + pendentes.length + ' · ' + faixa.nome;
            mostrarEnvio(rotulo, Math.floor(100 * enviados / totalBytes));
            try {
                faixa.id = await enviarArquivo(faixa.arquivo, bytes => {
                    mostrarEnvio(rotulo, Math.min(99, Math.floor(100 * (enviados + bytes) / totalBytes)));
                });
                enviados += faixa.arquivo.size;
                delete faixa.arquivo;
            } catch (erro) {
                mostrarEnvio('Envio interrompido · ' + faixa.nome, progresso.value);
                throw erro;
            }
        }
        if (pendentes.length) mostrarEnvio('Envio concluído.', 100);
        return faixasEditadas.map(faixa => faixa.id);
    }

    async function abrirFaixas(ids) {
        return Promise.all(ids.map(async (id, indice) => {
            if (ID_YOUTUBE.test(id)) return { id, nome: 'Vídeo do YouTube · ' + id.slice(2) };
            const remoto = midiaExterna(id);
            if (remoto) return descreverMidiaExterna(id, remoto);
            const info = await lerNome(id).catch(() => ({ nome: 'Faixa ' + (indice + 1) }));
            return { id, ...info };
        }));
    }

    function temProxima() { return Boolean(atual && atual.indice + 1 < atual.faixas.length); }

    function todosConfirmaram(fase) {
        const confirmados = new Set(registros.filter(registro => {
            if (registro.grupoId !== grupoConfirmacaoTrilha(canal) || registro.recipientUid !== 'MESTRE') return false;
            const dados = decodificar(registro);
            return dados?.inicio === atual.sinal.inicio && dados.fase === fase;
        }).map(registro => registro.senderUid));
        return atual.destinos.every(uid => confirmados.has(uid));
    }

    function sincronizarMesa() {
        clearTimeout(prazoSincronia);
        if (ocupado || !atual?.sinal.inicio || transicaoSincronia === atual.sinal.id) return;
        const { modo, prazo, posicao } = atual.sinal;
        const restante = prazo - Date.now();
        if (modo === 'preparando') {
            if ((midiaPronta === atual.sinal.inicio && todosConfirmaram('pronta')) || restante <= 0) {
                transicaoSincronia = atual.sinal.id;
                executar(() => transmitir(atual, 'tocando', atual.indice, posicao));
            } else prazoSincronia = setTimeout(sincronizarMesa, restante);
        } else if (modo === 'finalizando') {
            const avancarAutomaticamente = temProxima() && autoAvancar.checked;
            if (todosConfirmaram('fim') || (avancarAutomaticamente && restante <= 0)) {
                transicaoSincronia = atual.sinal.id;
                executar(() => {
                    if (!temProxima()) return encerrar();
                    if (autoAvancar.checked) return avancar();
                    return transmitir(atual, 'aguardando', atual.indice, posicao);
                });
            } else if (avancarAutomaticamente) prazoSincronia = setTimeout(sincronizarMesa, restante);
        }
    }

    function tratarFimDaFaixa() {
        if (ocupado || !fimPendente) return;
        const fim = fimPendente;
        fimPendente = null;
        if (atual?.sinal.id !== fim.id) return;
        executar(() => {
            if (atual.sinal.inicio) return transmitir(atual, 'finalizando', atual.indice, fim.duracao);
            if (!temProxima()) return encerrar();
            if (autoAvancar.checked) return avancar();
            return transmitir(atual, 'aguardando', atual.indice, fim.duracao);
        });
    }

    function atualizarBotoes() {
        const selecionada = playlists.find(p => p.documento.id === salvas.value);
        const podeEditar = modoEditor === 'nova' || (modoEditor === 'editar' && editada?.documento.id === selecionada?.documento.id && Boolean(editada));
        const podeTocar = modoEditor === 'reproduzir' && Boolean(selecionada);
        painel.dataset.trilhaModo = modoEditor;
        blocoSalvas.hidden = !['editar', 'reproduzir'].includes(modoEditor);
        form.hidden = !podeEditar && !podeTocar && modoEditor !== 'efeito';
        origem.hidden = !podeEditar && modoEditor !== 'efeito';
        blocoSalvar.hidden = !podeEditar;
        blocoTransmitir.hidden = !podeTocar && modoEditor !== 'efeito';
        excluir.hidden = modoEditor !== 'editar';
        for (const [botao, modo] of [[nova, 'nova'], [editar, 'editar'], [reproduzir, 'reproduzir']]) {
            botao.disabled = ocupado;
            botao.setAttribute('aria-pressed', String(modoEditor === modo));
        }
        salvas.disabled = ocupado;
        listaJogadores.hidden = escolha.value !== 'escolher';
        arquivos.disabled = nome.disabled = linkYoutube.disabled = adicionarYoutube.disabled = ocupado;
        consoleRadio.dataset.trilhaEstado = atual?.sinal.modo || 'espera';
        consoleRadio.hidden = !atual;
        iniciar.disabled = ocupado || !destinatarios().length || (!podeTocar && !(modoEditor === 'efeito' && faixasEditadas.length));
        pausar.disabled = ocupado || !atual || ['preparando', 'finalizando'].includes(atual.sinal.modo);
        pausar.textContent = atual?.sinal.modo === 'aguardando' ? 'Repetir faixa'
            : atual?.sinal.modo === 'pausado' ? 'Retomar para jogadores' : 'Pausar para jogadores';
        proxima.disabled = ocupado || !temProxima();
        parar.disabled = ocupado || !atual;
        if (canal === 'youtube') compactar.disabled = fechar.disabled = reabrir.disabled = ocupado;
        excluir.disabled = ocupado || !editada || editada.mista || !podeEditar;
        painel.querySelector('[data-trilha-salvar]').disabled = ocupado || !podeEditar || !faixasEditadas.length;
        const estados = {
            preparando: 'Sincronizando as fichas', tocando: 'No ar', pausado: 'Pausada',
            aguardando: 'Aguardando próxima faixa', finalizando: 'As fichas podem terminar de reproduzir'
        };
        andamento.textContent = atual ? estados[atual.sinal.modo] + ' · Faixa ' + (atual.indice + 1) + ' de ' + atual.faixas.length + ' · ' + atual.destinos.length + (atual.destinos.length === 1 ? ' jogador' : ' jogadores') : 'Nenhuma trilha no ar.';
    }

    async function executar(acao, propagarErro = false) {
        if (ocupado) {
            if (propagarErro) throw new Error('Aguarde a operação em andamento neste canal.');
            return;
        }
        ocupado = true;
        status.textContent = '';
        atualizarBotoes();
        try { await acao(); } catch (erro) {
            if (propagarErro) throw erro;
            console.error('Falha na trilha:', erro);
            status.textContent = erro.code === 'resource-exhausted'
                ? 'O Firebase atingiu um limite de uso. Tente de novo mais tarde.'
                : erro.code ? 'O rádio não conseguiu salvar ou transmitir. Tente de novo.' : erro.message;
        } finally {
            ocupado = false;
            atualizarBotoes();
            tratarFimDaFaixa();
            sincronizarMesa();
        }
    }

    async function transmitir(base, modo, indice, posicao, refletir = true, arquivoDrive) {
        const id = base.faixas[indice];
        const remoto = midiaExterna(id);
        const google = remoto && localizarArquivoGoogle(remoto.url);
        if (modo === 'tocando' && google && importarArquivoDrive) {
            const nome = arquivoDrive?.arquivo.nome || descreverMidiaExterna(id, remoto).nome;
            const progresso = arquivoDrive?.progresso || (texto => { status.textContent = texto; });
            const importado = await importarArquivoDrive(google, { nome, tipo: remoto.canal }, progresso);
            const faixas = base.faixas.map((faixa, i) => i === indice ? importado : faixa);
            base = { ...base, faixas };
        }
        const novaSessao = base.sessao !== atual?.sessao;
        const mesmoInicio = !novaSessao && atual?.indice === indice;
        const retomando = mesmoInicio && ['preparando', 'pausado'].includes(atual?.sinal.modo);
        const prepararInicio = ['audio', 'video'].includes(canal) && modo === 'tocando' && posicao === 0 && !retomando;
        if (prepararInicio) modo = 'preparando';
        const sinal = { sessao: base.sessao, modo, audio: base.faixas[indice] || '', posicao, indice };
        if (prepararInicio) {
            sinal.inicio = crypto.randomUUID();
            sinal.prazo = Date.now() + ESPERA_INICIO_MS;
        } else if (mesmoInicio && atual?.sinal.inicio && modo !== 'parado') {
            sinal.inicio = atual.sinal.inicio;
            if (modo === 'tocando') sinal.iniciarEm = Date.now() + ANTECEDENCIA_MS;
            if (modo === 'finalizando') sinal.prazo = Date.now() + ESPERA_PROXIMA_MS;
        }
        const ativos = [...trilhasMaisRecentes(registros, canal).values()].filter(doc => !doc.expirou && doc.modo !== 'parado');
        const anteriores = new Set([...(atual?.destinos || []), ...ativos.map(doc => doc.uid)]);
        const comandos = new Map(base.destinos.map(uid => [uid, sinal]));
        for (const uid of anteriores) {
            if (!comandos.has(uid)) comandos.set(uid, { sessao: base.sessao, modo: 'parado', audio: '', posicao: 0 });
        }
        const retorno = await enviar(canal, comandos, registros);
        atual = modo === 'parado' ? null : { ...base, indice, sinal: { ...sinal, id: retorno.id, horario: retorno.horario } };
        if (canal === 'youtube' && (!atual || novaSessao)) {
            retomadaYoutube = null;
            definirCompactacao(false, false);
            player.suspenderYoutube(false, false);
        }
        if (atual && novaSessao) destacar(canal);
        if (!atual || novaSessao) exibirPlayer(true);
        try {
            if (atual) sessionStorage.setItem(chaveFila, JSON.stringify({ sessao: base.sessao, faixas: base.faixas }));
            else sessionStorage.removeItem(chaveFila);
        } catch {}
        player.atualizar(atual?.sinal || null, Boolean(atual), refletir);
        moldura.hidden = tela.hidden;
    }

    async function avancar() { if (temProxima()) await transmitir(atual, 'tocando', atual.indice + 1, 0); }
    async function encerrar() { if (atual) await transmitir(atual, 'parado', atual.indice, 0); }

    form.addEventListener('submit', evento => {
        evento.preventDefault();
        if (!['reproduzir', 'efeito'].includes(modoEditor)) return;
        executar(async () => {
            const destinos = destinatarios();
            if (!destinos.length) throw new Error('Escolha quem vai receber a reprodução.');
            const faixas = modoEditor === 'efeito' ? await lerFaixas() : playlists.find(p => p.documento.id === salvas.value)?.faixas;
            if (!faixas?.length) throw new Error('Escolha uma playlist para reproduzir.');
            await transmitir({ sessao: crypto.randomUUID(), destinos, faixas }, 'tocando', 0, 0);
            status.textContent = 'Reprodução enviada aos jogadores.';
        });
    });
    function limparEditor() {
        faixasEditadas = [];
        editada = null;
        alterada = false;
        arquivos.value = nome.value = linkYoutube.value = '';
        envio.hidden = true;
        renderizarFila();
    }
    function confirmarDescarte() {
        return !alterada || confirmar('Descartar as alterações que ainda não foram salvas?');
    }
    async function abrirModo(modo) {
        if (ocupado || modoEditor === modo || !await confirmarDescarte()) return;
        limparEditor();
        modoEditor = modo;
        salvas.value = '';
        status.textContent = '';
        atualizarBotoes();
        (modo === 'nova' ? nome : salvas).focus();
    }
    nova.addEventListener('click', () => abrirModo('nova'));
    editar.addEventListener('click', () => abrirModo('editar'));
    reproduzir.addEventListener('click', () => abrirModo('reproduzir'));
    nome.addEventListener('input', () => { alterada = true; });
    salvas.addEventListener('change', async () => {
        if (modoEditor !== 'editar') {
            atualizarBotoes();
            return;
        }
        if (!await confirmarDescarte()) {
            salvas.value = editada?.documento.id || '';
            return;
        }
        executar(async () => {
            limparEditor();
            const playlist = playlists.find(p => p.documento.id === salvas.value);
            if (!playlist) return;
            faixasEditadas = await abrirFaixas(playlist.faixas);
            for (const [i, titulo, automatico] of playlist.titulos) {
                faixasEditadas[i][automatico ? 'nomeYoutube' : 'titulo'] = titulo;
            }
            editada = playlist;
            nome.value = playlist.nome;
            renderizarFila();
            if (playlist.mista) status.textContent = 'Ao salvar, esta categoria será criada como uma playlist separada.';
        });
    });
    escolha.addEventListener('change', atualizarBotoes);
    listaJogadores.addEventListener('change', atualizarBotoes);
    proxima.addEventListener('click', () => executar(avancar));
    parar.addEventListener('click', () => executar(encerrar));
    pausar.addEventListener('click', () => executar(async () => {
        if (!atual) return;
        if (atual.sinal.modo === 'aguardando') {
            await transmitir(atual, 'tocando', atual.indice, 0);
            return;
        }
        const modo = atual.sinal.modo === 'tocando' ? 'pausado' : 'tocando';
        await transmitir(atual, modo, atual.indice, player.posicaoYoutube() ?? posicaoAtual(atual.sinal));
    }));
    painel.querySelector('[data-trilha-salvar]').addEventListener('click', () => executar(async () => {
        const rotulo = nome.value.trim();
        if (!rotulo) throw new Error('Dê um nome para a playlist.');
        const chave = rotulo.toLocaleLowerCase('pt-BR');
        const anterior = editada?.mista ? null : editada?.documento;
        if (anterior && !playlists.some(p => p.documento.id === anterior.id)) throw new Error('Essa playlist mudou em outra aba. Abra a versão atual antes de salvar.');
        if (playlists.some(p => !p.mista && p.documento.id !== anterior?.id && p.nome.toLocaleLowerCase('pt-BR') === chave)) {
            throw new Error('Já existe uma playlist com esse nome nesta categoria. Escolha outro nome.');
        }
        const idsPrevistos = faixasEditadas.map(faixa => faixa.id || ('a_' + '0'.repeat(32)));
        const tamanho = new TextEncoder().encode(JSON.stringify({ nome: rotulo, faixas: idsPrevistos, canal })).length;
        if (tamanho > LIMITE_DADOS_PLAYLIST) {
            throw new Error('Os links deixaram a playlist grande demais para salvar. Divida as faixas em duas playlists.');
        }
        const faixas = await lerFaixas();
        const titulos = faixasEditadas.flatMap((faixa, i) => {
            const titulo = faixa.titulo || faixa.nomeYoutube;
            return titulo ? [[i, titulo, !faixa.titulo]] : [];
        });
        await gravarPlaylist({ nome: rotulo, faixas, canal }, anterior, titulos);
        limparEditor();
        modoEditor = '';
        status.textContent = 'Playlist “' + rotulo + '” salva com ' + faixas.length + (faixas.length === 1 ? ' faixa.' : ' faixas.');
    }));
    excluir.addEventListener('click', async () => {
        const playlist = playlists.find(p => p.documento.id === salvas.value);
        if (!playlist || playlist.mista || !await confirmar('Excluir a playlist “'+playlist.nome+'”?')) return;
        executar(async () => {
            await apagarPlaylist(playlist.documento);
            limparEditor();
            salvas.value = '';
            status.textContent = 'Playlist excluída.';
        });
    });

    atualizarBotoes();
    return {
        adicionarLink(id, nomeEscolhido) {
            if (ocupado) throw new Error('Aguarde a operação em andamento neste canal.');
            if (!['nova', 'editar'].includes(modoEditor) || (modoEditor === 'editar' && !editada)) abrirModo('nova');
            const faixa = descreverMidiaExterna(id, midiaExterna(id));
            adicionarFaixas([{ ...faixa, titulo: nomeEscolhido || '' }]);
            atualizarBotoes();
            status.textContent = 'Link adicionado à fila. Salve a playlist para guardar a alteração.';
        },
        transmitirLink(id, destinos, arquivo, progresso) {
            return executar(async () => {
                const midia = midiaExterna(id);
                if (!importarArquivoDrive || !localizarArquivoGoogle(midia.url)) await testarMidiaExterna(midia);
                await transmitir({ sessao: crypto.randomUUID(), destinos, faixas: [id] }, 'tocando', 0, 0, true, { arquivo, progresso });
            }, true);
        },
        recolher() { if (atual) exibirPlayer(false); },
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
        atualizar(lista, listas) {
            registros = lista;
            playlists = listas;
            const selecionada = salvas.value;
            salvas.replaceChildren(new Option(escolhaPlaylist, ''), ...playlists.map(p =>
                new Option(p.nome + (p.mista ? ' · antiga' : '') + ' (' + p.faixas.length + ')', p.documento.id)));
            if (playlists.some(p => p.documento.id === selecionada)) salvas.value = selecionada;
            const ativas = [...trilhasMaisRecentes(registros, canal).values()].filter(s => !s.expirou && s.modo !== 'parado');
            if (!atual && !ocupado && ativas.length) {
                const sinal = ativas.sort((a,b) => b.horario - a.horario)[0];
                let faixas = [sinal.audio], indice = 0;
                try {
                    const filaAnterior = JSON.parse(sessionStorage.getItem(chaveFila));
                    if (filaAnterior?.sessao === sinal.sessao && Array.isArray(filaAnterior.faixas)
                        && filaAnterior.faixas.every(idValido) && filaAnterior.faixas[sinal.indice] === sinal.audio) {
                        faixas = filaAnterior.faixas;
                        indice = sinal.indice;
                    }
                } catch {}
                atual = { sinal, sessao: sinal.sessao, destinos: ativas.filter(s => s.sessao === sinal.sessao).map(s => s.uid), indice, faixas };
                exibirPlayer(false);
                player.atualizar(sinal, true);
                moldura.hidden = tela.hidden;
            }
            atualizarBotoes();
            sincronizarMesa();
        },
        reiniciar() {
            clearTimeout(prazoSincronia);
            midiaPronta = transicaoSincronia = '';
            atual = null;
            retomadaYoutube = null;
            definirCompactacao(false, false);
            player.suspenderYoutube(false, false);
            exibirPlayer(true);
            fimPendente = null;
            registros = [];
            playlists = [];
            limparEditor();
            modoEditor = canal === 'efeito' ? 'efeito' : '';
            salvas.replaceChildren(new Option(escolhaPlaylist, ''));
            renderizarFila();
            player.atualizar(null, false);
            moldura.hidden = true;
            atualizarBotoes();
        }
    };
}

function copiarModelo(modelo, canal) {
    const elemento = modelo.content.firstElementChild.cloneNode(true);
    if (canal === 'audio') return elemento;
    const comIds = [elemento, ...elemento.querySelectorAll('[id]')];
    for (const alvo of comIds) if (alvo.id) alvo.id += '-' + canal;
    for (const atributo of ['aria-controls', 'aria-labelledby', 'aria-describedby', 'for']) {
        for (const alvo of [elemento, ...elemento.querySelectorAll('[' + atributo + ']')]) {
            if (alvo.hasAttribute(atributo)) alvo.setAttribute(atributo, alvo.getAttribute(atributo) + '-' + canal);
        }
    }
    return elemento;
}

export function configurarCentralTrilhasMestre(central, opcoes) {
    const editores = central.querySelector('[data-trilha-editores]');
    const consoles = central.querySelector('[data-trilha-consoles]');
    const bandeja = central.querySelector('[data-trilha-bandeja]');
    const modeloConsole = central.querySelector('[data-trilha-modelo-console]');
    const modeloEditor = central.querySelector('[data-trilha-modelo-editor]');
    const paineis = new Map();
    const modulos = new Map();
    const tiposConhecidos = new Map();
    let revisao = 0;

    function destacar(atual) {
        for (const [canal, modulo] of modulos) if (canal !== atual) modulo.recolher();
    }

    for (const canal of CANAIS) {
        const editor = copiarModelo(modeloEditor, canal);
        const consoleRadio = copiarModelo(modeloConsole, canal);
        const reabrir = document.createElement('button');
        reabrir.type = 'button';
        reabrir.hidden = true;
        reabrir.className = 'trilha-reabrir';
        reabrir.setAttribute('data-trilha-reabrir', '');
        reabrir.setAttribute('aria-controls', consoleRadio.id);
        reabrir.textContent = 'Abrir ' + TITULOS[canal];
        editor.querySelector('[data-trilha-editor-titulo]').textContent = TITULOS[canal];
        consoleRadio.querySelector('h3').textContent = 'No ar · ' + TITULOS[canal];
        consoleRadio.dataset.trilhaCanal = canal;
        editor.querySelector('.trilha-youtube-entrada').hidden = canal !== 'youtube';
        editor.querySelector('[data-trilha-entrada-arquivos]').hidden = canal === 'youtube';
        editor.querySelector('[data-trilha-arquivo-rotulo]').textContent = canal === 'video' ? 'Adicionar vídeos do aparelho' : 'Adicionar áudios do aparelho';
        editor.querySelector('[data-trilha-arquivos]').accept = canal === 'video' ? '.mp4,.webm,.mov' : '.mp3,.wav,.ogg,.m4a,.aac,.flac,.opus';
        editor.querySelector('[id^="trilha-limite"]').textContent = {
            audio: 'Até 30 faixas por playlist. MP3 até 200 MB por arquivo. Outros áudios até 20 MB. O envio começa ao salvar ou reproduzir.',
            video: 'Até 30 vídeos por playlist. MP4, WebM ou MOV até 20 MB por arquivo. O envio começa ao salvar ou reproduzir.',
            youtube: 'Até 30 links por playlist. Adicione o link de cada vídeo.',
            efeito: 'Selecione um áudio para tocar por cima das outras transmissões.'
        }[canal];
        const arquivos = editor.querySelector('[data-trilha-arquivos]');
        if (canal === 'youtube') arquivos.removeAttribute('aria-describedby');
        if (canal === 'efeito') {
            arquivos.multiple = false;
            editor.querySelector('[data-trilha-modos]').hidden = true;
            editor.querySelector('[data-trilha-iniciar]').textContent = 'Tocar efeito para jogadores';
            consoleRadio.querySelector('.trilha-avanco').hidden = true;
            consoleRadio.querySelector('[data-trilha-proxima]').hidden = true;
            const detalhes = document.createElement('details');
            detalhes.className = 'trilha-efeito';
            const resumo = document.createElement('summary');
            resumo.textContent = 'Tocar efeito sonoro avulso';
            detalhes.append(resumo, editor);
            paineis.get('audio').append(detalhes);
        } else {
            const secao = document.createElement('div');
            secao.id = 'trilha-editor-' + canal;
            secao.hidden = true;
            secao.append(editor);
            editores.append(secao);
            paineis.set(canal, secao);
        }
        consoles.append(consoleRadio);
        bandeja.append(reabrir);
        modulos.set(canal, configurarTrilhaMestre(editor, consoleRadio, reabrir, { ...opcoes, canal, destacar }));
    }

    const painelDrives = central.querySelector('#trilha-editor-drives');
    paineis.set('drives', painelDrives);
    paineis.set('ambiente', central.querySelector('#soundpads'));
    const drives = configurarLinksDrives(painelDrives, {
        compartilhar: opcoes.compartilharArquivo,
        detectarGoogle: opcoes.detectarGoogle,
        enderecoMidia: arquivo => midiaExterna(idLinkDeMidia(arquivo.url, arquivo.tipo)).url.href,
        adicionarPlaylist(arquivo) {
            const id = idLinkDeMidia(arquivo.url, arquivo.tipo);
            modulos.get(arquivo.tipo).adicionarLink(id, arquivo.nome);
            const botao = central.querySelector('[data-trilha-categoria="' + arquivo.tipo + '"]');
            if (botao.getAttribute('aria-expanded') !== 'true') botao.click();
            paineis.get(arquivo.tipo).querySelector('[data-trilha-nome]').focus();
        },
        reproduzir: (arquivo, destinos, progresso) => modulos.get(arquivo.tipo)
            .transmitirLink(idLinkDeMidia(arquivo.url, arquivo.tipo), destinos.map(jogador => jogador.uid), arquivo, progresso)
    });
    const botoes = [...central.querySelectorAll('[data-trilha-categoria]')];
    for (const botao of botoes) {
        botao.setAttribute('aria-controls', paineis.get(botao.dataset.trilhaCategoria).id);
        botao.addEventListener('click', () => {
            const abrir = botao.getAttribute('aria-expanded') !== 'true';
            for (const opcao of botoes) {
                const aberta = abrir && opcao === botao;
                opcao.setAttribute('aria-expanded', String(aberta));
                paineis.get(opcao.dataset.trilhaCategoria).hidden = !aberta;
            }
        });
    }

    function tipoDaFaixa(id) {
        if (ID_YOUTUBE.test(id)) return Promise.resolve('youtube');
        const remoto = midiaExterna(id);
        if (remoto) return Promise.resolve(remoto.canal);
        if (!tiposConhecidos.has(id)) {
            tiposConhecidos.set(id, opcoes.lerNome(id).then(({ tipo }) => tipo?.startsWith('video/') ? 'video' : 'audio')
                .catch(() => { tiposConhecidos.delete(id); return 'audio'; }));
        }
        return tiposConhecidos.get(id);
    }

    async function catalogar(lista, uid) {
        const doMestre = lista.filter(doc => doc.recipientUid === uid);
        const playlists = doMestre.filter(doc => doc.grupoId === GRUPO_PLAYLIST)
            .sort(maisRecente).map(doc => ({ ...decodificar(doc), documento: doc }))
            .filter(p => typeof p.nome === 'string' && Array.isArray(p.faixas) && p.faixas.length > 0 && p.faixas.every(idValido));
        const grupos = await Promise.all(playlists.map(async p => {
            const titulosDocs = doMestre.filter(doc => doc.grupoId === grupoTitulosPlaylist(p.documento.id));
            p.documento = { ...p.documento, titulosDocs };
            p.titulos = titulosDocs.map(decodificar).filter(Array.isArray).flat().filter(titulo =>
                Array.isArray(titulo) && Number.isInteger(titulo[0]) && titulo[0] >= 0 && titulo[0] < p.faixas.length
                && typeof titulo[1] === 'string' && titulo[1].length <= 100);
            if (modulos.has(p.canal)) return [p];
            const tipos = await Promise.all(p.faixas.map(tipoDaFaixa));
            const canais = [...new Set(tipos)];
            return canais.map(canal => {
                const indices = tipos.flatMap((tipo, i) => tipo === canal ? [i] : []);
                return { ...p, canal, mista: canais.length > 1, faixas: indices.map(i => p.faixas[i]),
                    titulos: p.titulos.filter(([i]) => indices.includes(i)).map(([i, ...titulo]) => [indices.indexOf(i), ...titulo]) };
            });
        }));
        return grupos.flat();
    }

    return {
        jogadores(lista) {
            for (const modulo of modulos.values()) modulo.jogadores(lista);
            drives.jogadores(lista);
        },
        async atualizar(lista, uid) {
            const versao = ++revisao;
            const registros = lista.filter(ehRegistroDaTrilha);
            const playlists = await catalogar(registros, uid);
            if (versao !== revisao) return;
            for (const [canal, modulo] of modulos) modulo.atualizar(registros, playlists.filter(p => p.canal === canal));
        },
        reiniciar() {
            revisao++;
            tiposConhecidos.clear();
            for (const modulo of modulos.values()) modulo.reiniciar();
            drives.reiniciar();
        }
    };
}

