import { modoLeve, acompanharDesempenho } from './desempenho.js';
import { prioridade, haPrioridade } from './prioridade-audio.js';

async function carregar(id, contexto, signal) {
    const url = new URL('./ambiente/' + id + '.mp3', import.meta.url);
    let cache, resposta;
    try {
        cache = await caches.open('soundpads-v1');
        resposta = await cache.match(url);
    } catch { /* Sem armazenamento persistente, usar o cache HTTP. */ }
    if (!resposta) {
        resposta = await fetch(url, { signal, cache: 'force-cache' });
        if (!resposta.ok) throw Error('Áudio indisponível');
        cache?.put(url, resposta.clone()).catch(() => {});
    }
    return contexto.decodeAudioData(await resposta.arrayBuffer());
}

export function criarMixer(catalogo, atualizar, avisar) {
    const ativos = new Map();
    let ctx, saida, nivel = 0.65;
    const saindo = new Set();
    const limite = () => modoLeve() ? 4 : 32;

    function ajustar() {
        if (!saida) return;
        const ganho = nivel * (haPrioridade() ? 0.19 : 1) / Math.sqrt(Math.max(1, ativos.size));
        saida.gain.setTargetAtTime(ganho, ctx.currentTime, haPrioridade() ? 0.04 : 0.18);
    }
    prioridade.addEventListener('change', ajustar);

    function liberar() {
        try {
            if (!ctx) {
                ctx = new AudioContext();
                saida = ctx.createGain();
                saida.connect(ctx.destination);
                ajustar();
            }
            if (ctx.state !== 'running') ctx.resume().catch(() => avisar('Toque para liberar o áudio.'));
        } catch { avisar('Áudio indisponível neste navegador.'); }
    }
    for (const evento of ['pointerup', 'keydown']) document.addEventListener(evento, liberar, { once: true });

    function remover(id, suave = false) {
        const faixa = ativos.get(id);
        if (!faixa) return;
        ativos.delete(id);
        faixa.pedido.abort();
        if (faixa.fonte) {
            const agora = ctx.currentTime;
            faixa.fonte.onended = () => saindo.delete(faixa.fonte);
            saindo.add(faixa.fonte);
            faixa.ganho.gain.setTargetAtTime(0, agora, suave ? 0.135 : 0.01);
            faixa.fonte.stop(agora + (suave ? 0.7 : modoLeve() ? 0 : 0.05));
        }
        ajustar();
        atualizar();
    }
    function parar(suave = true) {
        for (const id of ativos.keys()) remover(id, suave);
    }
    acompanharDesempenho(() => {
        for (const id of [...ativos.keys()].slice(limite())) remover(id);
    });

    async function tocar(id, volume) {
        if (ativos.has(id)) remover(id);
        if (ativos.size >= limite()) return avisar('Limite de ' + limite() + ' sons simultâneos.');
        liberar();
        if (!ctx) return;
        const faixa = { volume, pedido: new AbortController() };
        ativos.set(id, faixa);
        ajustar();
        atualizar();
        try {
            const buffer = await carregar(id, ctx, faixa.pedido.signal);
            if (ativos.get(id) !== faixa) return;
            const fonte = faixa.fonte = ctx.createBufferSource();
            const ganho = faixa.ganho = ctx.createGain();
            fonte.buffer = buffer;
            fonte.loop = catalogo.get(id).tipo !== 'Evento';
            ganho.gain.value = faixa.volume / 100;
            fonte.connect(ganho).connect(saida);
            fonte.onended = () => {
                if (ativos.get(id) !== faixa) return;
                ativos.delete(id);
                ajustar();
                atualizar();
            };
            if (modoLeve()) {
                while (saindo.size + ativos.size > 4 && saindo.size) {
                    const antiga = saindo.values().next().value;
                    saindo.delete(antiga);
                    antiga.stop();
                }
            }
            fonte.start();
            if (ctx.state !== 'running') avisar('Toque para liberar o áudio.');
        } catch {
            if (ativos.get(id) !== faixa) return;
            remover(id);
            avisar('Falha ao tocar ' + catalogo.get(id).nome + '.');
        }
    }
    return {
        ativos, remover, tocar, parar, liberar, limite,
        volume(valor) { nivel = valor; ajustar(); },
        ajustarFaixa(id, volume) {
            const faixa = ativos.get(id);
            if (!faixa) return;
            faixa.volume = volume;
            faixa.ganho?.gain.setTargetAtTime(volume / 100, ctx.currentTime, 0.03);
        },
        reproduzir(mix) {
            parar(false);
            for (const [id, volume] of mix.slice(0, limite())) tocar(id, volume);
        }
    };
}
