import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const css = readFileSync(new URL('../banner-metal.css', import.meta.url), 'utf8');
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('banner aço polido 3D nítido só nos títulos grandes do topo', () => {
  assert.match(index, /family=Anton&family=Oswald/);
  assert.match(index, /banner-metal\.css\?v=painel-personagens-1/);
  assert.match(index, /<h1 class="fonte-titulo titulo-banner-metal titulo-fonte-colorida text-4xl md:text-5xl">CENTRAL DO MESTRE<\/h1>/);
  assert.match(index, /<p class="subtitulo-banner-metal titulo-fonte-colorida">Como Sobreviver ao Apocalipse<\/p>/);
  assert.match(index, /titulo-painel-personagens[^>]*>PAINEL DE PERSONAGENS/);
  assert.match(css, /font-family: 'Anton'/);
  assert.match(css, /background-clip: text/);
  assert.match(css, /#ffffff 0%/);
  assert.match(css, /#7d8b96 52%/);
  assert.match(css, /drop-shadow\(0 2px 0 #12181d\)/);
  assert.doesNotMatch(css, /radial-gradient/);
  assert.doesNotMatch(css, /drop-shadow\([^)]*[1-9]px rgba/);
});

test('nenhum botão recebe a fonte do banner', () => {
  assert.doesNotMatch(index, /<button[^>]*titulo-banner-metal/);
  assert.doesNotMatch(index, /<button[^>]*subtitulo-banner-metal/);
  assert.doesNotMatch(css, /button/);
  // botões do topo seguem na fonte limpa atual
  assert.match(index, /id="alertar-jogadores"[^>]*class="fonte-titulo"/);
  assert.match(index, /id="btn-sair-mestre" class="fonte-titulo/);
});

test('relógio maior/nítido e animações preservados', () => {
  assert.match(index, /relogio-widget\.js\?v=alarme-maximo-1/);
  assert.match(index, /desempenho\.css\?v=animacoes-restauradas-1/);
  assert.match(index, /walk-talk-radio\.css\?v=radio-topo-1/);
  assert.match(index, /marca\/cabecalho-panoramico\.jpg/);
});
