import test from 'node:test';
import assert from 'node:assert/strict';
import {aplicar,ler,grau,efeitos,condicoes} from '../perigos.js';
import {planejar,reverter} from '../historia.js';
import {calcularSaudeFicha} from '../regras-saude.js';
import {dormir} from '../sobrevivencia.js';
const f={id:'pr181j',nome:'TESTE PR181',pontosVidaAtual:27};
const config={ativa:true,perigosAtivos:true,hora:0};
const plano=(dados,min,c={})=>planejar({...config,...c},[{...f,...dados}],{tipo:'avancar',min});
const avancar=(dados,min,c)=>plano(dados,min,c).copias[0].depois;
test('TESTE PR181 · desligado, legado e graus',()=>{
    assert.deepEqual(ler().v,[0,0,0,0]);
    assert.equal(avancar({},240,{perigosAtivos:false}).perigos,undefined);
    assert.deepEqual([0,49,50,74,75,99,100].map(grau),['Normal','Normal','Leve','Leve','Grave','Grave','Crítico']);
    const antigos=[{id:'__estado_doente__'},{id:'__estado_envenenado__'}];
    assert.deepEqual(condicoes(antigos,null,true),antigos);
    const p=aplicar(undefined,'dose60');
    assert.deepEqual(condicoes(antigos,p,true),[antigos[0]]);
    assert.deepEqual(condicoes(antigos,p,false),antigos);
});
test('TESTE PR181 · exposição, proteção, saída do clima e tempo fracionado',()=>{
    for(const [nivel,taxa] of [['forte',10],['extremo',20],['mortal',35]]){
        const clima=[nivel,nivel];
        const inicio=avancar({perigos:aplicar(undefined,'proteger0')},239,{clima,ativa:false});
        assert.deepEqual(inicio.perigos.v,[0,0,0,0]);
        const fim=avancar(inicio,1,{clima,ativa:false});
        assert.deepEqual(fim.perigos.v,[taxa/2,taxa,0,0]);
        assert.equal(fim.sobrevivencia,undefined);
        assert.deepEqual(avancar(fim,240,{ativa:false}).perigos.v,[0,0,0,0]);
    }
});
test('TESTE PR181 · atributos, Movimento, Sede e Cansaço sem apagar a base',()=>{
    const p=avancar({perigos:{v:[40,65,0,0]}},240,{clima:['forte','forte']}).perigos;
    const bases={destreza:15,percepcao:15,forca:15,movimentacao:6};
    const a=calcularSaudeFicha({bases,pvAtual:27,pvMaximo:27,efeitosTalentos:efeitos(p,true)}).atributos;
    assert.deepEqual([a.destreza.final,a.percepcao.final,a.forca.final,a.movimentacao.final],[12,14,13,5]);
    assert.equal(bases.destreza,15);
    assert.deepEqual(avancar({perigos:p},240).sobrevivencia.v,[92,70,80]);
});
test('TESTE PR181 · dose, antídoto, doença, remédio, repouso e cuidado',()=>{
    let p=aplicar(undefined,'dose80');
    p=aplicar(p,'antidoto');
    p=aplicar(p,'doenca50');
    p=aplicar(p,'remedio');
    assert.deepEqual(p.v,[0,0,30,20]);
    assert.equal(avancar({perigos:p},480).perigos.v[3],30);
    const s=dormir(undefined,8);
    assert.deepEqual(avancar({perigos:aplicar(p,'cuidado'),sobrevivencia:s},240).perigos.v,[0,0,20,10]);
});
test('TESTE PR181 · perigos simultâneos, PV só após hora completa e desfazer seguro',()=>{
    const perigos={v:[0,0,100,100]};
    const r=plano({perigos},119);
    assert.equal(r.copias[0].depois.pontosVidaAtual,26);
    const depois={...f,...r.copias[0].depois};
    assert.equal(avancar(depois,1).pontosVidaAtual,25);
    const voltar=d=>reverter({...config,hora:1,minuto:59,ultimo:'teste'},[d],{...r,id:'teste'});
    assert.deepEqual(voltar(depois).copias[0].depois.perigos,perigos);
    assert.throws(()=>voltar({...depois,pontosVidaAtual:21}),/mudou/);
});
import {escolhas} from '../perigos-painel.js';
test('TESTE PR181 · Ajustar perigo com categorias e penalidades',()=>{
    const html=escolhas({v:[60,80,30,50]});
    for(const categoria of ['ENVENENAMENTO','DOENÇA','CURA','PROTEÇÃO E DESCANSO'])assert.match(html,new RegExp('label="'+categoria+'"'));
    assert.match(html,/Veneno médio \+60% · Envenenado 30% → 90% · Grave: −2 em Constituição e Destreza, −1 Movimento/);
    assert.match(html,/Antídoto −50% · Envenenado 30% → 0% · Normal: sem penalidade/);
    assert.match(html,/Remédio −30% · Doente 50% → 20% · Normal: sem penalidade/);
    assert.match(html,/Resetar Calor/);
});
