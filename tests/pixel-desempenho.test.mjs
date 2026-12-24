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

test('COMPLETO restaura animações Central/rádio, sem regra global que pare tudo', () => {
  assert.match(css, /background-attachment: scroll !important/);
  assert.doesNotMatch(css, /animation-duration: \.01ms/);
  assert.doesNotMatch(css, /--fundo-padrao: none/);
  assert.match(css, /gm-radio-traco 3\.3s linear infinite !important/);
  assert.match(css, /gm-radio-varredura 5s linear infinite !important/);
  assert.match(css, /animation-play-state: running !important/);
  assert.match(index, /desempenho\.css\?v=animacoes-restauradas-1/);
  assert.doesNotMatch(index, /titulo-painel[^<]*<i[^>]*><\/i> Walk Talk/);
});

test('LEVE sem textura granulada nem filtro', () => {
  assert.match(css, /html\[data-desempenho="leve"\] :is\(\.gm-dashboard-header/);
});

test('relógio redesenha a ~30fps sem layout/aria a cada frame', () => {
  assert.match(relogio, /agora\.getTime\(\) - ultimoDesenho >= 33/);
  assert.match(relogio, /canvas\._ladoCss/);
  assert.match(relogio, /caixa\._rotulo !== rotulo/);
  assert.match(index, /relogio-widget\.js\?v=relogio-widget-8/);
});
