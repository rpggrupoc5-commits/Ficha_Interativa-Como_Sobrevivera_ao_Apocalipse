import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const ler = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const campanha = ler('radio-campanha.css');
const desempenho = ler('desempenho.css');
const central = ler('central-mestre.css');
const walkie = ler('walkie.js');
const onda = ler('onda-portatil.js');
const index = ler('index.html');

test('onda Mensagens do rádio sempre ativa, sem trava em-tela/simples', () => {
  assert.match(campanha, /\.gm-radio-espera::before \{[^}]*animation:rc-escuta/);
  assert.doesNotMatch(campanha, /not\(\.em-tela\)[^{]*gm-radio-espera[^{]*\{[^}]*animation:none/);
  assert.doesNotMatch(campanha, /html\.simples[^{]*gm-radio-espera[^{]*\{[^}]*animation:none/);
  assert.match(campanha, /@keyframes rc-escuta \{[\s\S]*background-position:56px/);
});

test('reduzir movimento só desacelera a onda, nunca para', () => {
  assert.match(campanha, /prefers-reduced-motion:reduce\) \{\s*#gm-radio-mestre \.gm-radio-espera::before \{ animation-duration:4\.5s; \}/);
  assert.match(central, /\.gm-radio-traco \{ animation-duration: 6s; \}/);
});

test('LEVE mantém ondas ativas e calmas apesar do corte geral', () => {
  assert.match(desempenho, /data-desempenho="leve"\] \*[\s\S]*animation: none !important/);
  assert.match(desempenho, /leve"\] #gm-radio-mestre \.gm-radio-espera::before \{\s*animation: rc-escuta 3\.6s[^}]*!important/);
  assert.match(desempenho, /leve"\] \.gm-radio-traco \{\s*animation: gm-radio-traco 5\.5s[^}]*!important/);
});

test('walkie: onda nasce sem IntersectionObserver e vigia religa', () => {
  assert.match(walkie, /'IntersectionObserver' in window/);
  assert.match(walkie, /visivel = true; exibir\(\)/);
  assert.match(walkie, /setInterval\(\(\) => \{ if \(visivel && !document\.hidden\) onda\(true\); \}, 4000\)/);
  assert.match(onda, /if \(mostrar && visivel\) \{ clearTimeout\(timer\); desenhar\(\); return; \}/);
  // Silêncio: pulso calmo desenhado mesmo sem nível de som.
  assert.match(onda, /const pulso = \.5 \+ \.32 \* Math\.sin/);
});

test('versões novas para sair do cache', () => {
  for (const v of ['central-mestre.css?v=onda-sempre-1','radio-campanha.css?v=onda-sempre-1','desempenho.css?v=onda-sempre-1','script.js?v=onda-sempre-1'])
    assert.ok(index.includes(v), v);
});
