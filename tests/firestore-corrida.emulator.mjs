// Execute com node --test tests/firestore-corrida.emulator.mjs e o emulador
// demo-pr181 na porta 8189. Dependências de teste: @firebase/rules-unit-testing, firebase.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const { doc, setDoc, updateDoc, getDoc, writeBatch, serverTimestamp, deleteField, collection, setLogLevel } = require('firebase/firestore');
setLogLevel('silent');

test('TESTE PR181 • integridade da corrida', async t => {
    const env = await initializeTestEnvironment({
        projectId: 'demo-pr181',
        firestore: { host: '127.0.0.1', port: 8189, rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') }
    });
    t.after(() => env.cleanup());
    const uid = 'teste-pr181-a', id = 'teste-pr181-combate';
    const banco = env.authenticatedContext(uid).firestore();
    const outra = env.authenticatedContext('teste-pr181-b').firestore();
    const path = 'fichas/' + uid, ficha = doc(banco, path);
    const mesa = 'combatesArsenal/' + id;
    const espelho = doc(banco, mesa + '/movimentacao/' + uid);
    const config = 'configuracoes/combateArsenal';
    const corrida = { combateId: id, rodada: 1, ativa: true, total: 12, restantes: 8, bonus: 0, gastosAntes: 0, disponivelInicial: 6 };
    const base = { nome: 'TESTE PR181 A', proprietarioUid: uid, movimentoGasto: 6, movimentacao: 6, movimentoReposicaoId: 'rodada1' };
    const resumo = { gasto: 6, maximo: 6, corrida: { total: 12, restantes: 8, rodada: 1 } };
    const preparar = (p, dados) => env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), p), dados));
    await preparar(config, { ativo: true, id });
    await preparar(mesa, { iniciativa: { rodada: 1, fila: [{ ids: ['teste-pr181-b'] }] } });
    await t.test('criação e início diretos recusados inclusive fora da vez', async () => {
        const nova = doc(outra, 'fichas/teste-pr181-b');
        await assertFails(setDoc(nova, { nome: 'TESTE PR181 B', corrida }));
        await preparar(path, base);
        await assertFails(updateDoc(ficha, { corrida }));
        await assertFails(setDoc(espelho, resumo));
        await assertSucceeds(updateDoc(ficha, { diario: 'TESTE PR181' }));
    });
    await preparar(path, { ...base, corrida });
    function debitar(depois, opcoes = {}) {
        const lote = writeBatch(banco);
        const ref = opcoes.recibo || doc(collection(ficha, 'historicoEdicoes'));
        lote.update(ficha, { corrida: { ...corrida, restantes: depois, ativa: depois > 0, ...opcoes.campos }, corridaAuditoriaId: ref.id });
        if (!opcoes.recibo) lote.set(ref, { autorUid: uid, quando: serverTimestamp(), campos: ['TESTE PR181'], imagens: [],
            quadrados: { antes: opcoes.antes ?? 8, depois } });
        return lote.commit();
    }
    await t.test('tipos, total, origem e saldo protegidos mesmo com recibo', async () => {
        for (const campos of [{ total: 100 }, { total: 10 }, { bonus: 2 }, { gastosAntes: 3 }, { disponivelInicial: 20 },
            { ativa: false }, { combateId: 'outro' }, { rodada: 2 }, { extra: true }]) await assertFails(debitar(6, { campos }));
        for (const n of [9, 99, -1, 1.5, '2']) await assertFails(debitar(n));
        await assertFails(debitar(0, { campos: { ativa: true } }));
        await assertFails(updateDoc(ficha, { corrida: null }));
        await assertFails(updateDoc(ficha, { corrida: deleteField() }));
        await assertFails(updateDoc(ficha, { 'corrida.restantes': 5 }));
        await assertFails(debitar(6, { antes: 9 }));
        await assertFails(updateDoc(doc(outra, path), { 'corrida.restantes': 5 }));
        assert.deepEqual((await getDoc(ficha)).data().corrida, corrida);
    });
    await t.test('Central aceita apenas espelho exato da ficha', async () => {
        await assertSucceeds(setDoc(espelho, resumo));
        for (const c of [null, { ...resumo.corrida, restantes: 9 }, { ...resumo.corrida, total: 15 },
            { ...resumo.corrida, rodada: 2 }, { ...resumo.corrida, ativa: true }]) {
            await assertFails(setDoc(espelho, { ...resumo, corrida: c }));
        }
        await assertFails(setDoc(doc(outra, espelho.path), resumo));
        await assertFails(setDoc(espelho, { gasto: 6, maximo: 6 }));
    });
    await t.test('reação fora da vez, histórico, concorrência, zero e proibição de reativar', async () => {
        await assertSucceeds(debitar(6));
        const dados = (await getDoc(ficha)).data();
        assert.equal(dados.corrida.restantes, 6);
        await assertFails(setDoc(espelho, resumo));
        await assertFails(debitar(4, { recibo: doc(ficha, 'historicoEdicoes', dados.corridaAuditoriaId) }));
        await assertFails(debitar(4));
        await assertSucceeds(debitar(0, { antes: 6 }));
        await assertSucceeds(setDoc(espelho, { ...resumo, corrida: null }));
        await assertFails(updateDoc(ficha, { corrida }));
    });
    await t.test('rodada vencida ou combate encerrado não aceita débitos', async () => {
        await preparar(path, { ...base, corrida });
        await preparar(mesa, { iniciativa: { rodada: 2 } });
        await assertFails(debitar(6));
        await assertFails(setDoc(espelho, resumo));
        await preparar(config, { ativo: false, id });
        await assertFails(debitar(6));
        await assertFails(setDoc(espelho, resumo));
        const lote = writeBatch(banco);
        const ref = doc(collection(banco, 'movimentosMesa'));
        lote.update(ficha, { corrida: null, movimentoGasto: 0, movimentoReposicaoId: ref.id });
        lote.set(ref, { fichaId: uid, personagem: base.nome, fonte: 'Jogador', autorUid: uid, anterior: 0, restaurado: 6, quando: serverTimestamp() });
        await assertSucceeds(lote.commit());
    });
});
