import { acompanharDesempenho, escolherDesempenho, modoLeve } from './desempenho.js';

// Isolado da Central, da trilha e das rolagens.
export function instalarWalkie(raiz, alerta) {
    const obter = seletor => raiz.querySelector(seletor);
    const volume = obter('.wt-audio input');
    const intensidade = obter('.wt-luz');
    const mudo = obter('.wt-mudo');
    const knob = obter('.wt-knob');
    const chave = nome => obter('[data-wt="' + nome + '"]');
    const ativa = tecla => tecla.getAttribute('aria-pressed') === 'true';
    const clique = new Audio('clique-metal.wav');
    const mensagem = new Audio('clique.mp3');
    const efeitos = criarEfeitos();
    const reduzido = matchMedia('(prefers-reduced-motion: reduce)');
    const aparelhoSimples = (navigator.deviceMemory || 8) <= 2 || (navigator.hardwareConcurrency || 8) <= 2 || navigator.connection?.saveData;
    const preferencias = 'walkie-portatil-v1';
    let visivel = false, arrasto;
    let luz = 65, memoria = 65;
    const graus = () => modoLeve() ? -44 : 44;
    let leve = aparelhoSimples;

    function indicar(botao, estado) {
        botao.setAttribute('aria-pressed', String(estado));
    }
    function sincronizar() {
        const nivel = volume.valueAsNumber / 100;
        const silencio = ativa(mudo) || !nivel;
        const semAlerta = silencio || !ativa(chave('som'));
        alerta.volume = nivel;
        alerta.muted = mensagem.muted = semAlerta;
        clique.volume = mensagem.volume = nivel * .82;
        clique.muted = silencio;
        obter('.wt-audio output').textContent = volume.value + '%';
        obter('.wt-som output').textContent = semAlerta ? 'MUDO' : 'LIG';
        efeitos.volume(silencio ? 0 : nivel, visivel && !document.hidden && ativa(chave('chiado')));
    }
    function salvar() {
        sincronizar();
        try {
            localStorage.setItem(preferencias, JSON.stringify({
                volume:volume.value, mudo:ativa(mudo), som:ativa(chave('som'))
            }));
        } catch {}
    }
    try {
        const salvo = JSON.parse(localStorage.getItem(preferencias));
        if (salvo) {
            volume.value = salvo.volume;
            indicar(mudo, !!salvo.mudo);
            indicar(chave('som'), salvo.som !== false);
        }
    } catch {}
    sincronizar();
    function tocar(audio) {
        if (!audio.muted && audio.volume) {
            audio.currentTime = 0;
            audio.play().catch(() => {});
        }
    }
    function ajustar(valor, som=true) {
        luz = Math.min(100, Math.max(0, valor));
        if (luz) memoria = luz;
        indicar(chave('luz'), luz > 0);
        intensidade.value = luz;
        intensidade.previousElementSibling.textContent = luz + '%';
        obter('.wt-nivel output').textContent = luz + '%';
        raiz.style.setProperty('--luz-wt', luz/100);

        if (som) efeitos.giro();
    }
    intensidade.addEventListener('input', () => ajustar(intensidade.valueAsNumber));
    volume.addEventListener('input', salvar);
    volume.addEventListener('change', () => tocar(clique));
    raiz.addEventListener('click', e => {
        const botao = e.target.closest('button, a');
        if (!botao || botao === knob) return;
        const ligar = !ativa(botao);
        const nome = botao.dataset.wt;
        if (botao === mudo || nome) indicar(botao, ligar);
        if (nome === 'luz') ajustar(ligar ? memoria : 0, false);
        if (nome === 'brilho') {
            raiz.classList.toggle('wt-escuro', !ligar);
            obter('.wt-nivel').setAttribute('aria-label', ligar ? 'Brilho ligado' : 'Brilho desligado');
        }
        if (nome === 'chiado' && ligar && !efeitos.preparar()) {
            indicar(botao, false);
            botao.title = 'Chiado indisponível neste navegador';
        }
        if (nome || botao === mudo) salvar();
        tocar(clique);
    });
    function alternar() {
        escolherDesempenho(modoLeve() ? 'completo' : 'leve');
        tocar(clique);
    }
    function posicionar(angulo = graus()) {
        raiz.style.setProperty('--giro-wt', angulo + 'deg');
    }
    // O clique nativo também cobre Enter, espaço e leitores de tela.
    let girou = false;
    knob.addEventListener('pointerdown', e => {
        if (!e.isPrimary || e.button !== 0) return;
        girou = false;
        knob.setPointerCapture(e.pointerId);
        arrasto = { id:e.pointerId, x:e.clientX, y:e.clientY };
    });
    knob.addEventListener('pointermove', e => {
        if (e.pointerId !== arrasto?.id) return;
        const dx = e.clientX - arrasto.x, dy = arrasto.y - e.clientY;
        const delta = Math.abs(dx) > Math.abs(dy) ? dx : dy;
        if (Math.abs(delta) < 6) return;
        girou = true;
        posicionar(Math.max(-55, Math.min(55, graus() + delta * 2)));
    });
    knob.addEventListener('pointerup', e => {
        if (arrasto?.id === e.pointerId && girou) alternar();
    });
    knob.addEventListener('lostpointercapture', () => {
        arrasto = null;
        posicionar();
    });
    knob.addEventListener('click', e => {
        if (!girou || !e.detail) alternar();
    });
    knob.addEventListener('keydown', e => {
        if (!['ArrowLeft','ArrowDown','ArrowRight','ArrowUp'].includes(e.key)) return;
        e.preventDefault();
        if (!e.repeat) alternar();
    });

    const eixo = obter('.wt-eixo');
    if (!aparelhoSimples) {
        for (let i=1; i<18; i++) {
            const friso = document.createElement('span');
            friso.style.setProperty('--face', i * 20 + 'deg');
            eixo.append(friso);
        }
    }
    ajustar(luz,false);

    const corpo = obter('.wt-corpo');
    function inclinar(x, y) {
        if (leve || reduzido.matches) return;
        corpo.style.setProperty('--angulo', x*7+'deg');
        corpo.style.setProperty('--altura', -y*3+'deg');
        corpo.style.setProperty('--reflexo', (50+x*40)+'%');
    }
    let quadro=0;
    function apontar(e) {
        if (quadro || leve || reduzido.matches) return;
        quadro=requestAnimationFrame(() => {
            quadro=0;
            const caixa=raiz.getBoundingClientRect();
            if (!caixa.width || !caixa.height) return;
            const pos = n => Math.min(1,Math.max(-1,n*2-1));
            inclinar(pos((e.clientX-caixa.left)/caixa.width),pos((e.clientY-caixa.top)/caixa.height));
        });
    }
    function repousar() {
        cancelAnimationFrame(quadro);
        quadro=0;
        inclinar(0,0);
    }
    acompanharDesempenho(economizar => {
        leve = economizar || aparelhoSimples;
        if (leve) {
            repousar();
            corpo.style.removeProperty('--angulo');
            corpo.style.removeProperty('--altura');
            corpo.style.removeProperty('--reflexo');
        }
        raiz.classList.toggle('wt-leve', !!leve);
        indicar(knob, economizar);
        obter('.wt-modo').textContent = economizar ? 'LEVE' : 'COMPLETO';
        posicionar();
    });
    corpo.addEventListener('pointerdown',apontar);
    corpo.addEventListener('pointermove',apontar);
    corpo.addEventListener('pointerleave',repousar);
    corpo.addEventListener('pointercancel',repousar);
    corpo.addEventListener('pointerup',e => { if (e.pointerType !== 'mouse') repousar(); });

    const tela = obter('#walkie-screen-main');
    const trilha = obter('#walkie-trilha-status');
    function atualizarTela() {
        raiz.classList.toggle('wt-recado', tela.textContent.trim() !== 'SEM NOVAS COMUNICAÇÕES');
        raiz.classList.toggle('wt-trilha', trilha.textContent.trim() !== 'CANAL SEGURO');
        obter('.wt-textos').scrollTop=0;
    }
    new MutationObserver(atualizarTela).observe(obter('.wt-textos'),{childList:true,subtree:true,characterData:true});
    atualizarTela();
    function exibir() {
        sincronizar();
        raiz.classList.toggle('wt-visivel', visivel && !document.hidden);
    }
    document.addEventListener('visibilitychange', exibir);
    new IntersectionObserver(([entrada]) => {
        visivel = entrada.isIntersecting;
        exibir();
    }).observe(raiz);
    return { mensagem:() => tocar(mensagem) };
}

// O ruído só existe com a chave acionada e o portátil na tela.
function criarEfeitos() {
    let ctx, ganho, ruido, fonte, ultimo=-1, nivel=0;
    function preparar() {
        try {
            if (!ctx) {
                ctx = new AudioContext();
                ganho = ctx.createGain();
                ganho.gain.value = nivel;
                ganho.connect(ctx.destination);
            }
            if (ctx.state === 'suspended') ctx.resume().catch(() => {});
            return true;
        } catch { return false; }
    }
    function volume(valor, chiado) {
        nivel = valor;
        if (ganho) ganho.gain.value = nivel;
        if (!chiado || !nivel) {
            fonte?.stop();
            fonte = null;
            return;
        }
        if (fonte || !preparar()) return;
        if (!ruido) {
            ruido = ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
            const dados = ruido.getChannelData(0);
            for(let i=0;i<dados.length;i++) dados[i]=(Math.random()-.5)*.14;
        }
        fonte = ctx.createBufferSource();
        fonte.loop = true;
        fonte.buffer = ruido;
        const filtro=ctx.createBiquadFilter();
        filtro.type='bandpass';
        filtro.frequency.value=1550;
        fonte.connect(filtro).connect(ganho);
        fonte.start();
    }
    function giro() {
        if (!nivel || !preparar()) return;
        const t=ctx.currentTime;
        if (t-ultimo < .04) return;
        ultimo=t;
        const som=ctx.createOscillator(), pulso=ctx.createGain();
        som.type='triangle';
        som.frequency.setValueAtTime(1450,t);
        som.frequency.exponentialRampToValueAtTime(170,t+.032);
        pulso.gain.setValueAtTime(.28,t);
        pulso.gain.exponentialRampToValueAtTime(.001,t+.04);
        som.connect(pulso).connect(ganho);
        som.start(t);
        som.stop(t+.045);
    }
    return {preparar,volume,giro};
}
