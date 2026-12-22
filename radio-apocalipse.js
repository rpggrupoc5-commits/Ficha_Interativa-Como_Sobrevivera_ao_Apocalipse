// Rádio Apocalipse: disco de vinil e fita cassete da amostra do Campos,
// ligados ao estado real da Rádio ao vivo. O Mestre escolhe a animação;
// a ficha apenas recebe a escolha pelo sinal da transmissão.
import { acompanharDesempenho } from './desempenho.js';

const TAU = 2 * Math.PI;
const arte = nome => new URL('./amostras/radio-3d-v1/' + nome, import.meta.url).href;

let artesPromise = null;
function carregarArtes() {
    artesPromise ??= Promise.all(['capa.jpg', 'logo.png', 'fita.jpg'].map(async nome => {
        const img = new Image();
        img.src = arte(nome);
        // decode() falta em navegadores antigos; sem ele a animação sumia.
        if (img.decode) { try { await img.decode(); } catch { /* segue pelo onload */ } }
        if (!img.naturalWidth) await new Promise((ok, erro) => {
            img.onload = ok; img.onerror = erro;
            if (img.complete && img.naturalWidth) ok();
        });
        return img;
    })).then(([capa, logo, fita]) => prepararArtes(capa, logo, fita));
    return artesPromise;
}

function pintura(w, h, fn) {
    const el = document.createElement('canvas');
    el.width = w; el.height = h;
    fn(el.getContext('2d'), w, h);
    return el;
}

function prepararArtes(capa, logo, fita) {
    // Recortes por fração da arte: funcionam em qualquer resolução da imagem,
    // sem depender de pixels fixos que podem deixar capa/carcaça vazias.
    const recorte = (img, fx, fy, fw, fh, w, h) => pintura(w, h, c =>
        c.drawImage(img, fx * img.naturalWidth, fy * img.naturalHeight,
            fw * img.naturalWidth, fh * img.naturalHeight, 0, 0, w, h));
    const frente = recorte(capa, 246 / 1344, 98 / 756, 562 / 1344, 562 / 756, 562, 562);
    const carcaca = recorte(fita, 144 / 1152, 147 / 864, 864 / 1152, 576 / 864, 864, 576);
    const discos = [396, 756].map(x => pintura(100, 100, c => {
        c.drawImage(fita, (x - 50) / 1152 * fita.naturalWidth, 381 / 864 * fita.naturalHeight,
            100 / 1152 * fita.naturalWidth, 100 / 864 * fita.naturalHeight, 0, 0, 100, 100);
    }));
    const vinil = pintura(1200, 1200, c => {
        c.translate(600, 600); c.fillStyle = '#101015'; c.fillRect(-600, -600, 1200, 1200);
        let seed = 325;
        const aleatorio = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        for (let i = 231; i < 598; i += 1.6) {
            const v = 12 + Math.floor(aleatorio() * 42);
            c.strokeStyle = 'rgb(' + v + ',' + v + ',' + (v + 3) + ')'; c.lineWidth = 1;
            c.beginPath(); c.arc(0, 0, i, 0, TAU); c.stroke();
        }
        for (const r of [235, 305, 386, 478, 550, 582, 593]) {
            c.strokeStyle = '#020204'; c.lineWidth = 5;
            c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke();
            c.strokeStyle = '#9199a455'; c.lineWidth = 1;
            c.beginPath(); c.arc(0, 0, r + 3, 0, TAU); c.stroke();
        }
        for (let n = 0; n < 1200; n++) {
            const a = aleatorio() * TAU, r = 230 + aleatorio() * 360;
            c.lineWidth = aleatorio() * 1.7;
            c.strokeStyle = 'rgba(220,220,220,' + (aleatorio() * .2) + ')';
            c.beginPath(); c.arc(0, 0, r, a, a + .8 * aleatorio()); c.stroke();
        }
    });
    const reflexo = pintura(900, 900, c => {
        c.translate(450, 450);
        // Sem createConicGradient (navegador antigo) usa gradiente linear:
        // a animação nunca some por falta de um efeito de brilho.
        const g = c.createConicGradient ? c.createConicGradient(0, 0, 0)
            : c.createLinearGradient(-450, -450, 450, 450);
        for (let k = 0; k < 2; k++) for (const [t, v] of [[0, 0], [.058, .06], [.09, .27], [.102, .34], [.135, .1], [.18, 0], [.27, 0], [.33, .04], [.365, .19], [.38, .31], [.401, .12], [.47, 0], [.5, 0]])
            g.addColorStop(t + k / 2, 'rgba(208,219,239,' + v + ')');
        c.fillStyle = g; c.fillRect(-450, -450, 900, 900);
        c.globalCompositeOperation = 'destination-out';
        c.beginPath(); c.arc(0, 0, 170, 0, TAU); c.fill();
    });
    const faixa = pintura(540, 22, (c, w, h) => {
        const g = c.createLinearGradient(0, 0, 0, h);
        ['#b3815c', '#38221b', '#61402f', '#1c1412', '#b48b72'].forEach((s, i) => g.addColorStop(i / 4, s));
        c.fillStyle = g; c.fillRect(0, 0, w, h);
        for (let i = 0; i < w; i += 45) { c.fillStyle = '#ffdaa477'; c.fillRect(i, 0, 6, h); }
    });
    function desenharJanela(c, t) {
        c.drawImage(fita, 481 / 1152 * fita.naturalWidth, 383 / 864 * fita.naturalHeight, 190 / 1152 * fita.naturalWidth, 94 / 864 * fita.naturalHeight, 0, 0, 380, 188);
        const d = 16 * Math.sin(t * .28);
        for (let j = 0; j < 2; j++) {
            c.save(); c.translate(j ? 548 : -170, 94); c.rotate(-t * (j ? 1.96 : 1.6));
            for (let r = 165; r < (j ? 263 - d : 351 + d); r += 2) {
                c.beginPath(); c.arc(0, 0, r, 0, TAU);
                c.strokeStyle = r % 6 === 1 ? '#513931' : '#33241e'; c.lineWidth = 2; c.stroke();
            }
            c.restore();
        }
        c.save(); c.globalAlpha = .55; c.drawImage(faixa, -(t * 105 % 45), 150, 540, 10); c.restore();
        c.fillStyle = '#eee7d681';
        for (let i = 0; i < 9; i++) c.fillRect(53 + i * 34, 66, 3, 48);
        c.fillStyle = '#d0e6ff16';
        c.beginPath(); c.moveTo(33, 0); c.lineTo(133, 0); c.lineTo(189, 188); c.lineTo(89, 188); c.fill();
    }
    const janela = pintura(380, 188, c => desenharJanela(c, 0));
    return { frente, logo, carcaca, discos, vinil, reflexo, janela, ctxJanela: janela.getContext('2d'), desenharJanela };
}

// Palco 2.5D em Canvas com as artes reais do Campos. Sem WebGL: o objeto
// ocupa a maior parte da largura do palco em qualquer tela, centrado, e o
// enquadramento é provado por medida (disco 960/1108, fita 960/1108).
function palcoCanvas(palco, artes, simples) {
    const { frente, logo, carcaca, discos, vinil, reflexo, janela, ctxJanela, desenharJanela } = artes;
    const tela = pintura(1108, 697, () => {});
    const c = tela.getContext('2d');
    if (simples) tela.dataset.leve = 'true';
    palco.append(tela);
    // Resolução pelo tamanho real do palco: no celular desenha perto do
    // tamanho da tela (leve e nítido), não um quadro gigante reduzido.
    let escala = 1;
    function ajustarResolucao() {
        const largura = palco.clientWidth || 1108;
        const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
        const alvo = Math.max(320, Math.min(1662, Math.round(largura * (simples ? 1 : dpr))));
        if (Math.abs(alvo - tela.width) < 24) return;
        tela.width = alvo; tela.height = Math.round(alvo * 697 / 1108);
        escala = alvo / 1108;
    }
    ajustarResolucao();
    function roda(img, x, y, r, a) {
        c.save(); c.translate(x, y); c.rotate(a);
        c.beginPath(); c.arc(0, 0, r, 0, TAU); c.clip();
        c.drawImage(img, -r, -r, 2 * r, 2 * r); c.restore();
    }
    return {
        simples, resize() { ajustarResolucao(); },
        desenhar(disco, t, f) {
            c.setTransform(escala, 0, 0, escala, 0, 0);
            c.clearRect(0, 0, 1108, 697);
            c.save();
            // Sombra elíptica desenhada: shadowBlur em imagem virava um
            // retângulo cinza deslocado no celular.
            c.fillStyle = 'rgba(0,0,0,.5)';
            c.beginPath(); c.ellipse(554, 662, 470, 26, 0, 0, TAU); c.fill();
            if (disco) {
                const x = 630 + 130 * f, a = t * TAU / 2.65;
                roda(vinil, x, 348, 270, a);
                roda(logo, x, 348, 102, a);
                roda(reflexo, x, 348, 270, .13 + .095 * Math.sin(t * 2.1));
                c.drawImage(frente, 70, 68, 560, 560);
                const g = c.createLinearGradient(606, 0, 632, 0);
                g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.45)');
                c.fillStyle = g; c.fillRect(606, 68, 26, 560);
                c.strokeStyle = 'rgba(255,220,170,.25)'; c.lineWidth = 2;
                c.strokeRect(70, 68, 560, 560);
            } else {
                c.drawImage(carcaca, 74, 28, 960, 640);
                desenharJanela(ctxJanela, t);
                c.save();
                c.beginPath(); c.roundRect ? c.roundRect(448, 290, 212, 104, 10) : c.rect(448, 290, 212, 104);
                c.clip(); c.drawImage(janela, 448, 290, 212, 104); c.restore();
                discos.forEach((img, i) => {
                    const x = i ? 754 : 354, a = -t * (i ? 1.96 : 1.6);
                    roda(img, x, 344, 56, a);
                    c.save(); c.translate(x, 344); c.rotate(a);
                    c.fillStyle = '#ffb144'; c.beginPath(); c.arc(0, -46, 5, 0, TAU); c.fill();
                    c.restore();
                });
            }
            c.restore();
        },
        destruir() { tela.remove(); }
    };
}

const ROTULOS = { tocando: 'No ar', carregando: 'Conectando', pausa: 'Pausada', desligada: 'Fora do ar' };

export function montarRadioApocalipse(raiz, { aoEscolher = null } = {}) {
    raiz.classList.add('radio-apocalipse');
    raiz.innerHTML =
        '<div class="ra-palco" role="img" aria-label="Disco de vinil da Rádio Apocalipse"></div>' +
        '<div class="ra-texto">' +
        '<div class="ra-sinal"><i aria-hidden="true"></i><b>No ar</b><span aria-hidden="true"></span></div>' +
        '<p class="ra-frase">Rádio Apocalipse</p>' +
        '<strong class="ra-estacao">Nenhuma estação no ar</strong>' +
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
    const frase = raiz.querySelector('.ra-frase');
    const estacaoEl = raiz.querySelector('.ra-estacao');
    const ouvintesEl = raiz.querySelector('.ra-ouvintes');
    const botoes = [...raiz.querySelectorAll('.ra-seletor button')];
    const barras = Array.from({ length: 36 }, (_, i) => {
        const b = document.createElement('span');
        b.style.height = (22 + 58 * Math.abs(Math.sin(i * 13.36)) * Math.sin((i + 2) * .056)) + '%';
        raiz.querySelector('.ra-ondas').append(b);
        return b;
    });

    let modo = 'disco', estado = 'desligada', nome = '', ouvintes = 0;
    let t = 0, entrada = 1, anterior = 0, raf = 0, cena = null, leve = false, visivel = true, montando = 0;

    function render() {
        cena?.desenhar(modo === 'disco', t, 1 - (1 - Math.min(1, entrada / .92)) ** 3);
        const tocando = estado === 'tocando';
        barras.forEach((b, i) => {
            b.style.transform = 'scaleY(' + (tocando ? .65 + .43 * Math.sin(t * 6 + i * .64) * Math.cos(i * 4 - t * 5) : .06) + ')';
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
        if (estado === 'tocando' && !document.hidden && visivel) raf = requestAnimationFrame(passo);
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
    new IntersectionObserver(entradas => {
        visivel = entradas.some(e => e.isIntersecting);
        if (visivel) render();
        agenda();
    }).observe(raiz);
    document.addEventListener('visibilitychange', agenda);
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
            frase.textContent = estado === 'tocando'
                ? 'Rádio Apocalipse está no ar transmitindo:' : 'Rádio Apocalipse';
            estacaoEl.textContent = estado === 'desligada' || !nome ? 'Nenhuma estação no ar' : nome;
            ouvintesEl.textContent = estado === 'tocando' || estado === 'carregando'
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
