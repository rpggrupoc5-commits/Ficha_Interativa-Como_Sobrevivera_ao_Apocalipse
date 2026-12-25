import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const ler = caminho => readFileSync(new URL('../' + caminho, import.meta.url), 'utf8');
const IMG = 'https://fichacomosobreviveraoapocalipse.vercel.app/marca/compartilhamento.jpg?v=compartilhar-atualizacao-1';

test('prévia de link tem Open Graph completo com imagem absoluta', () => {
    const index = ler('index.html');
    for (const trecho of [
        '<meta name="description" content="Central do Mestre e fichas de Como Sobreviver ao Apocalipse',
        '<link rel="canonical" href="https://fichacomosobreviveraoapocalipse.vercel.app/">',
        '<meta property="og:type" content="website">',
        '<meta property="og:locale" content="pt_BR">',
        '<meta property="og:title" content="Como Sobreviver ao Apocalipse">',
        '<meta property="og:description" content="Central do Mestre e fichas',
        '<meta property="og:url" content="https://fichacomosobreviveraoapocalipse.vercel.app/">',
        `<meta property="og:image" content="${IMG}">`,
        '<meta property="og:image:type" content="image/jpeg">',
        '<meta property="og:image:width" content="1200">',
        '<meta property="og:image:height" content="630">',
        '<meta property="og:image:alt" content="Relógio do apocalipse',
    ]) assert.ok(index.includes(trecho), trecho);
});

test('Twitter/X usa a mesma imagem grande', () => {
    const index = ler('index.html');
    assert.ok(index.includes('<meta name="twitter:card" content="summary_large_image">'));
    assert.ok(index.includes(`<meta name="twitter:image" content="${IMG}">`));
    assert.ok(index.includes('<meta name="twitter:title" content="Como Sobreviver ao Apocalipse">'));
});

test('imagem de compartilhamento usa logo completa com nome e margem', () => {
    const gerar = ler('marca/gerar-icones.py');
    assert.match(gerar, /def compartilhamento\(\):/);
    assert.match(gerar, /largura, altura = 1200, 630/);
    assert.match(gerar, /lado = 440/);
    assert.ok(gerar.includes('arte = logo_completa()'));
    assert.match(gerar, /compartilhamento\(\)\.save\(MARCA \/ "compartilhamento\.jpg"/);
});

test('favicon com nome; apple e manifest continuam como estavam', () => {
    const index = ler('index.html');
    for (const tam of ['16', '32', '48', '64'])
        assert.ok(index.includes(`marca/favicon-nome-${tam}.png?v=icone-atualizacao-1`), tam);
    assert.ok(index.includes('marca/icone-180.png?v=icone-atualizacao-1'));
    assert.ok(index.includes('<link rel="manifest" href="manifest.webmanifest?v=atualizacao-automatica-1">'));
    const manifest = JSON.parse(ler('manifest.webmanifest'));
    assert.equal(manifest.icons.length, 4);
    assert.ok(manifest.icons.every(i => i.src.endsWith('?v=icone-atualizacao-1')));
});
