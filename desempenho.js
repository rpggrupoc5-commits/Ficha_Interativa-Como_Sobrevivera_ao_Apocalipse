// Preferência visual da conta neste navegador. Nunca faz parte da ficha ou da mesa.
let chave;
let leve = false;
const ouvintes = new Set();

export const modoLeve = () => leve;

export function acompanharDesempenho(atualizar) {
    ouvintes.add(atualizar);
    atualizar(leve);
}

function aplicar(valor) {
    leve = valor === 'leve';
    document.documentElement.dataset.desempenho = leve ? 'leve' : 'completo';
    for (const atualizar of ouvintes) atualizar(leve);
}

export function identificarDesempenho(uid) {
    chave = uid ? 'desempenho-v1:' + uid : null;
    let salvo;
    try {
        if (chave) salvo = localStorage.getItem(chave);
    } catch {}
    aplicar(salvo);
}

export function escolherDesempenho(valor) {
    aplicar(valor);
    try {
        if (chave) localStorage.setItem(chave, leve ? 'leve' : 'completo');
    } catch {
        // Em navegação restrita a troca ainda vale até fechar a página.
    }
}

window.addEventListener('storage', evento => {
    if (chave && (evento.key === chave || evento.key === null)) aplicar(evento.newValue);
});
