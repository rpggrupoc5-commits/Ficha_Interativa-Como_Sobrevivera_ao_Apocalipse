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

export function proporcaoPV(atual, maximo) {
    if (!(Number(maximo) > 0)) return 0;
    return Math.min(1, Math.max(0, Number(atual) / Number(maximo) || 0));
}

export function valorNaBarra(fracao, maximo) {
    return Math.round(proporcaoPV(fracao, 1) * Math.floor(Number(maximo)));
}

function prepararTrilho() {
    if (customElements.get('pv-trilho')) return;
    const visibilidade = new IntersectionObserver(entradas => {
        for (const e of entradas) e.target.toggleAttribute('data-visivel', e.isIntersecting);
    });
    customElements.define('pv-trilho', class extends HTMLElement {
        connectedCallback() { visibilidade.observe(this); }
        disconnectedCallback() { visibilidade.unobserve(this); }
    });
}

export function instalarBarraPV(atual, maximo, podeEditar = () => true, aoSoltar) {
    prepararTrilho();
    const bloco = document.createElement('div');
    bloco.className = 'pv-controle';
    bloco.innerHTML = `
        <pv-trilho class="pv-trilho" role="slider" aria-label="Pontos de vida atuais" aria-valuemin="0">
            <span class="pv-vidro"><span class="pv-liquido"></span></span>
            <span class="pv-curso"><span class="pv-posicao"><span class="pv-lente"></span></span></span>
        </pv-trilho>
        <div class="pv-recado" role="status"></div>`;
    atual.closest('label').parentElement.before(bloco);
    const barra = bloco.firstElementChild, aviso = bloco.lastElementChild;
    const curso = barra.querySelector('.pv-curso');
    const liquido = barra.querySelector('.pv-liquido');
    const posicao = barra.querySelector('.pv-posicao');
    let gesto, leitura;
    const habilitada = () => Number.isSafeInteger(+maximo.value) && +maximo.value > 0 &&
        !atual.matches(':disabled, [readonly]') && !atual.closest('[inert]') && podeEditar();

    function pintar(n) {
        const fracao = proporcaoPV(n, maximo.value);
        liquido.style.transform = 'translateX(' + (fracao - 1) * 100 + '%)';
        posicao.style.transform = 'translateX(' + fracao * 100 + '%)';
        barra.setAttribute('aria-valuenow', String(Math.min(n, +maximo.value || 0)));
        barra.setAttribute('aria-valuetext', +maximo.value > 0 ? n + ' de ' + maximo.value : 'PV não definido');
    }

    function sincronizar() {
        if (gesto) {
            if (habilitada() && atual.value === gesto.inicio && maximo.value === gesto.max) return;
            return terminar(false);
        }
        const m = +maximo.value, ok = habilitada();
        const chave = [atual.value, maximo.value, ok].join('/');
        if (leitura === chave) return;
        leitura = chave;
        barra.tabIndex = ok ? 0 : -1;
        barra.setAttribute('aria-disabled', String(!ok));
        barra.setAttribute('aria-valuemax', String(m || 0));
        const texto = !(m > 0) ? 'PV NÃO DEFINIDO · Informe o Máximo para usar a barra.'
            : +atual.value > m ? 'Atual acima do Máximo. Valores preservados.' : '';
        if (aviso.textContent !== texto) aviso.textContent = texto;
        pintar(+atual.value);
    }

    function iniciar(id) {
        if (gesto || !habilitada()) return;
        const r = atual.getBoundingClientRect();
        // Prévia sobre o campo. O salvamento automático só lê o valor confirmado.
        const previa = document.createElement('span');
        previa.className = 'pv-previa';
        previa.setAttribute('aria-hidden','true');
        Object.assign(previa.style, {left:r.left+'px', top:r.top+'px', width:r.width+'px', height:r.height+'px'});
        previa.append(document.createTextNode(atual.value));
        document.body.append(previa);
        const eventos = new AbortController();
        gesto = { id, inicio:atual.value, max:maximo.value, n:+atual.value,
            rect:curso.getBoundingClientRect(), previa, eventos };
        if (id === null) barra.classList.add('pv-ajustando');
        const cancelar = () => terminar(false);
        for (const tipo of ['blur','resize','pagehide','scroll']) {
            window.addEventListener(tipo, cancelar, {capture:tipo==='scroll',signal:eventos.signal});
        }
        document.addEventListener('visibilitychange', cancelar, {signal:eventos.signal});
    }

    function prever(n) {
        if (n === gesto.n) return;
        gesto.n = n;
        gesto.previa.firstChild.data = String(n);
        pintar(n);
    }

    function terminar(confirmar) {
        if (!gesto) return;
        const { inicio, max, n, previa, eventos, id } = gesto;
        gesto = null;
        leitura = null;
        eventos.abort();
        previa.remove();
        barra.classList.remove('pv-ajustando');
        if (id != null && barra.hasPointerCapture(id)) barra.releasePointerCapture(id);
        if (confirmar && habilitada() && atual.isConnected && atual.value === inicio &&
            maximo.value === max && n !== Number(inicio)) {
            atual.value = n;
            atual.dispatchEvent(new CustomEvent('input', {bubbles:true, detail:'barra-pv'}));
            atual.dispatchEvent(new CustomEvent('change', {bubbles:true, detail:'barra-pv'}));
            if (id != null) aoSoltar?.();
        }
        sincronizar();
    }

    function mover(e) {
        if (gesto?.id !== e.pointerId) return;
        const {rect, max} = gesto;
        prever(valorNaBarra((e.clientX - rect.left) / rect.width, max));
    }
    barra.onpointerdown = e => {
        if (!e.isPrimary || e.button || !habilitada()) return;
        e.preventDefault();
        barra.focus({preventScroll:true});
        if (gesto?.id === null) terminar(true);
        iniciar(e.pointerId);
        if (!gesto) return;
        barra.setPointerCapture(e.pointerId);
        gesto.origem = e.clientX;
        mover(e);
    };
    barra.onpointermove = e => {
        if (gesto?.id !== e.pointerId) return;
        if (Math.abs(e.clientX - gesto.origem) > 2) barra.classList.add('pv-ajustando');
        mover(e);
    };
    barra.onpointerup = e => {
        if (gesto?.id !== e.pointerId) return;
        mover(e);
        terminar(true);
    };
    barra.onpointercancel = barra.onlostpointercapture = e => {
        if (gesto?.id === e.pointerId) terminar(false);
    };
    barra.onblur = () => terminar(gesto?.id === null && document.hasFocus());
    barra.onkeydown = e => {
        if (!['Enter','Escape','ArrowRight','ArrowUp','ArrowLeft','ArrowDown','Home','End'].includes(e.key)) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'Escape') return terminar(false);
        if (gesto?.id != null || !habilitada()) return;
        if (e.key === 'Enter') return terminar(true);
        iniciar(null);
        const limite = +maximo.value;
        const passo = ['ArrowUp','ArrowRight'].includes(e.key) ? 1 : -1;
        prever(e.key === 'Home' ? 0 : e.key === 'End' ? limite :
            Math.max(0, Math.min(limite, gesto.n + passo)));
    };
    new MutationObserver(sincronizar).observe(atual,{attributes:true,attributeFilter:['disabled','inert','readonly']});
    atual.addEventListener('input', sincronizar);
    maximo.addEventListener('input', sincronizar);
    sincronizar();
    return sincronizar;
}
