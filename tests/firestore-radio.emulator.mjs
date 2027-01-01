// Apenas emulador demo-pr181. Execute com node --test tests/firestore-radio.emulator.mjs.
import test from 'node:test';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const api = require('firebase/firestore');
const { doc, setDoc, getDoc, getDocs, collection, deleteDoc, disableNetwork, enableNetwork } = api;
api.setLogLevel('silent');
const fonte = readFileSync(new URL('../radio-conta.js', import.meta.url), 'utf8');
const { criarContaRadio } = await import('data:text/javascript;base64,' + Buffer.from(fonte).toString('base64'));
const uid = 'TESTE-PR181-radio', outro = 'TESTE-PR181-outra';
const estacao = n => ({ id: '11111111-1111-1111-1111-11111111111' + n, nome: 'TESTE PR181 ' + n,
    url: 'https://teste.invalid/' + n, codec: 'MP3', pais: 'Brasil', regiao: '' });
const fav = n => 'fav-' + estacao(n).id;
const esperar = async fn => {
    for (let i = 0; i < 200; i++) {
        if (fn()) return;
        await new Promise(r => setTimeout(r, 100));
    }
    assert.fail('Sincronização não chegou');
};

test('TESTE PR181 • rádio privada por conta', async t => {
    const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
    const env = await initializeTestEnvironment({ projectId: 'demo-pr181', firestore: {
        host: '127.0.0.1', port: 8189, rules
    } });
    t.after(() => env.cleanup());
    const a = env.authenticatedContext(uid).firestore(), b = env.authenticatedContext(uid).firestore();
    const c = env.authenticatedContext(outro).firestore();
    const pasta = db => collection(db, 'usuarios', uid, 'radio');
    const ref = db => doc(pasta(db), 'volume');
    await env.withSecurityRulesDisabled(async ctx => {
        for (const id of [uid, outro]) {
            const docs = await getDocs(collection(ctx.firestore(), 'usuarios', id, 'radio'));
            await Promise.all(docs.docs.map(d => deleteDoc(d.ref)));
        }
    });
    await t.test('dono cria e lê, volume inválido e campos extras são recusados', async () => {
        await assertSucceeds(setDoc(ref(a), {valor: 0, em: 1}));
        assert.equal((await getDoc(ref(a))).data().valor, 0);
        for (const valor of [-1, 201, '80']) await assertFails(setDoc(ref(a), {valor, em: 2}));
        await assertFails(setDoc(ref(a), {valor: 40, em: 2, extra: true}));
        await assertFails(setDoc(doc(pasta(a), fav(1)), {valor: estacao(2), em: 3}));
        await assertFails(setDoc(ref(a), {valor: 20, em: 0}));
    });
    await t.test('outra conta e visitante não leem, listam, escrevem nem apagam', async () => {
        const email = rules.match(/function mestre\(\)[^}]*?== "([^"]+)"/)[1];
        const mestreTeste = env.authenticatedContext('TESTE-PR181-mestre', {email, email_verified: true});
        for (const db of [c, mestreTeste.firestore(), env.unauthenticatedContext().firestore()]) {
            await assertFails(getDoc(ref(db)));
            await assertFails(getDocs(pasta(db)));
            await assertFails(setDoc(ref(db), {valor: 90, em: 3}));
            await assertFails(setDoc(doc(pasta(db), 'mudo'), {valor: true, em: 4}));
            await assertFails(deleteDoc(ref(db)));
        }
    });
    const caches = new Map();
    const aparelho = (db, id) => {
        const cache = {
            getItem(k) { return this[k] ?? null; }, setItem(k, v) { this[k] = v; }, removeItem(k) { delete this[k]; }
        };
        const conta = criarContaRadio(new EventTarget(), () => cache);
        caches.set(conta, cache);
        conta.observar(() => {});
        conta.entrar({uid: id}, {...api, db});
        t.after(() => conta.entrar(null));
        return conta;
    };
    const x = aparelho(a, uid), y = aparelho(b, uid);
    const valor = (s,k) => s.sessao.dados.get(k)?.valor;
    await t.test('migração preserva conta e une favoritos por UUID, sem duplicar', async () => {
        const localStorage = caches.get(x);
        localStorage.setItem('radio-jogador-volume', '80');
        localStorage.setItem('radio-jogador-favoritos-v1', JSON.stringify([estacao(1), estacao(1)]));
        const js = readFileSync(new URL('../radio-ao-vivo.js', import.meta.url), 'utf8');
        const trecho = js.slice(js.indexOf('function validarEstacaoRadio'), js.indexOf('export function sinaisRadioAoVivo'))
            + js.slice(js.indexOf('function estacaoDaConta'), js.indexOf('async function alternarFavoritoConta'));
        let vezes = 0;
        const importar = vm.runInNewContext(trecho + '\nimportarRadioLocal', {
            URL, localStorage, contaRadio: x, confirmar: async () => { vezes++; return true; }
        });
        await importar();
        await importar();
        assert.equal(vezes, 1);
        assert.equal(localStorage.getItem('radio-jogador-favoritos-v1'), null);
        y.sessao.alterar(fav(1), estacao(1), true);
        y.sessao.alterar(fav(2), estacao(2), true);
        await esperar(() => valor(x,'volume') === 0 && valor(x,fav(2)));
        assert.equal((await getDocs(pasta(b))).size, 3);
    });
    await t.test('sincroniza ao vivo volume, mudo, animação e estação', async () => {
        for (const [k,v] of Object.entries({volume: 129, mudo: true, animacao: 'fita', ultima: estacao(2)}))
            x.sessao.alterar(k,v);
        await esperar(() => valor(y,'volume') === 129 && valor(y,'ultima'));
        assert.deepEqual(valor(y,'ultima'), estacao(2));
        assert.equal(valor(y,'mudo'), true);
        assert.equal(valor(y,'animacao'), 'fita');
    });
    await t.test('offline mescla, prevalece o ajuste mais novo e não ressuscita remoções', async () => {
        await disableNetwork(a);
        x.sessao.alterar(fav(3), estacao(3));
        x.sessao.alterar('volume', 44);
        await new Promise(r => setTimeout(r, 450));
        y.sessao.alterar(fav(1), null);
        y.sessao.alterar(fav(4), estacao(4));
        y.sessao.alterar('volume', 78);
        await new Promise(r => setTimeout(r, 750));
        await enableNetwork(a);
        await esperar(() => valor(y,fav(3)) && valor(x,fav(4)) && valor(x,'volume') === 78 && valor(x,fav(1)) === null);
        x.sessao.alterar(fav(1), estacao(1), true);
        assert.equal(valor(x,fav(1)), null);
        assert.equal(valor(y,'volume'), 78);
    });
    await t.test('troca de conta isola o cache e login anterior recupera os dados', async () => {
        x.entrar({uid: outro}, {...api, db:c});
        assert.equal(x.sessao.dados.size, 0);
        x.entrar(null);
        x.entrar({uid}, {...api, db:a});
        assert.equal(valor(x,'volume'), 78);
    });
});
