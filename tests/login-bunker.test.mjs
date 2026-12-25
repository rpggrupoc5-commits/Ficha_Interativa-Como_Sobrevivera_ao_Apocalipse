import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../login-bunker.css', import.meta.url), 'utf8');
const js = readFileSync(new URL('../login-bunker.js', import.meta.url), 'utf8');
const script = readFileSync(new URL('../script.js', import.meta.url), 'utf8');
test('login bunker: sem relógio, banner aço só título, e-mail/senha sem OTP', () => {
  assert.doesNotMatch(html.slice(html.indexOf('id="tela-login"'), html.indexOf('id="site-principal"')), /login-relogio|marca\/icone-192/);
  assert.match(html, /login-titulo titulo-banner-metal">Central do Mestre/);
  assert.match(html, /autocomplete="email"/); assert.match(html, /autocomplete="current-password"/);
  assert.doesNotMatch(html.slice(html.indexOf('id="tela-login"'), html.indexOf('id="site-principal"')), /otp|código de verificação/i);
});
test('cadeado exato em camadas e estados', () => {
  for (const c of ['corpo','arco','frente','chave']) assert.match(html, new RegExp(`data-camada-cadeado="${c}"`));
  assert.match(js, /image_89b5532c\.png/); assert.match(css, /data-estado="aberto"[^}]*rotate\(-4deg\)/);
  assert.match(css, /data-estado="erro"[^}]*login-tremer/); assert.match(css, /data-estado="verificando"/);
  assert.match(script, /definirEstado\('verificando', 'Verificando…'\)/);
  assert.match(script, /definirEstado\('aberto', 'Acesso liberado'\)/);
  assert.match(script, /definirEstado\('erro', 'Senha incorreta'\)/);
});
test('LEVE estático e acessibilidade preservada', () => {
  assert.match(css, /data-desempenho="leve"[^}]*animation:none/);
  assert.match(html, /aria-live="polite"/); assert.match(html, /role="alert"/);
  assert.match(html, /id="toggle-senha" aria-label="Mostrar senha"/); assert.match(html, /id="btn-esqueci-senha"/);
});

test('layout horizontal PC, cadeado maior celular, sons tecla/cofre e erro repetido', () => {
  assert.match(html, /login-visual/); assert.match(html, /login-conteudo/);
  assert.match(css, /min-width:768px[\s\S]*grid-template-columns:minmax\(300px,380px\)/);
  assert.match(css, /\.login-cadeado\{[^}]*width:min\(74vw,300px,calc\(\(100dvh - 386px\)\*\.75\)\)/);
  assert.match(css, /\.login-bunker\{[^}]*height:calc\(100dvh - 16px\)[^}]*overflow:hidden/);
  assert.match(css, /max-height:560px[\s\S]*overflow:auto/);
  assert.match(js, /Som_cofre1\/2/); assert.match(js, /Som_cofre__erro1\.\.4/);
  assert.equal((js.match(/data:audio\/mpeg;base64,/g)||[]).length, 6);
  assert.match(js, /email\?\.addEventListener\('input', tocarTecla\)/);
  assert.match(js, /dataset\.desempenho === 'leve'\) return/);
  assert.match(js, /tocarSomCofre\('acerto'\)/); assert.match(js, /tocarSomCofre\('erro'\)/);
  assert.match(js, /classList\.remove\('login-erro-piscando'\)[\s\S]*void cadeado\.offsetWidth[\s\S]*classList\.add\('login-erro-piscando'\)/);
  assert.match(css, /login-erro-piscando[^}]*login-erro-piscar/);
  assert.match(html, /login-bunker\.css\?v=login-bunker-3/);
  assert.match(html, /login-bunker\.js\?v=login-bunker-2/);
});
