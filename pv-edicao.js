// A entrada relativa usa a leitura no início da edição, nunca o texto parcial.
export function interpretarPV(texto, anterior) {
    const partes = /^([+-]?)\s*(\d+)$/.exec(texto.trim());
    if (!partes) return { erro: 'Digite um número inteiro, +5 ou -3.' };
    const [, sinal, digitos] = partes;
    const n = Number(digitos);
    if (sinal && !String(anterior ?? '').trim()) return { erro: 'Informe primeiro o valor de PV.' };
    const valor = sinal ? Number(anterior) + (sinal === '-' ? -n : n) : n;
    if (!Number.isSafeInteger(n) || !Number.isSafeInteger(valor)) return { erro: 'Confira o número de PV.' };
    if (valor < 0) return { erro: 'Os PV não podem ficar abaixo de zero.' };
    return { valor };
}

function avisar(texto) {
    document.getElementById('pv-aviso')?.remove();
    const aviso = document.createElement('div');
    aviso.id = 'pv-aviso';
    aviso.setAttribute('role', 'alert');
    aviso.textContent = texto;
    document.body.append(aviso);
    setTimeout(() => aviso.remove(), 4200);
}

export function editarPV(atual, maximo) {
    for (const campo of [atual, maximo]) {
        campo.addEventListener('change', () => {
            if (maximo.value && Number(maximo.value) === 0) avisar('Máximo zero. PV NÃO DEFINIDO.');
            else if (Number(maximo.value) > 0 && Number(atual.value) > Number(maximo.value))
                avisar('Atual acima do Máximo. Valores mantidos em ' + atual.value + '/' + maximo.value + '.');
        });
        // Mantém o controle numérico para as setas e todos os leitores da ficha.
        // O rascunho fica fora do formulário até a confirmação.
        campo.addEventListener('mousedown', e => {
            if (e.button || campo.readOnly || campo.disabled || e.clientX >= campo.getBoundingClientRect().right - 17) return;
            e.preventDefault();
            if (editor && !editor.hidden) editor.querySelector('input').blur();
            abrir(campo);
        });
        campo.addEventListener('click', e => {
            if (e.pointerType !== 'touch' && e.detail && e.clientX >= campo.getBoundingClientRect().right - 17) return;
            abrir(campo);
        });
        campo.addEventListener('focus', () => {
            if (campo.dataset.pvTab) return;
            if (campo.matches(':focus-visible') && !campo.matches(':active')) abrir(campo);
        });
    }
}

let editor;
function abrir(campo) {
    if (campo.disabled || campo.readOnly || (editor && !editor.hidden)) return;
    const anterior = campo.value;
    if (!editor) {
        editor = document.createElement('div');
        editor.id = 'pv-rascunho';
        editor.innerHTML = '<input type="text" inputmode="numeric" enterkeyhint="done" autocomplete="off"><div><button type="button" tabindex="-1" aria-label="Somar">+</button><button type="button" tabindex="-1" aria-label="Subtrair">−</button></div>';
        editor.hidden = true;
        document.body.append(editor);
    }
    const caixa = editor;
    const entrada = caixa.querySelector('input');
    entrada.setAttribute('aria-label', campo.getAttribute('aria-label') || campo.parentElement.textContent.trim());
    entrada.value = anterior;
    const estilo = getComputedStyle(campo);
    entrada.style.font = estilo.font;
    entrada.style.fontSize = Math.max(16, parseFloat(estilo.fontSize)) + 'px';

    const eventos = new AbortController();
    const acompanhar = () => {
        const r = campo.getBoundingClientRect();
        if (!r.width) return fechar(false);
        Object.assign(caixa.style, { left:r.left+'px', top:r.top+'px', width:r.width+'px', height:r.height+'px' });
        caixa.classList.toggle('acima', r.bottom + 48 > (window.visualViewport?.height || innerHeight));
    };
    function fechar(confirmar) {
        if (eventos.signal.aborted) return;
        eventos.abort();
        entrada.onblur = entrada.onkeydown = null;
        for (const botao of caixa.querySelectorAll('button')) botao.onclick = botao.onpointerdown = null;
        caixa.hidden = true;
        if (!confirmar || !campo.isConnected || campo.disabled || campo.readOnly) return;
        const resultado = interpretarPV(entrada.value, anterior);
        if (resultado.erro) return avisar(resultado.erro);
        if (campo.value !== anterior) return avisar('Os PV foram atualizados. Confira o valor e tente de novo.');
        if (anterior === String(resultado.valor)) return;
        campo.value = resultado.valor;
        campo.dispatchEvent(new Event('input', {bubbles:true}));
        campo.dispatchEvent(new Event('change', {bubbles:true}));
    }
    for (const alvo of [window, window.visualViewport].filter(Boolean)) {
        for (const tipo of ['scroll', 'resize']) alvo.addEventListener(tipo, acompanhar, {capture:true, signal:eventos.signal});
    }
    entrada.onblur = () => fechar(true);
    entrada.onkeydown = e => {
        e.stopPropagation();
        if (e.isComposing) return;
        if (e.key === 'Tab') {
            fechar(true);
            campo.dataset.pvTab = '1';
            campo.focus({preventScroll:true});
            delete campo.dataset.pvTab;
        } else if (e.key === 'Enter' || e.key === 'Escape') {
            e.preventDefault();
            fechar(e.key === 'Enter');
        } else if (['ArrowUp','ArrowDown'].includes(e.key)) {
            e.preventDefault();
            const n = interpretarPV(entrada.value, anterior).valor;
            if (n != null) entrada.value = Math.max(0, n + (e.key === 'ArrowUp' ? 1 : -1));
        }
    };
    for (const [i, botao] of caixa.querySelectorAll('button').entries()) {
        botao.onpointerdown = e => e.preventDefault();
        botao.onclick = () => {
            const inteiro = entrada.selectionStart === 0 && entrada.selectionEnd === entrada.value.length;
            entrada.value = (i ? '-' : '+') + (inteiro ? '' : entrada.value.replace(/^[+-]\s*/, ''));
            entrada.focus();
        };
    }
    acompanhar();
    if (eventos.signal.aborted) return;
    caixa.hidden = false;
    entrada.focus({preventScroll:true});
    entrada.select();
}
