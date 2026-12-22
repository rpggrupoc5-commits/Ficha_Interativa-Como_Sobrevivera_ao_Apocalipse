import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const ler = caminho => readFileSync(new URL('../' + caminho, import.meta.url), 'utf8');
const fonte = ler('radio-ao-vivo.js');
const inicio = fonte.indexOf('export const GRUPO_RADIO_AO_VIVO');
const fim = fonte.indexOf('function registrarEscuta');
const ambiente = vm.createContext({ URL });
vm.runInContext(fonte.slice(inicio, fim).replaceAll('export ', ''), ambiente);

const estacao = {
    id: '123e4567-e89b-12d3-a456-426614174000', nome: 'Smooth Jazz Lounge',
    url: 'https://radio.exemplo.com/stream', pais: 'Brasil', regiao: '', codec: 'MP3'
};
const registro = (uid, dados, ms = 1) => ({
    id: 'r' + uid + ms, senderUid: 'MESTRE', grupoId: 'radio_ao_vivo_v1',
    recipientUid: uid, criadoEmMs: ms, texto: JSON.stringify(dados)
});

test('sinal carrega animação escolhida e quantidade de ouvintes', () => {
    const sinais = ambiente.sinaisRadioAoVivo([
        registro('jogador1', { ...estacao, animacao: 'fita', ouvintes: 9 }),
        registro('jogador2', { ...estacao, animacao: 'disco', ouvintes: 9 })
    ]);
    assert.equal(sinais.get('jogador1').animacao, 'fita');
    assert.equal(sinais.get('jogador1').ouvintes, 9);
    assert.equal(sinais.get('jogador2').animacao, 'disco');
});

test('animação ou ouvintes inválidos não quebram a estação', () => {
    const sinal = ambiente.validarEstacaoRadio({ ...estacao, animacao: 'neon', ouvintes: 9999 });
    assert.equal(sinal.nome, estacao.nome);
    assert.equal(sinal.animacao, undefined);
    assert.equal(sinal.ouvintes, undefined);
});

test('sinal antigo sem animação continua válido', () => {
    const sinais = ambiente.sinaisRadioAoVivo([registro('jogador1', estacao)]);
    assert.equal(sinais.get('jogador1').nome, estacao.nome);
    assert.equal(sinais.get('jogador1').animacao, undefined);
});

test('Mestre escolhe e republica aos mesmos destinatários; jogador não tem seletor', () => {
    assert.match(fonte, /montarRadioApocalipse\(resumoNoAr, \{ aoEscolher: escolherAnimacao \}\)/);
    assert.match(fonte, /jogadores\.filter\(jogador => transmissao\.has\(jogador\.uid\)\)/);
    assert.match(fonte, /await publicar\(ativa, ouvintes, nova\)/);
    const trilhas = ler('trilhas-radio.js');
    assert.match(trilhas, /montarRadioApocalipse\(\s*radio\.querySelector\('\[data-radio-apocalipse-jogador\]'\)\)/);
    assert.doesNotMatch(trilhas, /aoEscolher/);
});

test('animação segue estado real e modo LEVE da conta', () => {
    for (const estado of ['tocando', 'carregando', 'pausa', 'desligada'])
        assert.match(fonte, new RegExp("aoEstado\\('" + estado + "'\\)"));
    const componente = ler('radio-apocalipse.js');
    assert.match(componente, /acompanharDesempenho/);
    assert.match(componente, /palcoLeve/);
    assert.match(componente, /Rádio Apocalipse está no ar transmitindo:/);
    assert.doesNotMatch(componente, /BroadcastChannel|Smooth Jazz Lounge/);
});

test('versão nova nos arquivos alterados', () => {
    for (const arquivo of ['index.html', 'script.js', 'trilhas-radio.js', 'radio-ao-vivo.js'])
        assert.match(ler(arquivo), /radio-apocalipse-3/, arquivo);
});

test('palco responsivo: canvas absoluto e câmera enquadrando a cena inteira', () => {
    const css = ler('radio-ao-vivo.css');
    assert.match(css, /\.ra-palco \{[^}]*aspect-ratio: 1108 \/ 697;[^}]*overflow: hidden;/s);
    assert.match(css, /\.ra-palco canvas \{[^}]*position: absolute; inset: 0;/s);
    assert.match(css, /@media \(max-width: 640px\) \{[\s\S]*\.ra-palco \{ width: 100%; max-width: 520px; \}/);
    const componente = ler('radio-apocalipse.js');
    assert.match(componente, /camera\.aspect = largura \/ altura;/);
    assert.match(componente, /camera\.updateProjectionMatrix\(\);/);
    // Mesma conta do componente: cena de 980x620 cabe centrada no palco
    // de celular estreito a monitor grande, sem corte.
    const tangente = Math.tan(24 * Math.PI / 360);
    for (const largura of [280, 320, 360, 414, 640, 768, 1024, 1440]) {
        const altura = largura * 697 / 1108;
        const aspecto = largura / altura;
        const z = Math.max(620 / 2 / tangente, 980 / 2 / (tangente * aspecto)) * 1.04;
        assert.ok(2 * z * tangente >= 620, 'altura em ' + largura);
        assert.ok(2 * z * tangente * aspecto >= 980, 'largura em ' + largura);
    }
});

test('vinheta toca ao começar e repete a cada 30 minutos de música', () => {
    assert.match(fonte, /VINHETA_INTERVALO_MS = 30 \* 60 \* 1000/);
    assert.match(fonte, /vinhetaPendente = Boolean\(estacao\)/);
    assert.match(fonte, /if \(vinhetaPendente\) void tocarVinheta\(\);/);
    assert.match(fonte, /musicaTransmitidaMs \+= agora - ultimoMarcoMusica/);
    assert.match(fonte, /reproduzindo && !audio\.paused/);
    // Mesma estação republicada (animação/ouvintes) não reinicia nem duplica.
    assert.match(fonte, /if \(estacao\?\.url === proxima\?\.url\) return;/);
});

test('vinheta acompanha volume, pausa, desligar e bloqueio de autoplay', () => {
    assert.match(fonte, /vinheta\.volume = Math\.min\(1, volume\)/);
    assert.match(fonte, /vinhetaTocando \? 0\.18 : 1/);
    assert.match(fonte, /if \(vinhetaTocando\) pararVinheta\(\);/);
    assert.match(fonte, /NotAllowedError/);
    assert.match(fonte, /radio-vinheta-reivindicacao/);
    const vinheta = ler('vinheta-radio.js');
    assert.match(vinheta, /data:audio\/mpeg;base64,/);
    assert.doesNotMatch(fonte, /salvar_auto/);
});
