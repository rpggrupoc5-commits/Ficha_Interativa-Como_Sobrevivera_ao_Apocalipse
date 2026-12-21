import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../vendor/three.module.min.js';
import { dadoEmRepouso, montarDados3D, planejarFaceEmRepouso } from '../dados-3d.js';
import { jogarDadosNaMesa } from '../mesa-dados-3d.js';

function ambiente(t, reduzirMovimento = false) {
    const quadros = new Set();
    const pontos = [];
    const numeros = [];
    const gravar = (...v) => { assert.ok(v.every(Number.isFinite)); };
    const desenho = {
        save() {}, restore() {}, fill() {}, stroke() {}, beginPath() {}, closePath() {},
        fillRect: gravar, scale: gravar, translate: gravar, transform: gravar, setTransform: gravar,
        clearRect() { pontos.length = numeros.length = 0; },
        drawImage(imagem) { if (imagem.rotulo) numeros.push(imagem.rotulo); },
        fillText(texto) { this.canvas.rotulo = texto; }, lineTo(x, y) { pontos.push([x, y]); },
        createRadialGradient() { return { addColorStop() {} }; },
        measureText() {
            return { actualBoundingBoxLeft: 0, actualBoundingBoxRight: 55,
                actualBoundingBoxAscent: 75, actualBoundingBoxDescent: 0 };
        }
    };
    const globais = {
        document: { createElement: () => ({
            getContext(tipo) { return tipo === '2d' ? (this.ctx ??= { ...desenho, canvas: this }) : null; },
            style: {}, remove() {}, setAttribute() {}, addEventListener() {}, removeEventListener() {}
        }) },
        window: { devicePixelRatio: 2, matchMedia: consulta => ({ matches: reduzirMovimento && consulta.includes('reduced-motion') }),
            addEventListener() {}, removeEventListener() {} },
        ResizeObserver: class { observe() {} disconnect() {} },
        requestAnimationFrame(fn) { quadros.add(fn); return fn; },
        cancelAnimationFrame(fn) { quadros.delete(fn); }
    };
    for (const [nome, valor] of Object.entries(globais)) {
        const anterior = Object.getOwnPropertyDescriptor(globalThis, nome);
        globalThis[nome] = valor;
        t.after(() => anterior ? Object.defineProperty(globalThis, nome, anterior) : delete globalThis[nome]);
    }
    const avancarQuadro = agora => {
        for (const fn of [...quadros]) {
            quadros.delete(fn);
            fn(agora);
        }
    };
    return { pontos, numeros, quadros, avancarQuadro };
}

const elemento = (lados, valor) => ({
    dataset: { lados, valor, temaDados: 'vermelho' },
    getBoundingClientRect: () => ({ left: 40, top: 15, width: 120, height: 120 })
});

test('todas as faces pousam com o valor sorteado, incluindo 00 e 0 do D100', t => {
    ambiente(t);
    const elementos = [4, 6, 8, 10, 12, 20, 100].flatMap(lados =>
        Array.from({ length: lados === 100 ? 10 : lados }, (_, i) => elemento(lados, lados === 100 ? i * 10 : i + 1)));
    elementos.push(elemento(10, 0));
    const modelos = montarDados3D(THREE, elementos);
    t.after(() => modelos.liberar());
    assert.equal(modelos.objetos.length, elementos.length);
    for (const dado of modelos.objetos) {
        const marca = dado.marcasEmRepouso.find(m => m.destaque);
        const numero = dado.elemento.dataset.valor;
        const leve = dadoEmRepouso(THREE, dado.elemento);
        assert.deepEqual(leve.marcasEmRepouso, dado.marcasEmRepouso);
        assert.deepEqual(leve.faces, dado.faces);
        assert.equal(leve.tema, dado.tema);
        assert.deepEqual(leve.grupo.quaternion.toArray(), dado.fim.toArray());
        assert.equal(marca.rotulo, String(numero).padStart(dado.lados === 100 ? 2 : 1, '0'));
        for (let i = 0; i < 12; i++) {
            const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(i * 0.9, -i * 0.42, i * 0.55));
            const { ajuste, simetria } = planejarFaceEmRepouso(THREE, dado, q);
            const final = ajuste.multiply(q).multiply(simetria);
            assert.ok(Math.abs(final.length() - 1) < 1e-6);
            const normal = dado.faceDoResultado.normal.clone().applyQuaternion(final);
            assert.ok(Math.abs(normal.y - (dado.lados === 4 ? -1 : 1)) < 1e-6);
            const leitura = (dado.lados === 4 ? marca.normal : marca.cima).clone().applyQuaternion(final);
            assert.ok(dado.lados === 4 ? leitura.z > 0.9 : leitura.z < -0.96);
        }
    }
});

function criarMesa() {
    const classes = new Set(['rolagem-aguardando-confirmacao']);
    const mesa = {
        clientWidth: 1058, clientHeight: 308, scrollTop: 0, clientLeft: 1, clientTop: 1,
        get scrollHeight() { return this.clientHeight; },
        classList: { contains: k => classes.has(k), add: k => classes.add(k),
            toggle: (k, v) => v ? classes.add(k) : classes.delete(k) },
        getBoundingClientRect: () => ({ left: 0, top: 0 }),
        prepend(canvas) { this.canvas = canvas; },
        addEventListener() {}, removeEventListener() {}
    };
    return { mesa, classes };
}

test('a projeção sem WebGL acompanha a mesa, sem recortar o salto nem repetir a jogada', t => {
    const { pontos, quadros, avancarQuadro } = ambiente(t);
    const { mesa, classes } = criarMesa();
    let semente = 71;
    t.mock.method(Math, 'random', () => (semente = semente * 16807 % 2147483647) / 2147483647);
    for (const grupo of [[elemento(100, 50), elemento(10, 2)], [elemento(6, 1)], [elemento(4, 2)]]) {
        mesa.clientWidth = 1058;
        mesa.clientHeight = 308;
        const modelos = montarDados3D(THREE, grupo);
        const jogo = jogarDadosNaMesa(THREE, mesa, modelos.objetos);
        const canvas = mesa.canvas;
        const inicio = performance.now();
        for (let f = 1; f <= 250 && quadros.size; f++) {
            if (f === 10) {
                mesa.clientWidth = 316;
                mesa.clientHeight = 138;
                jogo.atualizar();
                assert.equal(mesa.canvas, canvas);
                assert.equal(canvas.width, 632);
                assert.equal(canvas.height, 276);
            }
            avancarQuadro(inicio + 16 * f);
            assert.ok(pontos.length >= 3);
            for (const [x, y] of pontos) {
                assert.ok(Math.abs(x) <= mesa.clientWidth / 2 && Math.abs(y) <= mesa.clientHeight / 2,
                    'vértice fora da mesa ' + [x, y]);
            }
        }
        assert.ok(modelos.objetos.every(d => d.numeros.visible && !d.resultado.visible));
        classes.delete('rolagem-aguardando-confirmacao');
        jogo.atualizar();
        for (let f = 251; f <= 270 && quadros.size; f++) {
            avancarQuadro(inicio + 16 * f);
        }
        assert.ok(modelos.objetos.every(d => d.resultado.visible));
        assert.equal(quadros.size, 0);
        jogo.liberar();
        modelos.liberar();
        classes.add('rolagem-aguardando-confirmacao');
    }
});

for (const reduzir of [false, true]) {
    test('Força D20 branco conserva números durante confirmação lenta' + (reduzir ? ' com movimento reduzido' : ''), t => {
        const { numeros, quadros, avancarQuadro } = ambiente(t, reduzir);
        const { mesa, classes } = criarMesa();
        mesa.clientWidth = 324;
        mesa.clientHeight = 160;
        const dado = elemento(20, 17);
        dado.dataset.temaDados = 'branco';
        const modelos = montarDados3D(THREE, [dado]);
        const [d20] = modelos.objetos;
        const jogo = jogarDadosNaMesa(THREE, mesa, modelos.objetos);
        const inicio = performance.now();
        function avancar(f) {
            avancarQuadro(inicio + f * 16);
            assert.ok(numeros.length > 0, 'D20 liso no quadro ' + f);
            assert.notEqual(d20.numeros.visible, d20.resultado.visible, 'quadro sem numeração ou com números duplicados');
        }
        for (let f = 1; f <= 300; f++) {
            avancar(f);
            assert.equal(d20.resultado.visible, false);
        }
        assert.equal(quadros.size, reduzir ? 0 : 1);
        classes.delete('rolagem-aguardando-confirmacao');
        jogo.atualizar();
        for (let f = 301; f <= 320; f++) avancar(f);
        assert.equal(quadros.size, 0);
        assert.equal(d20.resultado.visible, true);
        assert.ok(numeros.includes('17'));
        assert.equal(d20.marcasEmRepouso.find(m => m.destaque).rotulo, '17');
        assert.ok(d20.faceDoResultado.normal.clone().applyQuaternion(d20.grupo.quaternion).y > 0.9999);
        jogo.liberar();
        modelos.liberar();
    });
}

test('fechar a mesa enquanto aguarda interrompe o giro sem revelar o resultado', t => {
    const { quadros, avancarQuadro } = ambiente(t);
    const { mesa } = criarMesa();
    const modelos = montarDados3D(THREE, [elemento(20, 11)]);
    const jogo = jogarDadosNaMesa(THREE, mesa, modelos.objetos);
    const inicio = performance.now();
    for (let f = 1; f <= 75; f++) avancarQuadro(inicio + 50 * f);
    assert.equal(quadros.size, 1);
    jogo.liberar();
    assert.equal(quadros.size, 0);
    assert.equal(modelos.objetos[0].resultado.visible, false);
    modelos.liberar();
});

test('grupo misto permanece na mesa, sem interpenetração e com um único som de impacto', t => {
    const { quadros, avancarQuadro, pontos } = ambiente(t);
    let semente = 218;
    t.mock.method(Math, 'random', () => (semente = semente * 16807 % 2147483647) / 2147483647);
    for (const [w, h] of [[280, 163], [360, 260], [984, 278]]) {
        const { mesa, classes } = criarMesa();
        classes.delete('rolagem-aguardando-confirmacao');
        mesa.clientWidth = w;
        mesa.clientHeight = h;
        const modelos = montarDados3D(THREE, [4, 6, 8, 10, 12, 20, 100, 10].map(n => elemento(n, n === 100 ? 80 : n-1)));
        let impactos = 0;
        const jogo = jogarDadosNaMesa(THREE, mesa, modelos.objetos, () => impactos++);
        const inicio = performance.now();
        for (let f = 1; f <= 250 && quadros.size; f++) {
            avancarQuadro(inicio + f * 16);
            for (const [x,y] of pontos) assert.ok(Math.abs(x) <= w/2 && Math.abs(y) <= h/2, 'fora da mesa');
            const ativos = modelos.objetos.filter(d => d.grupo.visible);
            for (const [i,a] of ativos.entries()) for (const b of ativos.slice(i+1)) {
                const dist = a.grupo.position.distanceTo(b.grupo.position);
                const min = a.raioExterno * a.grupo.scale.x + b.raioExterno * b.grupo.scale.x;
                assert.ok(dist >= min - 0.05, 'colisão ' + [f,dist,min]);
            }
        }
        assert.equal(impactos, 1);
        assert.equal(quadros.size, 0);
        for (const d of modelos.objetos) {
            assert.ok(d.resultado.visible);
            const y = d.faceDoResultado.normal.clone().applyQuaternion(d.grupo.quaternion).y;
            assert.ok((d.lados === 4 ? -y : y) > 0.9999);
        }
        jogo.liberar();
        modelos.liberar();
    }
});

test('pausa fora da tela e retoma sem avançar o tempo oculto', t => {
    const { quadros, avancarQuadro } = ambiente(t);
    const { mesa, classes } = criarMesa();
    classes.delete('rolagem-aguardando-confirmacao');
    let visibilidade;
    document.addEventListener = (tipo, fn) => { if (tipo === 'visibilitychange') visibilidade = fn; };
    const modelos = montarDados3D(THREE, [elemento(20, 13)]);
    const jogo = jogarDadosNaMesa(THREE, mesa, modelos.objetos);
    const inicio = performance.now();
    avancarQuadro(inicio + 30);
    const q = modelos.objetos[0].grupo.quaternion.clone();
    document.hidden = true;
    visibilidade();
    assert.equal(quadros.size, 0);
    document.hidden = false;
    visibilidade();
    avancarQuadro(inicio + 30000);
    assert.ok(q.angleTo(modelos.objetos[0].grupo.quaternion) < 0.001);
    assert.equal(quadros.size, 1);
    jogo.liberar();
    modelos.liberar();
});

test('celular conserva a escala leve no giro e recupera a resolução de leitura ao parar', t => {
    const { quadros, avancarQuadro } = ambiente(t);
    window.devicePixelRatio = 3;
    window.matchMedia = consulta => ({ matches: consulta.includes('pointer: coarse') });
    const { mesa, classes } = criarMesa();
    mesa.clientWidth = 350;
    mesa.clientHeight = 275;
    const modelos = montarDados3D(THREE, [elemento(20, 17)]);
    const jogo = jogarDadosNaMesa(THREE, mesa, modelos.objetos);
    const inicio = performance.now();
    assert.equal(mesa.canvas.width, 525);
    for (let i = 1; i <= 60; i++) avancarQuadro(inicio + 45 * i);
    assert.ok(mesa.canvas.width < 525, 'reduz a carga quando há quadros lentos');
    classes.delete('rolagem-aguardando-confirmacao');
    jogo.atualizar();
    for (let i = 1; i <= 20; i++) avancarQuadro(inicio + 2700 + 16 * i);
    assert.equal(quadros.size, 0);
    assert.equal(mesa.canvas.width, 1050);
    assert.equal(mesa.canvas.height, 825);
    assert.equal(mesa.canvas.ctx.imageSmoothingEnabled, true);
    assert.equal(mesa.canvas.ctx.imageSmoothingQuality, 'high');
    assert.equal(modelos.objetos[0].marcasEmRepouso.find(m => m.destaque).rotulo, '17');
    jogo.liberar();
    modelos.liberar();
});

test('computador mantém o giro enquadrado e redesenha os números ao pousar', t => {
    const { pontos, numeros, quadros, avancarQuadro } = ambiente(t);
    window.matchMedia = consulta => ({ matches: consulta.includes('pointer: fine') });
    let semente = 181;
    t.mock.method(Math, 'random', () => (semente = semente * 16807 % 2147483647) / 2147483647);
    for (const [w, h] of [[1077, 283], [1070, 277], [438, 275]]) {
        for (const grupo of [[elemento(20, 17)], [6, 3, 2, 5, 1, 4].map(n => elemento(6, n))]) {
            const { mesa, classes } = criarMesa();
            classes.delete('rolagem-aguardando-confirmacao');
            mesa.clientWidth = w;
            mesa.clientHeight = h;
            const modelos = montarDados3D(THREE, grupo);
            const jogo = jogarDadosNaMesa(THREE, mesa, modelos.objetos);
            assert.equal(mesa.canvas.width, Math.round(w * 1.5));
            assert.equal(mesa.canvas.ctx.imageSmoothingQuality, 'low');
            const inicio = performance.now();
            for (let f = 1; f <= 250 && quadros.size; f++) {
                avancarQuadro(inicio + f * 16);
                assert.ok(numeros.length);
                for (const [x, y] of pontos) assert.ok(Math.abs(x) <= w / 2 && Math.abs(y) <= h / 2);
            }
            assert.equal(quadros.size, 0);
            assert.equal(mesa.canvas.width, w * 2);
            assert.equal(mesa.canvas.height, h * 2);
            assert.equal(mesa.canvas.ctx.imageSmoothingQuality, 'high');
            assert.ok(modelos.objetos.every(d => d.resultado.visible));
            jogo.liberar();
            modelos.liberar();
        }
    }
});

test('computador mede o tempo visível e o tamanho do Canvas em quadros lentos', t => {
    const { quadros, avancarQuadro } = ambiente(t);
    window.matchMedia = consulta => ({ matches: consulta.includes('pointer: fine') });
    window.devicePixelRatio = 1;
    let agora, semente;
    t.mock.method(performance, 'now', () => agora);
    t.mock.method(Math, 'random', () => (semente = semente * 16807 % 2147483647) / 2147483647);
    for (const grupo of [[elemento(20, 17)], [6, 3, 2, 5, 1, 4].map(n => elemento(6, n))]) {
        let referencia;
        for (const intervalo of [16, 50, 100]) {
            agora = 0;
            semente = 181;
            const { mesa, classes } = criarMesa();
            classes.delete('rolagem-aguardando-confirmacao');
            mesa.clientWidth = 1070;
            mesa.clientHeight = 277;
            const modelos = montarDados3D(THREE, grupo);
            let impactos = 0;
            const jogo = jogarDadosNaMesa(THREE, mesa, modelos.objetos, () => impactos++);
            const tamanho = () => [mesa.canvas.width, mesa.canvas.height];
            const giro = [tamanho()];
            assert.equal(mesa.canvas.ctx.imageSmoothingQuality, 'low');
            while (quadros.size && agora < 6000) {
                agora += intervalo;
                avancarQuadro(agora);
                if (quadros.size) {
                    assert.equal(mesa.canvas.ctx.imageSmoothingQuality, 'low');
                    if (mesa.canvas.width !== giro.at(-1)[0]) giro.push(tamanho());
                }
            }
            referencia ??= agora;
            t.diagnostic(JSON.stringify({ dados: grupo.length, intervalo, duracao: agora,
                reducoes: giro.length - 1, giro, repouso: tamanho(), impactos }));
            // O pouso só pode ser exibido no próximo quadro do navegador.
            assert.equal(quadros.size, 0);
            assert.ok(Math.abs(agora - referencia) < intervalo, 'duração fora de um quadro');
            assert.deepEqual(giro, intervalo === 16 ? [[1338, 346]]
                : [[1338, 346], [1070, 277], [856, 222], [736, 190]]);
            assert.deepEqual(tamanho(), [2140, 554]);
            assert.equal(mesa.canvas.ctx.imageSmoothingQuality, 'high');
            assert.ok(modelos.objetos.every(dado => dado.resultado.visible));
            assert.equal(impactos, 1);
            jogo.liberar();
            modelos.liberar();
        }
    }
});
