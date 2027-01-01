import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const resumo = readFileSync(new URL('../resumo-regras.css', import.meta.url), 'utf8');
const ficha = readFileSync(new URL('../ficha-abrigo.css', import.meta.url), 'utf8');
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const versao = JSON.parse(readFileSync(new URL('../versao.json', import.meta.url), 'utf8'));

for (const seletor of ['.rr-item', '.rr-cabeca', '.rr-nome', '.rr-corpo', '.rr-onde']) {
  const regra = resumo.split('\n').find((linha) => linha.includes(seletor) && linha.includes('{'));
  assert.ok(regra, `regra ${seletor} existe`);
  assert.match(regra + resumo.slice(resumo.indexOf(regra), resumo.indexOf(regra) + 260), /color: #000/);
  assert.match(resumo.slice(resumo.indexOf(regra), resumo.indexOf(regra) + 300), /text-shadow: none/);
}
assert.doesNotMatch(resumo, /#2a1c0e|#4a301b/);
assert.match(ficha, /#area-ficha \.linha-esquiva \.rolagem-atributo-trigger \{ color: #e8c97a; \}/);
assert.match(ficha, /button\[data-defesa-testar\] \{ color: #e8c97a; \}/);
assert.match(ficha, /button\[data-defesa-testar\], button\[data-ataque-rolar\][\s\S]{0,260}color: #000;[\s\S]{0,120}text-shadow: none;/);
assert.doesNotMatch(ficha, /#2a1708/);
assert.equal(versao.versao, '2027.01.01-radio-volume-vidro-1');
assert.match(index, /apocalipse-versao" content="2027\.01\.01-radio-volume-vidro-1"/);
assert.match(index, /resumo-regras\.css\?v=texto-preto-1/);
assert.match(index, /ficha-abrigo\.css\?v=vidro-personagens-1/);
assert.match(sw, /VERSAO = '2027\.01\.01-radio-volume-vidro-1'/);
assert.match(sw, /resumo-regras\.css\?v=texto-preto-1/);
console.log('texto-preto-d100: ok');
