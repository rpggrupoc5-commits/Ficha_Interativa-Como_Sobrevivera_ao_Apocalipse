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
        const estado = estadoPontosVida(atual, maximo);
        if (!this.selo?.parentElement) {
            this.selo = document.createElement('span');
            this.selo.className = 'pv-selo';
            const cartao = this.closest('.cartao');
            const titulo = this.parentElement;
            if (cartao) {
                cartao.querySelector('.linha').after(this.selo);
            } else {
                titulo.classList.add('pv-cabecalho');
                titulo.parentElement.querySelector('.pv-controle + div, .previa-saude-pv')?.classList.add('pv-dupla');
                titulo.insertBefore(this.selo, titulo.querySelector('.triangulo-saude'));
            }
            // Na História e na prévia o nível é apenas informativo.
            if (cartao || this.closest('.previa-saude-ficha')) {
                this.mini = document.createElement('span');
                this.mini.className = 'pv-leitura';
                this.mini.setAttribute('aria-hidden', 'true');
                this.mini.innerHTML = '<span class="pv-vidro"><span class="pv-liquido"></span></span>';
                (cartao ? this.selo : titulo).after(this.mini);
            }
        }
        if (this.selo.textContent !== estado.rotulo) {
            this.selo.textContent = estado.rotulo;
            this.selo.dataset.faixa = estado.classe.slice('pv-status-'.length);
        }
        if (this.mini) {
            const nivel = estado.percentual == null ? 0 : Math.max(0, Math.min(1, Number(atual) / Number(maximo)));
            this.mini.firstChild.firstChild.style.transform = 'translateX(' + (nivel - 1) * 100 + '%)';
        }
        const pulso = ritmo(atual, maximo, barras);
        if (this.dataset.ritmo !== pulso) {
            this.dataset.ritmo = pulso;
            if (!this.mini) this.parentElement.classList.toggle('pv-alerta', pulso === 'cuidado' || pulso === 'perigo');
        }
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
