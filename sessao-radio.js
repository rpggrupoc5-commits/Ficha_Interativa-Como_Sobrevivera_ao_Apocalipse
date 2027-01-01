// Há uma única sessão de mídia por página, mesmo com vários canais.
const ativos = new Set();
let principal;
const sessao = navigator.mediaSession;

function controles(canal) {
    principal = canal;
    if (!sessao) return;
    const comandos = canal?.aoVivo || canal;
    for (const acao of ['play', 'pause', 'stop']) {
        try {
            sessao.setActionHandler(acao, !comandos ? null : acao === 'play' ? comandos.tocar : comandos.pausar);
        } catch { /* Alguns aparelhos não oferecem todos os controles. */ }
    }
    if (window.MediaMetadata) {
        sessao.metadata = canal ? new MediaMetadata({ title: canal.titulo(), artist: 'Rádio da mesa' }) : null;
    }
    sessao.playbackState = !canal ? 'none' : canal.audio.paused ? 'paused' : 'playing';
}

export function acompanharAudio(audio, { titulo, permitido, aoBloquear, fundo, aoVivo }) {
    let pausado = false;
    let retomar = false;
    let tentativa, posicao = 0, emFundo = false;
    // A sessão é exclusiva da fonte atual. Nunca restaure a posição em outra faixa.
    function guardar() {
        if (Number.isFinite(audio.duration) && audio.currentTime > 0 && !audio.ended) posicao = audio.currentTime;
    }
    function restaurar() {
        if (posicao > 0 && audio.currentTime === 0 && Number.isFinite(audio.duration) && posicao < audio.duration) {
            audio.currentTime = posicao;
        }
    }
    audio.addEventListener('timeupdate', () => {
        if (!audio.paused && permitido()) guardar();
    });
    audio.addEventListener('loadedmetadata', () => {
        if (!aoVivo && retomar && permitido()) restaurar();
    });
    const canal = {
        audio, titulo, fundo, aoVivo,
        pausar() {
            clearTimeout(tentativa);
            pausado = true;
            retomar = false;
            audio.pause();
            if (sessao && principal === canal) sessao.playbackState = 'paused';
        },
        async tocar() {
            if (!permitido() || audio.ended || !audio.paused) return;
            pausado = false;
            restaurar();
            try { await audio.play(); }
            catch (erro) {
                if (permitido() && !pausado && audio.paused) aoBloquear();
            }
        },
        ocultar() {
            emFundo = true;
            guardar();
            retomar = retomar || (!pausado && !audio.paused && permitido());
            fundo?.(true);
        },
        voltar() {
            emFundo = false;
            clearTimeout(tentativa);
            fundo?.(false);
            if (!aoVivo && retomar && !pausado && permitido()) {
                restaurar();
                if (audio.paused) void canal.tocar();
                else retomar = false;
            }
        }
    };
    function liberar() {
        clearTimeout(tentativa);
        posicao = 0;
        emFundo = pausado = retomar = false;
        ativos.delete(canal);
        if (canal === principal) controles([...ativos].reverse().find(c => !c.audio.paused));
    }
    audio.addEventListener('playing', () => {
        if (!permitido() || audio.paused) return;
        pausado = false;
        retomar = false;
        ativos.add(canal);
        controles(canal);
        if (document.hidden) canal.ocultar();
    });
    audio.addEventListener('pause', () => {
        if (!ativos.has(canal) || !audio.paused) return;
        // O player ao vivo gerencia as próprias tentativas, inclusive em segundo plano.
        if (!aoVivo && (document.hidden || emFundo) && !pausado && permitido() && !audio.ended) {
            guardar();
            retomar = true;
            clearTimeout(tentativa);
            // Uma tentativa imediata para interrupção transitória. Sem insistir se o sistema bloquear.
            tentativa = setTimeout(() => {
                if (retomar && !pausado && audio.paused && permitido()) void canal.tocar();
            }, 250);
        }
        if (principal === canal && sessao) sessao.playbackState = 'paused';
    });
    if (!aoVivo) audio.addEventListener('ended', liberar);
    return { liberar, pausado: () => pausado, tocar: canal.tocar, pausar: canal.pausar };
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

window.addEventListener('focus', visibilidade);
document.addEventListener('freeze', () => { for (const canal of ativos) canal.ocultar(); });
