// Núcleo independente da interface. O texto é entregue somente a vozes locais.
export const titulos = Object.freeze({
    'pt-BR': 'Como Sobreviver ao Apocalipse',
    'en-US': 'How to Survive the Apocalypse',
    'es-ES': 'Cómo sobrevivir al apocalipsis',
    'fr-FR': 'Comment survivre à l’apocalypse'
});
const normalizar = tag => String(tag).replaceAll('_','-').toLowerCase();
const raiz = tag => normalizar(tag).split('-')[0];
export const idiomaDaPagina = tag => Object.keys(titulos).find(i => raiz(i) === raiz(tag)) || 'pt-BR';
export function escolherVoz(vozes, idioma) {
    const locais = vozes.filter(v => v.localService && raiz(v.lang) === raiz(idioma));
    return locais.find(v => normalizar(v.lang) === normalizar(idioma)) ||
        locais.find(v => v.default) || locais[0];
}
export const padrao = { ativa:false, combate:false, mudo:false, volume:80, velocidade:78, eco:18 };
export function preferencias(dados, lang) {
    const p = { ...padrao, idioma:idiomaDaPagina(dados?.idioma || lang) };
    for (const chave of ['ativa','combate','mudo']) p[chave] = dados?.[chave] === true;
    for (const [chave, min, max] of [['volume',0,100],['velocidade',55,115],['eco',0,35]]) {
        if (Number.isFinite(dados?.[chave])) p[chave] = Math.max(min, Math.min(max, dados[chave]));
    }
    return p;
}
export function textoNome(nome, pronuncia) {
    return (String(pronuncia || '').trim() || String(nome || '').trim()).replace(/[<>]/g,'').slice(0,160);
}

// Efeito original CC0. Ressonância de duas senóides sem amostras externas.
export function grave(ctx, volume) {
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const ganho = ctx.createGain();
    ganho.gain.setValueAtTime(0,t);
    ganho.gain.linearRampToValueAtTime(.082*volume,t+.23);
    ganho.gain.exponentialRampToValueAtTime(.0001,t+3.4);
    ganho.connect(ctx.destination);
    for (const hz of [76,151]) {
        const osc = ctx.createOscillator();
        osc.frequency.setValueAtTime(hz,t);
        osc.frequency.exponentialRampToValueAtTime(hz*.69,t+3.2);
        osc.connect(ganho);
        osc.start(t);
        osc.stop(t+3.5);
    }
    return () => ganho.disconnect();
}

export function criarLocutor({sintese, criarFala, fila, config, ocupado, som, informar, andamento}) {
    let atual, serie = 0, limite, ecoTimer, limparGrave;
    const pedidos = new Map();
    function terminar(id, erro) {
        if (!pedidos.delete(id)) return;
        if (atual === id) {
            atual = null;
            clearTimeout(limite);
            clearTimeout(ecoTimer);
            limparGrave?.();
            limparGrave = null;
        }
        if (erro) informar(erro);
        fila.liberar(id);
        andamento(pedidos.size > 0);
    }
    function parar(motivo) {
        const ids = [...pedidos.keys()];
        if (!ids.length) return;
        const falando = atual;
        atual = null;
        pedidos.clear();
        clearTimeout(limite);
        clearTimeout(ecoTimer);
        limparGrave?.();
        limparGrave = null;
        if (falando) { try { sintese?.cancel(); } catch {} }
        for (const id of ids.reverse()) fila.liberar(id);
        andamento(false);
        if (motivo) informar(motivo);
    }
    function falar(textos, canal) {
        const partes = textos.filter(Boolean);
        const p = config(canal);
        if (!p.ativa) return;
        if (!partes.length) return informar('Preencha o nome do personagem.');
        if (!p.ganho) return informar('Narração ou canal do sistema sem volume.');
        if (ocupado()) return informar('Pause o rádio, o walkie-talkie ou os SoundPads para ouvir a narração.');
        if (!sintese || !fila) return informar('Narração indisponível neste navegador.');
        if (pedidos.size >= 4) return informar('Fila cheia. Aguarde ou pare a narração.');
        const id = 'narracao-' + (++serie);
        pedidos.set(id,{canal});
        andamento(true);
        fila.enfileirar(id, [], {loop:true, iniciar() {
            const c = config(canal);
            if (!c.ativa || !c.ganho || ocupado()) return terminar(id,'Narração interrompida.');
            let voz;
            try { voz = escolherVoz(sintese.getVoices(), c.idioma); }
            catch { return terminar(id,'Não foi possível consultar as vozes locais.'); }
            if (!voz) return terminar(id,'Voz local indisponível. Confira o idioma em Narração.');
            atual = id;
            function emitir(texto, eco=false) {
                if (atual !== id) return;
                try {
                    const fala = criarFala(texto);
                    fala.voice = voz;
                    fala.lang = voz.lang;
                    fala.pitch = .57;
                    fala.rate = c.velocidade / 100;
                    fala.volume = c.ganho * (eco ? c.eco/100 : 1);
                    fala.onstart = () => {
                        if (atual === id && !eco && c.completo) {
                            limparGrave?.();
                            limparGrave = som(c.ganho);
                        }
                    };
                    fala.onerror = () => terminar(id,'Não foi possível falar. Confira a voz instalada e toque novamente.');
                    fala.onend = () => {
                        if (atual !== id) return;
                        clearTimeout(limite);
                        if (partes.length) return emitir(partes.shift());
                        // A API não fornece PCM. Cauda curta com a última palavra mais baixa.
                        if (!eco && c.completo && c.eco) {
                            const cauda = texto.split(/\s+/).pop();
                            ecoTimer = setTimeout(() => emitir(cauda,true),160);
                        } else terminar(id);
                    };
                    limite = setTimeout(() => {
                        if (atual === id) parar('A voz não respondeu. Confira o idioma e tente novamente.');
                    }, 10000 + texto.length*250);
                    sintese.speak(fala);
                } catch { terminar(id,'A voz deste aparelho não está disponível.'); }
            }
            emitir(partes.shift());
        }});
    }
    return { falar, parar, ocupado:()=>pedidos.size > 0,
        rever() {
            if ([...pedidos.values()].some(({canal})=>!config(canal).ganho)) parar();
            else if (ocupado()) parar('Narração interrompida para dar prioridade ao áudio da mesa.');
        }
    };
}
