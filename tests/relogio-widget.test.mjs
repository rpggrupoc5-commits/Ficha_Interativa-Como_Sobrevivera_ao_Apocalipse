import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const widget = require('../relogio-widget.js');
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const fonte = readFileSync(new URL('../relogio-widget.js', import.meta.url), 'utf8');

test('ponteiros analógicos marcam a hora real local do aparelho', () => {
  const a = widget.angulosData(new Date(2026, 11, 23, 17, 51, 30, 0));
  assert.ok(Math.abs(a.segundo - 180) < 0.01);
  assert.ok(Math.abs(a.minuto - (51.5 * 6)) < 0.01);
  assert.ok(Math.abs(a.hora - ((5 + 51.5 / 60) * 30)) < 0.01);
  assert.deepEqual(widget.angulosData(new Date(2026, 11, 23, 0, 0, 0, 0)), { hora: 0, minuto: 0, segundo: 0 });
});

test('digital mostra HH:MM e :SSs da hora real', () => {
  assert.deepEqual(widget.textoDigital(new Date(2026, 11, 23, 17, 55, 9)), { hm: '17:55', seg: ':09s' });
  assert.deepEqual(widget.textoDigital(new Date(2026, 11, 23, 0, 0, 0)), { hm: '00:00', seg: ':00s' });
  assert.equal(widget.textoHora(new Date(2026, 11, 23, 23, 59, 59)), '23:59:59');
});

test('escolha analógico/digital salva no aparelho', () => {
  const memoria = new Map();
  globalThis.localStorage = {
    getItem: (k) => memoria.get(k) ?? null,
    setItem: (k, v) => memoria.set(k, v),
  };
  assert.equal(widget.modoSalvo(), 'analogico');
  widget.salvarModo('digital');
  assert.equal(widget.modoSalvo(), 'digital');
  widget.salvarModo('analogico');
  assert.equal(widget.modoSalvo(), 'analogico');
  delete globalThis.localStorage;
  assert.match(fonte, /addEventListener\('click'/);
  assert.match(fonte, /relogio-widget-modo/);
});

test('widget no topo da Central sem quebrar Alertar/Sair', () => {
  const cabecalho = index.slice(index.indexOf('gm-dashboard-header'), index.indexOf('gm-estacao'));
  assert.match(cabecalho, /<button id="relogio-widget"/);
  assert.ok(cabecalho.indexOf('relogio-widget') < cabecalho.indexOf('alertar-jogadores'));
  assert.match(cabecalho, /id="btn-sair-mestre"/);
  assert.match(cabecalho, /relogio-widget-dica/);
  assert.match(index, /relogio-widget\.js\?v=relogio-widget-1/);
  assert.match(index, /#relogio-widget canvas \{ width: 104px/);
  assert.match(index, /@media \(max-width: 767px\)[\s\S]*#relogio-widget canvas \{ width: 86px/);
});

test('leve em aparelho fraco e artes embutidas sem branco', () => {
  assert.match(fonte, /classList\.contains\('simples'\)/);
  assert.match(fonte, /setTimeout\(quadro, 200\)/);
  assert.equal((fonte.match(/data:image\/webp;base64,/g) || []).length, 2);
  assert.match(fonte, /new Date\(\)/);
});
