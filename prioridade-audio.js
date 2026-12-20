// Alertas e rádio podem se sobrepor. Só restaurar o ambiente após o último.
const ativos = new Set();
export const prioridade = new EventTarget();
export const haPrioridade = () => ativos.size > 0;

export function definirPrioridade(audio, audivel) {
    const antes = haPrioridade();
    if (audivel) ativos.add(audio);
    else ativos.delete(audio);
    if (antes !== haPrioridade()) prioridade.dispatchEvent(new Event('change'));
}

export function priorizar(audio) {
    function atualizar() {
        definirPrioridade(audio, !audio.paused && !audio.ended && !audio.muted && audio.volume > 0 && !audio.error);
    }
    for (const evento of ['playing', 'ended', 'pause', 'emptied', 'error', 'volumechange']) {
        audio.addEventListener(evento, atualizar);
    }
}
