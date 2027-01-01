// Rádio Apocalipse: disco de vinil e fita cassete da amostra do Campos,
// ligados ao estado real da Rádio ao vivo. O Mestre escolhe a animação;
// a ficha apenas recebe a escolha pelo sinal da transmissão.
import { acompanharDesempenho } from './desempenho.js';

const TAU = 2 * Math.PI;

let artesPromise = null;
async function carregarImagem(modulo) {
    // Uma de cada vez e com nova tentativa: no Moto G10/Brave, carregar e
    // decodificar três artes pesadas juntas deixava capa/carcaça vazias.
    // As artes novas já vêm pré-recortadas em WebP de alta qualidade:
    // capa 720x720, centro do disco 384x384 e fita 960x640.
    for (let tentativa = 0; tentativa < 2; tentativa++) {
        try {
            const { default: fonte } = await import(modulo);
            const img = new Image();
            img.decoding = 'async';
            const carregou = new Promise(ok => {
                img.onload = () => ok(true);
                img.onerror = () => ok(false);
            });
            img.src = fonte;
            if (await carregou && img.naturalWidth) {
                if (img.decode) {
                    try {
                        await Promise.race([img.decode(),
                            new Promise(ok => setTimeout(ok, 1500))]);
                    } catch { /* onload já provou a imagem */ }
                }
                return img;
            }
        } catch { /* nova tentativa abaixo; reserva pintada cobre a falta */ }
    }
    return null; // desenho de reserva cobre a falta, nunca caixa vazia
}
function carregarArtes() {
    artesPromise ??= (async () => {
        const capa = await carregarImagem('./radio-arte-capa-alta.js?v=radio-arte-alta-1');
        const logo = await carregarImagem('./radio-arte-logo-alta.js?v=radio-arte-alta-1');
        const fita = await carregarImagem('./radio-arte-fita-alta.js?v=radio-arte-alta-1');
        return { capa, logo, fita };
    })();
    return artesPromise;
}

// Palco 2.5D em Canvas com as artes reais do Campos, desenhadas DIRETO das
// imagens a cada quadro. Sem WebGL e sem canvases grandes pré-desenhados:
// no aparelho fraco eles voltavam vazios (só a logo aparecia). Atrás de cada
// arte há uma reserva pintada, então capa/carcaça nunca ficam vazias.
// Objeto ocupa 960/1108 = 86,6% da largura do palco, centrado.
function palcoCanvas(palco, artes, simples) {
    const { capa, logo, fita } = artes;
    const tela = document.createElement('canvas');
    tela.width = 1108; tela.height = 697;
    const c = tela.getContext('2d');
    if (simples) tela.dataset.leve = 'true';
    palco.append(tela);
    let escala = 1;
    function ajustarResolucao() {
        const largura = palco.clientWidth || 1108;
        // Teto baixo de propósito: aparelho fraco desenha perto do tamanho
        // da tela, sem quadro gigante para a memória descartar.
        const dpr = Math.min(simples ? 1 : 1.5, globalThis.devicePixelRatio || 1);
        const alvo = Math.max(320, Math.min(1108, Math.round(largura * dpr)));
        if (Math.abs(alvo - tela.width) < 24) return;
        tela.width = alvo; tela.height = Math.round(alvo * 697 / 1108);
        escala = alvo / 1108;
    }
    ajustarResolucao();
    // Arte pré-recortada desenhada direto da imagem (sem canvas intermediário).
    function desenharArte(img, x, y, w, h) {
        if (!img?.naturalWidth) return;
        c.drawImage(img, x, y, w, h);
    }
    function roda(img, x, y, r, a) {
        if (!img?.naturalWidth) return;
        c.save(); c.translate(x, y); c.rotate(a);
        c.beginPath(); c.arc(0, 0, r, 0, TAU); c.clip();
        c.drawImage(img, -r, -r, 2 * r, 2 * r); c.restore();
    }
    function vinil(x, y, r, a) {
        c.save(); c.translate(x, y);
        c.fillStyle = '#15151a';
        c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
        c.strokeStyle = 'rgba(220,225,235,.35)'; c.lineWidth = 3;
        c.beginPath(); c.arc(0, 0, r - 2, 0, TAU); c.stroke();
        c.rotate(a);
        for (let gr = r * .46; gr < r * .96; gr += r * .07) {
            c.strokeStyle = 'rgba(200,205,215,.13)'; c.lineWidth = 2;
            c.beginPath(); c.arc(0, 0, gr, 0, TAU); c.stroke();
        }
        c.fillStyle = 'rgba(208,219,239,.16)';
        c.beginPath(); c.moveTo(0, 0);
        c.arc(0, 0, r * .97, -.5, -.18); c.closePath(); c.fill();
        c.beginPath(); c.arc(0, 0, r * .97, Math.PI - .5, Math.PI - .18);
        c.closePath(); c.fill();
        c.restore();
    }
    function carretel(x, y, r, a) {
        c.save(); c.translate(x, y);
        c.fillStyle = '#101010';
        c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
        c.strokeStyle = 'rgba(238,231,214,.8)'; c.lineWidth = 4;
        c.beginPath(); c.arc(0, 0, r - 3, 0, TAU); c.stroke();
        c.rotate(a); c.strokeStyle = '#eee7d6'; c.lineWidth = 9;
        for (let i = 0; i < 6; i++) {
            c.rotate(TAU / 6);
            c.beginPath(); c.moveTo(0, -r * .28); c.lineTo(0, -r * .82); c.stroke();
        }
        c.fillStyle = '#ffb144';
        c.beginPath(); c.arc(0, -r * .82, 5, 0, TAU); c.fill();
        c.restore();
    }
    return {
        simples, resize() { ajustarResolucao(); },
        desenhar(disco, t, f) {
            c.setTransform(escala, 0, 0, escala, 0, 0);
            c.clearRect(0, 0, 1108, 697);
            c.save();
            c.fillStyle = 'rgba(0,0,0,.5)';
            c.beginPath(); c.ellipse(554, 662, 470, 26, 0, 0, TAU); c.fill();
            if (disco) {
                const x = 630 + 130 * f, a = t * TAU / 2.65;
                vinil(x, 348, 270, a);
                roda(logo, x, 348, 102, a);
                // Reserva da capa: fundo + logo grande. Se a arte vier vazia
                // no aparelho fraco, a capa continua bonita, nunca quadrado vazio.
                c.fillStyle = '#17130f'; c.fillRect(70, 68, 560, 560);
                roda(logo, 350, 348, 235, 0);
                desenharArte(capa, 70, 68, 560, 560);
                const g = c.createLinearGradient(606, 0, 632, 0);
                g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.45)');
                c.fillStyle = g; c.fillRect(606, 68, 26, 560);
                c.strokeStyle = 'rgba(255,220,170,.25)'; c.lineWidth = 2;
                c.strokeRect(70, 68, 560, 560);
            } else {
                // Reserva da carcaça pintada, arte real por cima.
                c.fillStyle = '#20201e';
                c.beginPath();
                c.roundRect ? c.roundRect(74, 28, 960, 640, 28) : c.rect(74, 28, 960, 640);
                c.fill();
                c.strokeStyle = 'rgba(255,220,170,.22)'; c.lineWidth = 3; c.stroke();
                // Reserva identificável mesmo sem a arte: logo, título e parafusos.
                c.fillStyle = '#2b241c'; c.fillRect(120, 70, 868, 500);
                roda(logo, 554, 205, 105, 0);
                c.fillStyle = '#e8d9ae'; c.textAlign = 'center';
                c.font = 'bold 54px sans-serif';
                c.fillText('RÁDIO APOCALIPSE', 554, 455);
                c.fillStyle = '#0f0f0f';
                for (const [px, py] of [[112, 66], [996, 66], [112, 630], [996, 630]]) {
                    c.beginPath(); c.arc(px, py, 16, 0, TAU); c.fill();
                }
                desenharArte(fita, 74, 28, 960, 640);
                // Janela e carretéis vetoriais por cima: giram mesmo se a arte falhar.
                c.fillStyle = 'rgba(12,10,9,.92)';
                c.beginPath();
                c.roundRect ? c.roundRect(448, 290, 212, 104, 10) : c.rect(448, 290, 212, 104);
                c.fill();
                c.save(); c.beginPath(); c.rect(448, 290, 212, 104); c.clip();
                c.fillStyle = '#4a3428'; c.fillRect(448, 330, 212, 24);
                c.fillStyle = 'rgba(255,218,164,.55)';
                for (let i = -1; i < 6; i++)
                    c.fillRect(448 + ((i * 45 - t * 105) % 270 + 270) % 270, 330, 6, 24);
                c.restore();
                carretel(354, 344, 56, -t * 1.6);
                carretel(754, 344, 56, -t * 1.96);
            }
            c.restore();
        },
        destruir() { tela.remove(); }
    };
}

const ROTULOS = { tocando: 'No ar', carregando: 'Conectando', pausa: 'Pausada', desligada: 'Fora do ar' };

// As 36 barras mantêm altura, espaçamento e brilho do CSS. Na ficha, o
// navegador só recalcula os estilos ao redimensionar, nunca a cada quadro.
function ondasDaFicha(ondas, barras) {
    const tela = document.createElement('canvas');
    const pincel = tela.getContext('2d');
    const faixa = document.createElement('canvas');
    const base = faixa.getContext('2d');
    if (!pincel || !base) return null;
    const margem = 10; // espaço para a sombra externa
    ondas.style.position = 'relative';
    tela.style.cssText = 'position:absolute;pointer-events:none;inset:-10px';
    ondas.append(tela);
    let recortes = [];

    function dimensionar() {
        const { width, height } = ondas.getBoundingClientRect();
        if (!width || !height) return;
        const estilo = getComputedStyle(barras[0]);
        const cor = estilo.backgroundColor;
        const dpr = window.devicePixelRatio || 1;
        const passo = Math.ceil((width / barras.length + 2 * margem) * dpr);
        faixa.width = passo * barras.length;
        faixa.height = tela.height = Math.ceil((height + margem * 2) * dpr);
        tela.width = Math.ceil((width + margem * 2) * dpr);
        tela.style.width = width + margem * 2 + 'px';
        tela.style.height = height + margem * 2 + 'px';
        base.fillStyle = cor;
        base.shadowColor = '#9ffa4525';
        base.shadowBlur = 6 * dpr;
        const caixa = ondas.getBoundingClientRect();
        recortes = barras.map((barra, i) => {
            const b = barra.getBoundingClientRect();
            const h = height * parseFloat(barra.style.height) / 100 * dpr;
            const x = i * passo;
            base.beginPath();
            const args = [x + margem * dpr, (faixa.height - h) / 2, b.width * dpr, h];
            if (base.roundRect) base.roundRect(...args, 2 * dpr);
            else base.rect(...args);
            base.fill();
            return { x, passo, destino: (b.left - caixa.left) * dpr };
        });
        for (const barra of barras) barra.style.visibility = 'hidden';
    }

    return {
        dimensionar,
        desenhar(t, tocando) {
            pincel.clearRect(0, 0, tela.width, tela.height);
            recortes.forEach(({ x, passo, destino }, i) => {
                const h = tela.height * amplitude(t, i, tocando);
                pincel.drawImage(faixa, x, 0, passo, faixa.height,
                    destino, (tela.height - h) / 2, passo, h);
            });
        }
    };
}

function amplitude(t, i, tocando) {
    return tocando ? .65 + .43 * Math.sin(t * 6 + i * .64) * Math.cos(i * 4 - t * 5) : .06;
}

export function montarRadioApocalipse(raiz, { aoEscolher = null, rotuloOuvintes = null } = {}) {
    raiz.classList.add('radio-apocalipse');
    raiz.innerHTML =
        '<div class="ra-palco" role="img" aria-label="Disco de vinil da Rádio Apocalipse"></div>' +
        '<div class="ra-texto">' +
        '<div class="ra-sinal"><i aria-hidden="true"></i><b>No ar</b><span aria-hidden="true"></span></div>' +
        '<strong class="ra-estacao">Sem estação no ar</strong>' +
        '<div class="ra-ondas" aria-hidden="true"></div>' +
        '<small class="ra-ouvintes"></small>' +
        (aoEscolher
            ? '<div class="ra-seletor" role="group" aria-label="Animação da rádio">' +
              '<button type="button" value="disco" aria-pressed="true">Disco</button>' +
              '<button type="button" value="fita" aria-pressed="false">Fita cassete</button></div>'
            : '') +
        '</div>';
    const palco = raiz.querySelector('.ra-palco');
    const sinal = raiz.querySelector('.ra-sinal b');
    const estacaoEl = raiz.querySelector('.ra-estacao');
    const ouvintesEl = raiz.querySelector('.ra-ouvintes');
    const botoes = [...raiz.querySelectorAll('.ra-seletor button')];
    const barras = Array.from({ length: 36 }, (_, i) => {
        const b = document.createElement('span');
        b.style.height = (22 + 58 * Math.abs(Math.sin(i * 13.36)) * Math.sin((i + 2) * .056)) + '%';
        raiz.querySelector('.ra-ondas').append(b);
        return b;
    });

    const jogador = raiz.hasAttribute('data-jogador-apresentacao');
    const ondas = raiz.querySelector('.ra-ondas');
    const medidor = jogador ? ondasDaFicha(ondas, barras) : null;
    let palcoVisivel = !jogador, ondasVisiveis = !jogador;
    let modo = 'disco', estado = 'desligada', nome = '', ouvintes = 0;
    let t = 0, entrada = 1, anterior = 0, raf = 0, cena = null, leve = false, visivel = !jogador, montando = 0;

    function render() {
        if (jogador && (!visivel || document.hidden)) return;
        if (palcoVisivel) cena?.desenhar(modo === 'disco', t, jogador && leve ? 1 : 1 - (1 - Math.min(1, entrada / .92)) ** 3);
        const tocando = estado === 'tocando';
        if (!ondasVisiveis) return;
        if (medidor) return medidor.desenhar(t, tocando);
        barras.forEach((b, i) => {
            b.style.transform = 'scaleY(' + amplitude(t, i, tocando) + ')';
        });
    }
    function passo(ms) {
        raf = 0;
        if (estado !== 'tocando' || document.hidden || !visivel) return;
        if (!anterior) anterior = ms;
        if (ms - anterior >= (cena?.simples ? 78 : 30)) {
            const dt = Math.min(.1, (ms - anterior) / 1000);
            anterior = ms; t += dt; entrada += dt; render();
        }
        raf = requestAnimationFrame(passo);
    }
    function agenda() {
        cancelAnimationFrame(raf); raf = 0; anterior = 0;
        if (estado === 'tocando' && !document.hidden && visivel && !(jogador && leve)) raf = requestAnimationFrame(passo);
    }
    async function montarCena() {
        const atual = ++montando;
        cena?.destruir(); cena = null; palco.replaceChildren();
        try {
            const artes = await carregarArtes();
            if (atual !== montando) return;
            if (atual !== montando) return;
            cena = palcoCanvas(palco, artes, leve);
            raiz.dataset.simples = String(cena.simples);
            cena.resize(); render(); agenda();
        } catch {
            // Sem as artes a caixa de texto continua informando a transmissão.
        }
    }
    acompanharDesempenho(valor => {
        if (leve === valor && cena) return;
        leve = valor;
        void montarCena();
    });
    new ResizeObserver(() => { cena?.resize(); render(); }).observe(palco);
    if (medidor) new ResizeObserver(() => {
        medidor.dimensionar();
        render();
    }).observe(ondas);
    const observador = new IntersectionObserver(entradas => {
        if (jogador) {
            for (const e of entradas) {
                if (e.target === palco) palcoVisivel = e.isIntersecting;
                if (e.target === ondas) ondasVisiveis = e.isIntersecting;
            }
            visivel = palcoVisivel || ondasVisiveis;
        } else visivel = entradas.some(e => e.isIntersecting);
        if (visivel) render();
        agenda();
    });
    if (jogador) {
        observador.observe(palco);
        observador.observe(ondas);
    } else observador.observe(raiz);
    document.addEventListener('visibilitychange', () => {
        if (jogador && !document.hidden) render();
        agenda();
    });
    botoes.forEach(b => b.addEventListener('click', () => aoEscolher?.(b.value)));

    return {
        atualizar(dados = {}) {
            if (dados.nome != null && nome !== dados.nome) { nome = dados.nome; }
            if (dados.modo && modo !== dados.modo) {
                modo = dados.modo; t = 0; entrada = estado === 'tocando' ? 0 : 1;
            }
            if (dados.estado) estado = dados.estado;
            if (dados.ouvintes != null) ouvintes = dados.ouvintes;
            raiz.dataset.estado = estado;
            sinal.textContent = ROTULOS[estado] || ROTULOS.desligada;
            estacaoEl.textContent = estado === 'desligada' || !nome ? 'Sem estação no ar' : nome;
            ouvintesEl.textContent = rotuloOuvintes ? rotuloOuvintes(estado, ouvintes)
                : estado === 'tocando' || estado === 'carregando'
                ? (ouvintes ? 'Mestre e ' + ouvintes + (ouvintes === 1 ? ' jogador' : ' jogadores') + ' ouvindo' : 'Mestre ouvindo')
                : 'Transmissão ' + (estado === 'pausa' ? 'pausada' : 'encerrada');
            palco.setAttribute('aria-label', modo === 'disco'
                ? 'Capa e disco de vinil da Rádio Apocalipse' : 'Fita cassete da Rádio Apocalipse');
            botoes.forEach(b => b.setAttribute('aria-pressed', String(b.value === modo)));
            render(); agenda();
        },
        ler: () => ({ modo, estado, nome, ouvintes, simples: Boolean(cena?.simples) })
    };
}
