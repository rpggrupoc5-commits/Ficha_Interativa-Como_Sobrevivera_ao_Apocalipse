import { test } from 'node:test';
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
  assert.match(fonte, /performance\.now\(\) - ultimoDesenho > 300/);
  assert.match(fonte, /progInteiro !== ultimoProgBarra/);
});

test('abertura preserva minimo de 3s, nome e versao nova', () => {
  assert.match(fonte, /MINIMO_MS = 3000/);
  assert.match(index, /carregamento-relogio\.js\?v=carregamento-relogio-12/);
});
