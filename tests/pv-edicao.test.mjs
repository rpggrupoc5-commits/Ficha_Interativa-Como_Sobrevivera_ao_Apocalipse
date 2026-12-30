import test from 'node:test';
import assert from 'node:assert/strict';
import { interpretarPV } from '../pv-edicao.js';

for (const [texto, esperado] of [['25',25], ['+5',36], ['-3',28], ['+ 5',36], ['- 3',28], ['-31',0]]) {
    test('TESTE PR181 • PV 31 com ' + texto, () => {
        assert.deepEqual(interpretarPV(texto, '31'), { valor: esperado });
    });
}
test('PV • entrada inválida não gera valor salvável', () => {
    for (const entrada of ['', ' ', 'abc', '++1', '1-3', '*2', '+', '-', '-32', '1.5', '1e3', '9007199254740992']) {
        const r = interpretarPV(entrada, 31);
        assert.ok(r.erro);
        assert.equal(r.valor, undefined);
    }
});
test('PV • ficha antiga sem número precisa de um valor inicial para fazer conta', () => {
    assert.ok(interpretarPV('+5', '').erro);
    assert.equal(interpretarPV('25', '').valor, 25);
});
