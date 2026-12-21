import { modoLeve } from './desempenho.js';

// Dois pulsos a cada 1,6 s, no mesmo ritmo do LED e do visor.
const pulsos = [180, 140, 180, 1100, 180, 140, 180, 1100, 180, 140, 180];

export function criarChamada(ativar, liberar) {
    const ficha = document.getElementById('area-ficha');
    const radio = document.getElementById('wt-portatil');
    const reduzir = matchMedia('(prefers-reduced-motion: reduce)');
    const celular = matchMedia('(pointer: coarse) and (hover: none)');
    let aguardando = false, avisada = false, vibrando = false, toque, prazo;
    let animacoes = [];

    function pararToque() {
        clearTimeout(prazo);
        toque?.pause();
        toque = null;
    }

    function vibrar(padrao) {
        try { return navigator.vibrate?.(padrao); }
        catch { return false; }
    }

    function parar() {
        radio.classList.remove('sp-chamando');
        for (const animacao of animacoes) animacao.cancel();
        animacoes = [];
        if (vibrando) {
            vibrando = false;
            vibrar(0);
        }
        pararToque();
    }

    function chamar(volume) {
        if (document.hidden || avisada) return;
        avisada = true;
        if (!reduzir.matches) {
            radio.classList.add('sp-chamando');
            if (celular.matches) {
                vibrando = vibrar(pulsos);
            } else {
                // Mover as superfícies separadamente preserva a navegação fixa e os modais.
                const leve = modoLeve();
                const passos = leve ? [0, -6, 6, -4, 3, 0] : [0, -10, 13, -13, 12, -11, 10, -8, 7, -5, 4, -2, 0];
                const limite = Math.max(8, innerWidth * 0.013);
                const deslocar = x => Math.max(-limite, Math.min(x, limite)) + 'px';
                const quadros = passos.map(x => ({ translate: deslocar(x), easing: 'ease-in-out' }));
                for (const el of ficha.querySelectorAll('.abrigo-barra, .abrigo-tabs, .abrigo-cena')) {
                    if (el.animate) animacoes.push(el.animate(quadros, leve ? 540 : 960));
                }
            }
        }
        if (!celular.matches && volume > 0) {
            // O navegador pode permitir mídia e ainda manter o mixer suspenso.
            // Nunca enfileirar a chamada para o gesto que inicia o ambiente.
            toque = new Audio(new URL('./chamada-ambiente.mp3', import.meta.url));
            toque.volume = volume;
            toque.play().catch(() => {});
            prazo = setTimeout(pararToque, 1600);
        }
    }

    function atender() {
        if (!aguardando) return;
        parar();
        liberar();
    }
    for (const evento of ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click']) {
        document.addEventListener(evento, atender, { capture: true, passive: true });
    }
    reduzir.addEventListener?.('change', parar);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) parar();
    });
    window.addEventListener('pagehide', parar);

    return (espera, volume) => {
        aguardando = espera;
        if (ativar.hidden === espera) ativar.hidden = !espera;
        if (espera) chamar(volume);
        else if (avisada) {
            parar();
            avisada = false;
        }
    };
}
