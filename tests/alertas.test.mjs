import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.window = new EventTarget();
const { ALERTA, RESPOSTA, novoAlerta, atualizarRecibos } = await import('../alertas.js');

const m = {
    grupoId: ALERTA, id: 'a', senderUid: 'MESTRE', recipientUid: 'pr181j',
    criadoEm: { toMillis: () => 1000 }, texto: JSON.stringify({ ficha: 'TESTE PR181' })
};
const receber = (msg, ids = [], hora = 1001) =>
    novoAlerta([msg], ids && new Set(ids), 'TESTE PR181', 'pr181j', hora);

test('Só toca um alerta novo, válido e da ficha aberta pelo destinatário', () => {
    assert.equal(receber(m), m);
    assert.equal(receber(m, null), undefined);
    assert.equal(receber(m, ['a']), undefined);
    assert.equal(receber(m, [], 13000), undefined);
    for (const campos of [{ senderUid: 'pr181b' }, { recipientUid: 'pr181b' }, { grupoId: RESPOSTA },
        { texto: '{' }, { texto: '{"ficha":"TESTE PR181 B"}' }, { criadoEm: null }]) {
        assert.equal(receber({ ...m, ...campos }), undefined);
    }
});

test('Recibo exige envio, ficha, remetente e destinatário corretos e nunca regride', () => {
    const alvo = { id: 'TESTE PR181', uid: 'pr181j', estado: 'aguardando' };
    const comandos = new Map([['a', alvo]]);
    const recibo = (estado, campos = {}) => ({
        grupoId: RESPOSTA, senderUid: 'pr181j', recipientUid: 'MESTRE',
        texto: JSON.stringify({ estado, ficha: alvo.id, comando: 'a', ...campos })
    });
    atualizarRecibos(comandos, [
        recibo('atendido', { comando: 'b' }), recibo('atendido', { ficha: 'TESTE PR181 B' }),
        { ...recibo('atendido'), senderUid: 'pr181b' }, { ...recibo('atendido'), recipientUid: 'pr181b' },
        { ...recibo('atendido'), texto: 'null' }, recibo('inexistente')
    ]);
    assert.equal(alvo.estado, 'aguardando');
    atualizarRecibos(comandos, [recibo('recebido')]);
    assert.equal(alvo.estado, 'recebido');
    atualizarRecibos(comandos, [recibo('atendido'), recibo('recebido')]);
    assert.equal(alvo.estado, 'atendido');
});
