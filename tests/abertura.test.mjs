import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const manifest = JSON.parse(
    await readFile(new URL('../manifest.webmanifest', import.meta.url), 'utf8')
);
const index = await readFile(new URL('../index.html', import.meta.url), 'utf8');

test('manifest tem ícones maskable 192 e 512 e mantém os any', () => {
    const porFinalidade = finalidade =>
        manifest.icons.filter(icone => icone.purpose === finalidade);
    assert.deepEqual(
        porFinalidade('maskable').map(icone => icone.sizes).sort(),
        ['192x192', '512x512']
    );
    assert.deepEqual(
        porFinalidade('any').map(icone => icone.sizes).sort(),
        ['192x192', '512x512']
    );
    for (const icone of manifest.icons) {
        assert.equal(icone.type, 'image/png');
        assert.match(icone.src, /^marca\/icone-[\w-]+\.png$/);
    }
});

test('fundo da abertura do celular combina com o fundo da abertura animada', () => {
    assert.equal(manifest.background_color, '#111210');
    assert.equal(manifest.theme_color, '#111210');
    assert.match(index, /<meta name="theme-color" content="#111210">/);
    assert.match(index, /#tela-abertura \{[^}]*#111210/s);
});

test('abertura animada é curta, pulável, sem som e respeita o modo leve', () => {
    assert.match(index, /id="tela-abertura"/);
    assert.match(index, /marca\/cabecalho-1408\.jpg/);
    assert.match(index, /setTimeout\(fechar, 1500\)/);
    assert.match(index, /addEventListener\('pointerdown', fechar\)/);
    assert.match(index, /desempenho-v1:/);
    assert.match(index, /prefers-reduced-motion/);
    const inicio = index.indexOf('id="tela-abertura"');
    const abertura = index.slice(inicio, index.indexOf('</script>', inicio));
    assert.doesNotMatch(abertura, /<audio|\.mp3/);
});
