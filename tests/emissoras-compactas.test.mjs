import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const ler = c => readFileSync(new URL('../' + c, import.meta.url), 'utf8');
test('Emissoras do Mestre: Favoritos e Escolher estação compactos fechados', () => {
    const html = ler('index.html');
    const painel = html.slice(html.indexOf('id="gm-painel-radio-ao-vivo"'), html.indexOf('id="radio-vivo-transmissao"'));
    assert.match(painel, /<details class="radio-vivo-favoritos" data-vivo-favoritos>\s*<summary>Favoritos<\/summary>/);
    assert.match(painel, /<details class="radio-vivo-favoritos radio-vivo-escolher" data-vivo-escolher>\s*<summary>Escolher estação<\/summary>/);
    const escolher = painel.slice(painel.indexOf('data-vivo-escolher'));
    for (const marca of ['data-vivo-procura', 'data-vivo-buscar', 'data-vivo-procura-status', 'data-vivo-estacoes'])
        assert.ok(escolher.includes(marca), marca);
    assert.doesNotMatch(painel, /data-vivo-(favoritos|escolher)[^>]*\bopen\b/);
    const versao = JSON.parse(ler('versao.json')).versao.slice(11);
    assert.ok(versao && html.includes('radio-ao-vivo.css?v=' + versao));
});
test('abrir uma linha fecha a outra, Mestre e jogador, lista com rolagem interna', () => {
    const radio = ler('radio-ao-vivo.js');
    assert.match(radio, /function compactarEmissoras\(paineis\)/);
    assert.match(radio, /painel\.open = false/);
    assert.match(radio, /outro\.open = false/);
    assert.match(radio, /compactarEmissoras\(\[painelFavoritos, painelEscolher\]\)/g);
    assert.equal((radio.match(/compactarEmissoras\(\[painelFavoritos, painelEscolher\]\)/g) || []).length, 2);
    const css = ler('radio-ao-vivo.css');
    assert.match(css, /\.radio-vivo-favoritos > summary {[^}]*min-height: 44px/);
    assert.match(css, /\.radio-vivo-favoritos \.radio-vivo-estacoes {[^}]*max-height: 15rem/);
    assert.match(css, /\.radio-vivo-estacoes {[^}]*overflow: auto/);
});
