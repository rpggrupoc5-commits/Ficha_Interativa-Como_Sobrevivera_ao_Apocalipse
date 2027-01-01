import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const filaSrc = fs.readFileSync(new URL('../fila-sons-transicao.js', import.meta.url), 'utf8');
const script = fs.readFileSync(new URL('../script.js', import.meta.url), 'utf8');
const login = fs.readFileSync(new URL('../login-bunker.js', import.meta.url), 'utf8');
const carregamento = fs.readFileSync(new URL('../carregamento-relogio.js', import.meta.url), 'utf8');
const index = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const versao = JSON.parse(fs.readFileSync(new URL('../versao.json', import.meta.url), 'utf8'));
const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

// Áudio falso de celular lento: play() demora a "soar" e o ended só vem
// quando o teste manda — igual à sequência real embolando.
function audioFalso(nome, registro, opcoes = {}) {
  const ouvintes = {};
  return {
    nome, currentTime: 0, duration: opcoes.duration ?? 3, paused: true,
    addEventListener(ev, fn) { (ouvintes[ev] ||= []).push(fn); },
    removeEventListener(ev, fn) { ouvintes[ev] = (ouvintes[ev] || []).filter(f => f !== fn); },
    play() {
      registro.push('toca:' + nome);
      this.paused = false;
      if (opcoes.rejeita) return Promise.reject(new Error('NotAllowedError'));
      return Promise.resolve();
    },
    terminar() {
      this.paused = true;
      registro.push('termina:' + nome);
      (ouvintes.ended || []).slice().forEach(fn => fn());
    }
  };
}
function novaFila() {
  const janela = {};
  vm.runInNewContext(filaSrc, { window: janela, Promise, setTimeout, isFinite, Array });
  return janela.FilaSonsTransicao;
}
const tick = () => new Promise(r => setImmediate(r));

test('celular lento: cofre termina, abertura entra, entrar só depois que abertura fecha', async () => {
  const fila = novaFila();
  const registro = [];
  const cofre = audioFalso('cofre', registro);
  const abertura = audioFalso('abertura', registro);
  const entrar = audioFalso('entrar-painel', registro);

  fila.enfileirar('cofre-acerto', cofre);
  fila.enfileirar('abertura', abertura, { loop: true, iniciar: () => abertura.play() });
  fila.enfileirar('entrar-painel', entrar);
  await tick();
  assert.deepEqual(registro, ['toca:cofre']); // nada por cima do cofre
  assert.equal(fila.ocupada(), true); // clique de interface suprimido aqui

  cofre.terminar();
  await tick();
  assert.deepEqual(registro, ['toca:cofre', 'termina:cofre', 'toca:abertura']);

  // Loop da abertura segura o entrar até a tela fechar (liberar).
  await tick();
  assert.ok(!registro.includes('toca:entrar-painel'));
  fila.liberar('abertura');
  await tick();
  assert.equal(registro.at(-1), 'toca:entrar-painel');

  entrar.terminar();
  await tick();
  assert.equal(fila.ocupada(), false);
});

test('sair da ficha/painel termina antes do próximo som; duplicado não repete', async () => {
  const fila = novaFila();
  const registro = [];
  const sair = audioFalso('sair-ficha', registro);
  const entrar = audioFalso('entrar-ficha', registro);
  const p1 = fila.enfileirar('sair-ficha', sair);
  const p2 = fila.enfileirar('sair-ficha', sair); // clique repetido
  fila.enfileirar('entrar-ficha', entrar);
  await tick();
  assert.deepEqual(registro, ['toca:sair-ficha']);
  sair.terminar();
  await Promise.all([p1, p2]);
  await tick();
  assert.deepEqual(registro, ['toca:sair-ficha', 'termina:sair-ficha', 'toca:entrar-ficha']);
});

test('play bloqueado pelo navegador libera a fila (não trava a sequência)', async () => {
  const fila = novaFila();
  const registro = [];
  fila.enfileirar('cofre-acerto', audioFalso('cofre', registro, { rejeita: true }));
  fila.enfileirar('entrar-painel', audioFalso('entrar-painel', registro));
  await tick(); await tick();
  assert.deepEqual(registro, ['toca:cofre', 'toca:entrar-painel']);
});

test('ligação: cofre, entrar/sair e abertura passam pela fila; clique não sobrepõe', () => {
  assert.match(login, /FilaSonsTransicao\.enfileirar\('cofre-' \+ tipo, som\)/);
  assert.match(login, /FilaSonsTransicao\?\.ocupada\(\)/); // tecla suprimida
  assert.match(script, /function tocarSomTransicao\(audio\)/);
  assert.match(script, /tocarSomTransicao\(audioEntrarPainel\)/);
  assert.match(script, /tocarSomTransicao\(audioEntrarFicha\)/);
  assert.match(script, /tocarSomTransicao\(audioSairFicha\)/);
  assert.match(script, /encerrarSessaoParaLogin\(audioSairPainel\)/);
  assert.match(script, /sonsCliqueInterface\.has\(audio\) && window\.FilaSonsTransicao\?\.ocupada\(\)/);
  assert.match(carregamento, /enfileirar\('abertura', sonsAbertura, \{/);
  assert.match(carregamento, /liberar\('abertura'\)/);
  // Sair não corta o som no recarregamento (teto de 4,5s) e a abertura
  // dessa tela fica sem som até depois do recarregamento.
  assert.match(script, /__saindoParaLoginSemSomAbertura = true/);
  assert.match(script, /Promise\.race\(\[somSair, new Promise\(resolve => setTimeout\(resolve, 4500\)\)\]\)/);
  // LEVE: transição é funcional, fora do conjunto de cliques suprimidos.
  assert.match(script, /sonsCliqueInterface = new Set\(\[audioTecla, audioClique, audioBotaoFicha, audioCancelarItem\]\)/);
});

test('versao fila-sons-1 em todos os lugares (atualização automática)', () => {
  assert.equal(versao.versao, '2027.01.01-radio-volume-vidro-1');
  assert.match(index, /content="2027\.01\.01-radio-volume-vidro-1"/);
  assert.match(index, /fila-sons-transicao\.js\?v=fila-sons-1/);
  assert.match(index, /script\.js\?v=radio-volume-vidro-1/);
  assert.match(index, /login-bunker\.js\?v=audio-celular-1/);
  assert.match(index, /carregamento-relogio\.js\?v=carregamento-relogio-15/);
  assert.match(sw, /2027\.01\.01-radio-volume-vidro-1/);
  assert.match(sw, /fila-sons-transicao\.js\?v=fila-sons-1/);
});
