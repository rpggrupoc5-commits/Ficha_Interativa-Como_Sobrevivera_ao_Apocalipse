import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../login-bunker.css', import.meta.url), 'utf8');
const js = readFileSync(new URL('../login-bunker.js', import.meta.url), 'utf8');
const script = readFileSync(new URL('../script.js', import.meta.url), 'utf8');
test('login bunker: relógio nome inteiro, banner aço só título, e-mail/senha sem OTP', () => {
  assert.match(html, /login-relogio[^>]*marca\/icone-192\.png/);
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
