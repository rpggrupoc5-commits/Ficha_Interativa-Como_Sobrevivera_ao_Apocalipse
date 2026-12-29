import test from 'node:test';
import assert from 'node:assert/strict';
import { bancoDeItens } from '../itens.js';
import { inventario, identificar, padrao, prever, transferir, personalizar } from '../itens-sobrevivencia.js';
import { avancar, dormir } from '../sobrevivencia.js';

const ficha=(...nomes)=>({nome:'TESTE PR181',sobrevivencia:{v:[54,38,48]},itensMochila:nomes.map((nome,i)=>({posicao:String(i),dados:{nome,qtd:1}}))});
const item=nome=>inventario(ficha(nome))[0];

test('TESTE PR181 • catálogo, ingredientes e objetos não comestíveis',()=>{
    for(const x of [...bancoDeItens.comida,...bancoDeItens.bebida])assert.ok(identificar(x.nome),x.nome);
    for(const n of ['Água sanitária','Álcool em gel','Filtro de água','Veneno','Perfume','Combustível','Feijão desconhecido'])assert.equal(item(n)?.s??null,null);
    for(const n of ['Café em Grãos','Leite em Pó','Garrafa vazia'])assert.throws(()=>prever(ficha(),item(n),1));
    assert.equal(item('Champanhe').s.familia,'vinho');
});
test('TESTE PR181 • frações, sinais, desperdício e desmaio',()=>{
    const f=ficha();
    assert.deepEqual(prever(f,item('Chocolate'),2).sv.v,[64,33,50.5]);
    for(const n of [0,1.1,-1,5])assert.throws(()=>prever(f,item('Chocolate'),n));
    for(const [nome,valor] of [['Garrafa de água 1 L',12.5],['Água suja 1 L',6.25],['Cantil',10]])
        assert.equal(prever(f,item(nome),1).efeitos[1],valor);
    const mineral=padrao({nome:'Água mineral',peso:0.5});
    assert.equal(prever(f,{s:mineral,qtd:1},1).efeitos[1],25);
    f.sobrevivencia.v=[50,100,82];
    const r=prever(f,item('Bebida energética'),1);
    assert.deepEqual(r.sv.v,[50,100,82]);
    assert.ok(r.avisos.some(t=>t.includes('75%')));
    f.sobrevivencia.v=[20,20,10];
    assert.ok(prever(f,item('Cerveja'),1).sv.desmaiado);
});
test('TESTE PR181 • estimulantes compartilhados e reinício',()=>{
    const f=ficha();
    f.sobrevivencia.v[2]=30;
    for(const [nome,valor] of [['Café',15],['Guaraná',5],['Energético',5]]){
        const r=prever(f,item(nome),1);
        assert.equal(r.efeitos[2],valor);
        f.sobrevivencia=r.sv;
    }
    assert.equal(avancar(f,0,4).alteracoes.sobrevivencia.estimulo,undefined);
    f.sobrevivencia=dormir(f.sobrevivencia,2);
    assert.ok(avancar(f,0,1).alteracoes.sobrevivencia.estimulo);
    assert.equal(avancar(f,0,4).alteracoes.sobrevivencia.estimulo,undefined);
    const o=item('Café');
    o.s.porcoes=o.s.restante=2;
    f.sobrevivencia.estimulo.unidades=.5;
    assert.equal(prever(f,o,2).efeitos[2],11.25);
});
test('TESTE PR181 • volume, qualidade, capacidade e ajustes',()=>{
    const a=item('Água suja'), b=item('Cantil'), c=item('Garrafa vazia');
    assert.throws(()=>transferir(a,[b],200));
    b.s.ml=500;
    assert.throws(()=>transferir(a,[b],200));
    assert.throws(()=>transferir(a,[c,c],100));
    assert.throws(()=>transferir(a,[c],1001));
    const s=transferir(a,[c],250)[0];
    assert.equal(s.familia,'suja');
    assert.equal(s.ml,250);
    assert.throws(()=>personalizar(a,{familia:'agua'},false));
    const antigo=item('Provisão do abrigo');
    assert.equal(personalizar(antigo,{familia:'lanche',efeitos:[100,100,100]},false).efeitos[0],15);
});

test('TESTE PR181 • leitura antiga preserva todos os campos e não realiza migração em massa',()=>{
    const f=ficha('Cantil','Provisão da casa','Chocolate Amargo','Caixa de café sem identificação','Bebida caseira');
    f.itensMochila.forEach((x,i)=>{
        x.imagemId='item_'+i;
        Object.assign(x.dados,{qtd:2,peso:1,desc:'TESTE PR181',img:'imagem '+i});
    });
    f.itensMochila[0].dados.goles=3;
    f.itensMochila[4].dados.familia='suco';
    const copia=structuredClone(f);
    const lista=inventario(f);
    assert.deepEqual(lista.map(x=>x.s?.familia||null),['agua','agua',null,'doce',null,'suco']);
    assert.deepEqual(lista.slice(0,2).map(x=>x.s.ml),[600,1000]);
    assert.equal(lista[0].s.restante,3);
    assert.equal(prever(f,lista[0],1).efeitos[1],10);
    assert.throws(()=>prever(f,lista[4],1));
    assert.deepEqual(f,copia);
    assert.deepEqual(inventario(f),lista);
    assert.deepEqual(f,copia);
});
test('TESTE PR181 • catálogo prevalece sobre peso, família e efeitos não autorizados',()=>{
    const f=ficha('Água Mineral','Chocolate Amargo');
    for(const {dados:d} of f.itensMochila)Object.assign(d,{peso:200,familia:'refeicao',efeitos:[100,100,100],porcoes:1});
    const [a,c]=inventario(f);
    assert.equal(a.s.ml,500);
    assert.deepEqual(prever(f,a,1).efeitos,[0,25,0]);
    assert.deepEqual(prever(f,c,1).efeitos,[5,-2.5,1.25]);
});
