import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const ajuda=fs.readFileSync(new URL('../ajuda-interface.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../municoes.css',import.meta.url),'utf8');
test('triângulo Item maior com regra do livro',()=>{
 assert.match(html,/armadura-maior-linha.*data-ajuda-regra="itemMaior"/s);
 assert.match(ajuda,/itemMaior: \['Item maior'/);
 assert.match(ajuda,/custo 2\) remove 1 ponto de cada penalidade/);
 assert.match(ajuda,/item maior adicional/);
 assert.match(css,/\.ajuda-regra::before/);
 assert.match(html,/municoes\.css\?v=botao-armadura-verde-1/);
});
