import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const ler = caminho => readFileSync(new URL('../' + caminho, import.meta.url), 'utf8');

test('favicon usa logo completa com nome, margem segura, todos os tamanhos', () => {
    const gerar = ler('marca/gerar-icones.py');
    assert.match(gerar, /def favicon\(tamanho\):/);
    assert.match(gerar, /arte = logo_completa\(\)/);
    assert.ok(gerar.includes('return icone(tamanho)'));
    assert.match(gerar, /for tamanho in \(16, 32, 48, 64\):/);
    assert.match(gerar, /favicon-nome-\{tamanho\}\.png/);
    assert.ok(gerar.includes('Image.Resampling.LANCZOS'));
    assert.match(gerar, /def compartilhamento\(\):/);
});

test('index aponta favicons novos com cache bust, sem icone sem nome', () => {
    const index = ler('index.html');
    for (const tam of ['16', '32', '48', '64'])
        assert.ok(index.includes(`marca/favicon-nome-${tam}.png?v=icone-cheio-1`), tam);
    assert.ok(!index.includes('marca/icone-16.png'));
    assert.ok(!index.includes('marca/icone-32.png'));
    assert.ok(!index.includes('marca/icone-48.png'));
    assert.ok(index.includes('marca/icone-180.png?v=icone-cheio-1'));
});
