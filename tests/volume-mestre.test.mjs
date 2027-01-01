import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const ler = c => readFileSync(new URL('../' + c, import.meta.url), 'utf8');

test('volume do Mestre dentro do card disco/fita igual ao jogador', () => {
    const html = ler('index.html');
    const mestre = html.slice(html.indexOf('id="gm-painel-radio-ao-vivo"'), html.indexOf('id="gm-painel-jogadores"'));
    assert.match(mestre, /radio-vivo-volume radio-mestre-volume[\s\S]*?Seu volume[\s\S]*?data-vivo-monitor-volume-valor[\s\S]*?data-vivo-monitor-mudo[\s\S]*?data-vivo-monitor-volume min="0" max="200"[\s\S]*?Reforço indisponível/);
    assert.match(html, /radio-ao-vivo\.css\?v=radio-volume-vidro-1/);
    const script = ler('modulos-sessao.js');
    assert.match(script, /radio-ao-vivo\.js\?v=radio-volume-vidro-1/);
    const radio = ler('radio-ao-vivo.js');
    assert.match(radio, /montarRadioApocalipse\(resumoNoAr, \{ aoEscolher: escolherAnimacao \}\)/);
    assert.match(radio, /resumoNoAr\.append\(campo\('\.radio-mestre-volume'\)\)/);
    assert.match(radio, /entradaVolume: volume, botaoMudo: campo\('\[data-vivo-monitor-mudo\]'\)/);
    const css = ler('radio-ao-vivo.css');
    assert.match(css, /#gm-painel-radio-ao-vivo \.radio-apocalipse > \.radio-mestre-volume \{[^}]*grid-column: 1 \/ -1/);
    assert.match(css, /@media \(max-width: 640px\) \{[^}]*\.radio-mestre-volume \{ margin: 0 10px 12px; \}/);
});

test('transmissão, ouvintes e emissoras compactas preservados', () => {
    const html = ler('index.html');
    const mestre = html.slice(html.indexOf('id="gm-painel-radio-ao-vivo"'), html.indexOf('id="gm-painel-jogadores"'));
    for (const marca of ['data-vivo-favoritos', 'data-vivo-escolher', 'data-vivo-publico', 'data-vivo-jogadores', 'data-vivo-transmitir', 'data-vivo-parar'])
        assert.ok(mestre.includes(marca), marca);
    const radio = ler('radio-ao-vivo.js');
    assert.match(radio, /ouvintes: transmissao\.size/);
    assert.match(radio, /compactarEmissoras\(\[painelFavoritos, painelEscolher\]\)/);
});
