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

// -1 mantém a fonte em ciclo, 0 toca uma vez e os demais valores são pausas em segundos.
export const periodos = [0, 3, 5, 10, 15, 30, 60, 120, 180, 300, 900, 1800];
export const padrao = som => som.tipo === 'Evento' ? 0 : -1;

export function criarMixer(catalogo, atualizar, avisar, bloqueio = () => {}, informar = () => {}) {
    const ativos = new Map();
    let ctx, saida, monitorAtivo = true, nivel = 0.65;
    const saindo = new Set();
    const limite = () => modoLeve() ? 4 : 32;

    function ajustar() {
        if (!saida) return;
        const ganho = nivel * (haPrioridade() ? 0.19 : 1) / Math.sqrt(Math.max(1, ativos.size));
        saida.gain.setTargetAtTime(ganho, ctx.currentTime, haPrioridade() ? 0.04 : 0.18);
    }
    prioridade.addEventListener('change', ajustar);

    // resume() também passa por suspended quando o navegador já permitiu áudio.
    // Espere uma vez por bloqueio, mesmo que várias faixas terminem de carregar.
    let espera, confirmado = false;
    function informarAmbiente() {
        const ativo = nivel > 0 && ctx?.state === 'running' &&
            (saindo.size > 0 || [...ativos.values()].some(f => f.iniciada && f.volume && (!f.monitor || monitorAtivo)));
        globalThis.narracao?.ambiente(ativos, ativo);
    }
    function verificar() {
        informarAmbiente();
        const bloqueado = ativos.size > 0 && ctx?.state !== 'running';
        if (bloqueado && !confirmado) {
            espera ??= setTimeout(() => {
                confirmado = true;
                verificar();
            }, 350);
            return;
        }
        if (!bloqueado) {
            clearTimeout(espera);
            espera = undefined;
            confirmado = false;
        }
        const recebidas = bloqueado ? [...ativos.values()].filter(f => f.relatar) : [];
        bloqueio(recebidas.length > 0, recebidas.some(f => f.volume) ? nivel : 0);
        for (const faixa of ativos.values()) {
            if (bloqueado) faixa.relatar?.('toque');
            else if (faixa.iniciada) faixa.relatar?.(faixa.volume && nivel ? 'iniciou' : 'mudo');
        }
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
        if (!document.hidden && ativos.size) {
            liberar();
            verificar();
        }
    });
    for (const evento of ['pointerup', 'touchend', 'keydown']) {
        document.addEventListener(evento, () => {
            if (!confirmado && ctx?.state !== 'running') liberar();
        }, { capture: true, passive: true });
    }

    function remover(id, suave = false) {
        const faixa = ativos.get(id);
        if (!faixa) return;
        ativos.delete(id);
        faixa.pedido.abort();
        if (faixa.fonte) {
            const agora = ctx.currentTime;
            faixa.fonte.onended = () => { saindo.delete(faixa.fonte); informarAmbiente(); };
            saindo.add(faixa.fonte);
            faixa.ganho.gain.setTargetAtTime(0, agora, suave ? 0.135 : 0.01);
            faixa.fonte.stop(ctx.state !== 'running' || faixa.inicio > agora ? agora : agora + (suave ? 0.7 : modoLeve() ? 0 : 0.05));
        }
        verificar();
        ajustar();
        atualizar();
    }
    function parar(suave = true) {
        for (const id of ativos.keys()) remover(id, suave);
    }
    acompanharDesempenho(() => {
        for (const id of [...ativos.keys()].slice(limite())) remover(id);
    });

    async function tocar(somId, volume, periodo = padrao(catalogo.get(somId)), opcoes = {}) {
        const id = somId;
        const { relatar, monitor = false } = opcoes;
        if (ativos.has(id)) return;
        if (ativos.size >= limite()) {
            relatar?.('limite');
            return avisar('Limite de ' + limite() + ' sons simultâneos.');
        }
        liberar();
        if (!ctx) return (relatar || informar)('falhou');
        const faixa = { somId, monitor, relatar, volume, periodo, pedido: new AbortController() };
        ativos.set(id, faixa);
        verificar();
        ajustar();
        atualizar();
        try {
            const buffer = await carregar(somId, ctx, faixa.pedido.signal);
            if (ativos.get(id) !== faixa) return;
            const ganho = faixa.ganho = ctx.createGain();
            const som = catalogo.get(somId);
            const inicio = faixa.periodo === -1 ? suavizarLoop(buffer) : 0;
            for (let c = 0; c < buffer.numberOfChannels; c++) {
                nivelar(buffer.getChannelData(c), som.ganhoDb, som.limitador, buffer.sampleRate);
            }
            ganho.gain.value = monitor && !monitorAtivo ? 0 : faixa.volume / 100;
            ganho.connect(saida);
            // Reutiliza o áudio decodificado, sem timers de página ou novos downloads.
            function iniciar(pausa) {
                const fonte = faixa.fonte = ctx.createBufferSource();
                fonte.buffer = buffer;
                fonte.loop = faixa.periodo === -1;
                if (fonte.loop) fonte.loopStart = inicio;
                fonte.connect(ganho);
                fonte.onended = () => {
                    if (ativos.get(id) !== faixa || faixa.fonte !== fonte) return;
                    fonte.disconnect();
                    if (faixa.periodo > 0) return iniciar(faixa.periodo);
                    ativos.delete(id);
                    if (relatar && ![...ativos.values()].some(f => f.relatar === relatar)) relatar('terminou');
                    ganho.disconnect();
                    verificar();
                    ajustar();
                    atualizar();
                };
                faixa.inicio = ctx.currentTime + pausa;
                fonte.start(faixa.inicio);
            }
            if (modoLeve()) {
                while (saindo.size + ativos.size > 4 && saindo.size) {
                    const antiga = saindo.values().next().value;
                    saindo.delete(antiga);
                    antiga.stop();
                }
            }
            faixa.reagendar = () => {
                faixa.fonte.onended = null;
                faixa.fonte.stop();
                faixa.fonte.disconnect();
                iniciar(Math.max(0, faixa.periodo));
            };
            iniciar(0);
            faixa.iniciada = true;
            verificar();
            atualizar();
        } catch {
            if (ativos.get(id) !== faixa) return;
            remover(id);
            (relatar || informar)('falhou');
            avisar('Falha ao tocar ' + catalogo.get(somId).nome + '.');
        }
    }
    return {
        ativos, remover, tocar, parar, liberar, limite,
        monitor(ligado) {
            monitorAtivo = ligado;
            informarAmbiente();
            for (const f of ativos.values()) {
                if (f.monitor) f.ganho?.gain.setTargetAtTime(ligado ? f.volume / 100 : 0, ctx.currentTime, 0.015);
            }
        },
        volume(valor) { nivel = valor; ajustar(); verificar(); },
        programar(id, periodo) {
            const faixa = ativos.get(id);
            if (!faixa || faixa.periodo === periodo) return;
            faixa.periodo = periodo;
            if (!faixa.fonte) return;
            if (faixa.inicio > ctx.currentTime) {
                if (!periodo) remover(id);
                else faixa.reagendar();
            } else {
                faixa.fonte.loop = periodo === -1;
            }
        },
        ajustarFaixa(id, volume) {
            const faixa = ativos.get(id);
            if (!faixa || faixa.volume === volume) return;
            faixa.volume = volume;
            if (!faixa.monitor || monitorAtivo) faixa.ganho?.gain.setTargetAtTime(volume / 100, ctx.currentTime, 0.025);
            verificar();
        },
        reproduzir(mix) {
            parar(false);
            for (const [id, volume, periodo] of mix.slice(0, limite())) tocar(id, volume, periodo);
        }
    };
}
