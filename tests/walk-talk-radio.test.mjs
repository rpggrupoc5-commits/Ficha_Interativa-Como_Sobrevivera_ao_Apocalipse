import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const ler = caminho => readFileSync(new URL('../' + caminho, import.meta.url), 'utf8');
test('Rádio é aba da ficha ao lado do Walk Talk, sem vitrola no topo', () => {
    const html = ler('index.html');
    const nav = html.slice(html.indexOf('<nav class="abrigo-tabs"'), html.indexOf('</nav>', html.indexOf('<nav class="abrigo-tabs"')));
    assert.equal((nav.match(/<button /g) || []).length, 10);
    assert.match(nav, /data-abrigo-tab="radio"[^>]*>.*<span>Walk Talk<\/span><\/button>\s*<button type="button" data-radio-overlay-abrir[^>]*aria-controls="radio-jogador-overlay"[^>]*><i class="fa-solid fa-radio"[^>]*><\/i><span>Rádio<\/span><\/button>/s);
    assert.doesNotMatch(html, /walk-talk-radio-botao|walk-talk-cabecalho|walk-talk-radio-nome/);
    const css = ler('walk-talk-radio.css');
    assert.doesNotMatch(css, /walk-talk-radio-botao|data:image\/webp/);
    const fichaCss = ler('ficha-abrigo.css');
    assert.match(fichaCss, /grid-template-columns: repeat\(5, minmax\(0, 1fr\)\)/);
    assert.match(html, /id="radio-jogador-overlay"[^>]*role="dialog"[^>]*hidden/);
    assert.match(html, /radio-volume-vidro-1/);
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
    assert.match(radio, /Só você ouve neste aparelho/);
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
    assert.match(overlay, /abrir\.setAttribute\('aria-pressed', 'true'\)/);
    assert.match(overlay, /abaAnterior\?\.setAttribute\('aria-pressed', 'true'\)/);
});
test('transmissão do Mestre continua na ficha e pausa só com a rádio própria aberta', () => {
    const trilhas = ler('trilhas-radio.js');
    assert.doesNotMatch(trilhas, /destinoRadio\.append/);
    assert.match(trilhas, /const proxima = radioOverlayAberta \? null : sinalRadioAtual/);
    assert.match(trilhas, /if \(!radioOverlayAberta\) playerRadio\?\.ouvirComInteracao\(\)/);
});
