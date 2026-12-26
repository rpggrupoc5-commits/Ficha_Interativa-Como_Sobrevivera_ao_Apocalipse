import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const index = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const js = fs.readFileSync(new URL('../carregamento-relogio.js', import.meta.url), 'utf8');
const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const versao = JSON.parse(fs.readFileSync(new URL('../versao.json', import.meta.url), 'utf8'));

test('som tenta tocar ja no head, antes do CSS e do corpo', () => {
  const precoce = index.indexOf('__somAberturaPrecoce');
  assert.ok(precoce > 0 && precoce < index.indexOf('</head>'));
  assert.ok(precoce < index.indexOf('<body'));
  assert.match(index, /new Audio\('verificacao_de_acesso\.mp3'\)/);
  assert.match(index, /var tentativa = som\.play\(\);/);
});

test('precoce respeita volume/mudo salvos, sem truque de mudo', () => {
  assert.match(index, /gm-volume-sistema-v1/);
  assert.match(index, /som\.volume = nivel \/ 100;/);
  assert.match(index, /som\.muted = mudo \|\| nivel === 0;/);
  assert.match(index, /if \(!som\.muted\) \{/);
  // nunca toca mudo para depois desmutar
  assert.doesNotMatch(index, /som\.muted = true;[\s\S]{0,200}som\.play\(\)/);
});

test('tela do relogio adota o elemento precoce sem duplicar', () => {
  assert.match(js, /adotarPrecoce\('audio-verificacao-acesso', precoce && precoce\.som\)/);
  assert.match(js, /replaceChild\(elementoPrecoce, atual\)/);
  // um so elemento de som principal na pagina (sem autoplay duplicado)
  assert.equal((index.match(/id="audio-verificacao-acesso"/g) || []).length, 1);
  assert.doesNotMatch(index, /preload="auto" autoplay/);
});

test('bloqueado tenta de novo com espera crescente; gesto tenta na hora', () => {
  assert.match(js, /tentativasBloqueadas\+\+/);
  assert.match(js, /Math\.min\(4000, 600 \* Math\.pow\(2, tentativasBloqueadas - 1\)\)/);
  assert.match(js, /origem !== 'gesto'/);
  assert.match(js, /Toque para ouvir|abertura-som/);
  assert.match(index, /Toque para ouvir a abertura/);
});

test('versao som-abertura-auto-1 em todos os lugares (atualizacao automatica)', () => {
  assert.equal(versao.versao, '2026.12.25-som-abertura-auto-1');
  assert.match(index, /content="2026\.12\.25-som-abertura-auto-1"/);
  assert.match(sw, /2026\.12\.25-som-abertura-auto-1/);
  assert.match(sw, /carregamento-relogio\.js\?v=carregamento-relogio-11/);
  assert.match(index, /carregamento-relogio\.js\?v=carregamento-relogio-11/);
});
