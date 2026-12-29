// Executar em série com os demais testes de regras na porta 8189.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { atender } from '../lib/acoes-sobrevivencia.mjs';
import handler from '../api/sobrevivencia.mjs';
import { opcoes, avancar } from '../sobrevivencia.js';

process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8189';
const app=initializeApp({projectId:'demo-pr181'},'teste-pr181');
const db=getFirestore(app);
const dono={uid:'pr181j'};
const ref=db.doc('fichas/pr181j');
const pedido=db.doc('pedidosSobrevivencia/pr181j');
const cfg=db.doc('configuracoes/sobrevivencia');
const acesso=db.doc('configuracoes/acessoFichas');
const item=nome=>[{posicao:'inv-1',dados:{nome,qtd:2}}];
const inicial={nome:'TESTE PR181',proprietarioUid:dono.uid, constituicao:12, pontosVidaAtual:20,pontosVidaMaximo:20,
    sobrevivencia:{v:[12,10,40]},itensMochila:item('Lata de feijão'),itensEquipamento:item('Garrafa de água')};
const ler=async()=> (await ref.get()).data();
const acao=(acao,op={})=>({ficha:ref.id,ciclo:'teste',id:randomUUID(),acao,...op});
const comer=()=>acao('refeicao',opcoes(inicial)[0]);
test.beforeEach(async()=>{
    await Promise.all([ref.set(inicial),pedido.delete(),acesso.delete(),
        cfg.set({ativa:true,hora:0,ciclo:'teste',dificuldade:50})]);
});
test.after(async()=>{await deleteApp(app);});

test('TESTE PR181 • POST autenticado obrigatório',async()=>{
    for (const [method,esperado] of [['GET',405],['POST',401]]) {
        let status;
        await handler({method,headers:{}},{setHeader(){},status(n){status=n;return this;},end(){}});
        assert.equal(status,esperado);
    }
});
test('TESTE PR181 • sequência sem Central e descanso só pelo relógio',async()=>{
    for (const p of [comer(),acao('cantil',opcoes(inicial)[1]),acao('cochilo')])
        assert.ok((await atender(db,dono,p)).mensagem);
    const f=await ler();
    assert.deepEqual(f.sobrevivencia.v,[52,60,40]);
    assert.equal(f.itensMochila[0].dados.qtd,1);
    assert.equal(f.itensEquipamento[0].dados.qtd,1);
    assert.equal(f.sobrevivencia.dormindo,true);
    const primeira=avancar(f,0,1).alteracoes;
    assert.equal(primeira.sobrevivencia.v[2],40);
    assert.equal(avancar({...f,...primeira},1,1).alteracoes.sobrevivencia.v[2],65);
    assert.equal((await pedido.get()).exists,false);
});
test('TESTE PR181 • resposta perdida e duas confirmações concorrentes',async()=>{
    const p=comer();
    const consulta={...p,acao:'consultar'};
    assert.deepEqual(await atender(db,dono,consulta),{semRecibo:true});
    assert.deepEqual(await ler(),inicial);
    const [a,b]=await Promise.all([atender(db,dono,p),atender(db,dono,p)]);
    assert.ok(a.mensagem);
    assert.deepEqual(a,b);
    assert.deepEqual(await atender(db,dono,consulta),a);
    assert.deepEqual(await atender(db,dono,p),a);
    assert.ok((await atender(db,dono,comer())).erro);
    assert.equal((await ler()).itensMochila[0].dados.qtd,1);
    assert.equal((await ler()).sobrevivencia.v[0],52);
});
test('TESTE PR181 • legado é cancelado e ajuda manual não bloqueia',async()=>{
    await pedido.set({pendente:true,acao:'gole',ciclo:'teste',uid:dono.uid});
    await atender(db,dono,acao('limpar'));
    assert.equal((await pedido.get()).get('pendente'),false);
    assert.deepEqual(await ler(),inicial);
    await pedido.set({pendente:true,acao:'ajudaFome',ciclo:'teste',uid:dono.uid,quando:Timestamp.now()});
    await atender(db,dono,acao('limpar'));
    await atender(db,dono,acao('cochilo'));
    assert.equal((await ler()).sobrevivencia.dormindo,true);
    assert.equal((await pedido.get()).get('pendente'),true);
    await atender(db,dono,acao('cancelarAjuda',{quando:(await pedido.get()).get('quando').toMillis()}));
    assert.equal((await pedido.get()).get('pendente'),false);
});
test('TESTE PR181 • rejeita outra ficha, bloqueio, sessão vencida e regra desligada',async()=>{
    assert.ok((await atender(db,{uid:'pr181b'},comer())).erro);
    await ref.update({edicaoBloqueada:true});
    assert.ok((await atender(db,dono,comer())).erro);
    await ref.set(inicial);
    await acesso.set({exigirAprovacao:true});
    await ref.collection('entradas').doc(dono.uid).set({modo:'sessao',liberadoEm:Timestamp.fromMillis(0)});
    assert.ok((await atender(db,dono,comer())).erro);
    await acesso.delete();
    await cfg.update({ativa:false});
    assert.ok((await atender(db,dono,comer())).erro);
    assert.deepEqual(await ler(),inicial);
});
test('TESTE PR181 • item, quantidade, porção e ganho conferidos no servidor',async()=>{
    for (const invalido of [{acao:'lanche'},{qtd:1},{nome:'Sopa'},{posicao:'outro'},{campo:'armas'},{ciclo:'velho'},{acao:'ajustar'}])
        assert.ok((await atender(db,dono,{...comer(),...invalido})).erro);
    assert.deepEqual(await ler(),inicial);
    await atender(db,dono,{...comer(),ganho:100,sobrevivencia:{v:[100,100,100]}});
    assert.deepEqual((await ler()).sobrevivencia.v,[52,10,40]);
});
test('TESTE PR181 • água suja ignora D20, dificuldade e ganho enviados pelo cliente',async()=>{
    await ref.update({itensEquipamento:item('Garrafa de água suja')});
    const o=opcoes(await ler()).find(o=>o.acao==='gole');
    const r=await atender(db,dono,acao('gole',{...o,suja:false,ganho:100,d20:20,dificuldade:1}));
    assert.match(r.mensagem,/Doente leve/);
    const f=await ler();
    assert.deepEqual(f.sobrevivencia.v,[12,15,40]);
    assert.equal(f.itensEquipamento[0].dados.goles,4);
    assert.equal(f.condicoesSaude[0].intensidade,'leve');
});
