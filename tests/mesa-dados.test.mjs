import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../vendor/three.module.min.js';
import { montarDados3D, planejarFaceEmRepouso } from '../dados-3d.js';
import { jogarDadosNaMesa } from '../mesa-dados-3d.js';

function ambiente(t) {
    const quadros = new Set();
    const pontos = [];
    const gravar = (...v) => { assert.ok(v.every(Number.isFinite)); };
    const desenho = {
        save() {}, restore() {}, fill() {}, stroke() {}, beginPath() {}, closePath() {},
        fillRect: gravar, scale: gravar, translate: gravar, transform: gravar, setTransform: gravar,
        clearRect() { pontos.length = 0; },
        drawImage() {}, fillText() {}, lineTo(x, y) { pontos.push([x, y]); },
        createRadialGradient() { return { addColorStop() {} }; },
        measureText() {
            return { actualBoundingBoxLeft: 0, actualBoundingBoxRight: 55,
                actualBoundingBoxAscent: 75, actualBoundingBoxDescent: 0 };
        }
    };
    const globais = {
        document: { createElement: () => ({
            getContext: tipo => tipo === '2d' ? desenho : null,
            style: {}, remove() {}, setAttribute() {}, addEventListener() {}, removeEventListener() {}
        }) },
        window: { devicePixelRatio: 2, matchMedia: () => ({ matches: false }),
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
    return { pontos, quadros };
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

test('a projeção sem WebGL acompanha a mesa, sem recortar o salto nem repetir a jogada', t => {
    const { pontos, quadros } = ambiente(t);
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
            for (const fn of [...quadros]) {
                quadros.delete(fn);
                fn(inicio + 16 * f);
            }
            assert.ok(pontos.length >= 3);
            for (const [x, y] of pontos) {
                assert.ok(Math.abs(x) <= mesa.clientWidth / 2 && Math.abs(y) <= mesa.clientHeight / 2,
                    'vértice fora da mesa ' + [x, y]);
            }
        }
        assert.equal(quadros.size, 0);
        assert.ok(modelos.objetos.every(d => !d.resultado.visible));
        classes.delete('rolagem-aguardando-confirmacao');
        jogo.atualizar();
        assert.ok(modelos.objetos.every(d => d.resultado.visible));
        assert.equal(quadros.size, 0);
        jogo.liberar();
        modelos.liberar();
        classes.add('rolagem-aguardando-confirmacao');
    }
});
