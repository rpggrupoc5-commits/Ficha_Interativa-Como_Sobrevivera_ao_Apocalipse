import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const ler = caminho => readFileSync(new URL('../' + caminho, import.meta.url), 'utf8');

test('abertura nativa usa os mesmos ícones grandes da instalação', () => {
    const manifest = JSON.parse(ler('manifest.webmanifest'));
    assert.deepEqual(manifest.icons.map(i => i.src), [
        'marca/icone-abertura-maskable-96.png?v=icone-cheio-1',
        'marca/icone-abertura-maskable-192.png?v=icone-cheio-1',
        'marca/icone-abertura-maskable-512.png?v=icone-cheio-1',
        'marca/icone-abertura-96.png?v=icone-cheio-1',
        'marca/icone-abertura-192.png?v=icone-cheio-1',
        'marca/icone-abertura-512.png?v=icone-cheio-1',
    ]);
    // Fundo do splash = fundo da animação: sem salto de cor.
    assert.equal(manifest.background_color, '#111210');
    assert.equal(manifest.theme_color, '#111210');
    assert.equal(manifest.name, 'Como Sobreviver ao Apocalipse');
});

test('atalhos mantêm a identidade e a URL de abertura', () => {
    const m = JSON.parse(ler('manifest.webmanifest'));
    assert.equal(m.short_name, 'Apocalipse');
    assert.equal(m.id, './');
    assert.equal(m.start_url, './');
    assert.equal(m.scope, './');
});

test('versão nova dispara a atualização automática (meta e versao.json juntos)', () => {
    const index = ler('index.html');
    const versao = JSON.parse(ler('versao.json'));
    assert.equal(versao.versao, '2027.01.01-radio-volume-vidro-1');
    assert.ok(index.includes(`<meta name="apocalipse-versao" content="${versao.versao}">`));
    assert.ok(index.includes('<link rel="manifest" href="manifest.webmanifest?v=icone-cheio-1">'));
});
