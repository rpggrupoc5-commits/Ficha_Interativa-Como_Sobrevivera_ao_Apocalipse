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
test('Painel de Personagens clareia apenas os textos auxiliares no modo LEVE',()=>{
  const leve = 'html[data-desempenho="leve"] #dashboard-jogador ';
  assert.ok(css.includes(leve + '.painel-personagens-texto{color:#f0dfc2}'));
  assert.ok(css.includes(leve + '.painel-personagens-conta{color:#e6d3ae}'));
  assert.ok(css.includes(leve + '.painel-personagens-conta strong{color:inherit}'));
  assert.match(css, /^\.painel-personagens-texto\{color:#2a1a0e/m);
  assert.match(css, /^\.painel-personagens-conta\{color:#3a2517/m);
  assert.match(css, /^\.painel-personagens-conta strong\{color:#1a110a/m);
  assert.match(index,/class="painel-personagens-texto">Escolha um sobrevivente/);
  assert.match(css,/\.painel-personagens-texto\{color:#f0dfc2/);
  assert.match(css,/\.painel-personagens-conta\{color:#e6d3ae/);
  assert.doesNotMatch(index,/Escolha um sobrevivente[^<]*<\/p>[\s\S]{0,200}text-\[#3a2517\]/);
});
