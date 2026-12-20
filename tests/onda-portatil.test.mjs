import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarOnda, observarSaida, observarRadio } from '../onda-portatil.js';

test('onda do portátil se move sem áudio, responde ao nível e pausa fora da tela', t => {
    let quadro, intervalo, amostra = 0, barras = [];
    t.mock.method(globalThis, 'setTimeout', (fn, ms) => {
        quadro = fn;
        intervalo = ms;
        return 1;
    });
    t.mock.method(globalThis, 'clearTimeout', () => { quadro = null; });
    let tempo = 0;
    t.mock.method(performance, 'now', () => tempo);
    const tinta = { clearRect() { barras = []; }, fillRect(x, y, w, h) { barras.push(h); } };
    let leve = false;
    const exibir = instalarOnda({ width: 360, height: 56, getContext: () => tinta }, () => leve);
    observarSaida({
        context: { state: 'running', createAnalyser: () => ({ getFloatTimeDomainData: dados => dados.fill(amostra) }) },
        connect() {}
    });
    const altura = () => barras.reduce((a, b) => a + b, 0) / barras.length;
    exibir(true);
    const inicio = barras;
    tempo = 700;
    quadro();
    assert.notDeepEqual(barras, inicio);
    const repouso = altura(), normal = intervalo;
    amostra = .12;
    quadro();
    assert.ok(altura() > repouso);
    amostra = 0;
    leve = true;
    for (let i = 0; i < 20; i++) quadro();
    assert.ok(intervalo > normal && barras.length < inicio.length);
    const calma = altura();
    observarRadio(true, { volume: 1 });
    quadro();
    assert.ok(altura() > calma);
    observarRadio(false);
    exibir(false);
    assert.equal(quadro, null);
    exibir(true);
    assert.ok(quadro);
    exibir(false);
});
