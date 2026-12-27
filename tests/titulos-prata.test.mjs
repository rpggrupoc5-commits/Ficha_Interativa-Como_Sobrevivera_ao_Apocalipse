import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const arquivo = nome => new URL('../' + nome, import.meta.url);
const ler = nome => readFileSync(arquivo(nome), 'utf8');
const css = ler('fontes/apocalipse-display.css');
const html = ler('index.html');
const sw = ler('sw.js');

test('prata e fogo usa o WOFF2 colorido aprovado, inclusive no cache de abertura', () => {
    const caminho = 'fontes/apocalipse-prata-fogo.woff2';
    const fonte = readFileSync(arquivo(caminho));
    assert.equal(fonte.toString('ascii', 0, 4), 'wOF2');
    assert.equal(createHash('sha256').update(fonte).digest('hex'), '62340ae5410a41053cbcf16000b196846883586377869ebac42890a6f8f888de');
    assert.ok(css.includes('font-family:"Apocalipse Prata Fogo";src:url("./apocalipse-prata-fogo.woff2?v=2")'));
    assert.ok(sw.includes('./' + caminho + '?v=2'));
    const estilo = 'fontes/apocalipse-display.css?v=prata-fogo-2';
    assert.ok(html.includes(estilo) && sw.includes('./' + estilo));
    const { versao } = JSON.parse(ler('versao.json'));
    assert.ok(html.includes('name="apocalipse-versao" content="' + versao + '"'));
    assert.ok(sw.includes("var VERSAO = '" + versao + "'"));
});

test('somente os quatro títulos usam a fonte e o relógio tem coluna própria no celular', () => {
    const tags = [...html.matchAll(/<(\w+)[^>]*class="[^"]*\btitulo-fonte-colorida\b[^"]*"/g)];
    assert.deepEqual(tags.map(m => m[1]), ['h2', 'h1', 'h1', 'p']);
    assert.match(css, /h1\.titulo-fonte-colorida\{grid-area:1\/1\/2\/3/);
    assert.match(css, /p\.titulo-fonte-colorida\{grid-area:2\/1\/3\/2/);
    assert.match(css, /#relogio-widget\{grid-area:2\/2\/3\/3/);
    assert.ok(css.includes('text-wrap:balance'));
});
