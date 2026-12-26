import { priorizar } from './prioridade-audio.js';
// O mesmo pedido pode chegar várias vezes pelo listener da mesa.
const pendencias = new Map();
const abas = [...document.querySelectorAll('[data-abrigo-tab]')];
const toque = new Audio('mensagens_para_testes.mp3?v=3');

export const somTeste = new Audio(toque.getAttribute('src'));
priorizar(toque);
priorizar(somTeste);
const nivel = document.getElementById('nivel-pedidos');
const mudo = document.getElementById('silenciar-pedidos');
const preferencia = 'alertas-ficha-v1';
try {
    const salvo = JSON.parse(localStorage.getItem(preferencia));
    nivel.value = salvo?.volume ?? 100;
    mudo.checked = salvo?.mudo === true;
} catch {}

function volumeAlertas() {
    for (const audio of [toque, somTeste]) {
        audio.volume = nivel.valueAsNumber / 100;
        audio.muted = mudo.checked || !nivel.valueAsNumber;
    }
}
function salvarVolume() {
    volumeAlertas();
    try { localStorage.setItem(preferencia, JSON.stringify({volume: nivel.value, mudo: mudo.checked})); } catch {}
}
nivel.oninput = mudo.onchange = salvarVolume;
volumeAlertas();

function pintarAbas() {
    for (const aba of abas) {
        const pendente = [...pendencias.values()].some(item => item.aba === aba.dataset.abrigoTab && !item.visto);
        aba.toggleAttribute('data-novidade', pendente);
        if (pendente) aba.setAttribute('aria-description', 'Novidade nesta aba');
        else aba.removeAttribute('aria-description');
    }
}

export function avisar(aba, origem, id, comSom = true) {
    if ((pendencias.get(origem)?.id ?? null) === id) return;
    if (!id) pendencias.delete(origem);
    else {
        pendencias.set(origem, { aba, id, visto: false });
        if (comSom) {
            toque.currentTime = 0;
            toque.play().catch(() => {}); // O navegador pode exigir interação antes do áudio.
        }
    }
    pintarAbas();
}

export function limparAvisos() {
    pendencias.clear();
    toque.pause();
    pintarAbas();
}

for (const aba of abas) aba.addEventListener('click', () => {
    for (const item of pendencias.values()) {
        if (item.aba === aba.dataset.abrigoTab) item.visto = true;
    }
    pintarAbas();
});

function sentido(rotulo) {
    const nome = rotulo.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (/^(rolar depois|aguardar na ficha|cancelar|voltar|fechar|encerrar|recusar|excluir|apagar|remover|sair|descartar|desvincular|revogar|rejeitar|negar|banir|nao\b|[×✕✖])/.test(nome)) return 'recuar';
    if (/^(gerar municao|iniciar|rolar|passar a vez|avancar|atacar|recarregar|andar|executar|novo turno|confirmar|salvar|aceitar|aprovar|enviar|preparar|proxima rodada|continuar|aplicar|autorizar|permitir|entrar|desempatar|sim\b|ok\b)/.test(nome)) return 'avancar';
    return '';
}

// A mesma tecla pode mudar de função quando a permissão da ficha muda.
const acoesFichas = new Map([
    ['novo turno para todos', ['turno', 'avancar']],
    ['+ criar pdm', ['novo', 'avancar']],
    ['bloquear todas', ['bloquear', 'recuar']],
    ['desbloquear todas', ['liberar', 'avancar']],
    ['limpar histórico', ['lixo', 'recuar']],
    ['cancelar', ['nao', 'recuar']],
    ['confirmar limpeza', ['sim', 'avancar']],
    ['novo turno', ['passos', 'avancar']],
    ['bloquear edição', ['bloquear', 'recuar']],
    ['desbloquear edição', ['liberar', 'avancar']],
    ['liberar por 8 horas', ['tempo', 'avancar']],
    ['liberar sempre', ['liberar', 'avancar']],
    ['revogar entrada', ['bloquear', 'recuar']],
    ['liberar tentativas', ['mais', 'avancar']],
    ['+ adicionar condição', ['mais', 'avancar']],
    ['excluir histórico', ['lixo', 'recuar']],
    ['convidar por link', ['link', 'avancar']],
    ['copiar uid', ['copiar', '']],
    ['duplicar', ['copiar', 'avancar']],
    ['vincular jogador', ['link', 'avancar']],
    ['desvincular', ['nao', 'recuar']],
    ['excluir', ['lixo', 'recuar']]
]);

function classificar(botao) {
    if (botao.matches('[data-abrigo-tab], [data-gm-open], [role="tab"]')) return;
    // Dados de rolagem ficam soltos sobre o fundo da ficha, sem caixa verde:
    // nao classificar como avancar/recuar (a camada pintaria o fundo).
    if (botao.matches('[data-rolagem-atributo], [data-defesa-testar], [data-ataque-rolar]')) {
        if (botao.dataset.sentido) delete botao.dataset.sentido;
        return;
    }
    const nome = botao.getAttribute('aria-label') || botao.title || '';
    const acao = botao.closest('#gm-painel-jogadores')
        ? acoesFichas.get(botao.textContent.trim().toLowerCase()) : null;
    if (acao) botao.dataset.iconeFicha = acao[0];
    else if (botao.hasAttribute('data-icone-ficha')) delete botao.dataset.iconeFicha;
    const valor = acao?.[1] || sentido(botao.textContent) || sentido(nome)
        || '';
    if ((botao.dataset.sentido || '') === valor) return;
    if (valor) botao.dataset.sentido = valor;
    else delete botao.dataset.sentido;
}

// A Central recria cartões e troca os rótulos conforme a etapa do combate.
document.querySelectorAll('button').forEach(classificar);
new MutationObserver(mudancas => {
    const botoes = new Set();
    for (const { target, addedNodes } of mudancas) {
        const dono = (target.parentElement && target.nodeType === 3 ? target.parentElement : target).closest?.('button');
        if (dono) botoes.add(dono);
        for (const no of addedNodes) {
            if (no.nodeType !== 1) continue;
            if (no.matches('button')) botoes.add(no);
            else no.querySelectorAll('button').forEach(b => botoes.add(b));
        }
    }
    botoes.forEach(classificar);
}).observe(document.body, { subtree: true, childList: true, characterData: true, attributeFilter: ['aria-label', 'title'] });
