import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const ler = caminho => readFileSync(new URL('../' + caminho, import.meta.url), 'utf8');

test('card da rádio tem hierarquia limpa: sinal, estação e ouvintes', () => {
    const componente = ler('radio-apocalipse.js');
    const ordem = [
        componente.indexOf('class="ra-sinal"'),
        componente.indexOf('class="ra-estacao"'),
        componente.indexOf('class="ra-ondas"'),
        componente.indexOf('class="ra-ouvintes"')
    ];
    assert.ok(ordem.every((posicao, i) => posicao >= 0 && (!i || posicao > ordem[i - 1])));
    assert.doesNotMatch(componente, /ra-frase|está no ar transmitindo/);
    assert.match(componente, /tocando: 'No ar'/);
    assert.match(componente, /desligada: 'Fora do ar'/);
    assert.match(componente, /'Sem estação no ar'/);
});

test('transmissão do Mestre preserva ouvintes e estados', () => {
    const componente = ler('radio-apocalipse.js');
    assert.match(componente, /'Mestre e ' \+ ouvintes/);
    assert.match(componente, /' jogador' : ' jogadores'\) \+ ' ouvindo'/);
    assert.match(componente, /'Mestre ouvindo'/);
    assert.match(componente, /'Transmissão ' \+ \(estado === 'pausa' \? 'pausada' : 'encerrada'\)/);
});

test('rádio própria usa linha discreta e correta em cada estado', () => {
    const radio = ler('radio-ao-vivo.js');
    assert.match(radio, /'Só você ouve neste aparelho'/);
    assert.match(radio, /'Pausada neste aparelho'/);
    assert.match(radio, /'Escolha uma estação para ouvir'/);
    assert.doesNotMatch(radio, /Só você ouvindo neste aparelho/);
    const css = ler('radio-ao-vivo.css');
    assert.match(css, /\.ra-estacao \{[^}]*margin-top: 14px;/s);
    assert.match(css, /\.ra-ouvintes \{[^}]*color: #b9b49c;[^}]*font-size: \.92rem;[^}]*font-weight: 500;/s);
    assert.doesNotMatch(css, /\.ra-frase/);
});

test('volume continua dentro do card e versão nova sai do cache', () => {
    const radio = ler('radio-ao-vivo.js');
    assert.match(radio, /campo\('\[data-jogador-apresentacao\]'\)\.append\(campo\('\.radio-jogador-volume'\)\)/);
    for (const arquivo of ['index.html', 'modulos-sessao.js', 'trilhas-radio.js', 'walk-talk-radio.js'])
        assert.match(ler(arquivo), /radio-volume-vidro-1/, arquivo);
    assert.match(radio, /radio-arte-alta-1/);
});
