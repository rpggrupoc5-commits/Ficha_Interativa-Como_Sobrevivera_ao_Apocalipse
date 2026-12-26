import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const ler = caminho => readFileSync(new URL('../' + caminho, import.meta.url), 'utf8');

test('splash do sistema minimizado: ícone any pequeno e transparente', () => {
    const manifest = JSON.parse(ler('manifest.webmanifest'));
    assert.deepEqual(manifest.icons.map(i => i.src), [
        'marca/icone-abertura-maskable-192.png?v=abertura-direta-1',
        'marca/icone-abertura-maskable-512.png?v=abertura-direta-1',
        'marca/icone-abertura-192.png?v=abertura-direta-1',
        'marca/icone-abertura-512.png?v=abertura-direta-1',
    ]);
    // Fundo do splash = fundo da animação: sem salto de cor.
    assert.equal(manifest.background_color, '#111210');
    assert.equal(manifest.theme_color, '#111210');
    assert.equal(manifest.name, 'Como Sobreviver ao Apocalipse');
});

test('gerador: any a 28% transparente, maskable a 52% nome inteiro', () => {
    const gerar = ler('marca/gerar-icones.py');
    assert.match(gerar, /"icone-abertura-maskable-512\.png": \(512, True, 0\.52\)/);
    assert.match(gerar, /"icone-abertura-512\.png": \(512, False, 0\.28\)/);
    assert.match(gerar, /image_56acee71\.png/);
});

test('versão nova dispara a atualização automática (meta e versao.json juntos)', () => {
    const index = ler('index.html');
    const versao = JSON.parse(ler('versao.json'));
    assert.equal(versao.versao, '2026.12.25-som-abertura-auto-1');
    assert.ok(index.includes(`<meta name="apocalipse-versao" content="${versao.versao}">`));
    assert.ok(index.includes('<link rel="manifest" href="manifest.webmanifest?v=abertura-direta-1">'));
});
