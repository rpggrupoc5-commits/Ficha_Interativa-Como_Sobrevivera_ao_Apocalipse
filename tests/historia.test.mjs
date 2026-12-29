import test from 'node:test';
import assert from 'node:assert/strict';
import {estado,avancarMinutos,dormir,ajustar,instante,minutos,faixa} from '../sobrevivencia.js';
import {planejar,data,editarCena,prazo,reverter,relogio} from '../historia.js';
const ficha=(v=[100,100,100])=>({id:'pr181j',nome:'TESTE PR181',pontosVidaAtual:20,sobrevivencia:{v}});
const avancar=(f,t,n)=>({...f,...avancarMinutos(f,t,n).alteracoes});
const plano=(t,n,f=ficha())=>planejar(relogio(t),[f],{tipo:'avancar',min:n});
test('TESTE PR181 · hora antiga, períodos e minutos acumulados',()=>{
    assert.equal(data(instante({hora:25})),'Dia 2 · Madrugada · 01:00');
    assert.equal(data(plano(plano(1500,35).fim,30).fim),'Dia 2 · Madrugada · 02:05');
    for(const [hora,periodo] of [['05:59','Madrugada'],['06:00','Manhã'],['11:59','Manhã'],['12:00','Tarde'],['17:59','Tarde'],['18:00','Noite'],['23:59','Noite']])
        assert.equal(data(prazo(2,hora)),'Dia 2 · '+periodo+' · '+hora);
    for(const n of [-1,0,NaN,Infinity,.1,Number.MAX_SAFE_INTEGER])assert.throws(()=>plano(500,n));
    for(const m of [-1,60,NaN,1.5])assert.throws(()=>minutos(1,m));
    assert.throws(()=>prazo(0,'00:00'));
    assert.throws(()=>prazo(1,'24:00'));
    assert.equal(faixa(25),'Perigo');
});
test('TESTE PR181 · seis atalhos, entrada manual e fronteiras de batidas',()=>{
    for(const n of [15,30,60,240,480,1440,40,150,840])
        for(const t of [240,480,720,960,1200,1440]){
            assert.equal(plano(t,n).batidas,Math.floor(n/240));
            assert.equal(plano(t-1,n).batidas,Math.ceil(n/240));
            assert.equal(plano(t-15,15).batidas,1);
            assert.deepEqual(avancar(ficha(),t-16,15).sobrevivencia.v,[100,100,100]);
        }
    const r=plano(875,1440);
    assert.equal(data(r.fim),'Dia 2 · Tarde · 14:35');
    assert.deepEqual(r.copias[0].depois.sobrevivencia.v,[52,10,40]);
    const longo=plano(0,144000000);
    assert.equal(longo.copias[0].depois.pontosVidaAtual,0);
});
test('TESTE PR181 · desmaio às 14:35, primeira perda às 15:35, zero simultâneo e recuperação',()=>{
    const f=ficha([0,0,0]),a=avancar(f,875,59),b=avancar(a,934,1);
    assert.equal(a.pontosVidaAtual,20);
    assert.equal(b.pontosVidaAtual,19);
    assert.equal(avancar(ficha([8,15,10]),239,60).pontosVidaAtual,20);
    const volta=ajustar(ajustar(ajustar(a.sobrevivencia,0,60),1,20),2,80);
    assert.equal(volta.desmaioMinutos,0);
    assert.equal(volta.desmaiado,false);
});
test('TESTE PR181 · sono, estimulante e batida no mesmo instante, avanço fracionado equivalente',()=>{
    const f=ficha([100,100,10]);
    f.sobrevivencia=dormir({...f.sobrevivencia,estimulo:{horas:0,unidades:1}},8);
    const a=avancar(f,0,119),b=avancar(a,119,1);
    assert.equal(a.sobrevivencia.v[2],10);
    assert.equal(b.sobrevivencia.v[2],35);
    assert.equal(b.sobrevivencia.estimulo,undefined);
    assert.deepEqual(avancar(f,0,480).sobrevivencia.v,[84,70,100]);
    for(const n of [1,35,59,60,119,120,241,479,481,1101])
        assert.deepEqual(avancar(avancar(f,875,n),875+n,1440-n),avancar(f,875,1440));
});
test('TESTE PR181 · cinco cenas, edição, pausa, reinícios e fim sem consequência automática',()=>{
    let cenas=[];
    for(let i=0;i<5;i++)cenas=editarCena(cenas,{tipo:'criar',id:String(i),nome:'Cena',min:30});
    assert.throws(()=>editarCena(cenas,{tipo:'criar',id:'x',nome:'Cena',min:10}));
    cenas=editarCena(cenas,{tipo:'pausar',id:'0'});
    cenas=editarCena(cenas,{tipo:'editar',id:'0',nome:'Pausa',min:60});
    cenas=editarCena(cenas,{tipo:'cancelar',id:'1'});
    cenas=editarCena(cenas,{tipo:'apagar',id:'2'});
    const c={hora:25,contagens:cenas},f=ficha([0,40,20]);
    f.sobrevivencia=dormir(f.sobrevivencia,8);
    for(const t of [0,480]){
        const r=planejar(c,[f],{tipo:'tempo',t});
        assert.deepEqual(r.contagens,cenas);
        assert.deepEqual(r.copias,[]);
    }
    const r=planejar(c,[f],{tipo:'avancar',min:40});
    assert.equal(r.avisos.length,2);
    assert.deepEqual(r.contagens.map(x=>x.min),[60,30,0,0]);
    assert.equal(editarCena(r.contagens,{id:'0',tipo:'retomar'})[0].status,'Ativa');
    const equipe=[f,{...ficha(),id:'pr181b'}];
    const a=planejar(c,equipe,{tipo:'barras',id:f.id});
    assert.equal(a.copias.length,1);
    assert.equal(a.fim,1500);
    assert.deepEqual(a.copias[0].depois.sobrevivencia,dormir(estado(),8));
    assert.equal(planejar(c,equipe,{tipo:'barras'}).copias.length,2);
});
test('TESTE PR181 · prévia sem gravação e desfazer seguro',()=>{
    const f=ficha(),c={hora:3},antes=structuredClone(f);
    const r=planejar(c,[f],{tipo:'avancar',min:75});
    assert.deepEqual(f,antes);
    const depois={...f,...r.copias[0].depois},evento={...r,id:'id'},atual={hora:4,minuto:15,ultimo:'id'};
    assert.equal(reverter(atual,[depois],evento).fim,180);
    assert.throws(()=>reverter(atual,[f],evento));
    assert.throws(()=>reverter({...atual,contagens:[{}]},[depois],evento));
});
