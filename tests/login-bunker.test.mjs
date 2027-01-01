import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../login-bunker.css', import.meta.url), 'utf8');
const js = readFileSync(new URL('../login-bunker.js', import.meta.url), 'utf8');
const script = readFileSync(new URL('../script.js', import.meta.url), 'utf8');
test('login bunker: sem relógio, título Como Sobreviver ao Apocalipse metal/fogo, e-mail/senha sem OTP', () => {
  assert.doesNotMatch(html.slice(html.indexOf('id="tela-login"'), html.indexOf('id="site-principal"')), /login-relogio|marca\/icone-192/);
  const loginHtml = html.slice(html.indexOf('id="tela-login"'), html.indexOf('id="site-principal"'));
  assert.match(loginHtml, /<h2 class="login-titulo titulo-fonte-colorida"><span>Como Sobreviver ao Apocalipse<\/span><\/h2>/);
  assert.ok(loginHtml.indexOf('login-titulo') < loginHtml.indexOf('login-visual'), 'título reto no topo, antes do cadeado');
  assert.doesNotMatch(loginHtml, /Central do Mestre/);
  assert.match(css, /\.login-titulo span\{[^}]*background-clip:text[^}]*repeating-linear-gradient/);
  assert.match(css, /\.login-titulo\{[^}]*white-space:nowrap/);
  assert.match(css, /\.login-titulo span\{[^}]*font-size:clamp\(1rem,6vw,3\.35rem\)[^}]*255,92,20/);
  assert.doesNotMatch(css, /login-titulo-como|login-titulo-sobreviver|login-titulo-apocalipse/);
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
  assert.match(css, /min-width:768px[\s\S]*grid-template-columns:minmax\(300px,380px\)[\s\S]*grid-template-areas:'titulo titulo' 'visual conteudo'/);
  assert.match(css, /\.login-cadeado\{[^}]*width:min\(74vw,300px,calc\(\(100dvh - 448px\)\*\.75\)\)/);
  assert.match(css, /\.login-bunker\{[^}]*height:calc\(100dvh - 16px\)[^}]*overflow:hidden/);
  assert.match(css, /max-height:560px[\s\S]*overflow:auto/);
  assert.match(js, /Som_cofre1\/2/); assert.match(js, /Som_cofre__erro3\/4/); assert.doesNotMatch(js, /erro1\.\.4/);
  assert.equal((js.match(/data:audio\/mpeg;base64,/g)||[]).length, 4);
  assert.match(js, /email\?\.addEventListener\('input', tocarTecla\)/);
  assert.match(js, /dataset\.desempenho === 'leve'\) return/);
  assert.match(js, /tocarSomCofre\('acerto'\)/); assert.match(js, /tocarSomCofre\('erro'\)/);
  assert.match(js, /classList\.remove\('login-erro-piscando'\)[\s\S]*void cadeado\.offsetWidth[\s\S]*classList\.add\('login-erro-piscando'\)/);
  assert.match(css, /login-erro-piscando[^}]*login-erro-piscar/);
  assert.match(html, /login-bunker\.css\?v=login-bunker-10/);
  assert.match(html, /login-bunker\.js\?v=audio-celular-1/);
});

test('fonte original Apocalipse Display reutilizável, sem recorte', () => {
  const fonte = readFileSync(new URL('../fontes/apocalipse-display.css', import.meta.url), 'utf8');
  const licenca = readFileSync(new URL('../fontes/LICENCA-APOCALIPSE-DISPLAY.md', import.meta.url), 'utf8');
  assert.match(html, /fontes\/apocalipse-display\.css\?v=prata-fogo-2/);
  assert.match(css, /\.login-titulo\{[^}]*font-family:'Apocalipse Display'/);
  assert.match(fonte, /@font-face\{font-family:'Apocalipse Display';src:url\(data:font\/woff2;base64,/);
  assert.match(fonte, /Nenhum glifo foi recortado/);
  assert.match(licenca, /Licença interna/);
});

test('camadas sem emenda: arco limpo, frente suave, chave isolada', () => {
  assert.match(js, /arco limpo sem lascas da tampa/);
  assert.match(js, /frente com borda suave e chave isolada sem pedaço do corpo/);
  assert.match(js, /login-bunker-5/);
});

test('login restaurado: CSS local bloqueante, sem onload escapado que nunca aplica', () => {
    const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    assert.ok(!index.includes(String.raw`onload="this.media=\'all\'"`), 'onload escapado quebrava todo CSS local');
    assert.match(index, /<link rel="stylesheet" href="login-bunker\.css\?v=login-bunker-10">/);
    assert.match(index, /<link rel="stylesheet" href="banner-metal\.css[^"]*">/);
    assert.match(index, /content="2027\.01\.01-radio-volume-vidro-1"/);
});

test('fila-sons-1: chave gira no centro do cilindro sem faixa', () => {
  const css = readFileSync(new URL('../login-bunker.css', import.meta.url), 'utf8');
  const js = readFileSync(new URL('../login-bunker.js', import.meta.url), 'utf8');
  assert.match(css, /transform-origin:50% 74\.2%/);
  assert.match(js, /Math\.min\(n, 8\)/);
  assert.match(js, /girarChave\(20\)/);
});

test('fila-sons-1: status com espaço próprio, sem sobrepor e-mail no celular', () => {
  assert.match(css, /\.login-visual\{flex:none;/);
  assert.match(css, /\.login-status\{flex:none;min-height:1\.35em;margin:8px 0 4px;/);
  assert.match(css, /\.login-cadeado\{[^}]*calc\(\(100dvh - 448px\)\*\.75\)/);
  assert.match(html, /content="2027\.01\.01-radio-volume-vidro-1"/);
});
