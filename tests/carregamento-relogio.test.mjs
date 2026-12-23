import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const relogio = require('../carregamento-relogio.js');
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const script = readFileSync(new URL('../script.js', import.meta.url), 'utf8');
const fonte = readFileSync(new URL('../carregamento-relogio.js', import.meta.url), 'utf8');

test('mínimo de 3 segundos mesmo se carregar antes', () => {
  assert.equal(relogio.MINIMO_MS, 3000);
  assert.equal(relogio.podeFechar(1000, 3999, true), false);
  assert.equal(relogio.podeFechar(1000, 4000, true), true);
  assert.equal(relogio.tempoRestante(1000, 2500), 1500);
});
test('não fecha enquanto Painel/ficha não carrega (loop até carregar)', () => {
  assert.equal(relogio.podeFechar(0, 60000, false), false);
  assert.equal(relogio.CICLO_MS, 5000);
  assert.match(fonte, /requestAnimationFrame\(quadro\)/);
});
test('sem opção de pular', () => {
  assert.doesNotMatch(index, /Toque para pular|TOQUE PARA PULAR/);
  assert.doesNotMatch(fonte, /pointerdown|keydown/);
});
test('ponteiros reais contam o tempo a partir de 11:57:57', () => {
  const a0 = relogio.angulos(0);
  assert.ok(Math.abs(a0.segundo - 342) < 0.01);
  const a1 = relogio.angulos(1); // 3s de relógio: segundo chega à meia-noite
  assert.ok(Math.abs(a1.segundo - 0) < 0.01);
  assert.ok(relogio.angulos(2).minuto > a0.minuto);
});
test('som de carregamento existente acompanha a tela', () => {
  assert.match(script, /carregamentoRelogio\?\.mostrar\(texto\)/);
  assert.match(script, /carregamentoRelogio\.encerrar\(fechar\)/);
  assert.match(index, /verificacao_de_acesso\.mp3/);
});
test('versão nova e arte sem branco embutida', () => {
  assert.match(index, /carregamento-relogio\.js\?v=carregamento-relogio-1/);
  assert.match(index, /script\.js\?v=carregamento-relogio-1/);
  assert.match(fonte, /data:image\/webp;base64,/);
});
