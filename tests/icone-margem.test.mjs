import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const ler = caminho => readFileSync(new URL('../' + caminho, import.meta.url), 'utf8');

test('ícone tem margem: maskable dentro da zona segura e comum com respiro', () => {
    const gerar = ler('marca/gerar-icones.py');
    assert.match(gerar, /0\.76 if maskable else 0\.88/);
    assert.match(gerar, /"icone-16\.png": \(16, False\)/);
    assert.match(gerar, /"icone-48\.png": \(48, False\)/);
    assert.match(gerar, /"icone-maskable-512\.png": \(512, True\)/);
});

test('favicon, apple e manifest usam a versão com margem', () => {
    const index = ler('index.html');
    for (const tam of ['16', '32', '48'])
        assert.ok(index.includes(`marca/icone-${tam}.png?v=icone-margem-1`), tam);
    assert.ok(index.includes('marca/icone-180.png?v=icone-margem-1'));
    const manifest = JSON.parse(ler('manifest.webmanifest'));
    assert.equal(manifest.icons.length, 4);
    assert.ok(manifest.icons.every(i => i.src.endsWith('?v=icone-margem-1')));
    assert.ok(manifest.icons.some(i => i.purpose === 'maskable' && i.sizes === '512x512'));
});
