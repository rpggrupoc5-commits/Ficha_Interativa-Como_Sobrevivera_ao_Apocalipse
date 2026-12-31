import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { bebidas } from '../itens-sobrevivencia.js';

const ler = nome => readFileSync(new URL('../'+nome, import.meta.url),'utf8');
const script = ler('script.js');
const mesa = ler('sobrevivencia-mesa.js');
const trecho = (texto, inicio, fim) => {
    const a=texto.indexOf(inicio), b=texto.indexOf(fim,a);
    assert.ok(a>=0&&b>a);
    return texto.slice(a,b);
};

// Executar as mesmas funções do módulo da ficha sem iniciar uma sessão no Firebase.
function montar(celular=false){
    const fila=[],respostas=[],pulsos=[],batidas=[];
    const c=vm.createContext({
        root:{querySelectorAll:()=>[0,1,2].map(i=>({reagir:()=>pulsos.push(i)}))},
        bebidas,Audio:class {volume=1;muted=false;paused=true},
        tocarSom(audio){batidas.push(audio.src);audio.paused=false;},
        window:{matchMedia:()=>({matches:celular}),FilaSonsTransicao:{enfileirar(id,audio){fila.push([id,audio.src,audio.volume])}}},
        setTimeout,clearTimeout,AbortController,
        usuario:{getIdToken:async()=>'TESTE PR181'},
        fetch:async()=>respostas.shift(),
        guardar(){},exibirFicha(){},executando:null,retorno:'',
    });
    const api=vm.runInContext(
        trecho(script,'const audioCelular =', 'const audioTecla =')+
        trecho(script,'const sonsSobrevivencia=', 'const sobrevivencia = criarSobrevivencia(')+
        trecho(mesa,'let ultimoPulso;', 'function enviar(acao')+
        '({direto,tocarSobrevivencia,sonsSobrevivencia,somCoracaoPV,tocarCoracaoPV})',c);
    const acao=(id,acao='consumir',familia='refeicao')=>({id,acao,ficha:'TESTE PR181',origem:{s:{familia}}});
    function resposta(ok=true){
        respostas.push({ok,status:ok?200:409,json:async()=>ok?{mensagem:'Aplicada'}:{erro:'Recusada'}});
    }
    return {...api,acao,resposta,fila,pulsos,batidas};
}

test('TESTE PR181 · três ações, duplo clique e repetição pelo mesmo recibo',async()=>{
    const {direto,acao,resposta,fila,pulsos}=montar();
    for(const [i,tipo] of ['consumir','consumir','cochilo','dormir'].entries()){
        const p=acao('teste-'+i,tipo,i===1?'agua':'refeicao');
        resposta();
        await Promise.all([direto(p),direto(p)]);
        resposta();
        await direto(p);
    }
    assert.deepEqual(pulsos,[0,1,2,2]);
    assert.deepEqual(fila.map(x=>x[1]),['comer-fome.mp3','beber-sede.mp3','descansar-cansaco.mp3','descansar-cansaco.mp3']);
});

test('TESTE PR181 · falha, consulta de reabertura e ações sem consumo são silenciosas',async()=>{
    const {direto,acao,resposta,fila,pulsos}=montar();
    resposta(false);
    await direto(acao('1'));
    resposta();
    await direto(acao('1'),true);
    for(const tipo of ['transferir','cancelarAjuda','ajudaFome','acordar','limpar','esvaziar']){
        resposta();
        await direto(acao(tipo,tipo));
    }
    assert.equal(pulsos.length,0);
    assert.equal(fila.length,0);
});

test('TESTE PR181 · mudo, volume zero, volume parcial e nova tentativa',async()=>{
    const {direto,acao,resposta,fila,sonsSobrevivencia}=montar();
    const som=sonsSobrevivencia[0];
    assert.equal(som.preload,'none');
    som.muted=true;
    resposta();await direto(acao('a'));
    som.muted=false;som.volume=0;
    resposta();await direto(acao('b'));
    som.volume=.35;
    await direto(acao('c')); // rede interrompida, sem resposta
    assert.equal(fila.length,0);
    resposta();await direto(acao('c'));
    assert.deepEqual(fila,[['sobrevivencia-c','comer-fome.mp3',.35]]);
});

test('Ficha · indicador acompanha aria-pressed e dados mantêm contraste por superfície',()=>{
    const vidro=ler('vidro-fume.css'),acoes=ler('acoes-avisos.css');
    assert.match(vidro,/abrigo-tabs button\[aria-pressed=true\]::after[^}]+pointer-events:none/);
    assert.ok(acoes.includes('color:#e8c97a !important'));
    assert.ok(acoes.includes('.arma-ficha-card button[data-ataque-rolar] {color:#000!important}'));
    for(let i=0;i<3;i++)assert.ok(ler('sobrevivencia.css').includes('img[src^="sobrevivencia-'+i+'.webp"]'));
});

test('TESTE PR181 · a família distingue o energético do cochilo',async()=>{
    const {direto,acao,resposta,fila,pulsos}=montar();
    resposta();await direto(acao('energetico','consumir','energetico'));
    assert.deepEqual(pulsos,[1]);
    assert.equal(fila[0][1],'beber-sede.mp3');
});

test('TESTE PR181 · mistura móvel só para batida e digitação, inclusive no login',()=>{
    for(const celular of [false,true]){
        const {somCoracaoPV,sonsSobrevivencia}=montar(celular);
        assert.equal(somCoracaoPV.src,celular?'pv-batida-limpa.wav':'Coracao_CORACAO_PONTOS_DE_VIDAok.mp3');
        assert.deepEqual(Array.from(sonsSobrevivencia,a=>a.src),['comer-fome.mp3','beber-sede.mp3','descansar-cansaco.mp3']);
        for(const [fonte,nome] of [[script,'audioTecla'],[ler('login-bunker.js'),'somTecla']]){
            const audio=vm.runInNewContext(trecho(fonte,'const audioCelular =','const '+nome+' =')+
                fonte.match(new RegExp('const '+nome+' = new Audio[^;]+;'))[0]+nome,{
                    window:{matchMedia:()=>({matches:celular})},Audio:class {constructor(src){this.src=src}}
                });
            assert.equal(audio.src,celular?'tecla-celular.mp3':'tecla.mp3');
            assert.ok(ler(audio.src).length>0);
        }
        assert.ok(ler(somCoracaoPV.src).length>0);
    }
});

test('TESTE PR181 · batida móvel direta, sem ganho extra, sobreposição ou som no mudo',()=>{
    const {somCoracaoPV:som,tocarCoracaoPV:tocar,batidas}=montar(true);
    som.muted=true; tocar();
    som.muted=false; som.volume=0; tocar();
    assert.equal(batidas.length,0);
    som.volume=0.35; tocar(); tocar();
    assert.deepEqual(batidas,['pv-batida-limpa.wav']);
    assert.equal(som.volume,0.35);
    som.paused=true; tocar();
    assert.equal(batidas.length,2);
    const wav=readFileSync(new URL('../'+som.src,import.meta.url));
    assert.equal(wav.toString('ascii',0,4),'RIFF');
    const inicio=wav.indexOf('data')+8;
    let pico=0;
    for(let i=inicio;i<wav.length;i+=2)pico=Math.max(pico,Math.abs(wav.readInt16LE(i)));
    assert.ok(pico/32768>0.5 && pico/32768<0.57);
    assert.equal(wav.readInt16LE(wav.length-2),0);
});
