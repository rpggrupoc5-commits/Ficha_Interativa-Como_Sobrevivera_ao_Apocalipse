import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const ler = caminho => readFileSync(new URL('../' + caminho, import.meta.url), 'utf8');

test('splash usa ícones novos com a logo completa, sem o ícone antigo', () => {
    const manifest = JSON.parse(ler('manifest.webmanifest'));
    // Nomes novos: o Android/Chrome guarda o splash do atalho instalado
    // pelo ícone antigo (máscara de gás recortada); trocar só a query
    // não bastava, o arquivo precisa ser outro.
    assert.deepEqual(manifest.icons.map(i => i.src), [
        'marca/icone-splash-maskable-192.png?v=splash-relogio-1',
        'marca/icone-splash-maskable-512.png?v=splash-relogio-1',
        'marca/icone-splash-192.png?v=splash-relogio-1',
        'marca/icone-splash-512.png?v=splash-relogio-1',
    ]);
    assert.ok(manifest.icons.some(i => i.purpose === 'maskable' && i.sizes === '512x512'));
    assert.ok(manifest.icons.some(i => i.purpose === 'any' && i.sizes === '512x512'));
    assert.equal(manifest.background_color, '#111210');
    assert.equal(manifest.theme_color, '#111210');
    assert.equal(manifest.name, 'Como Sobreviver ao Apocalipse');
});

test('gerador cria os ícones de splash com margem para o recorte circular', () => {
    const gerar = ler('marca/gerar-icones.py');
    assert.match(gerar, /"icone-splash-maskable-512\.png": \(512, True, 0\.68\)/);
    assert.match(gerar, /"icone-splash-512\.png": \(512, False, 0\.88\)/);
    assert.match(gerar, /image_56acee71\.png/);
});

test('versão nova dispara a atualização automática (meta e versao.json juntos)', () => {
    const index = ler('index.html');
    const versao = JSON.parse(ler('versao.json'));
    assert.equal(versao.versao, '2026.12.25-splash-relogio-1');
    assert.ok(index.includes(`<meta name="apocalipse-versao" content="${versao.versao}">`));
    assert.ok(index.includes('<link rel="manifest" href="manifest.webmanifest?v=splash-relogio-1">'));
});
