import { test } from 'node:test';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const fonte = readFileSync(new URL('../carregamento-relogio.js', import.meta.url), 'utf8');
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('abertura fluida: sem medir layout nem recriar gradiente por quadro', () => {
  assert.match(fonte, /topoRodapeCache/);
  assert.match(fonte, /fundoCache/);
  assert.match(fonte, /arteEscalada/);
  assert.doesNotMatch(fonte, /ctx\.shadowBlur/);
});

test('abertura fluida: qualidade adaptativa e vigia sem redesenhar por cima', () => {
  assert.match(fonte, /nivelQualidade/);
  assert.match(fonte, /agora - ultimoDesenho < 50/);
  assert.match(fonte, /progInteiro !== ultimoProgBarra/);
});

test('abertura preserva minimo de 3s, nome e versao nova', () => {
  assert.match(fonte, /MINIMO_MS = 3000/);
  assert.match(index, /carregamento-relogio\.js\?v=carregamento-relogio-15/);
});

test('o vigia só recupera atrasos com a abertura visível e não cria outro rAF', () => {
  const inicio = fonte.indexOf('  var rafAgendado = false;');
  const fim = fonte.indexOf('  function quadro(', inicio);
  const vigia = fonte.indexOf('  var vigia = 0;');
  assert.ok(inicio > 0 && fim > inicio && vigia > fim);
  let agora = 100, chamadas = [], fila = [], intervalos = [];
  const ctx = vm.createContext({
    performance: { now: () => agora }, document: {hidden:false}, visivel:true,
    ultimoDesenho:100, somPendente:false,
    setInterval(fn,ms) { intervalos.push({fn,ms}); return intervalos.length; },
    requestAnimationFrame(fn) { fila.push(fn); return fila.length; },
    desenhar(t) { chamadas.push(t); ctx.ultimoDesenho=t; },
    quadro(t) { chamadas.push(t); }
  });
  vm.runInContext(fonte.slice(inicio,fim)+fonte.slice(vigia,fonte.lastIndexOf('})();')),ctx);
  ctx.iniciarVigia();
  assert.equal(intervalos.filter(i=>i.ms===50).length,1);
  ctx.garantirAnimacao();
  agora=140;
  ctx.vigiar();
  assert.deepEqual(chamadas,[]);
  agora=170;
  ctx.vigiar();
  ctx.vigiar();
  assert.deepEqual(chamadas,[170]);
  assert.equal(fila.length,1);
  agora=240;
  fila.shift()(120);
  assert.deepEqual(chamadas,[170,240]);
  ctx.document.hidden=true;
  ctx.vigiar();
  ctx.document.hidden=false;
  ctx.visivel=false;
  ctx.vigiar();
  assert.deepEqual(chamadas,[170,240]);
});

test('ponteiros independentes mantêm o ritmo e não acumulam animações', () => {
  const ativos = new Set();
  const tela = () => ({
    style: {}, setAttribute() {}, appendChild() {}, remove() {},
    getContext: () => ({}),
    animate(frames, opts) {
      const a = { frames, opts, cancel() { ativos.delete(a); } };
      ativos.add(a);
      return a;
    }
  });
  const ctx = vm.createContext({
    document: { createElement: tela }, canvas: { after() {} }, arte: tela(),
    visivel: true, leve: false, arteFalhou: false, inicio: 350, animacoes: [],
    conjunto: null, RITMO: 3, ponteiro() {},
    angulos: () => ({ hora: 359, minuto: 348, segundo: 342 })
  });
  vm.runInContext(fonte.slice(fonte.indexOf('  function retirarPonteiros('),
    fonte.indexOf('  function topoRodapeCanvas(')), ctx);
  const g = { lado: 512, x: 10, y: 20 };
  assert.equal(ctx.prepararPonteiros(g, 1), true);
  ctx.prepararPonteiros(g, 1);
  const giros = [...ativos].filter(a => a.opts.iterations === Infinity);
  assert.deepEqual(giros.map(a => a.opts.duration), [14400000,1200000,20000,14400000,1200000,20000]);
  assert.ok(giros.every(a => a.startTime === 350));
  ctx.retirarPonteiros();
  assert.equal(ativos.size, 0);
  ctx.arte.animate = undefined;
  assert.equal(ctx.prepararPonteiros(g, 1), false);
});
