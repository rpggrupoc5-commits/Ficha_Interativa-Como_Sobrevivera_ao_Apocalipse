import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { custoRecargaArsenal, planejarRecargaArsenal } from '../regras-ataque-arsenal.js';

test('a sessão disponibiliza a função de custo usada ao abrir o Arsenal', () => {
    const sessao = readFileSync(new URL('../modulos-sessao.js', import.meta.url), 'utf8');
    assert.match(sessao, /export\s*\{[^}]*\bcustoRecargaArsenal\b[^}]*\} from '\.\/regras-ataque-arsenal\.js/);
});

for (const [modelo, familiaAtaque, custo] of [
    ['fuzil-automatico', 6, 2], ['lanca-granadas', 8, 5], ['lanca-misseis-1', 9, 6]
]) {
    test('TESTE PR181 • custo exibido e descontado na recarga de ' + modelo, () => {
        const arma = { tipo:'fogo', modelo, familiaAtaque, movimentosGastos:'5',
            usaMunicao:true, tipoMunicao:'teste', capacidade:1, municao:0 };
        const mochila = [{ posicao:'inv-1', dados:{ qtd:2, tipoMunicao:'teste' } }];
        assert.equal(custoRecargaArsenal(arma), custo);
        const plano = planejarRecargaArsenal(arma, mochila, custo);
        assert.equal(plano.custo, custo);
        assert.equal(plano.municao, 1);
        assert.equal(plano.itensMochila[0].dados.qtd, 1);
        assert.throws(() => planejarRecargaArsenal(arma, mochila, custo - 1), /Movimentação insuficiente/);
    });
}
