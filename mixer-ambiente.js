import { nivelar } from './nivel-ambiente.js';
import { observarSaida } from './onda-portatil.js';
import { modoLeve, acompanharDesempenho } from './desempenho.js';
import { prioridade, haPrioridade } from './prioridade-audio.js';

async function carregar(id, contexto, signal) {
    const url = new URL('./ambiente/' + id + '.mp3?v=244', import.meta.url);
    let cache, resposta;
    try {
        cache = await caches.open('soundpads-v1');
        resposta = await cache.match(url);
    } catch { /* Sem armazenamento persistente, usar o cache HTTP. */ }
    const decodificar = async r => contexto.decodeAudioData(await r.arrayBuffer());
    if (resposta) {
        try { return await decodificar(resposta); }
        catch { await cache.delete(url).catch(() => {}); }
    }
    // Nunca guardar uma resposta inválida. Repetir sem o cache HTTP após falha.
    for (const modo of ['default', 'reload']) {
        try {
            resposta = await fetch(url, { signal, cache: modo });
            if (!resposta.ok) throw Error('Áudio indisponível');
            const copia = cache && resposta.clone();
            const buffer = await decodificar(resposta);
            if (!signal.aborted && copia) cache.put(url, copia).catch(() => {});
            return buffer;
        } catch (erro) {
            if (signal.aborted || modo === 'reload') throw erro;
        }
    }
}

// O fim se mistura com o início. A repetição prossegue após a parte já ouvida.
export function suavizarLoop(buffer) {
    const n = Math.min(Math.floor(buffer.length / 6), Math.round(buffer.sampleRate * 0.45));
    if (n < 2) return 0;
    for (let c = 0; c < buffer.numberOfChannels; c++) {
        const dados = buffer.getChannelData(c);
        const fim = dados.length - n;
        for (let i = 0; i < n; i++) {
            const peso = (1 - Math.cos(Math.PI * i / (n - 1))) / 2;
            dados[fim + i] += peso * (dados[i] - dados[fim + i]);
        }
    }
    return n / buffer.sampleRate;
}

export function criarMixer(catalogo, atualizar, avisar, bloqueio = () => {}, informar = () => {}) {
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

    function verificar() {
        const bloqueado = ativos.size > 0 && ctx?.state !== 'running';
        bloqueio(bloqueado);
        if (bloqueado) informar('toque');
        else if ([...ativos.values()].some(f => f.iniciada && f.volume && nivel)) informar('iniciou');
        else if (ativos.size && [...ativos.values()].every(f => f.iniciada)) informar('mudo');
    }

    function liberar() {
        try {
            if (!ctx) {
                ctx = new (window.AudioContext || window.webkitAudioContext)();
                saida = ctx.createGain();
                saida.connect(ctx.destination);
                observarSaida(saida);
                ctx.addEventListener('statechange', verificar);
                ajustar();
            }
            if (ctx.state !== 'running') ctx.resume().then(verificar, verificar);
        } catch { avisar('Áudio indisponível neste navegador.'); }
    }
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && ativos.size) liberar();
    });
    for (const evento of ['pointerup', 'touchend', 'keydown']) document.addEventListener(evento, liberar, { once: true });

    function remover(id, suave = false) {
        const faixa = ativos.get(id);
        if (!faixa) return;
        ativos.delete(id);
        verificar();
        faixa.pedido.abort();
        if (faixa.fonte) {
            const agora = ctx.currentTime;
            faixa.fonte.onended = () => saindo.delete(faixa.fonte);
            saindo.add(faixa.fonte);
            faixa.ganho.gain.setTargetAtTime(0, agora, suave ? 0.135 : 0.01);
            faixa.fonte.stop(ctx.state !== 'running' ? agora : agora + (suave ? 0.7 : modoLeve() ? 0 : 0.05));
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
        if (!ctx) return informar('falhou');
        const faixa = { volume, pedido: new AbortController() };
        ativos.set(id, faixa);
        verificar();
        ajustar();
        atualizar();
        try {
            const buffer = await carregar(id, ctx, faixa.pedido.signal);
            if (ativos.get(id) !== faixa) return;
            const fonte = faixa.fonte = ctx.createBufferSource();
            const ganho = faixa.ganho = ctx.createGain();
            const som = catalogo.get(id);
            fonte.loop = catalogo.get(id).tipo !== 'Evento';
            if (fonte.loop) fonte.loopStart = suavizarLoop(buffer);
            for (let c = 0; c < buffer.numberOfChannels; c++) {
                nivelar(buffer.getChannelData(c), som.ganhoDb, som.limitador, buffer.sampleRate);
            }
            fonte.buffer = buffer;
            ganho.gain.value = faixa.volume / 100;
            fonte.connect(ganho).connect(saida);
            fonte.onended = () => {
                if (ativos.get(id) !== faixa) return;
                ativos.delete(id);
                verificar();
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
            faixa.iniciada = true;
            verificar();
        } catch {
            if (ativos.get(id) !== faixa) return;
            remover(id);
            informar('falhou');
            avisar('Falha ao tocar ' + catalogo.get(id).nome + '.');
        }
    }
    return {
        ativos, remover, tocar, parar, liberar, limite,
        volume(valor) { nivel = valor; ajustar(); verificar(); },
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
