import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const widget = require('../relogio-widget.js');
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const fonte = readFileSync(new URL('../relogio-widget.js', import.meta.url), 'utf8');

test('ponteiros analógicos marcam a hora real local do aparelho', () => {
  const a = widget.angulosData(new Date(2026, 11, 23, 17, 51, 30, 0));
  assert.ok(Math.abs(a.segundo - 180) < 0.01);
  assert.ok(Math.abs(a.minuto - (51.5 * 6)) < 0.01);
  assert.ok(Math.abs(a.hora - ((5 + 51.5 / 60) * 30)) < 0.01);
  assert.deepEqual(widget.angulosData(new Date(2026, 11, 23, 0, 0, 0, 0)), { hora: 0, minuto: 0, segundo: 0 });
});

test('digital mostra HH:MM e :SSs da hora real', () => {
  assert.deepEqual(widget.textoDigital(new Date(2026, 11, 23, 17, 55, 9)), { hm: '17:55', seg: ':09s' });
  assert.deepEqual(widget.textoDigital(new Date(2026, 11, 23, 0, 0, 0)), { hm: '00:00', seg: ':00s' });
  assert.equal(widget.textoHora(new Date(2026, 11, 23, 23, 59, 59)), '23:59:59');
});

test('escolha analógico/digital salva no aparelho', () => {
  const memoria = new Map();
  globalThis.localStorage = {
    getItem: (k) => memoria.get(k) ?? null,
    setItem: (k, v) => memoria.set(k, v),
  };
  assert.equal(widget.modoSalvo(), 'analogico');
  widget.salvarModo('digital');
  assert.equal(widget.modoSalvo(), 'digital');
  widget.salvarModo('analogico');
  assert.equal(widget.modoSalvo(), 'analogico');
  delete globalThis.localStorage;
  assert.match(fonte, /addEventListener\('click'/);
  assert.match(fonte, /relogio-widget-modo/);
});

test('widget no topo da Central sem quebrar Alertar/Sair', () => {
  const cabecalho = index.slice(index.indexOf('gm-dashboard-header'), index.indexOf('gm-estacao'));
  assert.match(cabecalho, /<button id="relogio-widget"/);
  assert.ok(cabecalho.indexOf('relogio-widget') < cabecalho.indexOf('alertar-jogadores'));
  assert.match(cabecalho, /id="btn-sair-mestre"/);
  assert.doesNotMatch(cabecalho, /relogio-widget-dica|analógico · toque/);
  assert.match(cabecalho, /aria-label="Ver relógio, cronômetro e alarme"/);
  assert.match(index, /relogio-widget\.js\?v=alarme-maximo-1/);
  assert.match(index, /#dashboard-mestre #relogio-widget canvas \{ width: 112px/);
  assert.match(index, /@media \(min-width: 768px\)[\s\S]*#relogio-widget canvas \{ width: clamp\(144px, 14vw, 184px\)/);
  assert.match(index, /@media \(min-width: 1600px\)[\s\S]*#relogio-widget canvas \{ width: 192px/);
  assert.match(index, /margin-inline: clamp\(10px, 1\.4vw, 22px\)/);
  assert.doesNotMatch(index, /#relogio-widget canvas \{[^}]*filter:/);
  assert.match(index, /background: transparent !important/);
  assert.match(index, /@media \(max-width: 767px\)[\s\S]*#relogio-widget canvas \{ width: 104px/);
  // Celular no padrão: título+relógio mesma linha, botões embaixo, sem espaço morto.
  assert.match(index, /grid-template-columns: minmax\(0, 1fr\) auto/);
  assert.match(index, /#relogio-widget \{\s*grid-column: 2; grid-row: 1;/);
  assert.match(index, /grid-column: 1 \/ -1; grid-row: 2;/);
});

test('leve em aparelho fraco e artes embutidas sem branco', () => {
  assert.match(fonte, /classList\.contains\('simples'\)/);
  assert.ok(fonte.includes('setTimeout(quadro, document.hidden ? 1000 : 200)'));
  assert.equal((fonte.match(/data:image\/webp;base64,/g) || []).length, 4);
  assert.match(fonte, /new Date\(\)/);
});

test('cronômetro formata tempo e voltas', () => {
  assert.equal(widget.formatarCronometro(0), '00:00.00');
  assert.equal(widget.formatarCronometro(75456), '01:15.45');
  assert.equal(widget.formatarCronometro(3661007), '01:01:01.00');
  assert.match(fonte, /data-crono="alternar"/);
  assert.match(fonte, /data-crono="volta"/);
  assert.match(fonte, /data-crono="zerar"/);
});

test('alarme salva hora, sirene, volume e dispara uma vez por minuto', () => {
  const memoria = new Map();
  globalThis.localStorage = {
    getItem: (k) => memoria.get(k) ?? null,
    setItem: (k, v) => memoria.set(k, v),
  };
  widget.salvarAlarme({ hora: '18:30', ativo: true, repetir: true, sirene: 3, volume: 65 });
  assert.deepEqual(widget.alarmeSalvo(), { hora: '18:30', ativo: true, repetir: true, sirene: 3, volume: 65,
    manterTela: false, armadoPara: 0, ultimoDisparo: '', tocando: 0 });
  const quando = new Date(2026, 11, 23, 18, 30, 5);
  const disparo = widget.deveTocarAlarme(widget.alarmeSalvo(), quando, '');
  assert.equal(disparo, '2026-12-23 18:30');
  assert.equal(widget.deveTocarAlarme(widget.alarmeSalvo(), quando, disparo), false);
  assert.equal(widget.deveTocarAlarme({ ...widget.alarmeSalvo(), ativo: false }, quando, ''), false);
  assert.deepEqual(widget.normalizarAlarme({ hora: 'x', sirene: 9, volume: 999 }),
    { hora: '07:00', ativo: false, repetir: true, sirene: 1, volume: 100,
      manterTela: false, armadoPara: 0, ultimoDisparo: '', tocando: 0 });
  delete globalThis.localStorage;
});

test('modal abre grande, fecha, abas e 4 sirenes com volume audível', () => {
  const sirenes = readFileSync(new URL('../relogio-sirenes.js', import.meta.url), 'utf8');
  assert.match(fonte, /relogio-modal/);
  assert.match(fonte, /data-aba="cronometro"/);
  assert.match(fonte, /data-aba="alarme"/);
  assert.match(fonte, /data-alarme-volume/);
  assert.match(fonte, /aumentando e diminuindo/);
  assert.ok(fonte.includes('relogio-sirenes.js?v=alarme-maximo-1'));
  assert.equal(sirenes.split('data:audio/mpeg;base64,').length - 1, 4);
  for (const n of [1, 2, 3, 4]) assert.match(fonte, new RegExp('data-sirene="' + n + '"'));
  assert.ok(index.includes('#relogio-modal { position: fixed'));
  assert.ok(index.includes('.relogio-fechar'));
});

test('relógio do topo e grande mostram nome inteiro ao redor', () => {
  assert.match(fonte, /ARTE_ANALOGICO_GRANDE/);
  assert.match(fonte, /ARTE_DIGITAL_GRANDE/);
  assert.match(fonte, /COMO SOBREVIVER AO APOCALIPSE aparece/);
  assert.ok(fonte.includes('desenharEm(canvasGrande, agora, true)'));
  assert.ok(fonte.includes("artes[modo + 'Grande']"));
  assert.doesNotMatch(fonte, /artes\[grande \? modo/);
  assert.ok(index.includes('width: min(336px, 84vw)'));
});

test('modal horizontal no computador e vertical no celular', () => {
  assert.match(fonte, /relogio-esquerda/);
  assert.match(fonte, /relogio-direita/);
  assert.match(index, /@media \(min-width: 900px\)[\s\S]*\.relogio-painel \{ width: min\(920px, 96vw\); display: grid; grid-template-columns:/);
  assert.match(index, /\.relogio-painel \{ position: relative; width: min\(430px, 100%\)/);
});

test('relógio nítido com supersampling e tamanho real, também no LEVE', () => {
  assert.match(fonte, /Math\.min\(3, Math\.max\(2, window\.devicePixelRatio \|\| 1\)\)/);
  assert.match(fonte, /ResizeObserver/);
  assert.match(fonte, /entrada\.target\._ladoCss = entrada\.target\.clientWidth/);
  assert.doesNotMatch(fonte, /leve \? 1 : 2/);
  assert.match(fonte, /imageSmoothingQuality = 'high'/);
  assert.match(fonte, /artesEscaladas/);
  assert.match(fonte, /ctx\.strokeText\(t\.hm/);
  assert.ok(index.includes('<canvas width="576" height="576"'));
});


test('Relógio é opção da ficha depois do Rádio e abre o mesmo modal', () => {
  const nav = index.slice(index.indexOf('<nav class="abrigo-tabs"'), index.indexOf('</nav>', index.indexOf('<nav class="abrigo-tabs"')));
  assert.equal((nav.match(/<button /g) || []).length, 10);
  assert.match(nav, /<span>Rádio<\/span><\/button>\s*<button type="button" data-relogio-overlay-abrir[^>]*aria-controls="relogio-modal"[^>]*><i class="fa-solid fa-clock"[^>]*><\/i><span>Relógio<\/span><\/button>/s);
  assert.match(index, /ficha-abrigo\.css\?v=painel-personagens-1/);
  assert.match(fonte, /data-relogio-overlay-abrir/);
  assert.match(fonte, /abaAnteriorFicha/);
  assert.match(fonte, /origemAbertura\.setAttribute\('aria-pressed', 'true'\)/);
  assert.match(fonte, /abaAnteriorFicha\.setAttribute\('aria-pressed', 'true'\)/);
  const css = readFileSync(new URL('../ficha-abrigo.css', import.meta.url), 'utf8');
  assert.match(css, /Dez opções/);
  assert.match(css, /grid-template-columns: repeat\(5, minmax\(0, 1fr\)\)/);
});

test('alarme com tela desligada toca atrasado ao voltar, sem se perder', () => {
  const base = { hora: '07:00', ativo: true, repetir: true, sirene: 2, volume: 80 };
  // Armado na véspera, celular suspenso: desbloqueia 07:20 -> toca atrasado.
  const armado = widget.proximoDisparo(base, new Date(2026, 11, 24, 22, 0));
  assert.equal(new Date(armado).getDate(), 25);
  const cfg = { ...base, armadoPara: armado };
  assert.equal(widget.avaliarAlarme(cfg, new Date(2026, 11, 25, 6, 59)).acao, 'nenhuma');
  const noHorario = widget.avaliarAlarme(cfg, new Date(2026, 11, 25, 7, 0, 20));
  assert.equal(noHorario.acao, 'tocar');
  assert.equal(noHorario.atrasado, false);
  const atrasado = widget.avaliarAlarme(cfg, new Date(2026, 11, 25, 7, 20));
  assert.equal(atrasado.acao, 'tocar');
  assert.equal(atrasado.atrasado, true);
  assert.equal(atrasado.disparo, '2026-12-25 07:00');
  // Já disparou: não repete, reagenda para o dia seguinte.
  const jaTocou = widget.avaliarAlarme({ ...cfg, ultimoDisparo: '2026-12-25 07:00' },
                                       new Date(2026, 11, 25, 7, 21));
  assert.equal(jaTocou.acao, 'armar');
  assert.equal(new Date(jaTocou.armadoPara).getDate(), 26);
  // Passou da tolerância (12h): diário reagenda, uma vez desliga.
  assert.equal(widget.avaliarAlarme(cfg, new Date(2026, 11, 25, 20, 0)).acao, 'armar');
  const perdido = widget.avaliarAlarme({ ...cfg, repetir: false }, new Date(2026, 11, 25, 20, 0));
  assert.equal(perdido.acao, 'desligar');
  assert.equal(perdido.perdido, true);
  // Ligar dentro do próprio minuto arma para amanhã, não dispara na hora.
  assert.equal(new Date(widget.proximoDisparo(base, new Date(2026, 11, 25, 7, 0, 30))).getDate(), 26);
  // Alarme antigo sem disparo salvo: hoje ainda por vir arma; recém-passado toca.
  assert.equal(widget.avaliarAlarme(base, new Date(2026, 11, 25, 6, 0)).acao, 'armar');
  assert.equal(widget.avaliarAlarme(base, new Date(2026, 11, 25, 7, 5)).acao, 'tocar');
  assert.equal(widget.avaliarAlarme({ ...base, ativo: false }, new Date(2026, 11, 25, 7, 5)).acao, 'nenhuma');
});

test('alarme usa aviso, trava de tela opcional, media session e retomada', () => {
  assert.match(fonte, /data-alarme-aviso/);
  assert.match(fonte, /Permitir aviso na tela bloqueada/);
  assert.match(fonte, /requestPermission/);
  assert.match(fonte, /showNotification/);
  assert.match(fonte, /TimestampTrigger/);
  assert.match(fonte, /requireInteraction: true/);
  assert.match(fonte, /data-alarme-tela/);
  assert.match(fonte, /wakeLock\.request\('screen'\)/);
  assert.match(fonte, /mediaSession\.metadata/);
  assert.match(fonte, /setActionHandler\('stop', pararAlarme\)/);
  for (const ev of ['visibilitychange', 'pageshow', 'focus', 'online', 'resume']) {
    assert.ok(fonte.includes("'" + ev + "'"), ev);
  }
  assert.match(fonte, /tocou atrasado \(a tela estava desligada\)/);
  assert.match(fonte, /só com app nativo/);
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.match(sw, /notificationclick/);
  assert.match(sw, /postMessage\(\{ alarme: true \}\)/);
  assert.match(sw, /openWindow/);
  assert.match(sw, /\.respondWith\(/); // shell da abertura servido na hora (abertura-direta-1)
  assert.match(sw, /versao\.json/); // versão sempre da rede, sem cache
});
