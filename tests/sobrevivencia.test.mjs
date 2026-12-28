import test from 'node:test';
import assert from 'node:assert/strict';
import {estado, ajustar, faixa, penalidades, penalidadeIniciativa, avancar, dormir, recuperar, opcoes, consumir, testarAgua, desfazer} from '../sobrevivencia.js';
import {calcularSaudeFicha} from '../regras-saude.js';
const f = {nome:'TESTE PR181',pontosVidaAtual:20};
const ficha = (v,extra={}) => ({...f,sobrevivencia:{v,...extra}});
const proximo = (f,t,h) => ({...f,...avancar(f,t,h).alteracoes});

test('ficha antiga começa cheia e as faixas incluem 50, 25 e zero',()=>{
 assert.deepEqual(estado().v,[100,100,100]);
 assert.deepEqual([100,51,50,26,25,1,0].map(faixa),['Bem','Bem','Cuidado','Cuidado','Perigo','Perigo','Zero']);
 assert.throws(()=>ajustar(null,1,101));
});
test('só o relógio do Mestre avança, em blocos de 4 h',()=>{
 let a=f;
 for(let i=0;i<3;i++) a=proximo(a,i,1);
 assert.deepEqual(a.sobrevivencia.v,[100,100,100]);
 assert.deepEqual(proximo(a,3,1).sobrevivencia.v,[92,85,90]);
 assert.deepEqual(proximo(f,0,8),proximo(proximo(f,0,4),4,4));
 assert.deepEqual(proximo(f,0,8).sobrevivencia.v,[84,70,80]);
 assert.throws(()=>proximo(f,0,-4));
});
test('descontos acumulam nas bases e nas reações, com desligamento reversível',()=>{
 const bases={forca:12,destreza:17,percepcao:12,inteligencia:12,constituicao:12};
 for(const [n,d] of [[51,0],[50,1],[25,2]]){
 const s={v:[n,n,n]};
 const a=calcularSaudeFicha({bases,pvAtual:20,pvMaximo:20,efeitosTalentos:penalidades(s,true)}).atributos;
 assert.equal(a.forca.final,12-d);assert.equal(a.constituicao.final,12-d);assert.equal(a.inteligencia.final,12-d);
 assert.equal(a.percepcao.final,12-2*d);assert.equal(a.destreza.final,17-d);
 assert.equal(a['destreza-acao'].final,(17-d)*3);assert.equal(a['forca-acao'].final,(12-d)*3);
 assert.equal(a.defesa.final,17-d);assert.equal(a.esquiva.final,17-d);
 assert.equal(penalidadeIniciativa(s,true),d);
 assert.equal(penalidadeIniciativa(s,false),0);assert.deepEqual(penalidades(s,false),[]);
 }
});
test('cochilo completo, sono de oito horas, Fome e Sede caem dormindo',()=>{
 const s=ficha([100,100,0]);
 s.sobrevivencia=dormir(s.sobrevivencia,8);
 const a=proximo(s,0,1); assert.equal(a.sobrevivencia.v[2],0);
 assert.equal(proximo(a,1,1).sobrevivencia.v[2],25);
 const b=proximo(s,0,8);assert.deepEqual(b.sobrevivencia.v,[84,70,100]);assert.equal(b.sobrevivencia.dormindo,false);
 const c=proximo({...f,sobrevivencia:dormir({v:[100,100,30]},2)},0,4);
 assert.deepEqual(c.sobrevivencia.v,[92,85,45]);
});
test('zero simultâneo começa a cobrar na hora seguinte e desconta só um PV por hora',()=>{
 const a=proximo(ficha([8,15,10]),0,4);
 assert.equal(a.pontosVidaAtual,20);assert.equal(a.sobrevivencia.desmaiado,true);
 const b=proximo(a,4,4);assert.equal(b.pontosVidaAtual,16);
 const c=recuperar(recuperar(b.sobrevivencia,'refeicao'),'cantil');
 assert.equal(c.desmaiado,true);assert.equal(ajustar(c,2,25).desmaiado,false);
});
test('refeição, lanche, gole e cantil respeitam limite e água suja',()=>{
 const s={v:[10,10,10]};
 for(const [tipo,i,n] of [['refeicao',0,40],['lanche',0,15],['gole',1,10],['cantil',1,50]]){
 assert.equal(recuperar(s,tipo).v[i],10+n);
 if(i)assert.equal(recuperar(s,tipo,true).v[i],10+n/2);
 }
 assert.equal(recuperar({v:[90,20,20]},'refeicao').v[0],100);
 assert.equal(testarAgua(12,3,15),true);assert.equal(testarAgua(12,2,15),false);
 assert.equal(testarAgua(20,1,10),false);assert.throws(()=>testarAgua(12,4,null));
});
test('goles descontam um quinto, protegem o saldo e rejeitam item desatualizado',()=>{
 for(const campo of ['itensEquipamento','itensMochila']){
 let a={...ficha([10,10,10]),[campo]:[{posicao:'A',dados:{nome:'Cantil de água suja',qtd:2}}]};
 const pedido=opcoes(a)[1];
 for(let i=0;i<5;i++){
 a={...a,...consumir(a,opcoes(a).find(x=>x.acao==='gole'))};
 if(!i){assert.equal(opcoes(a).length,1);assert.throws(()=>consumir(a,pedido))}
 }
 assert.equal(a.sobrevivencia.v[1],35);assert.equal(a[campo][0].dados.qtd,1);
 assert.equal(consumir(a,opcoes(a)[0])[campo].length,0);
 }
});
test('desfazer protege edições posteriores e recupera PV e barras',()=>{
 const a=ficha([0,0,30]),depois=avancar(a,0,4).alteracoes;
 const r={antes:{sobrevivencia:a.sobrevivencia,pontosVidaAtual:20},depois};
 assert.deepEqual(desfazer({...a,...depois},r),r.antes);
 assert.throws(()=>desfazer({...a,...depois,pontosVidaAtual:18},r));
});
