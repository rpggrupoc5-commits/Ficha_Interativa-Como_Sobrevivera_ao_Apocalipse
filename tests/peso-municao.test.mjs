import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { oficiais, pesoTotalMunicao, formatarPesoKg } from '../municoes.js';
const ler = c => readFileSync(new URL('../'+c, import.meta.url),'utf8');
test('18 oficiais têm peso unitário realista', () => {
  assert.equal(oficiais.length,18);
  assert.ok(oficiais.every(m=>Number.isFinite(m.peso)&&m.peso>0));
  assert.equal(oficiais.find(m=>m.nome==='.22 LR').peso,0.0034);
  assert.equal(oficiais.find(m=>m.nome==='9 mm').peso,0.0122);
  assert.equal(oficiais.find(m=>m.nome==='.357 Magnum').peso,0.0157);
  assert.equal(oficiais.find(m=>m.nome==='7,62×39 mm').peso,0.0163);
  assert.equal(oficiais.find(m=>m.nome==='.308 Winchester').peso,0.0235);
  assert.equal(oficiais.find(m=>m.nome==='Calibre 12').peso,0.045);
  assert.equal(oficiais.find(m=>m.nome==='.50 BMG').peso,0.1142);
});
test('peso total calcula pela quantidade', () => {
  assert.equal(pesoTotalMunicao(0.0034,30),0.102);
  assert.equal(pesoTotalMunicao(0.045,10),0.45);
  assert.match(formatarPesoKg(0.102),/0,102 kg/);
});
test('gerador preenche peso, mostra total e personalizada tem peso no cadastro', () => {
  const html=ler('index.html'), painel=ler('painel-municoes.js');
  assert.match(html,/id="loot-peso-total-municao"/);
  assert.match(html,/id="municao-peso"/);
  assert.match(painel,/atualizarPesoLoot/);
  assert.match(painel,/Peso total:/);
  assert.match(painel,/\|peso=/);
  assert.match(painel,/localStorage\.setItem\('peso-municao:'/);
});
test('armadura gerada usa peso do catálogo', () => {
  assert.match(ler('painel-armaduras.js'),/gerar\(\{ nome: item\.nome, peso: item\.peso_kg/);
});
