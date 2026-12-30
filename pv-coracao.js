import { estadoPontosVida } from './regras-saude.js';

export function ritmo(atual, maximo, barras) {
    if (Array.isArray(barras?.v) && barras.v.includes(0)) return 'zero';
    if (String(atual ?? '').trim() && Number(atual) === 0) return 'zero';
    return estadoPontosVida(atual, maximo).classe.replace('pv-status-', '');
}

const visibilidade = new IntersectionObserver(entradas => {
    for (const { target, isIntersecting } of entradas) target.toggleAttribute('visivel', isIntersecting);
});

class CoracaoPV extends HTMLElement {
    connectedCallback() {
        if (!this.firstChild) this.innerHTML = '<span class="pv-metal"><span class="pv-reflexo"></span></span><span class="pv-anel"></span><span class="pv-flash"></span>';
        visibilidade.observe(this);
    }
    disconnectedCallback() {
        visibilidade.unobserve(this);
        this.removeAttribute('visivel');
    }
    mostrar(id, atual, maximo, barras) {
        const antes = this.leitura;
        this.dataset.ritmo = ritmo(atual, maximo, barras);
        this.leitura = String(atual ?? '').trim() && Number(maximo) > 0 ? { id, atual: Number(atual), maximo: Number(maximo) } : null;
        if (!this.leitura || !antes || antes.id !== id || !this.hasAttribute('visivel') ||
            document.hidden || document.documentElement.dataset.desempenho !== 'completo') return;
        const delta = this.leitura.atual - antes.atual;
        if (!delta && antes.maximo === this.leitura.maximo) return;
        const luz = this.querySelector('.pv-flash');
        const metal = this.querySelector('.pv-metal');
        this.reacao?.cancel();
        this.batida?.cancel();
        luz.dataset.efeito = delta < 0 ? 'dano' : delta > 0 ? 'cura' : 'maximo';
        this.reacao = luz.animate({ opacity: [0, 1, .6, 0], offset: [0, .18, .42, 1] }, delta ? 620 : 350);
        if (delta) this.batida = metal.animate({
            transform: (delta < 0 ? [1, 1.24, .96, 1] : [1, 1.13, 1.17, 1]).map(x => 'scale('+x+')')
        }, {duration: delta < 0 ? 400 : 620, easing:'ease-out'});
    }
}
customElements.define('pv-coracao', CoracaoPV);
