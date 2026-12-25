import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const index = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const js = fs.readFileSync(new URL('../carregamento-relogio.js', import.meta.url), 'utf8');
test('arte completa vem como img na tela, antes do canvas', () => {
  const img = index.indexOf('id="abertura-arte"');
  const canvas = index.indexOf('id="abertura-canvas"');
  assert.ok(img > 0 && img < canvas);
  assert.match(index, /id="abertura-arte"[^>]*fetchpriority="high"[^>]*decoding="sync"[^>]*src="data:image\/webp;base64,/);
  assert.match(index, /#abertura-arte\{position:absolute/);
});
test('sem circulo amarelo vazio na primeira pintura', () => {
  assert.match(js, /getElementById\('abertura-arte'\)/);
  assert.match(js, /arte\.complete && arte\.naturalWidth > 0/);
  assert.match(js, /tentativasArte < 3/);
  // reserva detalhada so apos falha definitiva, nome claro
  assert.match(js, /arte && !arteFalhou/);
  assert.match(js, /fillStyle = '#f5ecd9'/);
  assert.doesNotMatch(js, /var ARTE =/);
});
