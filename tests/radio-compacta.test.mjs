import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const ler = c => readFileSync(new URL('../' + c, import.meta.url), 'utf8');
test('escolher estação é recolhível compacto igual Favoritos', () => {
    const html = ler('index.html');
    const overlay = html.slice(html.indexOf('id="radio-jogador-overlay"'), html.indexOf('id="trilha-jogador"'));
    assert.match(overlay, /<details class="radio-vivo-favoritos radio-jogador-escolher" data-jogador-escolher>\s*<summary>Escolher estação<\/summary>/);
    const escolher = overlay.slice(overlay.indexOf('data-jogador-escolher'), overlay.indexOf('radio-vivo-selecao'));
    for (const marca of ['data-jogador-procura', 'data-jogador-buscar', 'data-jogador-procura-status', 'data-jogador-estacoes'])
        assert.ok(escolher.includes(marca), marca);
    assert.doesNotMatch(overlay, /data-jogador-escolher[^>]*\bopen\b/);
    assert.match(overlay, /data-jogador-favoritos/);
    assert.match(html, /historia-vidro-1/);
});
test('volume fica dentro do quadrado disco/fita, até 200% e salvo', () => {
    const html = ler('index.html');
    assert.match(html, /radio-vivo-volume radio-jogador-volume[\s\S]*?Seu volume[\s\S]*?data-jogador-volume min="0" max="200"[\s\S]*?Reforço indisponível/);
    const radio = ler('radio-ao-vivo.js');
    const jogador = radio.slice(radio.indexOf('configurarRadioAoVivoJogador'));
    assert.match(jogador, /campo\('\[data-jogador-apresentacao\]'\)\.append\(campo\('\.radio-jogador-volume'\)\)/);
    assert.match(jogador, /radio-jogador-volume/);
    assert.ok(jogador.includes("contaRadio.sessao?.alterar('volume', volume.valueAsNumber)"));
    assert.match(jogador, /botaoMudo: campo\('\[data-jogador-mudo\]'\)/);
    const css = ler('walk-talk-radio.css');
    assert.match(css, /\.radio-apocalipse>\.radio-jogador-volume\{grid-column:1\/-1/);
    assert.match(css, /\.radio-jogador-escolher \.radio-vivo-estacoes\{[^}]*max-height:15rem/);
});
