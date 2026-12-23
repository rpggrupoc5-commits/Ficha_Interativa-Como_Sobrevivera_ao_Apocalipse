import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const widget = require('../relogio-widget.js');
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const fonte = readFileSync(new URL('../relogio-widget.js', import.meta.url), 'utf8');

test('ponteiros marcam a hora real local do aparelho', () => {
  const a = widget.angulosData(new Date(2026, 11, 23, 17, 51, 30, 0));
  assert.ok(Math.abs(a.segundo - 180) < 0.01);
  assert.ok(Math.abs(a.minuto - (51.5 * 6)) < 0.01);
  assert.ok(Math.abs(a.hora - ((5 + 51.5 / 60) * 30)) < 0.01);
  const meiaNoite = widget.angulosData(new Date(2026, 11, 23, 0, 0, 0, 0));
  assert.deepEqual(meiaNoite, { hora: 0, minuto: 0, segundo: 0 });
  const meioDia = widget.angulosData(new Date(2026, 11, 23, 12, 0, 0, 0));
  assert.equal(meioDia.hora, 0);
});

test('segundo anda suave e texto digital acompanha', () => {
  const a = widget.angulosData(new Date(2026, 11, 23, 9, 5, 10, 500));
  assert.ok(Math.abs(a.segundo - 63) < 0.01);
  assert.equal(widget.textoHora(new Date(2026, 11, 23, 9, 5, 7)), '09:05:07');
  assert.equal(widget.textoHora(new Date(2026, 11, 23, 23, 59, 59)), '23:59:59');
});

test('widget no topo da Central sem quebrar Alertar/Sair', () => {
  const cabecalho = index.slice(index.indexOf('gm-dashboard-header'), index.indexOf('gm-estacao'));
  assert.match(cabecalho, /id="relogio-widget"/);
  assert.ok(cabecalho.indexOf('relogio-widget') < cabecalho.indexOf('alertar-jogadores'));
  assert.match(cabecalho, /id="btn-sair-mestre"/);
  assert.match(index, /relogio-widget\.js\?v=relogio-widget-1/);
  assert.match(index, /#relogio-widget canvas \{ width: 92px/);
  assert.match(index, /@media \(max-width: 767px\)[\s\S]*#relogio-widget canvas \{ width: 74px/);
});

test('leve em aparelho fraco e arte sem nome embutida', () => {
  assert.match(fonte, /classList\.contains\('simples'\)/);
  assert.match(fonte, /setTimeout\(quadro, 250\)/);
  assert.match(fonte, /data:image\/webp;base64,/);
  assert.match(fonte, /new Date\(\)/);
});
