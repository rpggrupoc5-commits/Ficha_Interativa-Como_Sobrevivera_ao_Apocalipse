import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const ler=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const index=ler('index.html'), script=ler('script.js'), sw=ler('sw.js');
const versao=JSON.parse(ler('versao.json'));
test('faixa de munição grande, negrito e contraste no cartão do Arsenal',()=>{
  assert.match(index,/\.arsenal-subpanel \.arma-ficha-municao \{[^}]*color:#ffe9b8;[^}]*font-size:1\.45rem;[^}]*font-weight:700;/);
  assert.ok(index.includes('.municao-info[data-reserva-arma]')); assert.ok(index.includes('font-size:1.28rem')); assert.ok(index.includes('color:#ffd98a'));
  assert.match(index,/@media\(max-width:640px\)\{ \.arsenal-subpanel \.arma-ficha-municao\{font-size:1\.32rem;/);
});
test('arma branca ganha faixa de dano equivalente',()=>{
  assert.match(script,/arma-ficha-dano-destaque/);
  assert.match(script,/'DANO: ' \+ \(danoDaArma\(arma\) \|\| 'a definir'\)/);
  assert.match(index,/\.arsenal-subpanel \.arma-ficha-dano-destaque \{[^}]*font-size:1\.45rem;/);
});
test('versão automática sincronizada',()=>{
  assert.equal(versao.versao,'2027.01.01-radio-volume-vidro-1');
  assert.ok(index.includes('name="apocalipse-versao" content="2027.01.01-radio-volume-vidro-1"'));
  assert.ok(sw.includes("var VERSAO = '2027.01.01-radio-volume-vidro-1'"));
});
