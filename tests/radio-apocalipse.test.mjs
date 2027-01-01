import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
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
    assert.match(componente, /palcoCanvas\(palco, artes, leve\)/);
    assert.doesNotMatch(componente, /está no ar transmitindo|ra-frase/);
    assert.match(componente, /Sem estação no ar/);
    assert.doesNotMatch(componente, /Nenhuma estação no ar/);
    assert.doesNotMatch(componente, /BroadcastChannel|Smooth Jazz Lounge/);
});

test('versão nova nos arquivos alterados', () => {
    for (const arquivo of ['index.html', 'trilhas-radio.js', 'radio-ao-vivo.js', 'radio-apocalipse.js'])
        assert.match(ler(arquivo), /radio-arte-alta-1/, arquivo);
    for (const arquivo of ['index.html', 'sw.js', 'versao.json'])
        assert.match(ler(arquivo), /2027\.01\.01-radio-volume-vidro-1/, arquivo);
});

test('artes pré-recortadas em WebP de alta qualidade, uma por vez', () => {
    const componente = ler('radio-apocalipse.js');
    assert.match(componente, /const capa = await carregarImagem\('\.\/radio-arte-capa-alta\.js\?v=radio-arte-alta-1'\);\s+const logo = await carregarImagem\('\.\/radio-arte-logo-alta\.js\?v=radio-arte-alta-1'\);\s+const fita = await carregarImagem\('\.\/radio-arte-fita-alta\.js\?v=radio-arte-alta-1'\);/);
    assert.match(componente, /desenharArte\(capa, 70, 68, 560, 560\)/);
    assert.match(componente, /desenharArte\(fita, 74, 28, 960, 640\)/);
    for (const [arquivo, rotulo] of [
        ['radio-arte-capa-alta.js', 'Capa 720x720'],
        ['radio-arte-logo-alta.js', 'Centro do disco 384x384'],
        ['radio-arte-fita-alta.js', 'Fita 960x640']]) {
        const modulo = ler(arquivo);
        assert.match(modulo, new RegExp(rotulo), arquivo);
        assert.match(modulo, /data:image\/webp;base64,/, arquivo);
        const base64 = [...modulo.matchAll(/'([A-Za-z0-9+/=]{40,})'/g)].map(m => m[1]).join('');
        const bytes = Buffer.from(base64, 'base64');
        assert.equal(bytes.subarray(0, 4).toString(), 'RIFF', arquivo);
        assert.equal(bytes.subarray(8, 12).toString(), 'WEBP', arquivo);
    }
});

test('palco celular: objeto ocupa a maior parte da largura, sem WebGL', () => {
    const css = ler('radio-ao-vivo.css');
    assert.match(css, /\.ra-palco \{[^}]*aspect-ratio: 1108 \/ 697;[^}]*overflow: hidden;/s);
    assert.match(css, /\.ra-palco canvas \{[^}]*position: absolute; inset: 0;/s);
    const componente = ler('radio-apocalipse.js');
    assert.doesNotMatch(componente, /vendor\/three|PerspectiveCamera|WebGLRenderer/i);
    // Artes pré-recortadas direto da imagem: sem canvas grande
    // pré-desenhado, que no Moto G10/Brave voltava vazio (só a logo aparecia).
    assert.match(componente, /c\.drawImage\(img, x, y, w, h\)/);
    assert.doesNotMatch(componente, /prepararArtes|createConicGradient/);
    assert.doesNotMatch(componente, /246 \/ 1344|144 \/ 1152/);
    // Reserva pintada atrás da arte: capa/carcaça nunca ficam vazias.
    assert.match(componente, /c\.fillRect\(70, 68, 560, 560\);\s+roda\(logo, 350, 348, 235, 0\);/);
    assert.match(componente, /carretel\(354, 344, 56/);
    assert.match(componente, /carretel\(754, 344, 56/);
    // Carregamento uma a uma com nova tentativa, teto de resolução baixo.
    assert.match(componente, /tentativa < 2/);
    assert.match(componente, /Math\.min\(simples \? 1 : 1\.5/);
    // Medida real do desenho no palco 1108x697: disco capa+vinil de x=70 a
    // x=1030 e fita de x=74 a x=1034; ambos >= 85% da largura, centrados.
    assert.match(componente, /560, 560\);/);
    assert.match(componente, /const x = 630 \+ 130 \* f/);
    assert.match(componente, /960, 640\);/);
    for (const largura of [280, 320, 360, 414, 640, 768, 1024, 1440]) {
        const discoPx = largura * 960 / 1108, fitaPx = largura * 960 / 1108;
        assert.ok(discoPx / largura >= .85 && fitaPx / largura >= .85, 'largura ' + largura);
        const altura = largura * 697 / 1108;
        assert.ok(altura * 640 / 697 / altura >= .9, 'altura fita ' + largura);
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
    assert.match(fonte, /vinhetaTocando \? 0\.12 : 1/);
    assert.match(fonte, /if \(vinhetaTocando\) pararVinheta\(\);/);
    assert.match(fonte, /NotAllowedError/);
    assert.match(fonte, /radio-vinheta-reivindicacao/);
    const vinheta = ler('vinheta-radio.js');
    assert.match(vinheta, /data:audio\/mpeg;base64,/);
    assert.doesNotMatch(fonte, /salvar_auto/);
});

test('vinheta em volume alto medido, sem trocar a voz aprovada', () => {
    const vinheta = ler('vinheta-radio.js');
    assert.match(vinheta, /-32,9 LUFS \/ pico -12,3 dB/);
    assert.match(vinheta, /-17,3 LUFS \/ pico verdadeiro -1,6 dB, sem clipping/);
    const base64 = [...vinheta.matchAll(/'([A-Za-z0-9+/=]{40,})'/g)].map(m => m[1]).join('');
    const bytes = Buffer.from(base64, 'base64');
    assert.equal(bytes.length, 66586);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),
        'b9279e82f13efee61d8c99a84528ecaafd546ca9cc0adc6ded6f78fb93f1ee57');
});

test('TESTE PR181 · ondas da ficha sem mutações de estilo por quadro, com pausa e retomada', async () => {
    const js = ler('radio-apocalipse.js');
    const quadros = new Map();
    let modo, observar, visibilidade, id = 0, disco = 0, ondas = 0, estilos = 0;
    const barras = [];
    const criar = () => ({
        style: {}, classList: { add() {} }, dataset: {}, setAttribute() {},
        getBoundingClientRect: () => ({ width: 240, height: 34, left: 0 }),
        append() {}, replaceChildren() {},
        getContext: () => ({
            clearRect() {}, beginPath() {}, rect() {}, fill() {},
            drawImage() { ondas++; }
        })
    });
    const palco = criar(), medidor = criar();
    medidor.append = b => {
        if (b.tag === 'span') {
            Object.defineProperty(b.style, 'transform', { set() { estilos++; } });
            barras.push(b);
        }
    };
    const raiz = {
        ...criar(), hasAttribute: chave => chave === 'data-jogador-apresentacao',
        querySelectorAll: () => [],
        querySelector: s => s === '.ra-palco' ? palco : s === '.ra-ondas' ? medidor : criar()
    };
    const env = vm.createContext({
        acompanharDesempenho(fn) { modo = fn; fn(false); },
        carregarArtes: async () => ({}),
        palcoCanvas: (_, __, simples) => ({ simples, resize() {}, destruir() {}, desenhar() { disco++; } }),
        window: { devicePixelRatio: 2 }, getComputedStyle: () => ({ backgroundColor: '#b1e97d' }),
        document: {
            hidden: false, createElement: tag => ({ ...criar(), tag }),
            addEventListener(_, fn) { visibilidade = fn; }
        },
        requestAnimationFrame(fn) { quadros.set(++id, fn); return id; },
        cancelAnimationFrame(n) { quadros.delete(n); },
        IntersectionObserver: class { constructor(fn) { observar = fn; } observe() {} },
        ResizeObserver: class { constructor(fn) { this.fn = fn; } observe() { this.fn(); } }
    });
    vm.runInContext(js.slice(js.indexOf('const ROTULOS =')).replace('export function', 'function'), env);
    const painel = env.montarRadioApocalipse(raiz);
    await new Promise(resolve => setImmediate(resolve));
    const ver = (p, m) => observar([{target:palco, isIntersecting:p}, {target:medidor, isIntersecting:m}]);
    const avancar = ms => {
        assert.equal(quadros.size, 1);
        const [chave, fn] = quadros.entries().next().value;
        quadros.delete(chave);
        fn(ms);
    };
    assert.equal(barras.length, 36);
    painel.atualizar({estado:'tocando', nome:'TESTE PR181'});
    assert.equal(quadros.size, 0);
    ver(true, true);
    const antes = ondas;
    avancar(10); avancar(50);
    assert.equal(ondas - antes, 36);
    assert.equal(estilos, 0);
    const total = disco;
    ver(false, true);
    avancar(100); avancar(140);
    assert.equal(disco, total);
    ver(false, false);
    assert.equal(quadros.size, 0);
    ver(true, true);
    env.document.hidden = true;
    visibilidade();
    assert.equal(quadros.size, 0);
    env.document.hidden = false;
    visibilidade();
    avancar(200);
    painel.atualizar({estado:'pausa'});
    assert.equal(quadros.size, 0);
    modo(true);
    painel.atualizar({estado:'tocando',modo:'fita'});
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(quadros.size, 0);
    assert.ok(disco > total);
    modo(false);
    await new Promise(resolve => setImmediate(resolve));
    avancar(300);
    painel.atualizar({estado:'desligada'});
    assert.equal(quadros.size, 0);
});
