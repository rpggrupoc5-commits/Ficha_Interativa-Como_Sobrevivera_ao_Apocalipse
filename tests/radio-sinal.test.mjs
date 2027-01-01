import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const fonte = readFileSync(new URL('../radio-ao-vivo.js', import.meta.url), 'utf8');
const codigo = fonte.slice(fonte.indexOf('function criarReprodutorRadioAoVivo'), fonte.indexOf('function prepararPaises'));
const A = { url: 'https://a.invalid/', nome: 'TESTE PR181 A' };
const B = { url: 'https://b.invalid/', nome: 'TESTE PR181 B' };

function montar(fetch, Contexto) {
    const sons = [], prazos = new Map(), status = {}, liberar = {};
    let agora = 1000, contar, midia;
    class Audio extends EventTarget {
        paused = true;
        constructor() { super(); sons.push(this); }
        play() { this.paused = false; return Promise.resolve(); }
        pause() { this.paused = true; this.emitir('pause'); }
        emitir(tipo) { this.dispatchEvent(new Event(tipo)); }
        removeAttribute() { this.src = ''; }
        load() {}
    }
    const criar = vm.runInNewContext(fonte.slice(fonte.indexOf('function validarEstacaoRadio'), fonte.indexOf('export function sinaisRadioAoVivo')) + codigo + '\ncriarReprodutorRadioAoVivo', {
        fetch, AbortController, AbortSignal, URL, Audio, window: { AudioContext: Contexto }, document: {hidden:false}, Date: { now: () => agora }, definirPrioridade() {}, registrarEscuta() {},
        acompanharAudio: (audio, opcoes) => {
            midia = opcoes.aoVivo;
            return { liberar() {} };
        },
        setInterval(fn) { contar = fn; },
        setTimeout(fn, ms) { prazos.set(fn, ms); return fn; },
        clearTimeout(fn) { prazos.delete(fn); }
    });
    const player = criar({ status, liberar, entradaVolume: Object.assign(new EventTarget(), { value: Contexto ? 150 : 65 }),
        botaoMudo: Contexto ? new EventTarget() : null });
    const [audio, vinheta] = sons;
    vinheta.src = 'local';
    return { player, status, liberar, audio, vinheta, sons, prazos, midia, avancar(ms) { agora += ms; contar(); } };
}

test('Volume inicial respeita zero salvo e ignora valor fora do limite', () => {
    const trecho = fonte.slice(fonte.indexOf('function ligarPreferencias'));
    for (const [salvo, esperado] of [[null, 65], [0, 0], [120, 120], [201, 65]]) {
        const volume = { valueAsNumber: 65, set value(n) { this.valueAsNumber = n; }, dispatchEvent() {} };
        vm.runInNewContext(trecho + '\nligarPreferencias({volume})', {
            volume, CustomEvent: class {}, contaRadio: { observar(fn) { fn('volume', salvo); } }
        });
        assert.equal(volume.valueAsNumber, esperado);
    }
});

test('Conexão pendente expira uma vez, tenta novamente e ignora resposta antiga', async () => {
    const { player, audio, status, liberar, prazos } = montar();
    let rejeitar;
    audio.play = () => { audio.paused = false; return new Promise((_, reject) => { rejeitar = reject; }); };
    player.atualizar(A);
    assert.equal(player.ouvindo(), false);
    const [[prazo, ms]] = prazos;
    assert.equal(ms, 12000);
    audio.emitir('waiting');
    assert.ok(prazos.has(prazo));
    prazo();
    assert.equal(audio.src, '');
    assert.match(status.textContent, /Reconectando/);
    assert.equal(liberar.hidden, false);
    delete audio.play;
    liberar.onclick();
    assert.equal(audio.src, A.url);
    audio.emitir('playing');
    rejeitar(new Error());
    await Promise.resolve();
    assert.equal(status.textContent, 'No ar');
    assert.equal(prazos.size, 0);
});

test('Troca, pausa e fechamento cancelam a espera e a vinheta', () => {
    const { player, audio, prazos, vinheta } = montar();
    player.atualizar(A);
    const [antigo] = prazos.keys();
    player.atualizar(B);
    antigo();
    assert.equal(audio.src, B.url);
    audio.emitir('playing');
    audio.emitir('waiting');
    assert.equal(player.ouvindo(), false);
    player.alternarEscuta();
    assert.equal(prazos.size, 0);
    player.atualizar(null);
    assert.ok(audio.paused && vinheta.paused);
});

test('Bloqueio de autoplay pede interação, erro e fim permitem outra estação', async () => {
    const { player, audio, liberar, prazos } = montar();
    audio.play = () => Promise.reject({ name: 'NotAllowedError' });
    player.atualizar(A);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(liberar.textContent, 'Liberar áudio');
    assert.equal(prazos.size, 0);
    delete audio.play;
    liberar.onclick();
    for (const evento of ['error', 'ended']) {
        audio.emitir(evento);
        assert.equal(liberar.textContent, 'Tentar novamente');
        liberar.onclick();
    }
    player.atualizar(B);
    audio.emitir('playing');
    assert.ok(player.ouvindo());
});

test('Vinheta somente após sinal, atenua e volta em 30 minutos de reprodução', async () => {
    const { player, audio, vinheta, avancar } = montar();
    player.atualizar(A);
    player.ouvirComInteracao();
    assert.ok(vinheta.paused);
    audio.emitir('playing');
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(audio.volume, 0.65 * 0.12);
    vinheta.pause();
    vinheta.emitir('ended');
    assert.equal(audio.volume, 0.65);
    avancar(0);
    avancar(1799000);
    assert.ok(vinheta.paused);
    avancar(1000);
    assert.equal(vinheta.paused, false);
});

const original = { ...A, id: '11111111-1111-1111-1111-111111111111' };
const atual = { ...original, url: 'https://novo.invalid/sinal' };
const responder = item => ({ ok: true, json: async () => ({ estacoes: [item] }) });
const proximo = () => new Promise(resolve => setImmediate(resolve));

test('Endereço antigo recupera somente o mesmo UUID, sem alterar favorito nem entrar em ciclo', async () => {
    let consultas = 0;
    const { player, audio, liberar, prazos } = montar(async caminho => {
        consultas++;
        assert.equal(caminho, '/api/radio-browser?id=' + original.id);
        return responder(atual);
    });
    player.atualizar(original);
    assert.equal(consultas, 0);
    audio.emitir('error');
    await proximo();
    const [[tentar, ms]] = prazos;
    assert.equal(ms, 1800);
    tentar();
    assert.equal(audio.src, atual.url);
    assert.equal(original.url, A.url);
    audio.emitir('playing');
    player.atualizar({ ...original, ouvintes: 3, animacao: 'fita' });
    assert.equal(audio.src, atual.url);
    assert.ok(player.ouvindo());
    audio.emitir('error');
    await proximo();
    assert.equal(consultas, 1);
    assert.equal(liberar.hidden, false);
    liberar.onclick();
    assert.equal(audio.src, atual.url);
});

test('Mesma URL, outro UUID, HTTP ou falha do catálogo mantêm a tentativa manual', async () => {
    for (const item of [original, { ...atual, id: original.id.replace('1','2') }, { ...atual, url: 'http://novo.invalid' }, null]) {
        const { player, audio, liberar } = montar(async () => item ? responder(item) : Promise.reject(new Error()));
        player.atualizar(original);
        audio.emitir('error');
        await proximo();
        assert.equal(audio.src, '');
        assert.equal(liberar.hidden, false);
        liberar.onclick();
        assert.equal(audio.src, original.url);
    }
});

test('Resposta tardia do catálogo não reabre, não troca nem interrompe uma nova tentativa', async () => {
    for (const destino of [null, B, original]) {
        let resolver;
        const { player, audio, liberar } = montar(() => new Promise(r => { resolver = r; }));
        player.atualizar(original);
        audio.emitir('error');
        if (destino === original) liberar.onclick();
        else player.atualizar(destino);
        resolver(responder(atual));
        await proximo();
        assert.equal(audio.src, destino?.url || '');
    }
});

test('API consulta apenas UUID válido e só devolve o stream seguro da estação pedida', async () => {
    const api = readFileSync(new URL('../api/radio-browser.js', import.meta.url), 'utf8');
    const modulo = {};
    const chamadas = [];
    vm.runInNewContext(api, {
        module: modulo, URL, AbortSignal, require: () => ({ lookup: async () => [] }),
        fetch: async url => {
            chamadas.push(url);
            const dado = { name: 'TESTE PR181', codec: 'AAC', stationuuid: original.id, url: atual.url };
            return { ok: true, json: async () => [
                { ...dado, stationuuid: original.id.replace('1','2') },
                { ...dado, url: 'http://outro.invalid/' }, dado
            ] };
        }
    });
    const res = { setHeader() {}, status(n) { this.codigo = n; return this; }, json(obj) { this.dados = obj; } };
    await modulo.exports({ method: 'GET', query: { id: '../invalido' } }, res);
    assert.equal(res.codigo, 400);
    assert.equal(chamadas.length, 0);
    await modulo.exports({ method: 'GET', query: { id: original.id } }, res);
    assert.equal(chamadas[0], 'https://de1.api.radio-browser.info/json/stations/byuuid?uuids=' + original.id);
    assert.equal(res.codigo, 200);
    assert.equal(res.dados.estacoes.length, 1);
    assert.equal(res.dados.estacoes[0].url, atual.url);
});

test('Quedas seguidas na mesma URL têm três tentativas limitadas, mesmo sem catálogo', async () => {
    for (const [fetch, prazo] of [[async () => responder(original), 1800], [() => new Promise(() => {}), 5000], [async () => { throw Error(); }, 1800]]) {
        const { player, audio, prazos, liberar } = montar(fetch);
        player.atualizar(original);
        audio.emitir('error');
        await proximo();
        const [[tentar, ms]] = prazos;
        assert.equal(ms, prazo);
        tentar();
        assert.equal(audio.src, original.url);
        audio.emitir('playing');
        for (const atraso of [4000, 8000]) {
            audio.emitir('ended');
            audio.emitir('error');
            assert.equal(prazos.size, 1);
            const [[reabrir, ms]] = prazos;
            assert.equal(ms, atraso);
            reabrir();
            assert.equal(audio.src, original.url);
            audio.emitir('playing');
        }
        audio.emitir('ended');
        assert.equal(prazos.size, 0);
        assert.equal(player.podePausar(), false);
        assert.equal(liberar.hidden, false);
    }
});

test('Troca, fechamento e nova tentativa manual invalidam a reconexão agendada', async () => {
    for (const destino of [null, B, original]) {
        const { player, audio, prazos, liberar } = montar(async () => responder(original));
        player.atualizar(original);
        audio.emitir('error');
        await proximo();
        const [tentar] = prazos.keys();
        if (destino === original) liberar.onclick();
        else player.atualizar(destino);
        const [espera] = prazos.keys();
        assert.ok(!prazos.has(tentar));
        tentar();
        assert.equal(audio.src, destino?.url || '');
        assert.equal([...prazos.keys()][0], espera);
    }
});

test('Detecta reprodução congelada sem waiting, preserva buffer em andamento e pausa intencional', () => {
    const { player, audio, prazos, avancar } = montar(async () => responder(original));
    audio.currentTime = 0;
    player.atualizar(original);
    audio.emitir('playing');
    audio.emitir('stalled');
    audio.currentTime = 3;
    avancar(12000);
    assert.ok(player.ouvindo());
    avancar(11999);
    assert.ok(player.ouvindo());
    avancar(1);
    assert.equal(player.ouvindo(), false);
    const [tentar] = prazos.keys();
    tentar();
    audio.emitir('playing');
    player.alternarEscuta();
    avancar(13000);
    assert.equal(prazos.size, 0);
    assert.ok(audio.paused);
});

test('Somente 30 segundos de áudio avançando rearmam a recuperação automática', () => {
    const { player, audio, prazos, avancar } = montar(async () => responder(original));
    audio.currentTime = 0;
    player.atualizar(original);
    audio.emitir('error');
    const [tentar] = prazos.keys();
    tentar();
    audio.emitir('playing');
    audio.currentTime = 31;
    avancar(31000);
    audio.emitir('error');
    assert.deepEqual([...prazos.values()], [5000]);
});

test('pause externo com buffer não deixa No ar parado e não repete vinheta', async () => {
    const { player, audio, status, vinheta, prazos } = montar(async () => responder(original));
    let vinhetas = 0;
    vinheta.play = async () => { vinhetas++; vinheta.paused = false; };
    player.atualizar(original);
    audio.emitir('playing');
    await proximo();
    vinheta.emitir('ended');
    for (const atraso of [1800, 4000]) {
        audio.pause();
        await proximo();
        assert.match(status.textContent, /Reconectando/);
        const [[reabrir, ms]] = prazos;
        assert.equal(ms, atraso);
        reabrir();
        audio.emitir('playing');
        await proximo();
        assert.equal(status.textContent, 'No ar');
        assert.equal(audio.src, original.url);
        assert.equal(vinhetas, 1);
    }
    audio.emitir('waiting');
    const [expirar] = prazos.keys();
    expirar();
    const [[retomar, ms]] = prazos;
    assert.equal(ms, 8000);
    retomar();
    audio.emitir('error');
    assert.match(status.textContent, /fora do ar/);
    assert.equal(prazos.size, 0);
    player.atualizar(B);
    audio.emitir('playing');
    assert.equal(audio.src, B.url);
    assert.ok(player.ouvindo());
});

test('pausa da interface e do aparelho cancelam tentativa, mesmo com erro tardio', async () => {
    for (const usarMidia of [false, true]) {
        const { player, audio, prazos, midia, status } = montar(async () => responder(original));
        player.atualizar(original);
        audio.emitir('playing');
        audio.emitir('error');
        await proximo();
        const [tentar] = prazos.keys();
        assert.equal(player.podePausar(), true);
        if (usarMidia) midia.pausar();
        else player.alternarEscuta();
        tentar();
        audio.emitir('error');
        audio.emitir('ended');
        assert.equal(prazos.size, 0);
        assert.equal(player.podePausar(), false);
        assert.ok(audio.paused);
        assert.match(status.textContent, /Pausada/);
        midia.tocar();
        audio.emitir('playing');
        assert.ok(player.ouvindo());
    }
});

test('pausa só do reforço acima de 100% devolve som ao canal principal', () => {
    const no = () => ({ connect() {}, disconnect() {} });
    class Contexto extends EventTarget {
        state = 'running';
        createMediaElementSource() { return no(); }
        createGain() { return { ...no(), gain: {} }; }
        createDynamicsCompressor() { return { ...no(), threshold: {}, ratio: {} }; }
    }
    const { player, audio, sons, prazos } = montar(undefined, Contexto);
    player.atualizar(original);
    audio.emitir('playing');
    const extra = sons[2];
    extra.emitir('playing');
    assert.ok(audio.muted);
    assert.ok(!extra.muted);
    extra.pause();
    assert.ok(!audio.muted);
    assert.ok(player.ouvindo());
    assert.equal(extra.src, '');
    assert.equal(prazos.size, 0);
});

test('Espera breve na mesma conexão preserva os segundos já ouvidos para rearmar as tentativas', async () => {
    const { player, audio, prazos, avancar, status } = montar(async () => responder(original));
    player.atualizar(original);
    for (let i = 0; i < 5; i++) {
        audio.currentTime = 0;
        audio.emitir('playing');
        audio.currentTime = 16;
        avancar(16000);
        audio.emitir('waiting');
        avancar(2000);
        audio.emitir('playing');
        audio.currentTime = 32;
        avancar(16000);
        audio.emitir('ended');
        await proximo();
        assert.match(status.textContent, /Reconectando/);
        const [[reabrir]] = prazos;
        reabrir();
    }
});
