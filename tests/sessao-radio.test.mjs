import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const fonte = readFileSync(new URL('../sessao-radio.js', import.meta.url), 'utf8');
function simular(aoVivo) {
    const document = new EventTarget(), window = new EventTarget();
    const acoes = {};
    const mediaSession = { setActionHandler(acao, executar) { acoes[acao] = executar; } };
    const ambiente = vm.createContext({ window, document, navigator: { mediaSession }, setTimeout, clearTimeout });
    vm.runInContext(fonte.replace('export function', 'function'), ambiente);
    let bloqueios = 0;
    const audio = Object.assign(new EventTarget(), {
        paused: false, ended: false, currentTime: 37, duration: 180,
        pause() { this.paused = true; this.dispatchEvent(new Event('pause')); },
        async play() { this.paused = false; this.dispatchEvent(new Event('playing')); }
    });
    const sessao = ambiente.acompanharAudio(audio, {
        aoVivo, titulo: () => 'TESTE PR181', permitido: () => true, aoBloquear: () => bloqueios++
    });
    audio.dispatchEvent(new Event('playing'));
    function ocultar(hidden) {
        document.hidden = hidden;
        document.dispatchEvent(new Event('visibilitychange'));
    }
    return { audio, acoes, sessao, ocultar, bloqueios: () => bloqueios };
}

test('retoma a faixa após suspensão que zerou o relógio do aparelho', () => {
    const { audio, ocultar } = simular();
    ocultar(true);
    audio.pause();
    audio.currentTime = 0;
    ocultar(false);
    assert.equal(audio.currentTime, 37);
    assert.equal(audio.paused, false);
});

test('respeita a pausa manual e descarta o tempo ao mudar de faixa', async () => {
    const { audio, acoes, sessao, ocultar } = simular();
    ocultar(true);
    acoes.pause();
    ocultar(false);
    assert.equal(audio.paused, true);
    await acoes.play();
    assert.equal(audio.paused, false);
    sessao.liberar();
    audio.pause();
    audio.currentTime = 0;
    await sessao.tocar();
    assert.equal(audio.currentTime, 0);
});

test('avisa quando o navegador recusa a retomada', async () => {
    const { audio, ocultar, bloqueios } = simular();
    ocultar(true);
    audio.pause();
    audio.play = async () => { throw new Error('Reprodução bloqueada'); };
    ocultar(false);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(bloqueios(), 1);
    assert.equal(audio.currentTime, 37);
});

test('rádio ao vivo tem um único responsável pela retomada e recebe os controles nativos', async () => {
    const chamadas = [];
    const { audio, acoes, ocultar, sessao } = simular({
        pausar: () => chamadas.push('pausa'), tocar: () => chamadas.push('tocar')
    });
    ocultar(true);
    audio.pause();
    await new Promise(resolve => setTimeout(resolve, 310));
    ocultar(false);
    assert.ok(audio.paused);
    audio.dispatchEvent(new Event('ended'));
    acoes.pause();
    acoes.play();
    acoes.stop();
    assert.deepEqual(chamadas, ['pausa', 'tocar', 'pausa']);
    sessao.liberar();
    assert.equal(acoes.play, null);
});
