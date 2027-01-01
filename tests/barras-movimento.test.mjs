import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const fonte = readFileSync(new URL('../sobrevivencia-mesa.js', import.meta.url), 'utf8');
function painel() {
    const document = Object.assign(new EventTarget(), {
        documentElement: {dataset: {desempenho:'completo'}}, hidden:false,
        createElement: () => ({})
    });
    const window = new EventTarget();
    const media = Object.assign(new EventTarget(), {matches:true});
    const root = {
        classList:{toggle(classe, ativo){assert.equal(classe,'live');root.live=ativo;}},
        append(el){root.indicador=el;}, querySelectorAll(){return [];}
    };
    const finais = [];
    let observar, modo;
    const contexto = vm.createContext({
        root, document, window, montada:true, matchMedia:()=>media,
        IntersectionObserver:class { constructor(fn){observar=fn;} },
        acompanharDesempenho:fn=>{modo=fn;}, rows:[{v:[52,10,40]}],
        cancelAnimationFrame(){},render:(i,n)=>finais.push([i,n])
    });
    vm.runInContext(fonte.slice(fonte.indexOf('let emTela ='), fonte.indexOf('const box=document.createElement'))
        + fonte.slice(fonte.indexOf('acompanharDesempenho(sincronizarMovimento)'), fonte.indexOf('function ask(')), contexto);
    const tela = (...visiveis)=>observar(visiveis.map(isIntersecting=>({isIntersecting})));
    const reduzir = valor=>{media.matches=valor;media.dispatchEvent(new Event('change'));};
    const ocultar = valor=>{document.hidden=valor;document.dispatchEvent(new Event('visibilitychange'));};
    const desempenho = valor=>{document.documentElement.dataset.desempenho=valor;modo();};
    return {root, tela, reduzir, ocultar, desempenho, finais, contexto};
}

test('TESTE PR181 · as cápsulas seguem o modo do app mesmo com movimento reduzido',()=>{
    const {root,tela,reduzir,desempenho}=painel();
    tela(true);
    assert.equal(root.live,true);
    reduzir(false);
    assert.equal(root.live,true);
    desempenho('leve');
    reduzir(true);
    reduzir(false);
    assert.equal(root.live,false);
    desempenho('completo');
    assert.equal(root.live,true);
});

test('TESTE PR181 · ocultação conclui a contagem e o último evento de visibilidade prevalece',()=>{
    const {root,tela,reduzir,ocultar,finais,contexto}=painel();
    reduzir(false);
    tela(false,true);
    assert.equal(root.live,true);
    vm.runInContext('rafs[1]=7',contexto);
    ocultar(true);
    assert.equal(root.live,false);
    assert.deepEqual(finais,[[1,10]]);
    tela(true,false);
    ocultar(false);
    assert.equal(root.live,false);
    tela(true);
    assert.equal(root.live,true);
    assert.equal(finais.length,1);
});

test('TESTE PR181 · medalhas só acendem em tela no COMPLETO e param ao sair',()=>{
    const document = Object.assign(new EventTarget(), {
        documentElement:{dataset:{desempenho:'completo'}},hidden:false
    });
    const media = Object.assign(new EventTarget(),{matches:false});
    let Luz, observar, modo;
    const contexto=vm.createContext({
        document,window:new EventTarget(),matchMedia:()=>media,
        customElements:{define(tag,classe){if(tag==='perigo-luz')return;assert.equal(tag,'sv-luz');Luz=classe;}},
        HTMLElement:class {
            isConnected=true;
            toggleAttribute(k,v){assert.equal(k,'aceso');this.aceso=v;}
            removeAttribute(k){this.toggleAttribute(k,false);}
        },
        IntersectionObserver:class {
            constructor(cb){observar=cb;}
            observe(){}
            unobserve(){}
        },
        acompanharDesempenho(cb){modo=cb;}
    });
    vm.runInContext(fonte.slice(fonte.indexOf('const visiveis ='),fonte.indexOf('const esc =')),contexto);
    const el=new Luz();
    el.connectedCallback();
    const tela=isIntersecting=>observar([{target:el,isIntersecting}]);
    tela(true);
    assert.equal(el.aceso,true);
    document.documentElement.dataset.desempenho='leve';modo();
    assert.equal(el.aceso,false);
    document.documentElement.dataset.desempenho='completo';modo();
    assert.equal(el.aceso,true);
    media.matches=true;media.dispatchEvent(new Event('change'));
    assert.equal(el.aceso,true);
    tela(false);media.matches=false;media.dispatchEvent(new Event('change'));
    assert.equal(el.aceso,false);
    tela(true);
    assert.equal(el.aceso,true);
    document.hidden=true;document.dispatchEvent(new Event('visibilitychange'));
    assert.equal(el.aceso,false);
    el.isConnected=false;el.disconnectedCallback();document.hidden=false;modo();
    assert.equal(el.aceso,false);
});

test('História preserva a animação do coração visível em COMPLETO com movimento reduzido', () => {
    const css = readFileSync(new URL('../sobrevivencia.css', import.meta.url), 'utf8');
    const regra = css.split('@media(prefers-reduced-motion:reduce)').find(t => t.startsWith('{.sv *:not('));
    assert.ok(regra?.split('){animation:none!important')[0]
        .includes('html[data-desempenho="completo"] pv-coracao[visivel] *'));
});
