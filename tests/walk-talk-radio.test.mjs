import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const ler = caminho => readFileSync(new URL('../' + caminho, import.meta.url), 'utf8');
test('aba e título do jogador são Walk Talk, com botão Rádio →', () => {
    const html = ler('index.html');
    assert.match(html, /data-abrigo-tab="radio"[^>]*>.*<span>Walk Talk<\/span>/s);
    assert.match(html, /aria-label="Walk Talk">\s*<div class="walk-talk-cabecalho">/);
    assert.match(html, /data-radio-overlay-abrir[^>]*>Rádio <span[^>]*>→<\/span>/);
    assert.match(html, /id="radio-jogador-overlay"[^>]*role="dialog"[^>]*hidden/);
    assert.match(html, /Rádio ao vivo/);
});
test('rádio do jogador só toca com overlay aberto e para ao fechar', () => {
    const trilhas = ler('trilhas-radio.js');
    assert.match(trilhas, /let radioOverlayAberta = false/);
    assert.match(trilhas, /const proxima = radioOverlayAberta \? sinalRadioAtual : null/);
    assert.match(trilhas, /playerRadio\?\.atualizar\(proxima\)/);
    assert.match(trilhas, /if \(radioOverlayAberta\) playerRadio\?\.ouvirComInteracao\(\)/);
    assert.doesNotMatch(trilhas, /playerRadio\.atualizar\(estacao\)/);
    const overlay = ler('walk-talk-radio.js');
    assert.match(overlay, /CustomEvent\('radio-jogador-overlay'/);
    assert.match(overlay, /definirAberta\(false\)/);
});
test('recepção disco/fita vai para overlay, sem seletor do jogador', () => {
    const trilhas = ler('trilhas-radio.js');
    assert.match(trilhas, /destinoRadio\.append\(radio\)/);
    assert.doesNotMatch(trilhas, /aoEscolher/);
});
