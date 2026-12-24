import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const ler = c => readFileSync(new URL('../'+c, import.meta.url),'utf8');
test('ajuda da munição fica em linha própria, fora do rótulo', () => {
  const html = ler('index.html');
  assert.match(html,/class="municao-gerar-ajuda">\s*<small id="loot-municao-info"/);
  assert.match(html,/id="loot-peso-total-municao"/);
  assert.match(ler('painel-municoes.js'),/let info = campo\(seletor\.id \+ '-info'\)/);
});
test('grade alinha rótulos, campos e botão gerar', () => {
  const css = ler('municoes.css');
  assert.match(css,/\.municao-oficina form \{align-items:start\}/);
  assert.match(css,/label \{grid-template-rows:minmax\(1\.35em,auto\) 44px/);
  assert.match(css,/form > button \{align-self:start;margin-top:calc\(1\.35em \+ 5px\);height:44px/);
  assert.match(css,/#armadura-gerar \{grid-template-columns:minmax\(0,1fr\) auto\}/);
});
test('versão nova para sair do cache', () => {
  assert.match(ler('index.html'),/municoes\.css\?v=botao-armadura-verde-1/);
});
