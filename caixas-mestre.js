import { acompanharDesempenho, modoLeve } from './desempenho.js';

const midias = new Map();
const fontes = new Map();
const movimentoReduzido = matchMedia('(prefers-reduced-motion: reduce)');
let contexto;
let quadro = 0;
let ultimoQuadro = 0;
let coneGrave = 0;
let coneMedio = 0;

function caixasDoMestre() {
    return document.querySelector('#gm-radio-mestre .gm-radio-coluna');
}

function limparAmplitude() {
    const caixas = caixasDoMestre();
    caixas?.removeAttribute('data-gm-caixas-reativas');
    caixas?.style.removeProperty('--gm-cone-grave');
    caixas?.style.removeProperty('--gm-cone-medio');
    coneGrave = coneMedio = 0;
}

function acordarContexto() {
    if (fontes.size && contexto.state === 'suspended') void contexto.resume().catch(() => {});
}

function energia(fonte, inicio, fim) {
    const min = Math.max(1, Math.ceil(inicio / fonte.hertzPorBanda));
    const max = Math.min(fonte.bandas.length, Math.ceil(fim / fonte.hertzPorBanda));
    let soma = 0;
    for (let i = min; i < max; i++) soma += fonte.bandas[i];
    const nivel = Math.max(0, soma / Math.max(1, max - min) - 18) / 162;
    return Math.min(1, Math.pow(nivel, .82)) * fonte.midia.volume;
}

function impulsionar(agora) {
    quadro = 0;
    if (!fontes.size || movimentoReduzido.matches) return;
    quadro = requestAnimationFrame(impulsionar);
    if (agora - ultimoQuadro < 1000 / 30) return;
    ultimoQuadro = agora;
    const caixas = caixasDoMestre();
    if (!caixas) return;
    let grave = 0;
    let medio = 0;
    let medindo = false;
    if (contexto.state === 'running') {
        for (const fonte of fontes.values()) {
            if (!fonte.faixas.some(faixa => faixa.readyState === 'live' && !faixa.muted)) continue;
            medindo = true;
            if (fonte.midia.muted) continue;
            fonte.analisador.getByteFrequencyData(fonte.bandas);
            grave = Math.max(grave, energia(fonte, 42, 150));
            medio = Math.max(medio, energia(fonte, 120, 340));
        }
    }
    if (!medindo) {
        limparAmplitude();
        return;
    }
    coneGrave = Math.max(grave, coneGrave * .62);
    coneMedio = Math.max(medio, coneMedio * .58);
    caixas.setAttribute('data-gm-caixas-reativas', '');
    caixas.style.setProperty('--gm-cone-grave', coneGrave.toFixed(2));
    caixas.style.setProperty('--gm-cone-medio', coneMedio.toFixed(2));
}

function atualizarMedicao() {
    if (quadro) cancelAnimationFrame(quadro);
    quadro = 0;
    if (fontes.size && !movimentoReduzido.matches) quadro = requestAnimationFrame(impulsionar);
    else limparAmplitude();
}

function conectar(midia) {
    const capturar = midia.captureStream || midia.mozCaptureStream;
    if (typeof capturar !== 'function') return null;
    const ContextoAudio = window.AudioContext || window.webkitAudioContext;
    if (!ContextoAudio) return null;
    let captura;
    let entrada;
    let analisador;
    try {
        // Medir em paralelo mantém a reprodução original fora do grafo de áudio.
        if (new URL(midia.currentSrc || midia.src, location.href).origin !== location.origin) return null;
        captura = capturar.call(midia);
        for (const video of captura.getVideoTracks()) video.stop();
        const faixas = captura.getAudioTracks();
        if (!faixas.length) return null;
        contexto ||= new ContextoAudio();
        entrada = contexto.createMediaStreamSource(new MediaStream(faixas));
        analisador = contexto.createAnalyser();
        analisador.fftSize = 2048;
        analisador.smoothingTimeConstant = .24;
        entrada.connect(analisador);
        return { midia, entrada, analisador, faixas,
            bandas: new Uint8Array(analisador.frequencyBinCount),
            hertzPorBanda: contexto.sampleRate / analisador.fftSize };
    } catch {
        entrada?.disconnect();
        analisador?.disconnect();
        captura?.getTracks().forEach(faixa => faixa.stop());
        return null;
    }
}

export function acompanharSomDasCaixas(chave, midia) {
    if (midia) midias.set(chave, midia);
    else midias.delete(chave);
    if (modoLeve()) midia = null;
    const anterior = fontes.get(chave);
    if (anterior?.midia === midia) return;
    if (anterior) {
        fontes.delete(chave);
        anterior.entrada.disconnect();
        anterior.analisador.disconnect();
        anterior.faixas.forEach(faixa => faixa.stop());
    }
    if (midia) {
        const fonte = conectar(midia);
        if (fonte) {
            fontes.set(chave, fonte);
            acordarContexto();
        }
    }
    atualizarMedicao();
}

// Desconecta só a medição dos cones. O áudio original continua tocando.
acompanharDesempenho(() => {
    for (const [chave, midia] of midias) acompanharSomDasCaixas(chave, midia);
});

movimentoReduzido.addEventListener('change', atualizarMedicao);
document.addEventListener('pointerdown', acordarContexto, true);
document.addEventListener('keydown', acordarContexto, true);
