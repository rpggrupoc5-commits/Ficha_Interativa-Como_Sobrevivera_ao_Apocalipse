import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const script=fs.readFileSync(new URL('../script.js',import.meta.url),'utf8');
const index=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../ficha-abrigo.css',import.meta.url),'utf8');
test('SAIR da ficha encerra sessão e volta ao login, sem voltar ao painel',()=>{
  assert.doesNotMatch(script,/btn-sair'\)\.onclick[\s\S]{0,300}voltarAoPainel/);
  assert.match(script,/async function encerrarSessaoParaLogin\(audio, fecharAba = false\)[\s\S]*await signOut\(auth\)[\s\S]*window\.location\.replace\(window\.location\.pathname\)/);
  assert.match(script,/btn-sair'\)\.onclick[\s\S]{0,300}encerrarSessaoParaLogin\(audioSairFicha, fecharAbaDaFicha\)/);
  assert.match(script,/btn-voltar-painel'\)\.onclick = voltarAoPainel/);
});
test('SAIR dos painéis idem',()=>{
  assert.match(script,/btn-sair-jogador'\)\.onclick = \(\) => encerrarSessaoParaLogin\(audioSairPainel\)/);
  assert.match(script,/btn-sair-mestre'\)\.onclick = \(\) => encerrarSessaoParaLogin\(audioSairPainel\)/);
});
test('Painel de Personagens usa o título colorido aprovado',()=>{
  assert.match(index,/<h1 class="titulo-painel-personagens titulo-fonte-colorida">PAINEL DE PERSONAGENS<\/h1>/);
  assert.match(css,/\.titulo-painel-personagens\{[^}]*font-family:'Apocalipse Display'/);
});
test('Painel de Personagens mantém contraste nos dois modos e o vidro só desfoca o topo no COMPLETO',()=>{
  const painel = index.split('<section id="dashboard-jogador"')[1].split('</section>')[0];
  assert.doesNotMatch(painel,/painel-papel/);
  assert.match(painel,/class="personagens-vidro /);
  assert.match(painel,/class="painel-personagens-texto">Escolha um sobrevivente/);
  assert.match(painel,/id="painel-email-conta"/);
  assert.match(css,/^#dashboard-jogador \.painel-personagens-texto\s*\{[^}]*color: #fff7e9/m);
  assert.match(css,/^#dashboard-jogador \.painel-personagens-conta\s*\{[^}]*color: #edf3fa/m);
  assert.match(css,/^#dashboard-jogador \.painel-personagens-conta strong \{ color: #ffd399/m);
  assert.match(css,/html\[data-desempenho="completo"\] #dashboard-jogador \.personagens-topo \{[^}]*backdrop-filter: blur\(2px\)[^}]*animation: personagens-entrada/);
  assert.doesNotMatch(css,/\.personagens-vidro\s*\{[^}]*backdrop-filter|personagens-entrada[^;]*infinite/);
});
