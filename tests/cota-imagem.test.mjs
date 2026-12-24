import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { POR_LOCAL } = require('../lib/cota-imagem.js');
const script = readFileSync(new URL('../script.js', import.meta.url), 'utf8');
const lib = readFileSync(new URL('../lib/cota-imagem.js', import.meta.url), 'utf8');
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('jogador gera só 1 imagem por IA em cada espaço', () => {
    assert.equal(POR_LOCAL, 1);
    assert.match(lib, /já usou a tentativa da janela de 12 horas/);
    assert.doesNotMatch(lib, /duas tentativas/);
});

test('interface mostra o limite de 1 tentativa', () => {
    assert.match(script, /restantes neste espaço: ' \+ restantesLocal \+ ' de 1\.'/);
    assert.match(script, /limite de 1 tentativa a cada 12 horas/);
    assert.match(script, /retrato tem 1 tentativa a cada 12 horas/);
    assert.doesNotMatch(script, /de 2\.'|2 tentativas a cada 12 horas/);
    assert.match(index, /script\.js\?v=armaduras-personalizadas-1/);
});

test('upload e extras do Mestre continuam existindo', () => {
    assert.match(script, /AJUDA_UPLOAD_IA/);
    assert.match(lib, /ficha\.extras = estado\.extras - 1/);
});
