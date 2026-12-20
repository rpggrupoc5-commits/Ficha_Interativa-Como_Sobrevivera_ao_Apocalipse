import assert from 'node:assert/strict';
import test from 'node:test';

async function navegador(t, armazenamento = new Map()) {
    const eventos = new EventTarget();
    const dataset = {};
    const ambiente = {
        window: eventos,
        document: { documentElement: { dataset } },
        localStorage: {
            getItem: chave => armazenamento.get(chave),
            setItem: (chave, valor) => armazenamento.set(chave, valor)
        }
    };
    for (const [nome, valor] of Object.entries(ambiente)) {
        const original = Object.getOwnPropertyDescriptor(globalThis, nome);
        Object.defineProperty(globalThis, nome, { configurable: true, value: valor });
        t.after(() => {
            if (original) Object.defineProperty(globalThis, nome, original);
            else delete globalThis[nome];
        });
    }
    const modo = await import('../desempenho.js?' + encodeURIComponent(t.name));
    return { modo, dataset, eventos };
}

test('a escolha segue a conta no navegador e o padrão é completo', async t => {
    const { modo, dataset } = await navegador(t);
    modo.identificarDesempenho('mestre');
    assert.equal(dataset.desempenho, 'completo');
    modo.escolherDesempenho('leve');
    assert.equal(dataset.desempenho, 'leve');
    modo.identificarDesempenho(null);
    assert.equal(modo.modoLeve(), false);
    modo.identificarDesempenho('jogador');
    assert.equal(modo.modoLeve(), false);
    modo.identificarDesempenho('mestre');
    assert.equal(modo.modoLeve(), true);
});

test('outra aba só atualiza o modo da mesma conta e não grava de volta', async t => {
    const armazenamento = new Map();
    const { modo, eventos } = await navegador(t, armazenamento);
    const estados = [];
    modo.identificarDesempenho('jogador');
    modo.acompanharDesempenho(leve => estados.push(leve));
    function mudar(key, newValue) {
        eventos.dispatchEvent(Object.assign(new Event('storage'), { key, newValue }));
    }
    mudar('desempenho-v1:mestre', 'leve');
    mudar('desempenho-v1:jogador', 'leve');
    mudar('desempenho-v1:jogador', null);
    assert.deepEqual(estados, [false, true, false]);
    assert.equal(armazenamento.size, 0);
});

test('armazenamento bloqueado permite trocar o modo na sessão', async t => {
    const falhar = () => { throw new Error('Bloqueado'); };
    const { modo, dataset } = await navegador(t, { get: falhar, set: falhar });
    modo.identificarDesempenho('jogador');
    modo.escolherDesempenho('leve');
    assert.equal(dataset.desempenho, 'leve');
    modo.escolherDesempenho('completo');
    assert.equal(dataset.desempenho, 'completo');
});
