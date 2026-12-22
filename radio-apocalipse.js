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
        await img.decode();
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
    const recorte = (img, x, y, w, h) => pintura(w, h, c => c.drawImage(img, x, y, w, h, 0, 0, w, h));
    const frente = recorte(capa, 246, 98, 562, 562);
    const carcaca = recorte(fita, 144, 147, 864, 576);
    const discos = [396, 756].map(x => pintura(100, 100, c => {
        c.drawImage(fita, x - 50, 381, 100, 100, 0, 0, 100, 100);
        c.fillStyle = '#ffc464'; c.fillRect(45, 2, 10, 13);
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
        const g = c.createConicGradient(0, 0, 0);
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
        c.drawImage(fita, 481, 383, 190, 94, 0, 0, 380, 188);
        const d = 16 * Math.sin(t * .28);
        for (let j = 0; j < 2; j++) {
            c.save(); c.translate(j ? 548 : -170, 94); c.rotate(-t * (j ? 1.96 : 1.6));
            for (let r = 165; r < (j ? 263 - d : 351 + d); r += 2) {
                c.beginPath(); c.arc(0, 0, r, 0, TAU);
                c.strokeStyle = r % 6 === 1 ? '#513931' : '#33241e'; c.lineWidth = 2; c.stroke();
            }
            c.restore();
        }
        c.drawImage(faixa, -(t * 105 % 45), 136);
        c.fillStyle = '#eee7d681';
        for (let i = 0; i < 9; i++) c.fillRect(53 + i * 34, 66, 3, 48);
        c.fillStyle = '#d0e6ff16';
        c.beginPath(); c.moveTo(33, 0); c.lineTo(133, 0); c.lineTo(189, 188); c.lineTo(89, 188); c.fill();
    }
    const janela = pintura(380, 188, c => desenharJanela(c, 0));
    return { frente, logo, carcaca, discos, vinil, reflexo, janela, ctxJanela: janela.getContext('2d'), desenharJanela };
}

async function palco3D(palco, artes) {
    const T = await import('./vendor/three.module.min.js?v=170');
    const { frente, logo, carcaca, discos, vinil, reflexo, janela, ctxJanela, desenharJanela } = artes;
    const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    palco.append(renderer.domElement);
    const cena = new T.Scene(), camera = new T.PerspectiveCamera(24, 1.59, 1, 4500);
    camera.position.z = 1640;
    const grupo = p => { const obj = new T.Group(); p.add(obj); return obj; };
    const lp = grupo(cena), cassete = grupo(cena), rotor = grupo(lp);
    const tex = imagem => {
        const mapa = new T.CanvasTexture(imagem);
        mapa.colorSpace = T.SRGBColorSpace; mapa.anisotropy = 4; return mapa;
    };
    const cor = (color, metalness = .28) => new T.MeshStandardMaterial({ color, roughness: .46, metalness });
    const foto = imagem => new T.MeshBasicMaterial({ map: tex(imagem), transparent: true });
    function malha(p, geo, material, x, y, z) {
        const m = new T.Mesh(geo, material); m.position.set(x, y, z); p.add(m); return m;
    }
    function caixa(p, w, h, d, raio, m, x, y, z) {
        const a = w / 2, b = h / 2, r = raio, s = new T.Shape();
        s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r);
        s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b);
        s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b);
        const geo = new T.ExtrudeGeometry(s, { depth: d, bevelSize: 3, bevelThickness: 3, bevelSegments: 4 });
        const { position: v, uv } = geo.attributes;
        for (let i = 0; i < v.count; i++) uv.setXY(i, .5 + v.getX(i) / w, .5 + v.getY(i) / h);
        return malha(p, geo, [m, cor(0x2e2d2b)], x, y, z - d - 3);
    }
    const circulo = (p, r, m, x, y, z) => malha(p, new T.CircleGeometry(r, 128), m, x, y, z);
    const aro = (p, r, d, m, x, y, z) => malha(p, new T.TorusGeometry(r, d, 10, 128), m, x, y, z);
    const luz = new T.DirectionalLight(0xffead0, 3.5);
    luz.position.set(-400, 600, 420);
    cena.add(luz, new T.HemisphereLight(0xe2edff, 0x59321a, 1.7));
    const borda = new T.DirectionalLight(0xff9251, 3);
    borda.position.set(400, -60, -100); cena.add(borda);
    caixa(lp, 530, 530, 24, 10, foto(frente), -185, 0, 38);
    const casco = malha(rotor, new T.CylinderGeometry(260, 260, 8, 128), cor(0x141418), 0, 0, -5);
    casco.rotation.x = Math.PI / 2;
    aro(rotor, 259, 2.6, cor(0x787877, .65), 0, 0, -1);
    circulo(rotor, 259, foto(vinil), 0, 0, 0);
    circulo(rotor, 101, cor(0x17171a), 0, 0, 1);
    circulo(rotor, 99, foto(logo), 0, 0, 2);
    aro(rotor, 6, 1.7, cor(0xbb9e7b), 0, 0, 3);
    circulo(rotor, 5, cor(0x020203), 0, 0, 4);
    const brilho = circulo(lp, 259, foto(reflexo), 0, 0, 5);
    brilho.material.depthWrite = false;
    const sombra = pintura(120, 520, c => {
        const g = c.createLinearGradient(0, 0, 120, 0);
        g.addColorStop(0, '#000d'); g.addColorStop(1, '#0000');
        c.fillStyle = g; c.fillRect(0, 0, 120, 520);
    });
    malha(lp, new T.PlaneGeometry(85, 493), foto(sombra), 119, 0, 7);
    caixa(cassete, 864, 576, 12, 26, foto(carcaca), 0, 0, 18);
    const eixos = discos.map((img, i) => {
        const x = i ? 180 : -180;
        aro(cassete, 54, 2.3, cor(0x443f38), x, 4, 21);
        const eixo = grupo(cassete); eixo.position.set(x, 4, 22);
        circulo(eixo, 50, foto(img), 0, 0, 0);
        for (let k = 0; k < 8; k++) {
            const a = k * TAU / 8;
            const d = malha(eixo, new T.BoxGeometry(10, 11, 4), cor(k === 2 ? 0xffb144 : 0xb8ae93, .12), 40 * Math.cos(a), 40 * Math.sin(a), 1);
            d.rotation.z = a;
        }
        return eixo;
    });
    const janela3 = malha(cassete, new T.PlaneGeometry(185, 91), foto(janela), 0, 5, 21);
    janela3.material.map.generateMipmaps = false;
    janela3.material.map.minFilter = T.LinearFilter;
    function resize() {
        const caixa = palco.getBoundingClientRect();
        const largura = Math.round(caixa.width), altura = Math.round(caixa.height);
        if (!largura || !altura) return;
        renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2, 1250 / largura));
        renderer.setSize(largura, altura, false);
        // A câmera acompanha o palco real e recua só o bastante para a cena
        // inteira (capa+disco ou fita) caber centrada em qualquer tela.
        camera.aspect = largura / altura;
        const tangente = Math.tan(camera.fov * Math.PI / 360);
        camera.position.z = Math.max(620 / 2 / tangente, 980 / 2 / (tangente * camera.aspect)) * 1.04;
        camera.updateProjectionMatrix();
    }
    resize();
    return {
        simples: false, resize,
        desenhar(disco, t, f) {
            lp.visible = disco; cassete.visible = !disco;
            if (disco) {
                lp.rotation.set(-.095, .10 + .15 * (1 - f), .014);
                rotor.position.x = -180 + 384 * f; brilho.position.x = rotor.position.x;
                rotor.rotation.z = -t * TAU / 2.65;
                brilho.rotation.z = .13 + .095 * Math.sin(t * 2.1);
            } else {
                cassete.rotation.set(-.105, .16 + (1 - f) * .39, .018);
                cassete.position.y = 10 * (1 - f);
                eixos[0].rotation.z = t * 1.6; eixos[1].rotation.z = t * 1.96;
                desenharJanela(ctxJanela, t); janela3.material.map.needsUpdate = true;
            }
            renderer.render(cena, camera);
        },
        destruir() { renderer.dispose(); renderer.domElement.remove(); }
    };
}

function palcoLeve(palco, artes) {
    const { frente, logo, carcaca, discos, vinil, reflexo, janela, ctxJanela, desenharJanela } = artes;
    const tela = pintura(960, 604, () => {}), c = tela.getContext('2d');
    tela.dataset.leve = 'true';
    palco.append(tela);
    c.scale(960 / 1108, 604 / 697); c.translate(554, 348);
    function roda(img, x, y, r, a) {
        c.save(); c.translate(x, y); c.rotate(a);
        c.beginPath(); c.arc(0, 0, r, 0, TAU); c.clip();
        c.drawImage(img, -r, -r, 2 * r, 2 * r); c.restore();
    }
    return {
        simples: true, resize() {},
        desenhar(disco, t, f) {
            c.clearRect(-555, -350, 1110, 700);
            if (disco) {
                const x = -180 + 384 * f, a = t * TAU / 2.65;
                roda(vinil, x, 0, 260, a); roda(logo, x, 0, 98, a); roda(reflexo, x, 0, 260, 0);
                c.drawImage(frente, -450, -265, 530, 530);
            } else {
                c.drawImage(carcaca, -432, -288);
                discos.forEach((img, i) => roda(img, i ? 180 : -180, -4, 50, -t * (i ? 1.96 : 1.6)));
                desenharJanela(ctxJanela, t); c.drawImage(janela, -93, -51, 186, 92);
            }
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
            if (!leve) {
                try { cena = await palco3D(palco, artes); }
                catch { palco.replaceChildren(); }
            }
            if (atual !== montando) { cena?.destruir(); cena = null; return; }
            cena ??= palcoLeve(palco, artes);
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
            if (dados.nome != null && nome !== dados.nome) { nome = dados.nome; t = 0; entrada = 0; }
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
