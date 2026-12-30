import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const ler = caminho => readFileSync(new URL('../' + caminho, import.meta.url), 'utf8');

test('logo exata de Campos, fundo transparente sem quadrado preto', () => {
    const gerar = ler('marca/gerar-icones.py').replaceAll('\r\n', '\n');
    assert.match(gerar, /image_56acee71\.png/);
    assert.match(gerar, /sem\s*\n?\s*modificação|sem modificar/);
    assert.ok(gerar.includes('if not (maskable or apple):\n        return arte'));
    assert.ok(gerar.includes('img.paste(arte, (pos, pos), arte)'));
    assert.ok(gerar.includes('return icone(tamanho)'));
});

test('index e manifest com cache bust do ícone transparente', () => {
    const index = ler('index.html');
    for (const tam of ['16', '32', '48', '64'])
        assert.ok(index.includes(`marca/favicon-nome-${tam}.png?v=icone-cheio-1`), tam);
    assert.ok(index.includes('marca/icone-180.png?v=icone-cheio-1'));
    const manifest = JSON.parse(ler('manifest.webmanifest'));
    assert.ok(manifest.icons.every(i => i.src.endsWith('?v=icone-cheio-1')));
});
