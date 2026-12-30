import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const manifest = JSON.parse(
    await readFile(new URL('../manifest.webmanifest', import.meta.url), 'utf8')
);
const index = await readFile(new URL('../index.html', import.meta.url), 'utf8');

test('manifest tem ícones maskable 96, 192 e 512 e mantém os any', () => {
    const porFinalidade = finalidade =>
        manifest.icons.filter(icone => icone.purpose === finalidade);
    assert.deepEqual(
        porFinalidade('maskable').map(icone => icone.sizes).sort(),
        ['192x192', '512x512', '96x96']
    );
    assert.deepEqual(
        porFinalidade('any').map(icone => icone.sizes).sort(),
        ['192x192', '512x512', '96x96']
    );
    assert.equal(manifest.icons.length, 6);
    // A Vercel gera os PNGs no build. O parâmetro de versão não faz parte do nome.
    for (const icone of manifest.icons) {
        assert.equal(icone.type, 'image/png');
        const tamanho = icone.sizes.split('x')[0];
        const prefixo = icone.purpose === 'maskable' ? 'maskable-' : '';
        const arquivo = 'marca/icone-abertura-' + prefixo + tamanho + '.png';
        assert.ok(icone.src.startsWith(arquivo));
        assert.match(icone.src.slice(arquivo.length), /^\?v=[\w-]+$/);
    }
});

test('fundo da abertura do celular combina com o fundo da abertura animada', () => {
    assert.equal(manifest.background_color, '#111210');
    assert.equal(manifest.theme_color, '#111210');
    assert.match(index, /<meta name="theme-color" content="#111210">/);
    assert.match(index, /#tela-abertura \{[^}]*#111210/s);
});

test('abertura usa a arte incorporada e o relógio com suporte ao modo LEVE', async () => {
    const controlador = await readFile(new URL('../carregamento-relogio.js', import.meta.url), 'utf8');
    const inicio = index.indexOf('id="tela-abertura"');
    assert.ok(inicio >= 0);
    const abertura = index.slice(inicio, index.indexOf('id="tela-transicao"', inicio));
    assert.match(abertura, /<img id="abertura-arte"[^>]*src="data:image\/webp;base64,UklGR/);
    assert.match(abertura, /<canvas id="abertura-canvas"/);
    assert.match(abertura, /<script src="carregamento-relogio\.js\?v=[\w-]+"/);
    assert.match(controlador, /desempenho-v1:/);
    assert.match(controlador, /prefers-reduced-motion: reduce/);
    assert.match(controlador, /tela\.classList\.toggle\('abertura-leve', leve\)/);
});
