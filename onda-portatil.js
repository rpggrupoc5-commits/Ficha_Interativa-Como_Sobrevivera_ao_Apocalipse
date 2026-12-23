// A medição é paralela. Nenhum sinal é redirecionado para os alto-falantes.
const fontes = new Map();
let saida, contexto, radio, visivel = false;

function medir(no, liberar = () => {}) {
    const analisador = no.context.createAnalyser();
    analisador.fftSize = 512;
    const dados = new Float32Array(analisador.fftSize);
    no.connect(analisador);
    return {
        nivel() {
            if (no.context.state !== 'running') return null;
            analisador.getFloatTimeDomainData(dados);
            let soma = 0;
            for (const x of dados) soma += x * x;
            return Math.min(1, Math.sqrt(soma / dados.length) * 12);
        },
        parar() {
            no.disconnect(analisador);
            liberar();
        }
    };
}

export function observarSaida(no) {
    try {
        saida?.parar();
        saida = medir(no);
    } catch { /* O indicador nunca deve interromper o áudio. */ }
}

function capturar(midia) {
    let fluxo;
    try {
        const captura = midia.captureStream || midia.mozCaptureStream;
        if (!captura) return null;
        const url = new URL(midia.currentSrc || midia.src, location.href);
        if (url.origin !== location.origin && !midia.crossOrigin) return null;
        fluxo = captura.call(midia);
        const parar = () => fluxo.getTracks().forEach(t => t.stop());
        if (!fluxo.getAudioTracks().length) { parar(); return null; }
        contexto ||= new (window.AudioContext || window.webkitAudioContext)();
        if (contexto.state === 'suspended') contexto.resume().catch(() => {});
        return medir(contexto.createMediaStreamSource(fluxo), parar);
    } catch {
        fluxo?.getTracks().forEach(t => t.stop());
        return null;
    }
}

function atualizar(midia, ativa) {
    fontes.get(midia)?.parar();
    fontes.delete(midia);
    if (ativa) fontes.set(midia, visivel ? capturar(midia) : null);
}

export function observarMidia(midia) {
    midia.addEventListener('playing', () => atualizar(midia, true));
    for (const evento of ['pause', 'ended', 'emptied', 'waiting', 'error']) {
        midia.addEventListener(evento, () => atualizar(midia, false));
    }
}

export function observarRadio(ativa, midia) {
    if (radio) atualizar(radio, false);
    radio = ativa ? midia : null;
    if (radio) atualizar(radio, true);
}

function intensidade() {
    let nivel = saida?.nivel() ?? 0;
    for (const [midia, medidor] of fontes) {
        if (midia.paused || midia.ended || midia.muted || !midia.volume) continue;
        // Alguns navegadores e emissoras externas não permitem ler as amostras.
        const valor = medidor?.nivel() ?? 0.55;
        nivel = Math.max(nivel, valor * midia.volume);
    }
    return nivel;
}

export function instalarOnda(canvas, simples, parado = () => false) {
    const tinta = canvas.getContext('2d');
    const { width, height } = canvas;
    let timer, pico = 0;
    function desenhar() {
        const leve = simples();
        const estatica = parado();
        const t = estatica ? .8 : performance.now() / 1000;
        const atual = estatica ? 0 : intensidade();
        pico += (atual - pico) * (atual > pico ? .8 : .28);
        const passo = leve ? 10 : 6;
        tinta.clearRect(0, 0, width, height);
        tinta.fillStyle = '#76daff';
        for (let x = 0; x < width; x += passo) {
            const centro = Math.sin(Math.PI * x / width);
            const pulso = .5 + .32 * Math.sin(x * .083 - t * 3.2) + .18 * Math.cos(x * .027 + t * 2);
            const h = 2 + centro * (3 + 11 * pulso + 14 * pico * (.5 + .5 * Math.sin(x * .35 + t * 12)));
            tinta.fillRect(x, height / 2 - h, passo * .54, h * 2);
        }
        if (!estatica) timer = setTimeout(desenhar, leve ? 100 : 50);
    }
    return mostrar => {
        if (!tinta) return;
        if (mostrar && visivel) { clearTimeout(timer); desenhar(); return; }
        if (mostrar === visivel) return;
        visivel = mostrar;
        clearTimeout(timer);
        for (const [midia, medidor] of fontes) {
            medidor?.parar();
            fontes.set(midia, mostrar ? capturar(midia) : null);
        }
        if (mostrar) desenhar();
    };
}
