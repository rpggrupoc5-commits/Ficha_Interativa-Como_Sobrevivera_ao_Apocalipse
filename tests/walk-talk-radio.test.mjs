import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const ler = caminho => readFileSync(new URL('../' + caminho, import.meta.url), 'utf8');
test('aba e título do jogador são Walk Talk, com widget vitrola da Rádio', () => {
    const html = ler('index.html');
    assert.match(html, /data-abrigo-tab="radio"[^>]*>.*<span>Walk Talk<\/span>/s);
    assert.match(html, /aria-label="Walk Talk">\s*<div class="walk-talk-cabecalho">/);
    assert.match(html, /class="walk-talk-radio-botao" data-radio-overlay-abrir[^>]*aria-label="Rádio"[^>]*title="Rádio"><span class="walk-talk-radio-nome" aria-hidden="true">Rádio<\/span>/);
    const css = ler('walk-talk-radio.css');
    assert.match(css, /\.walk-talk-radio-botao\{[^}]*background:transparent url\("data:image\/webp;base64,/);
    assert.match(css, /\.walk-talk-cabecalho\{[^}]*padding:clamp\(\.85rem/);
    assert.match(css, /\.walk-talk-radio-nome\{position:absolute;left:53%;top:20\.5%/);
    assert.match(css, /@media\(max-width:640px\)\{\.walk-talk-cabecalho\{gap:\.55rem;padding:\.85rem \.65rem \.3rem\}\.walk-talk-radio-botao\{width:clamp\(96px,31vw,124px\)\}/);
    assert.match(html, /id="radio-jogador-overlay"[^>]*role="dialog"[^>]*hidden/);
    assert.match(html, /Rádio ao vivo/);
});
test('overlay é a rádio própria do jogador: catálogo, favoritos, disco/fita', () => {
    const html = ler('index.html');
    for (const marca of ['data-jogador-apresentacao', 'data-jogador-favoritos', 'data-jogador-procura',
        'data-jogador-estacoes', 'data-jogador-tocar', 'data-jogador-parar', 'data-jogador-volume',
        'data-jogador-mudo'])
        assert.ok(html.includes(marca), marca);
    assert.doesNotMatch(html, /data-radio-overlay-slot|data-radio-overlay-vazia/);
    assert.match(html, /Esta rádio é sua: você escolhe a emissora e, se quiser, pode favoritá-la, mas só você ouve\. Ela toca somente nesta tela — ao fechar e voltar à ficha, o som para\./);
    assert.doesNotMatch(html, /Esta rádio é só sua|favorita-la/);
    const radio = ler('radio-ao-vivo.js');
    assert.match(radio, /export function configurarRadioAoVivoJogador/);
    assert.match(radio, /radio-jogador-favoritos-v1/);
    assert.match(radio, /radio-jogador-animacao/);
    assert.match(radio, /\/api\/radio-browser\?/);
    assert.match(radio, /Só você ouvindo neste aparelho/);
    // Sem transmissão: a função do jogador não publica sinal para ninguém.
    const jogador = radio.slice(radio.indexOf('configurarRadioAoVivoJogador'));
    assert.doesNotMatch(jogador, /publicar|GRUPO_RADIO_AO_VIVO|salvarFavorito/);
});
test('rádio do jogador para ao fechar e retoma a última emissora ao reabrir', () => {
    const radio = ler('radio-ao-vivo.js');
    const jogador = radio.slice(radio.indexOf('configurarRadioAoVivoJogador'));
    assert.match(jogador, /fechar\(\) \{[^}]*pararRadio\(player\.ouvindo\(\)/s);
    assert.match(jogador, /player\.atualizar\(null\)/);
    assert.match(jogador, /retomarAoAbrir && selecionada && !tocando\) ouvir\(selecionada\)/);
    const overlay = ler('walk-talk-radio.js');
    assert.match(overlay, /configurarRadioAoVivoJogador\(overlay\)/);
    assert.match(overlay, /radio\.abrir\(\)/);
    assert.match(overlay, /radio\.fechar\(\)/);
    assert.match(overlay, /CustomEvent\('radio-jogador-overlay'/);
});
test('transmissão do Mestre continua na ficha e pausa só com a rádio própria aberta', () => {
    const trilhas = ler('trilhas-radio.js');
    assert.doesNotMatch(trilhas, /destinoRadio\.append/);
    assert.match(trilhas, /const proxima = radioOverlayAberta \? null : sinalRadioAtual/);
    assert.match(trilhas, /if \(!radioOverlayAberta\) playerRadio\?\.ouvirComInteracao\(\)/);
});
