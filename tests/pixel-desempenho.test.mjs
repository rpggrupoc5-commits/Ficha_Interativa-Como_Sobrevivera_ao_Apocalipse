import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const css = readFileSync(new URL('../desempenho.css', import.meta.url), 'utf8');
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const relogio = readFileSync(new URL('../relogio-widget.js', import.meta.url), 'utf8');

test('campos opacos e lisos, sem textura/pontos atravessando', () => {
  assert.match(css, /select, textarea, input:not/);
  assert.match(css, /background-image: none !important/);
  assert.match(css, /\.municao-oficina :is\(input, select\)/);
  assert.match(css, /color-scheme: dark/);
});

test('scanlines e grade de pontos suavizadas, blur de fundo removido', () => {
  assert.match(css, /\.radio-apocalipse::after[^{]*\{ content: none !important; \}/);
  assert.match(css, /0 0 \/ 6px 6px !important/);
  assert.match(css, /backdrop-filter: none !important/);
  assert.doesNotMatch(css, /repeating-linear-gradient/);
});

test('fundo animado pesado só COMPLETO em tela larga com mouse', () => {
  assert.match(css, /background-attachment: scroll !important/);
  assert.match(css, /@media \(max-width: 1023px\), \(pointer: coarse\)/);
  assert.match(css, /--fundo-padrao: none/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(index, /desempenho\.css\?v=pixel-desempenho-1/);
});

test('LEVE sem textura granulada nem filtro, animação escondida pausada', () => {
  assert.match(css, /html\[data-desempenho="leve"\] :is\(\.gm-dashboard-header/);
  assert.match(css, /\.hidden \*, \[hidden\] \* \{ animation-play-state: paused !important; \}/);
});

test('relógio redesenha a ~30fps sem layout/aria a cada frame', () => {
  assert.match(relogio, /agora\.getTime\(\) - ultimoDesenho >= 33/);
  assert.match(relogio, /canvas\._ladoCss/);
  assert.match(relogio, /caixa\._rotulo !== rotulo/);
  assert.match(index, /relogio-widget\.js\?v=relogio-widget-7/);
});
