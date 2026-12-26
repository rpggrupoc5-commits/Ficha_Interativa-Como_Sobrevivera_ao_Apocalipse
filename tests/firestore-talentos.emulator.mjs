// Execute com node --test tests/firestore-talentos.emulator.mjs e o emulador
// demo-pr181 na porta 8189. Dependências de teste: @firebase/rules-unit-testing, firebase.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const { doc, setDoc, updateDoc, getDoc, setLogLevel } = require('firebase/firestore');
setLogLevel('silent');

test('TESTE PR181 • permissão de corrigir talentos', async t => {
    const env = await initializeTestEnvironment({
        projectId: 'demo-pr181',
        firestore: { host: '127.0.0.1', port: 8189, rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') }
    });
    t.after(() => env.cleanup());
    const uid = 'teste-pr181-talentos';
    const caminho = 'fichas/' + uid;
    const dono = doc(env.authenticatedContext(uid).firestore(), caminho);
    const convidado = doc(env.authenticatedContext('teste-pr181-visitante').firestore(), caminho);
    const atualizar = (ref, campos) => env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), ref), campos, {merge:true}));
    const inicial = { nome:'TESTE PR181', proprietarioUid:uid, edicaoBloqueada:false,
        talentos:['Teste'], talentosAdquiridos:[{id:'original',talentoId:1,custo:1,nivel:1}] };
    const retirar = { talentos:[], talentosAdquiridos:[] };
    await atualizar(caminho, inicial);
    await atualizar(caminho+'/acessos/teste-pr181-visitante', { permissao:'visualizar' });
    await assertFails(updateDoc(convidado, retirar));
    await atualizar(caminho, {edicaoBloqueada:true});
    await assertFails(updateDoc(dono, retirar));
    await atualizar(caminho, {edicaoBloqueada:false});
    assert.deepEqual((await getDoc(dono)).data().talentosAdquiridos, inicial.talentosAdquiridos);
    await assertSucceeds(updateDoc(dono, retirar));
    await atualizar(caminho, inicial);
    await atualizar(caminho+'/acessos/teste-pr181-visitante', { permissao:'editar' });
    await assertSucceeds(updateDoc(convidado, retirar));
    assert.deepEqual((await getDoc(dono)).data().talentosAdquiridos, []);
});
