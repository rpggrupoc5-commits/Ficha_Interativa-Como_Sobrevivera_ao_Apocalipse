// Efeitos locais do receptor. A alavanca original continua dona dos alertas.
import { modoLeve } from './desempenho.js';
export function instalarRadioCampanha(painel) {
    if (!painel) return { volume() {}, reiniciar() {} };
    const seletor = s => painel.querySelector(s);
    const luz = seletor('.rc-regulador');
    const alavanca = seletor('[data-radio-som]');
    const volume = seletor('[data-radio-volume]');
    const efeitos = criarEfeitos();
    let nivel = 65;
    let anterior = 65;
    let arrasto = null;

    const rotor = seletor('.rc-rotor');
    for (let face = 0; face < 32; face++) {
        const lateral = document.createElement('i');
        lateral.style.transform = 'rotateZ(' + face * 11.25 + 'deg) translateY(-25px) rotateX(90deg)';
        rotor.append(lateral);
    }

    function indicar(nome, ativo) {
        const tecla = seletor('[data-rc="' + nome + '"]');
        tecla.setAttribute('aria-pressed', String(ativo));
        tecla.querySelector('small').textContent = ativo ? 'LIG.' : 'DESL.';
        painel.dataset[nome] = ativo ? 'sim' : 'nao';
    }
    function sincronizarSom() {
        indicar('som', alavanca.getAttribute('aria-checked') === 'true');
    }
    function moverAgulha() {
        painel.style.setProperty('--rc-volume', volume.value + '%');
    }
    new MutationObserver(sincronizarSom).observe(alavanca, { attributes:true, attributeFilter:['aria-checked'] });
    new MutationObserver(moverAgulha).observe(seletor('[data-radio-valor]'), { childList:true, subtree:true, characterData:true });
    volume.addEventListener('input', moverAgulha);

    function ajustar(valor, tocar = true) {
        nivel = Math.max(0, Math.min(100, valor));
        if (nivel) anterior = nivel;
        luz.setAttribute('aria-valuenow', nivel);
        luz.setAttribute('aria-valuetext', nivel + '%');
        seletor('.rc-nivel output').textContent = nivel + '%';
        painel.style.setProperty('--rc-luz', nivel / 100);
        painel.style.setProperty('--rc-angulo', (nivel * 2.7 - 135) + 'deg');
        indicar('luz', nivel > 0);
        if (tocar) efeitos.giro();
    }

    painel.querySelectorAll('[data-rc]').forEach(tecla => {
        tecla.addEventListener('click', () => {
            const nome = tecla.dataset.rc;
            const ligar = tecla.getAttribute('aria-pressed') !== 'true';
            if (nome === 'som') return alavanca.click();
            if (nome === 'luz') return ajustar(ligar ? anterior : 0, false);
            if (nome === 'chiado' && !efeitos.chiado(ligar)) {
                seletor('[data-radio-aviso]').textContent = 'Chiado indisponível neste navegador.';
                return;
            }
            indicar(nome, ligar);
        });
    });

    luz.addEventListener('pointerdown', e => {
        if (!e.isPrimary || e.button !== 0) return;
        luz.setPointerCapture(e.pointerId);
        arrasto = { id:e.pointerId, x:e.clientX, y:e.clientY, inicio:nivel, moveu:false };
    });
    luz.addEventListener('pointermove', e => {
        if (arrasto?.id !== e.pointerId) return;
        const delta = e.clientX - arrasto.x + arrasto.y - e.clientY;
        if (!arrasto.moveu && Math.abs(delta) < 4) return;
        arrasto.moveu = true;
        const novo = Math.min(100, Math.max(0, arrasto.inicio + 5 * Math.round(delta / 6)));
        if (novo !== nivel) ajustar(novo);
    });
    const passo = () => ajustar(nivel === 100 ? 5 : nivel + 10);
    luz.addEventListener('pointerup', e => {
        if (arrasto?.id === e.pointerId && !arrasto.moveu) passo();
        arrasto = null;
    });
    luz.addEventListener('lostpointercapture', () => { arrasto = null; });
    luz.addEventListener('click', e => { if (!e.detail) passo(); });
    luz.addEventListener('keydown', e => {
        const opcoes = { ArrowUp:nivel+5, ArrowRight:nivel+5, ArrowDown:nivel-5, ArrowLeft:nivel-5, Home:0, End:100 };
        if (e.key === ' ' || e.key === 'Enter') passo();
        else if (Object.hasOwn(opcoes, e.key)) ajustar(opcoes[e.key]);
        else return;
        e.preventDefault();
    });

    function reiniciar() {
        efeitos.chiado(false);
        indicar('chiado', false);
        indicar('brilho', true);
        sincronizarSom();
        moverAgulha();
        ajustar(65, false);
    }
    reiniciar();
    return { volume:efeitos.volume, reiniciar };
}

function criarEfeitos() {
    let contexto, saida, ruido, fonte;
    let ativo = false;
    let fator = 0;
    let ultimo = -1;

    function preparar() {
        try {
            if (!contexto) {
                contexto = new AudioContext();
                saida = contexto.createGain();
                saida.gain.value = fator;
                saida.connect(contexto.destination);
            }
            if (contexto.state === 'suspended') contexto.resume().catch(() => {});
            return true;
        } catch { return false; }
    }
    function atualizar() {
        if (!ativo || !fator || document.hidden) {
            fonte?.stop();
            fonte = null;
            return;
        }
        if (fonte || !preparar()) return;
        if (!ruido) {
            ruido = contexto.createBuffer(1, contexto.sampleRate, contexto.sampleRate);
            const dados = ruido.getChannelData(0);
            for (let i = 0; i < dados.length; i++) dados[i] = (Math.random() * 2 - 1) * .065;
        }
        fonte = contexto.createBufferSource();
        fonte.buffer = ruido;
        fonte.loop = true;
        const filtro = contexto.createBiquadFilter();
        filtro.type = 'bandpass';
        filtro.frequency.value = 1450;
        fonte.connect(filtro).connect(saida);
        fonte.start();
    }
    document.addEventListener('visibilitychange', atualizar);
    return {
        volume(valor) {
            fator = valor;
            if (saida) saida.gain.value = valor;
            atualizar();
        },
        chiado(ligar) {
            if (ligar && !preparar()) return false;
            ativo = ligar;
            atualizar();
            return true;
        },
        giro() {
            // LEVE: sem clique de interface. O chiado funcional continua.
            if (modoLeve() || !fator || !preparar()) return;
            const t = contexto.currentTime;
            if (t - ultimo < .04) return;
            ultimo = t;
            const roda = contexto.createOscillator();
            const ganho = contexto.createGain();
            roda.type = 'triangle';
            roda.frequency.setValueAtTime(1740, t);
            roda.frequency.exponentialRampToValueAtTime(240, t + .026);
            ganho.gain.setValueAtTime(.22, t);
            ganho.gain.exponentialRampToValueAtTime(.001, t + .035);
            roda.connect(ganho).connect(saida);
            roda.start(t);
            roda.stop(t + .04);
        }
    };
}
