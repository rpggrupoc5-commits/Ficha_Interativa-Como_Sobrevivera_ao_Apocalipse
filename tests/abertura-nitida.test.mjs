import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const index = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const js = fs.readFileSync(new URL('../carregamento-relogio.js', import.meta.url), 'utf8');
test('arte da abertura em alta resolucao (1024) embutida', () => {
  const m = index.match(/id="abertura-arte"[^>]*src="data:image\/webp;base64,([^"]+)"/);
  assert.ok(m, 'img da arte embutida');
  const buf = Buffer.from(m[1], 'base64');
  // WebP VP8X: largura/altura-1 em 24 bits little-endian nos bytes 24..29
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF');
  const w = buf.readUIntLE(24, 3) + 1, h = buf.readUIntLE(27, 3) + 1;
  assert.ok(w >= 1024 && h >= 1024, `arte ${w}x${h}, esperado >=1024`);
});
test('brilho atras da arte, sem lavagem do canvas sobre ela', () => {
  const brilho = index.indexOf('class="abertura-brilho"');
  const img = index.indexOf('id="abertura-arte"');
  const canvas = index.indexOf('id="abertura-canvas"');
  assert.ok(brilho > 0 && brilho < img && img < canvas);
  assert.match(index, /#abertura-arte\{[^}]*filter:brightness\(1\.05\) contrast\(1\.07\) saturate\(1\.14\) drop-shadow/);
  assert.doesNotMatch(js, /drawImage\(fundoCache/);
  assert.doesNotMatch(js, /createRadialGradient/);
});
test('versão da abertura e registro do service worker', () => {
  for (const f of ['index.html','atualizacao.js','sw.js','versao.json']) {
    const s = fs.readFileSync(new URL('../'+f, import.meta.url), 'utf8');
    assert.match(s, f === 'atualizacao.js' ? /fila-sons-1/ : /2027\.01\.01-radio-volume-vidro-1/, f);
  }
});
