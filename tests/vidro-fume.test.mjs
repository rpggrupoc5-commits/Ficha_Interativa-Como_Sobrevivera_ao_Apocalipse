import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ler = arquivo => readFileSync(new URL('../' + arquivo, import.meta.url), 'utf8');
const css = ler('vidro-fume.css');

test('a folha de vidro carregada pela ficha está no cache com a mesma versão', () => {
    const links = [...ler('index.html').matchAll(/href="(vidro-fume[.]css[?]v=[^"]+)"/g)];
    assert.equal(links.length, 1);
    assert.ok(ler('sw.js').includes("'./" + links[0][1] + "'"));
});

test('a superfície decorativa não intercepta toques nem aplica blur no modo leve', () => {
    const [reserva, completo] = css.split('@supports');
    assert.match(reserva, /pointer-events:\s*none/);
    assert.doesNotMatch(reserva, /backdrop-filter\s*:/);
    assert.match(completo, /data-desempenho="completo"/);
    assert.match(completo, /backdrop-filter:\s*blur\(2px\)/);
    assert.doesNotMatch(css, /@import|url\(|animation\s*:/);
});
