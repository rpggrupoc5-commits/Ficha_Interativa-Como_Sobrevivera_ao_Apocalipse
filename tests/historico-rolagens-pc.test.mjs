import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const js = readFileSync(new URL('../script.js', import.meta.url), 'utf8');
const trecho = (inicio, fim) => js.slice(js.indexOf(inicio), js.indexOf(fim, js.indexOf(inicio)));
const documento = (n, uid = 'TESTE PR181') => ({
    id: String(n),
    data: () => ({ remetenteUid: uid, criadoEm: { toMillis: () => n, valueOf: () => n } })
});

function painel() {
    const listas = [], animacoes = [], consultas = [];
    const contexto = vm.createContext({
        db: {}, usuarioAtual: { uid: 'mestre' }, rolagensPublicas: new Map(),
        rolagemAnimacaoAtual: null, commMensagens: new Map(), rolagemIdDaMensagem: m => m.id,
        collection: () => 'rolagens', query: (...args) => args, orderBy: campo => campo,
        limit: n => n, startAfter: doc => doc.id,
        onSnapshot(q, receber) { consultas.push(q); contexto.receber = receber; },
        document: { getElementById: id => id === 'rolagem-filtro-mestre' ? { value: contexto.filtro } : id },
        rolagemMostrarAnimacao(item) { animacoes.push(item.id); contexto.rolagemAnimacaoAtual = item; },
        rolagemRenderizarNoHistorico(id, lista) {
            assert.equal(id, 'rolagem-master-historico');
            listas.push(Array.from(lista, item => item.id));
        },
        rolagemAtualizarContadorExclusao() {}
    });
    vm.runInContext(trecho('const TAMANHO_HISTORICO', 'function rolagemPararListener') +
        trecho('function rolagemAtualizarLista(', 'function rolagemRenderizarNoHistorico(') +
        'ouvirRolagensMestrePC()', contexto);
    const docs = Array.from({ length: 50 }, (_, i) => documento(50 - i));
    contexto.receber({ docs, size: docs.length, docChanges: () => docs.map(doc => ({ type: 'added', doc })) });
    return { contexto, listas, animacoes, consultas };
}

test('Mestre PC limita a escuta e guarda a atualização até fechar a mesa', () => {
    const { contexto, listas, animacoes, consultas } = painel();
    assert.equal(consultas[0].at(-1), 50);
    assert.deepEqual(animacoes, []);
    contexto.receber({ size: 50, docs: [documento(2)], docChanges: () => [
        { type: 'removed', doc: documento(1) }, { type: 'added', doc: documento(51) }
    ] });
    assert.deepEqual(animacoes, ['51']);
    assert.equal(listas.length, 1);
    contexto.rolagemAnimacaoAtual = null;
    contexto.rolagemAtualizarLista();
    assert.equal(listas.at(-1).at(-1), '51');
    assert.equal(listas.at(-1).length, 50);
    contexto.receber({ size: 50, docs: [documento(1)], docChanges: () => [
        { type: 'removed', doc: documento(51) }, { type: 'added', doc: documento(1) }
    ] });
    assert.deepEqual(animacoes, ['51']);
});

test('filtro alcança jogadas antigas e descarta a página de um filtro anterior', async () => {
    const { contexto, listas } = painel();
    contexto.filtro = 'TESTE PR181 Bravo';
    contexto.getDocs = async q => {
        assert.equal(q.at(-2), '1');
        return { docs: [documento(0, 'TESTE PR181 Bravo')], size: 1 };
    };
    contexto.rolagemAtualizarLista();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(listas.at(-1), ['0']);
    contexto.rolagemAtualizarLista();
    contexto.filtro = 'todas';
    contexto.rolagemAtualizarLista();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(listas.at(-1).length, 50);
});
