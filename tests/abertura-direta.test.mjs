import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const ler = c => readFileSync(new URL('../' + c, import.meta.url), 'utf8');
const index = ler('index.html');
const sw = ler('sw.js');
const atualizacao = ler('atualizacao.js');

test('primeira pintura é a animação: crítico inline, externos não bloqueiam', () => {
  assert.match(index, /html,body\{background:#111210/);
  assert.ok(index.indexOf('#tela-abertura{position:fixed') < index.indexOf('utilitarios.css'));
  assert.doesNotMatch(index, /cdn\.tailwindcss\.com/);
  assert.match(index, /rel="stylesheet" href="utilitarios\.css"/);
  assert.match(ler('utilitarios.css'), /\.hidden\{display:none\}/);
  assert.match(index, /fonts\.googleapis\.com[^>]*media="print" onload="this\.media='all'"/);
  // CSS locais bloqueantes (regressão login-restaurado): async com onload escapado nunca aplicava e quebrava o login.
  const links = index.match(/<link rel="stylesheet" href="(?!https)[^"]+\.css[^"]*"[^>]*>/g) || [];
  assert.ok(links.length >= 15);
  assert.ok(links.every(l => !l.includes('media="print"')));
  // Scripts da animação e do som pré-carregados e no início do body.
  assert.match(index, /rel="preload" href="carregamento-relogio\.js\?v=carregamento-relogio-15" as="script"/);
  assert.match(index, /rel="preload" href="som-relogio-abertura\.js\?v=som-relogio-1" as="script"/);
  assert.ok(index.indexOf('id="tela-abertura"') < index.indexOf('id="tela-transicao"'));
});

test('service worker guarda shell e serve página na hora', () => {
  assert.match(sw, /apocalipse-shell-/);
  assert.match(sw, /2027\.01\.01-radio-volume-vidro-1/);
  assert.match(sw, /carregamento-relogio\.js\?v=carregamento-relogio-15/);
  assert.match(sw, /verificacao_de_acesso\.mp3/);
  assert.match(sw, /mode === 'navigate'/);
  assert.match(sw, /ignoreSearch: navegacao/);
  assert.match(sw, /versao\.json/); // versão nunca vem do cache
  assert.match(sw, /skipWaiting/);
  assert.match(sw, /clients\.claim/);
  assert.match(sw, /notificationclick/); // alarme preservado
  // Registro cedo, ainda no head, sem esperar a abertura terminar.
  assert.ok(index.indexOf("serviceWorker.register('sw.js?v=fila-sons-1'") < index.indexOf('</head>'));
  assert.match(atualizacao, /sw\.js\?v=fila-sons-1/);
  // Atualização preserva só o shell da versão nova.
  assert.match(atualizacao, /apocalipse-shell-' \+ pendente/);
});
