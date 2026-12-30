import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const fonte = readFileSync(new URL('../radio-ao-vivo.js', import.meta.url), 'utf8');
const codigo = fonte.slice(fonte.indexOf('function criarReprodutorRadioAoVivo'), fonte.indexOf('function prepararPaises'));
const A = { url: 'https://a.invalid/', nome: 'TESTE PR181 A' };
const B = { url: 'https://b.invalid/', nome: 'TESTE PR181 B' };

function montar() {
    const sons = [], prazos = new Map(), status = {}, liberar = {};
    let pausado = false, agora = 1000, contar;
    class Audio extends EventTarget {
        paused = true;
        constructor() { super(); sons.push(this); }
        play() { this.paused = false; return Promise.resolve(); }
        pause() { this.paused = true; this.emitir('pause'); }
        emitir(tipo) { this.dispatchEvent(new Event(tipo)); }
        removeAttribute() { this.src = ''; }
        load() {}
    }
    const criar = vm.runInNewContext(codigo + '\ncriarReprodutorRadioAoVivo', {
        Audio, window: {}, Date: { now: () => agora }, definirPrioridade() {}, registrarEscuta() {},
        acompanharAudio: audio => ({
            liberar() { pausado = false; }, pausado: () => pausado,
            pausar() { pausado = true; audio.pause(); }
        }),
        setInterval(fn) { contar = fn; },
        setTimeout(fn, ms) { prazos.set(fn, ms); return fn; },
        clearTimeout(fn) { prazos.delete(fn); }
    });
    const player = criar({ status, liberar, entradaVolume: Object.assign(new EventTarget(), { value: 65 }) });
    const [audio, vinheta] = sons;
    vinheta.src = 'local';
    return { player, status, liberar, audio, vinheta, prazos, avancar(ms) { agora += ms; contar(); } };
}

test('Volume inicial respeita o padrão de 65% e o zero salvo pelo jogador', () => {
    const trecho = fonte.slice(fonte.indexOf('const salvo = localStorage.getItem(chaveVolume)'), fonte.indexOf('} catch', fonte.indexOf('const salvo = localStorage.getItem(chaveVolume)')));
    for (const [salvo, esperado] of [[null, 65], ['', 65], ['0', 0], ['120', 120], ['201', 65]]) {
        const volume = { value: 65 };
        vm.runInNewContext(trecho, { volume, chaveVolume: 'TESTE PR181', localStorage: { getItem: () => salvo } });
        assert.equal(volume.value, esperado);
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
    assert.match(status.textContent, /não respondeu/);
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
