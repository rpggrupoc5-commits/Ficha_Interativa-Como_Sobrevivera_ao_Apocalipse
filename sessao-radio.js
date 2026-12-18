// Há uma única sessão de mídia por página, mesmo com vários canais.
const ativos = new Set();
let principal;
const sessao = navigator.mediaSession;

function controles(canal) {
    principal = canal;
    if (!sessao) return;
    for (const acao of ['play', 'pause', 'stop']) {
        try {
            sessao.setActionHandler(acao, !canal ? null : acao === 'play' ? canal.tocar : canal.pausar);
        } catch { /* Alguns aparelhos não oferecem todos os controles. */ }
    }
    if (window.MediaMetadata) {
        sessao.metadata = canal ? new MediaMetadata({ title: canal.titulo(), artist: 'Rádio da mesa' }) : null;
    }
    sessao.playbackState = !canal ? 'none' : canal.audio.paused ? 'paused' : 'playing';
}

export function acompanharAudio(audio, { titulo, permitido, aoBloquear, fundo }) {
    let pausado = false;
    let retomar = false;
    const canal = {
        audio, titulo, fundo,
        pausar() {
            pausado = true;
            retomar = false;
            audio.pause();
            if (sessao && principal === canal) sessao.playbackState = 'paused';
        },
        async tocar() {
            if (!permitido() || audio.ended || !audio.paused) return;
            pausado = false;
            try { await audio.play(); }
            catch (erro) {
                if (erro.name !== 'AbortError' && permitido()) aoBloquear();
            }
        },
        ocultar() {
            retomar = retomar || (!pausado && !audio.paused && permitido());
            fundo?.(true);
        },
        voltar() {
            fundo?.(false);
            if (retomar && !pausado) void canal.tocar();
            retomar = false;
        }
    };
    function liberar() {
        pausado = retomar = false;
        ativos.delete(canal);
        if (canal === principal) controles([...ativos].reverse().find(c => !c.audio.paused));
    }
    audio.addEventListener('playing', () => {
        if (!permitido() || audio.paused) return;
        pausado = false;
        ativos.add(canal);
        controles(canal);
        if (document.hidden) canal.ocultar();
    });
    audio.addEventListener('pause', () => {
        if (!ativos.has(canal) || !audio.paused) return;
        if (document.hidden && !pausado) retomar = true;
        if (principal === canal && sessao) sessao.playbackState = 'paused';
    });
    audio.addEventListener('ended', liberar);
    return { liberar, pausado: () => pausado, tocar: canal.tocar };
}

function visibilidade() {
    for (const canal of ativos) {
        if (document.hidden) canal.ocultar();
        else canal.voltar();
    }
}
document.addEventListener('visibilitychange', visibilidade);
document.addEventListener('resume', visibilidade);
window.addEventListener('pageshow', visibilidade);
window.addEventListener('pagehide', () => {
    for (const canal of ativos) canal.ocultar();
});
