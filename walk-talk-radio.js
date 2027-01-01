import { configurarRadioAoVivoJogador } from './radio-ao-vivo.js?v=radio-volume-vidro-1';

// Rádio própria do jogador: abre em tela sobreposta a partir da aba Rádio, ao lado do Walk Talk,
// com as mesmas funções da rádio do Mestre (catálogo, favoritos, disco/fita),
// mas só ele ouve — não transmite para ninguém — e o som para ao voltar à ficha.
const overlay = document.getElementById('radio-jogador-overlay');
const abrir = document.querySelector('[data-radio-overlay-abrir]');
if (overlay && abrir) {
    let radio;
    function prepararRadio() {
        radio ??= configurarRadioAoVivoJogador(overlay);
    }
    // A ficha pode preparar a rádio antes do toque. O clique cobre abertura direta.
    document.addEventListener("preparar-radio-ficha", prepararRadio, { once: true });
    let focoAnterior = null;
    let abaAnterior = null;
    function definirAberta(aberta) {
        if (overlay.hidden === !aberta) return;
        prepararRadio();
        overlay.hidden = !aberta;
        document.documentElement.classList.toggle('radio-jogador-aberta', aberta);
        // Avisa a ficha: enquanto a rádio própria está aberta, a recepção da
        // transmissão do Mestre fica pausada neste aparelho para não misturar
        // os sons; ao fechar, ela volta sozinha.
        document.dispatchEvent(new CustomEvent('radio-jogador-overlay', { detail: { aberta } }));
        if (aberta) {
            focoAnterior = document.activeElement;
            abaAnterior = document.querySelector('[data-abrigo-tab][aria-pressed="true"]');
            document.querySelectorAll('[data-abrigo-tab]').forEach(aba => aba.setAttribute('aria-pressed', 'false'));
            abrir.setAttribute('aria-pressed', 'true');
            radio.abrir();
            overlay.querySelector('[data-radio-overlay-fechar]')?.focus();
        } else {
            radio.fechar();
            abrir.setAttribute('aria-pressed', 'false');
            abaAnterior?.setAttribute('aria-pressed', 'true');
            abaAnterior = null;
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
}
