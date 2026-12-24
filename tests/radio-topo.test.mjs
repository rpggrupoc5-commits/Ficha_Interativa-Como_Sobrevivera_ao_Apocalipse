import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const ler = caminho => readFileSync(new URL('../' + caminho, import.meta.url), 'utf8');

test('topo da rádio do jogador não repete Rádio Apocalipse e mantém Rádio ao vivo', () => {
    const html = ler('index.html');
    const cabecalho = html.match(/<header class="radio-jogador-cabecalho">([\s\S]*?)<\/header>/)?.[1] || '';
    assert.doesNotMatch(cabecalho, /Rádio Apocalipse|<p>/i);
    assert.match(cabecalho, /<h2 id="radio-jogador-titulo">Rádio ao vivo<\/h2>/);
    assert.match(cabecalho, /class="radio-jogador-fechar"[^>]*aria-label="Fechar rádio e voltar à ficha"/);
    assert.match(html, /walk-talk-radio\.css\?v=radio-topo-1/);
});

test('título fica centralizado com X à direita no celular e no computador', () => {
    const css = ler('walk-talk-radio.css');
    assert.match(css, /\.radio-jogador-cabecalho\{position:relative;display:flex;justify-content:center;align-items:center;min-height:44px;padding-inline:56px;/);
    assert.match(css, /\.radio-jogador-cabecalho \.radio-jogador-fechar\{position:absolute;top:0;right:0\}/);
    assert.doesNotMatch(css, /\.radio-jogador-cabecalho p\{/);
});

test('card, volume e disco/fita continuam preservados', () => {
    const html = ler('index.html');
    assert.match(html, /data-jogador-apresentacao/);
    assert.match(html, /Seu volume/);
    assert.match(ler('radio-apocalipse.js'), /Disco|Fita cassete/);
});
