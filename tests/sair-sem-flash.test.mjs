import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const script=fs.readFileSync(new URL('../script.js',import.meta.url),'utf8');
const index=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const versao=JSON.parse(fs.readFileSync(new URL('../versao.json',import.meta.url),'utf8'));
const sw=fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8');

test('sair mostra o relógio direto antes de encerrar a sessão, sem flash do cadeado',()=>{
  const fn=script.match(/async function encerrarSessaoParaLogin\(audio, fecharAba = false\) \{[\s\S]*?\n\}/)[0];
  const iRelogio=fn.indexOf("mostrarTransicaoAcesso('Saindo…')");
  const iSignOut=fn.indexOf('await signOut(auth)');
  const iReload=fn.indexOf('window.location.replace(window.location.pathname)');
  assert.ok(iRelogio>=0 && iRelogio<iSignOut && iSignOut<iReload, fn);
  assert.match(fn,/saindoParaLogin = true;/);
  assert.match(fn,/sitePrincipal\.classList\.add\('hidden'\)/);
  assert.match(fn,/telaLogin\.hidden = true;/);
});

test('onAuthStateChanged(null) durante a saída não revela o login nem encerra a transição',()=>{
  const fn=script.match(/function mostrarLogin\(\) \{[\s\S]*?\n\}/)[0];
  assert.match(fn,/if \(saindoParaLogin\) \{[\s\S]*telaLogin\.hidden = true;[\s\S]*return;\s*\}/);
  // a guarda vem antes de revelar o login/encerrar a transição
  assert.ok(fn.indexOf('saindoParaLogin') < fn.indexOf('telaLogin.hidden = false'));
  assert.ok(fn.indexOf('saindoParaLogin') < fn.indexOf('encerrarTransicaoAcesso()'));
});

test('todos os SAIR passam pela mesma sequência (ficha, painéis, verificação)',()=>{
  assert.match(script,/btn-sair'\)\.onclick[\s\S]{0,300}encerrarSessaoParaLogin\(audioSairFicha, fecharAbaDaFicha\)/);
  assert.match(script,/btn-sair-jogador'\)\.onclick = \(\) => encerrarSessaoParaLogin\(audioSairPainel\)/);
  assert.match(script,/btn-sair-mestre'\)\.onclick = \(\) => encerrarSessaoParaLogin\(audioSairPainel\)/);
  assert.match(script,/btn-sair-verificacao'\)\?\.addEventListener\('click', \(\) => encerrarSessaoParaLogin\(\)\)/);
});

test('versao fila-sons-1 em todos os lugares (atualização automática)',()=>{
  assert.equal(versao.versao,'2027.01.01-radio-volume-vidro-1');
  assert.match(index,/content="2027\.01\.01-radio-volume-vidro-1"/);
  assert.match(index,/script\.js\?v=radio-volume-vidro-1/);
  assert.match(sw,/2027\.01\.01-radio-volume-vidro-1/);
});
