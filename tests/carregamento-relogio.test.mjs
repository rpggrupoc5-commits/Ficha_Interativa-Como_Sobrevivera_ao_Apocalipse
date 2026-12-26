import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const relogio = require('../carregamento-relogio.js');
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const script = readFileSync(new URL('../script.js', import.meta.url), 'utf8');
const fonte = readFileSync(new URL('../carregamento-relogio.js', import.meta.url), 'utf8');

test('mínimo de 3 segundos mesmo se carregar antes', () => {
  assert.equal(relogio.MINIMO_MS, 3000);
  assert.equal(relogio.podeFechar(1000, 3999, true), false);
  assert.equal(relogio.podeFechar(1000, 4000, true), true);
  assert.equal(relogio.tempoRestante(1000, 2500), 1500);
});
test('não fecha enquanto Painel/ficha não carrega (loop até carregar)', () => {
  assert.equal(relogio.podeFechar(0, 60000, false), false);
  assert.equal(relogio.CICLO_MS, 5000);
  assert.match(fonte, /garantirAnimacao\(\);/);
});
test('sem opção de pular (toque só destrava o som)', () => {
  assert.doesNotMatch(index, /Toque para pular|TOQUE PARA PULAR/);
  // Ouvintes de toque/tecla existem só para o som pendente, nunca fecham.
  assert.match(fonte, /EVENTOS_ATIVACAO = \['pointerup', 'touchend', 'click', 'keydown'\]/);
  assert.doesNotMatch(fonte, /addEventListener\(evento[^}]*fechar/);
});
test('ponteiros reais contam o tempo a partir de 11:57:57', () => {
  const a0 = relogio.angulos(0);
  assert.ok(Math.abs(a0.segundo - 342) < 0.01);
  const a1 = relogio.angulos(1); // 3s de relógio: segundo chega à meia-noite
  assert.ok(Math.abs(a1.segundo - 0) < 0.01);
  assert.ok(relogio.angulos(2).minuto > a0.minuto);
});
test('som de carregamento existente acompanha a tela', () => {
  assert.match(script, /carregamentoRelogio\?\.mostrar\(texto\)/);
  assert.match(script, /carregamentoRelogio\.encerrar\(fechar\)/);
  assert.match(index, /verificacao_de_acesso\.mp3/);
});
test('som tenta na hora e fica pendente para o primeiro toque', () => {
  assert.equal(relogio.deveTentarSom(true, false, true), true);
  assert.equal(relogio.deveTentarSom(true, true, true), false); // mudo respeitado
  assert.equal(relogio.deveTentarSom(false, false, true), false); // tela saiu
  assert.equal(relogio.deveTentarSom(true, false, false), false); // já tocando
  assert.match(fonte, /somPendente = visivel/);
  assert.match(fonte, /api\.tentarSom = tentarSom/);
  assert.match(script, /carregamentoRelogio\.tentarSom\(\)/);
  // Áudio vem antes do script da tela, para o controle existir desde o início.
  assert.ok(index.indexOf('audio-verificacao-acesso') < index.indexOf('<script src="carregamento-relogio.js'));
});
test('versão nova e arte sem branco embutida', () => {
  assert.match(index, /carregamento-relogio\.js\?v=carregamento-relogio-11/);
  assert.match(index, /script\.js\?v=sair-sem-flash-1/);
  assert.match(index, /data:image\/webp;base64,/);
});

test('ponteiros giram também no LEVE e com arte reserva', () => {
  assert.match(fonte, /var ang = angulos\(decorrido\); \/\/ LEVE também gira/);
  assert.doesNotMatch(fonte, /angulos\(leve \? 0/);
  assert.match(fonte, /addEventListener\('error', tentarArte\)/);
  assert.match(fonte, /COMO SOBREVIVER/);
  assert.match(fonte, /garantirAnimacao/);
  assert.match(fonte, /setInterval\(function \(\) \{[\s\S]*desenhar\(performance\.now\(\)\)/);
});
test('som sem play concorrente e gesto durante tentativa vale', () => {
  assert.match(fonte, /somTentando/);
  assert.match(fonte, /somGestoDuranteTentativa/);
  assert.match(fonte, /'canplay', 'loadeddata', 'canplaythrough'/);
  assert.match(fonte, /getAutoplayPolicy/);
  assert.match(fonte, /userActivation/);
  assert.match(fonte, /abertura-som/);
  assert.equal(relogio.gestoValido('pointerup'), true);
  assert.equal(relogio.gestoValido('pointerdown'), false);
  assert.equal(relogio.gestoValido('touchstart'), false);
});

test('autoplay máximo legítimo: preload, autoplay, PWA instalável', () => {
  assert.match(index, /rel="preload" href="verificacao_de_acesso\.mp3" as="audio"/);
  assert.match(index, /__somAberturaPrecoce/);
  assert.match(index, /preload="auto" loop hidden/);
  assert.match(index, /atualizacao\.js\?v=som-abertura-auto-1/);
  assert.match(index, /Toque para ouvir a abertura/);
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.match(sw, /addEventListener\('fetch'/);
  assert.match(sw, /caches\.delete/); // limpa caches antigos ao ativar
  const manifest = JSON.parse(readFileSync(new URL('../manifest.webmanifest', import.meta.url), 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.prefer_related_applications, false);
  assert.ok(manifest.icons.some(i => i.sizes === '512x512'));
});

test('texto de carregamento não sobrepõe o relógio nem o nome', () => {
  const casos = [
    // largura, altura, topo do rodapé (texto+aviso+barra)
    [360, 800, 638],   // celular
    [390, 844, 682],   // celular maior
    [1280, 720, 558],  // computador
    [1366, 768, 606],  // notebook
    [800, 400, 238],   // tela baixa/deitada
    [320, 568, 406]    // celular pequeno
  ];
  for (const [largura, altura, topoRodape] of casos) {
    const g = relogio.geometriaAbertura(largura, altura, topoRodape);
    assert.ok(g.y >= 14, `topo cortado em ${largura}x${altura}`);
    assert.ok(g.x >= 0 && g.x + g.lado <= largura, `lado cortado em ${largura}x${altura}`);
    assert.ok(g.y + g.lado + g.respiro <= topoRodape + 0.001,
      `relógio encosta no texto em ${largura}x${altura}`);
    assert.ok(g.lado > 180, `relógio pequeno demais em ${largura}x${altura}`);
  }
  assert.match(fonte, /topoRodapeCanvas/);
  assert.match(fonte, /geometriaAbertura\(w, h, topoRodapeCanvas\(w, h\)\)/);
  assert.doesNotMatch(fonte, /h \* 0\.72/);
  assert.doesNotMatch(fonte, /h \* 0\.44 - lado \/ 2/);
});

test('som do relógio toca junto, sincronizado e equilibrado', () => {
  assert.match(index, /id="audio-relogio-abertura" preload="auto" loop/);
  assert.match(index, /som-relogio-abertura\.js\?v=som-relogio-1/);
  assert.ok(index.indexOf('som-relogio-abertura.js') < index.indexOf('carregamento-relogio.js'));
  const somRelogio = readFileSync(new URL('../som-relogio-abertura.js', import.meta.url), 'utf8');
  assert.match(somRelogio, /data:audio\/mpeg;base64,/);
  assert.equal(relogio.GANHO_SOM_RELOGIO, 0.4);
  assert.equal(relogio.volumeSomRelogio(100), 0.4);
  assert.equal(relogio.volumeSomRelogio(50), 0.2);
  assert.equal(relogio.volumeSomRelogio(0), 0);
  assert.match(fonte, /sonsAbertura/);
  assert.match(fonte, /a\.currentTime = tocando\.currentTime/); // entra sincronizado
  assert.match(fonte, /Promise\.all\(promessas\)/); // os dois no mesmo gesto
  assert.match(fonte, /somRelogio\.muted = som\.muted/); // mudo do canal vale p/ os dois
});
