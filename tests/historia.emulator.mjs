import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {planejar,reverter} from '../historia.js';
import {confirmarHistoria} from '../historia-transacao.js';

const require=createRequire(import.meta.url);
const {initializeTestEnvironment,assertFails}=require('@firebase/rules-unit-testing');
const {doc,collection,getDoc,getDocsFromServer,runTransaction,serverTimestamp,deleteField,
    setDoc,updateDoc,setLogLevel,onSnapshot}=require('firebase/firestore');
setLogLevel('silent');

test('TESTE PR181 · relógio, repetição, falha, concorrência e restauração',async t=>{
    const env=await initializeTestEnvironment({projectId:'demo-pr181',firestore:{host:'127.0.0.1',port:8189,
        rules:readFileSync(new URL('../firestore.rules',import.meta.url),'utf8')}});
    t.after(()=>env.cleanup());
    const uid='pr181m',player='pr181j';
    const db=env.authenticatedContext(uid,{email:'rpggrupoc5@gmail.com',email_verified:true}).firestore();
    const jogador=env.authenticatedContext(player).firestore();
    const cfg=doc(db,'configuracoes/sobrevivencia'),pasta=collection(db,'fichas');
    const historico=collection(cfg,'historico');
    const alvo=doc(pasta,player),outro=doc(pasta,'pr181b');
    const inicial={ativa:true,ciclo:'teste',hora:3,ultimo:null,contagens:[{id:'chuva',status:'Ativa',nome:'Chuva',min:15}]};
    const f={nome:'TESTE PR181',proprietarioUid:player,pontosVidaAtual:12,sobrevivencia:{v:[8,15,10]}};
    await setDoc(cfg,inicial);
    await setDoc(alvo,f);
    await setDoc(outro,{...f,proprietarioUid:'pr181b'});
    const ler=async ref=>(await getDoc(ref)).data();
    const carregar=async()=>({db,uid,cfg,pasta,historico,doc,runTransaction,getDocsFromServer,serverTimestamp,deleteField,
        gravar:(tx,ref,antes,patch)=>tx.update(ref,patch),config:await ler(cfg),
        turma:(await getDocsFromServer(pasta)).docs.map(x=>({...x.data(),id:x.id}))});
    const base=await carregar();
    assert.ok(base.turma.every(x=>x.nome.startsWith('TESTE PR181')));
    const plano=planejar(base.config,base.turma,{tipo:'avancar',min:120});
    const id=randomUUID();
    const exibidos=[];
    const aplicar=(b=base)=>confirmarHistoria({...b,confirmado:(tempo,copias)=>exibidos.push({tempo,copias})},id,plano);
    for(const campo of [{hora:42},{minuto:5},{contagens:[]},{dificuldade:2},{ultimo:null,versaoTempo:9}])
        await assertFails(updateDoc(doc(jogador,cfg.path),campo));
    await assertFails(updateDoc(doc(jogador,alvo.path),{sobrevivencia:{v:[100,100,100]}}));
    await assert.rejects(aplicar({...base,gravar(tx,ref,antes,patch){tx.update(ref,patch);throw Error('Interrompida')}}),/Interrompida/);
    assert.deepEqual(await ler(cfg),inicial);
    assert.deepEqual(await ler(alvo),f);
    assert.equal(exibidos.length,0);
    const confirma=new Promise((resolve,reject)=>{
        const parar=onSnapshot(doc(jogador,alvo.path),s=>{if(s.data()?.pontosVidaAtual===11){parar();resolve(true)}},reject);
        t.after(parar);
    });
    const [a,b]=await Promise.all([aplicar(),aplicar()]);
    assert.equal(a,b);
    assert.equal(await aplicar(await carregar()),a);
    assert.equal(await confirma,true);
    assert.equal(exibidos.length,1);
    assert.equal(exibidos[0].tempo.hora,5);
    assert.equal(exibidos[0].tempo.ultimaAcaoId,'tempo-'+id);
    assert.equal(exibidos[0].copias.find(x=>x.id===player).depois.pontosVidaAtual,11);
    const depois=await carregar();
    assert.equal(depois.config.hora,5);
    assert.equal(depois.config.contagens[0].status,'Encerrada');
    assert.equal((await ler(alvo)).pontosVidaAtual,11);
    const r=doc(historico,depois.config.ultimo);
    const evento={...await ler(r),id:r.id};
    assert.equal(evento.avisos.length,1);
    const volta=reverter(depois.config,depois.turma,evento);
    await confirmarHistoria(depois,randomUUID(),volta);
    assert.deepEqual(await ler(alvo),f);
    assert.equal((await ler(cfg)).hora,3);
    assert.deepEqual((await ler(cfg)).contagens,inicial.contagens);
    const restaurada=await carregar();
    await updateDoc(outro,{pontosVidaAtual:8});
    await assert.rejects(confirmarHistoria(restaurada,randomUUID(),plano),/mudou/);
    assert.deepEqual(await ler(alvo),f);
    assert.equal((await ler(cfg)).hora,3);
    const nova=await carregar();
    const reinicio=planejar(nova.config,nova.turma,{tipo:'barras',id:player});
    await confirmarHistoria(nova,randomUUID(),reinicio);
    assert.deepEqual((await ler(alvo)).sobrevivencia.v,[100,100,100]);
    assert.deepEqual((await ler(outro)).sobrevivencia.v,[8,15,10]);
    assert.equal((await ler(outro)).pontosVidaAtual,8);
    assert.deepEqual(await ler(r),Object.fromEntries(Object.entries(evento).filter(([k])=>k!=='id')));
    const ponto=await carregar();
    await confirmarHistoria(ponto,randomUUID(),planejar(ponto.config,ponto.turma,{tipo:'tempo',t:0,reset:true}));
    assert.equal((await ler(cfg)).hora,0);
    assert.deepEqual((await ler(cfg)).contagens,inicial.contagens);
    assert.equal((await ler(outro)).pontosVidaAtual,8);
});
