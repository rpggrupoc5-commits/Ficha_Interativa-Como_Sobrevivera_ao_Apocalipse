import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {repassarItem} from '../repasse-item.js';
import {atender} from '../lib/acoes-sobrevivencia.mjs';
import {inventario,referencia} from '../itens-sobrevivencia.js';
import {estado} from '../sobrevivencia.js';

const require=createRequire(import.meta.url);
const {initializeTestEnvironment,assertFails}=require('@firebase/rules-unit-testing');
const {runTransaction,doc,serverTimestamp,setDoc,updateDoc,setLogLevel}=require('firebase/firestore');
setLogLevel('silent');
process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8189';
const projectId='demo-pr181',a='pr181j',b='pr181b',m='pr181m';
const admin=initializeApp({projectId},'repasse-pr181'),db=getFirestore(admin);
const origem=db.doc('fichas/'+a),destino=db.doc('fichas/'+b);
const ficha=uid=>({nome:'TESTE PR181',proprietarioUid:uid,tipo:'jogador',sobrevivencia:{v:[10,10,10]}});
const dados={nome:'Cantil',peso:'1',qtd:2,goles:3,desc:'TESTE PR181',img:''};
const item={dados,posicao:'inv-1',imagemId:'item_pr181'};
let env,jogador,mestre;
const pedir=(f,origem,n=1)=>({id:randomUUID(),ciclo:'teste',ficha:a,acao:'consumir',origem:referencia(origem),n,antes:estado(f.sobrevivencia)});
test.before(async()=>{
    env=await initializeTestEnvironment({projectId,firestore:{host:'127.0.0.1',port:8189,rules:readFileSync(new URL('../firestore.rules',import.meta.url),'utf8')}});
    jogador=env.authenticatedContext(a).firestore();
    mestre=env.authenticatedContext(m,{email:'rpggrupoc5@gmail.com',email_verified:true}).firestore();
    await db.doc('configuracoes/sobrevivencia').set({ativa:true,ciclo:'teste',dificuldade:50});
    await db.doc('configuracoes/acessoFichas').set({exigirAprovacao:false});
});
test.beforeEach(async()=>{
    await origem.set({...ficha(a),itensMochila:[item]});
    await origem.collection('imagens').doc(item.imagemId).set({imagem:'arte TESTE PR181'});
    await destino.set(ficha(b));
});
test.after(async()=>{await env?.cleanup();await deleteApp(admin)});
const ler=async()=> (await origem.get()).data();
async function abrirPedido(){
    const id=randomUUID(),f=await ler(),d=f.itensMochila[0].dados;
    const {sv,frascos,img,...resumo}=d;
    await setDoc(doc(jogador,'transferenciasItens',id),{remetenteUid:a,remetenteNome:'TESTE PR181',fichaOrigemId:a,
        fichaOrigemNome:'TESTE PR181',origemCampo:'itensMochila',origemPosicao:item.posicao,item:resumo,imagemId:item.imagemId,
        destinatarioNome:'TESTE PR181',destinatarioFichaId:b,status:'pendente',criadoEm:serverTimestamp()});
    return id;
}
const aceitar=id=>repassarItem({db:mestre,runTransaction,doc,serverTimestamp,usuarioAtual:{uid:m}},id,b);

test('TESTE PR181 • pedido pelo jogador e repasse único, versão, pilha, imagem e saldo',async()=>{
    const inicial=await ler();
    const r=await atender(db,{uid:a},pedir(inicial,inventario(inicial)[0]));
    assert.ok(r.mensagem,r.erro);
    const f=await ler(),d=f.itensMochila[0].dados;
    assert.deepEqual(inventario(f).map(x=>x.s.ml),[400,1000]);
    const id=await abrirPedido();
    const estoque='configuracoes/sobrevivencia/estoque/'+d.reciboItem;
    await assertFails(updateDoc(doc(mestre,estoque),{ficha:b,repasse:id}));
    await assertFails(updateDoc(doc(jogador,estoque),{ficha:b,repasse:id}));
    await aceitar(id);
    await assert.rejects(aceitar(id),/resolvida/);
    assert.deepEqual((await ler()).itensMochila,[]);
    const alvo=(await destino.get()).data();
    assert.equal(alvo.itensEquipamento.length,1);
    const [entrada]=alvo.itensEquipamento;
    assert.equal(entrada.posicao,'COFRE:0');
    assert.deepEqual(entrada.dados,d);
    assert.equal((await destino.collection('imagens').doc(entrada.imagemId).get()).get('imagem'),'arte TESTE PR181');
    assert.equal((await db.doc(estoque).get()).get('ficha'),b);
    assert.deepEqual(inventario(alvo).map(x=>x.s.ml),[400,1000]);
    const [fonte]=inventario(alvo);
    const fim=await atender(db,{uid:b},{id:randomUUID(),ficha:b,ciclo:'teste',acao:'esvaziar',origem:referencia(fonte)});
    assert.ok(fim.mensagem,fim.erro);
    assert.deepEqual(inventario((await destino.get()).data()).map(x=>x.s.ml),[0,1000]);
});

test('TESTE PR181 • item antigo mantém os goles e o pedido não aceita saldo diferente',async()=>{
    const id=await abrirPedido();
    await origem.update({itensMochila:[{...item,dados:{...dados,goles:1}}]});
    await assert.rejects(aceitar(id),/mudou/);
    assert.equal((await destino.get()).get('itensEquipamento'),undefined);
    await aceitar(await abrirPedido());
    assert.equal((await destino.get()).get('itensEquipamento')[0].dados.goles,1);
});

test('TESTE PR181 • efeitos e porções forjados na própria ficha não alteram as barras',async()=>{
    const f=await ler(),p=pedir(f,inventario(f)[0]);
    const r=await atender(db,{uid:a},p);
    assert.ok(r.mensagem,r.erro);
    const salvo=await ler();
    for(const mutar of [
        d=>d.sv.efeitos=[100,100,100], d=>d.sv.porcoes=1, d=>d.sv.ml=9000,
        d=>d.frascos[1].base=1,d=>d.qtd=7,d=>delete d.reciboItem
    ]){
        const falso=structuredClone(salvo);
        mutar(falso.itensMochila[0].dados);
        await updateDoc(doc(jogador,'fichas',a),{itensMochila:falso.itensMochila});
        const op=inventario(falso)[0];
        const res=await atender(db,{uid:a},op?pedir(falso,op):{...p,id:randomUUID()});
        assert.ok(res.erro);
        assert.deepEqual((await ler()).sobrevivencia,salvo.sobrevivencia);
    }
});

test('TESTE PR181 • peso, família e efeitos adulterados em item antigo ficam sujeitos ao catálogo',async()=>{
    const estoque=[
        {posicao:'inv-1',dados:{nome:'Água Mineral',peso:100,qtd:1,familia:'refeicao',efeitos:[100,100,100],ml:100000}},
        {posicao:'inv-2',dados:{nome:'Chocolate Amargo',peso:.10,qtd:1,porcoes:1,efeitos:[100,100,100]}},
        {posicao:'inv-3',dados:{nome:'Provisão desconhecida',peso:.15,qtd:1,efeitos:[100,100,100]}}
    ];
    await updateDoc(doc(jogador,'fichas',a),{itensMochila:estoque});
    let f=await ler();
    const [agua,,incerto]=inventario(f);
    assert.equal(incerto.s,null);
    assert.ok((await atender(db,{uid:a},pedir(f,incerto))).erro);
    const r=await atender(db,{uid:a},{...pedir(f,agua),ganho:100,efeitos:[100,100,100]});
    assert.ok(r.mensagem,r.erro);
    f=await ler();
    assert.deepEqual(f.sobrevivencia.v,[10,35,10]);
    const chocolate=inventario(f)[1];
    assert.ok((await atender(db,{uid:a},pedir(f,chocolate,5))).erro);
    assert.ok((await atender(db,{uid:a},pedir(f,chocolate))).mensagem);
    assert.deepEqual((await ler()).sobrevivencia.v,[15,32.5,11.25]);
});

test('TESTE PR181 • classificação manual preserva lugar, quantidade, imagem e não concede benefício',async()=>{
    const antigo={...item,dados:{nome:'Provisão do abrigo',peso:.10,qtd:3,img:'imagem TESTE PR181',desc:'legado'}};
    await origem.update({itensMochila:[antigo]});
    const antes=await ler();
    const [entrada]=inventario(antes);
    const r=await atender(db,{uid:a},{...pedir(antes,entrada),acao:'classificar',familia:'lanche',
        efeitos:[100,100,100],porcoes:300,ml:99999});
    assert.ok(r.mensagem,r.erro);
    const depois=await ler(),[real]=depois.itensMochila;
    assert.equal(depois.itensMochila.length,1);
    assert.deepEqual(depois.sobrevivencia,antes.sobrevivencia);
    assert.equal(real.posicao,antigo.posicao);
    assert.equal(real.imagemId,antigo.imagemId);
    for(const k of ['nome','desc','img','qtd'])assert.equal(real.dados[k],antigo.dados[k]);
    assert.deepEqual(real.dados.sv.efeitos,[15,0,0]);
    assert.equal(real.dados.sv.porcoes,1);
    assert.equal(real.dados.sv.ml,0);
});

test('TESTE PR181 • limpar os dados internos não recria o saldo registrado nem libera repasse',async()=>{
    const f=await ler();
    assert.ok((await atender(db,{uid:a},pedir(f,inventario(f)[0]))).mensagem);
    const salvo=await ler(),original=salvo.itensMochila[0];
    assert.equal(original.versaoEstoque,original.dados.reciboItem);
    const limpo={...original,dados:{...dados,goles:5}};
    await updateDoc(doc(jogador,'fichas',a),{itensMochila:[limpo]});
    const alterada=await ler();
    const p=pedir(alterada,inventario(alterada)[0]);
    for(const acao of ['consumir','esvaziar','classificar']){
        assert.ok((await atender(db,{uid:a},{...p,acao,id:randomUUID(),familia:'agua'})).erro);
    }
    await assert.rejects(aceitar(await abrirPedido()),/registro/);
    assert.deepEqual(await ler(),alterada);
    assert.equal((await destino.get()).get('itensEquipamento'),undefined);
    const estoque=await db.doc('configuracoes/sobrevivencia/estoque/'+original.versaoEstoque).get();
    assert.equal(estoque.get('sv.ml'),400);
});

test('TESTE PR181 • duplicata oculta, nome trocado, versão antiga e cópia em outra ficha',async()=>{
    const f=await ler();
    await atender(db,{uid:a},pedir(f,inventario(f)[0]));
    const salvo=await ler(),original=salvo.itensMochila[0];
    for(const itens of [
        [original,{...original,posicao:'inv-2',dados:{...original.dados,qtd:0}}],
        [{...original,dados:{...original.dados,nome:'Pastilha'}}],
        [{...original,dados:{...original.dados,goles:5}}],
        [{...original,versaoEstoque:randomUUID()}],
        [{dados:original.dados,posicao:original.posicao}]
    ]){
        await updateDoc(doc(jogador,'fichas',a),{itensMochila:itens});
        const fake=await ler();
        assert.ok((await atender(db,{uid:a},pedir(fake,inventario(fake)[0]))).erro);
        assert.deepEqual(await ler(),fake);
    }
    await destino.update({itensMochila:[original]});
    const outra=(await destino.get()).data();
    assert.ok((await atender(db,{uid:b},{...pedir(outra,inventario(outra)[0]),ficha:b})).erro);
    assert.deepEqual((await destino.get()).data(),outra);
    await origem.update({itensMochila:[original]});
    await assert.rejects(aceitar(await abrirPedido()),/repetido/);
    assert.ok((await atender(db,{uid:a},pedir(salvo,inventario(salvo)[0]))).mensagem);
    const novo=await ler();
    await updateDoc(doc(jogador,'fichas',a),{itensMochila:[original]});
    const repetida=await ler();
    assert.ok((await atender(db,{uid:a},pedir(repetida,inventario(repetida)[0]))).erro);
    assert.deepEqual((await ler()).sobrevivencia,novo.sobrevivencia);
});

test('TESTE PR181 • cadastro livre, movimento e consumo sem mudar o saldo de outro item',async()=>{
    const f=await ler();
    await atender(db,{uid:a},pedir(f,inventario(f)[0]));
    const registrado=(await ler()).itensMochila[0];
    const novo={posicao:'inv-1',dados:{nome:'Lanche da casa',familia:'lanche',qtd:1,peso:.2,efeitos:[100,100,100]}};
    await updateDoc(doc(jogador,'fichas',a),{itensMochila:[novo],itensEquipamento:[{...registrado,posicao:'eq-2'}]});
    let atual=await ler();
    assert.ok((await atender(db,{uid:a},pedir(atual,inventario(atual)[0]))).mensagem);
    atual=await ler();
    assert.deepEqual(atual.sobrevivencia.v,[25,20,10]);
    assert.deepEqual(inventario(atual).map(x=>x.s.ml),[400,1000]);
    assert.ok((await atender(db,{uid:a},pedir(atual,inventario(atual)[0]))).mensagem);
    assert.deepEqual(inventario(await ler()).map(x=>x.s.ml),[200,1000]);
});

test('TESTE PR181 • pedido antigo também registra o saldo e rejeita a remoção do recibo',async()=>{
    const antigo={posicao:'inv-1',dados:{nome:'Lata de feijão',qtd:2,peso:.3}};
    await origem.update({itensMochila:[antigo]});
    const pedido={acao:'refeicao',posicao:'inv-1',campo:'itensMochila',nome:antigo.dados.nome,
        ficha:a,ciclo:'teste',qtd:2,goles:0,id:randomUUID()};
    const ok=await atender(db,{uid:a},pedido);
    assert.ok(ok.mensagem,ok.erro);
    const salvo=await ler();
    assert.equal(salvo.itensMochila[0].dados.qtd,1);
    assert.ok(salvo.itensMochila[0].versaoEstoque);
    await updateDoc(doc(jogador,'fichas',a),{itensMochila:[{...salvo.itensMochila[0],dados:antigo.dados}]});
    assert.ok((await atender(db,{uid:a},{...pedido,id:randomUUID()})).erro);
    assert.deepEqual((await ler()).sobrevivencia.v,[50,10,10]);
});

test('TESTE PR181 • recibo anterior sem nome mantém os goles e recebe a nova versão no consumo',async()=>{
    const f=await ler();
    assert.ok((await atender(db,{uid:a},pedir(f,inventario(f)[0]))).mensagem);
    const [atual]=(await ler()).itensMochila;
    const {versaoEstoque,...anterior}=atual;
    const ref=db.doc('configuracoes/sobrevivencia/estoque/'+versaoEstoque);
    const {nome,...legado}=(await ref.get()).data();
    await ref.set(legado);
    await origem.update({itensMochila:[anterior]});
    const antes=await ler();
    assert.deepEqual(inventario(antes).map(x=>x.s.ml),[400,1000]);
    const res=await atender(db,{uid:a},pedir(antes,inventario(antes)[0]));
    assert.ok(res.mensagem,res.erro);
    const depois=await ler(),[novo]=depois.itensMochila;
    assert.deepEqual(inventario(depois).map(x=>x.s.ml),[200,1000]);
    assert.equal(novo.versaoEstoque,novo.dados.reciboItem);
    assert.equal(novo.imagemId,anterior.imagemId);
    assert.equal(novo.posicao,anterior.posicao);
    assert.equal(novo.dados.qtd,anterior.dados.qtd);
    assert.equal((await ref.get()).get('substituido'),true);
    assert.equal((await db.doc('configuracoes/sobrevivencia/estoque/'+novo.versaoEstoque).get()).get('nome'),nome);
});
