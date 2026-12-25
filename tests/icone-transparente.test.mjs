import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const ler = caminho => readFileSync(new URL('../' + caminho, import.meta.url), 'utf8');

test('logo exata de Campos, fundo transparente sem quadrado preto', () => {
    const gerar = ler('marca/gerar-icones.py');
    assert.match(gerar, /image_56acee71\.png/);
    assert.match(gerar, /sem\s*\n?\s*modificação|sem modificar/);
    // Favicon e ícones comuns/Apple: RGBA transparente, sem convert RGB.
    assert.match(gerar, /fundo = FUNDO \+ \(255,\) if maskable else \(0, 0, 0, 0\)/);
    assert.match(gerar, /Image\.new\("RGBA", \(tamanho, tamanho\), \(0, 0, 0, 0\)\)/);
    assert.ok(!gerar.includes('return img.convert("RGB")\n\n\ndef favicon'));
    // Só maskable mantém fundo (forma recortada do Android exige).
    assert.match(gerar, /0\.76 if maskable else 0\.88/);
});

test('index e manifest com cache bust do ícone transparente', () => {
    const index = ler('index.html');
    for (const tam of ['16', '32', '48', '64'])
        assert.ok(index.includes(`marca/favicon-nome-${tam}.png?v=icone-transparente-1`), tam);
    assert.ok(index.includes('marca/icone-180.png?v=icone-transparente-1'));
    const manifest = JSON.parse(ler('manifest.webmanifest'));
    assert.ok(manifest.icons.every(i => i.src.endsWith('?v=icone-transparente-1')));
});
