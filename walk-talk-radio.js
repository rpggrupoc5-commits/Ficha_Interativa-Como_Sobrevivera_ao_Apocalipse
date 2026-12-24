const overlay = document.getElementById('radio-jogador-overlay');
const abrir = document.querySelector('[data-radio-overlay-abrir]');
if (overlay && abrir) {
    const volumeOverlay = overlay.querySelector('[data-radio-overlay-volume]');
    const mudo = overlay.querySelector('[data-radio-overlay-mudo]');
    const vazia = overlay.querySelector('[data-radio-overlay-vazia]');
    let volumeAntesMudo = 65;
    let focoAnterior = null;
    const volumeFicha = () => document.querySelector('[data-trilha-volume]');
    function sincronizarVolume(valor) {
        const ficha = volumeFicha();
        if (ficha) { ficha.value = valor; ficha.dispatchEvent(new Event('input', { bubbles: true })); }
    }
    function atualizarVazia() {
        const recepcao = overlay.querySelector('[data-radio-vivo-recepcao]');
        vazia.hidden = Boolean(recepcao && !recepcao.hidden);
    }
    new MutationObserver(atualizarVazia).observe(overlay, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
    function definirAberta(aberta) {
        overlay.hidden = !aberta;
        document.documentElement.classList.toggle('radio-jogador-aberta', aberta);
        document.dispatchEvent(new CustomEvent('radio-jogador-overlay', { detail: { aberta } }));
        if (aberta) {
            focoAnterior = document.activeElement;
            const ficha = volumeFicha();
            if (ficha) volumeOverlay.value = ficha.value;
            atualizarVazia();
            overlay.querySelector('[data-radio-overlay-fechar]')?.focus();
        } else {
            focoAnterior?.focus?.();
        }
    }
    abrir.addEventListener('click', () => definirAberta(true));
    overlay.querySelectorAll('[data-radio-overlay-fechar]').forEach(botao =>
        botao.addEventListener('click', () => definirAberta(false)));
    overlay.addEventListener('click', evento => { if (evento.target === overlay) definirAberta(false); });
    document.addEventListener('keydown', evento => {
        if (evento.key === 'Escape' && !overlay.hidden) definirAberta(false);
    });
    volumeOverlay.addEventListener('input', () => {
        if (Number(volumeOverlay.value) > 0) {
            volumeAntesMudo = Number(volumeOverlay.value);
            mudo.setAttribute('aria-pressed', 'false');
        }
        sincronizarVolume(volumeOverlay.value);
    });
    mudo.addEventListener('click', () => {
        const silenciar = mudo.getAttribute('aria-pressed') !== 'true';
        if (silenciar) volumeAntesMudo = Number(volumeOverlay.value) || volumeAntesMudo;
        volumeOverlay.value = silenciar ? 0 : volumeAntesMudo;
        mudo.setAttribute('aria-pressed', String(silenciar));
        sincronizarVolume(volumeOverlay.value);
    });
    atualizarVazia();
}
