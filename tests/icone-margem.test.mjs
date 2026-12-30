import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const ler = caminho => readFileSync(new URL('../' + caminho, import.meta.url), 'utf8');

test('enquadramento integral e adaptativo dentro do raio seguro', () => {
    const gerar = ler('marca/gerar-icones.py');
    assert.ok(gerar.includes('lado = round(tamanho * 0.81) if maskable else tamanho'));
    for (const n of [96, 192, 512]) {
        const lado = Math.round(n * 0.81);
        const desvio = (n - lado) % 2 * Math.SQRT1_2;
        assert.ok(lado * 371 / 768 + desvio <= n * 0.4);
    }
    assert.ok(gerar.includes('"icone-180.png": (180, False, True)'));
});

test('apple e manifest usam a versão com margem; favicon usa logo com nome', () => {
    const index = ler('index.html');
    for (const tam of ['16', '32', '48', '64'])
        assert.ok(index.includes(`marca/favicon-nome-${tam}.png?v=icone-cheio-1`), tam);
    assert.ok(index.includes('marca/icone-180.png?v=icone-cheio-1'));
    const manifest = JSON.parse(ler('manifest.webmanifest'));
    assert.equal(manifest.icons.length, 6);
    assert.ok(manifest.icons.every(i => i.src.endsWith('?v=icone-cheio-1')));
    assert.ok(manifest.icons.some(i => i.purpose === 'maskable' && i.sizes === '512x512'));
});
