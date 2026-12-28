import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const script = readFileSync(new URL('../script.js', import.meta.url), 'utf8');
const trecho = script.slice(script.indexOf('function fichaAbertaPeloPainel()'), script.indexOf('let pararTemaMesa;'));
const painel = { location: new URL('https://teste.invalid/') };
async function sair(opener, { bloqueada = false, convite = false, cancelar = false } = {}) {
    const eventos = [];
    const window = {
        opener,
        location: Object.assign(new URL('https://teste.invalid/?ficha=pr181j' + (convite ? '&convite=1' : '')), {
            replace(path) { eventos.push(path); }
        }),
        close() { eventos.push('fechar'); this.closed = !bloqueada; }
    };
    const botao = {};
    runInNewContext(trecho, {
        window, URLSearchParams, document: { getElementById: id => id === 'btn-sair' ? botao : null },
        saindoParaLogin: false, sessaoEditorItem: cancelar, solicitarFechamentoEditorItem: async () => false,
        audioSairFicha: {}, tocarSomTransicao: async () => {}, transicaoSeguradaLogin: null,
        sitePrincipal: { classList: { add() {} } }, telaLogin: {}, mostrarTransicaoAcesso() {},
        auth: {}, signOut: async () => eventos.push('logout'), setTimeout: fn => fn()
    });
    await botao.onclick();
    return eventos;
}

test('TESTE PR181 encerra sessão antes de fechar a aba da ficha', async () => {
    assert.deepEqual(await sair(painel), ['logout', 'fechar']);
    assert.deepEqual(await sair(painel, { cancelar: true }), []);
});
test('aba direta, convite e origem externa continuam no cadeado', async () => {
    assert.deepEqual(await sair(null), ['logout', '/']);
    assert.deepEqual(await sair(painel, { convite: true }), ['logout', '/']);
    assert.deepEqual(await sair({ get location() { throw Error(); } }), ['logout', '/']);
});
test('se o navegador recusar o fechamento, volta ao cadeado', async () => {
    assert.deepEqual(await sair(painel, { bloqueada: true }), ['logout', 'fechar', '/']);
});
