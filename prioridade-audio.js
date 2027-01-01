// Alertas e rádio podem se sobrepor. Só restaurar o ambiente após o último.
const ativos = new Set();
export const prioridade = new EventTarget();
export const haPrioridade = () => ativos.size > 0;

// A preparação silenciosa da ficha não é uma faixa em reprodução.
const preparos = new WeakMap();
export const ocupadoParaVoz = () => [...ativos].some(a => !preparos.has(a) || preparos.get(a) !== a.src);

export function definirPrioridade(audio, audivel) {
    const antes = haPrioridade();
    if (audivel) ativos.add(audio);
    else ativos.delete(audio);
    prioridade.dispatchEvent(new Event('fontes'));
    if (antes !== haPrioridade()) prioridade.dispatchEvent(new Event('change'));
}

export function priorizar(audio, silencio) {
    if (silencio) preparos.set(audio, silencio);
    function atualizar() {
        definirPrioridade(audio, !audio.paused && !audio.ended && !audio.muted && audio.volume > 0 && !audio.error);
    }
    for (const evento of ['playing', 'ended', 'pause', 'emptied', 'error', 'volumechange']) {
        audio.addEventListener(evento, atualizar);
    }
}
