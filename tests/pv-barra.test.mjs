import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const fonte = readFileSync(new URL('../pv-edicao.js',import.meta.url),'utf8');
function montar(inicio=30, limite=31) {
    class Elemento extends EventTarget {
        style = {};
        classList = {add(){},remove(){}};
        isConnected = true;
        setAttribute(k,v){this[k]=v}
        querySelector(){return new Elemento()}
        getBoundingClientRect(){return {left:0,width:100}}
        focus(){}
        matches(){return false}
        closest(seletor){return seletor==='label'?{parentElement:{before(){}}}:null}
        setPointerCapture(){}
        hasPointerCapture(){return false}
        append(no){this.firstChild=no}
        remove(){}
    }
    const barra = new Elemento(), aviso = new Elemento(), previa = new Elemento();
    const atual = Object.assign(new Elemento(),{value:String(inicio)});
    const maximo = Object.assign(new Elemento(),{value:String(limite)});
    const document = Object.assign(new EventTarget(),{
        body:new Elemento(), hasFocus:()=>true, createTextNode:data=>({data}),
        createElement:tag=>tag==='span'?previa:{firstElementChild:barra,lastElementChild:aviso}
    });
    const contexto = vm.createContext({document,window:new EventTarget(),HTMLElement:Elemento,
        customElements:{get(){},define(){}},IntersectionObserver:class{},MutationObserver:class{observe(){}},
        AbortController,Event,CustomEvent});
    vm.runInContext(fonte.replaceAll('export function','function'),contexto);
    const salvar=[];
    atual.addEventListener('change',()=>salvar.push(+atual.value));
    const sons = [];
    const atualizar = contexto.instalarBarraPV(atual,maximo,undefined,()=>sons.push(+atual.value));
    const ponto=clientX=>({clientX,pointerId:1,isPrimary:true,button:0,preventDefault(){}});
    const tecla=key=>barra.onkeydown({key,preventDefault(){},stopPropagation(){}});
    return {sons,atual,maximo,barra,aviso,previa,salvar,atualizar,ponto,tecla};
}

test('TESTE PR181 • a prévia não entra nos campos salvos antes de soltar',()=>{
    const {barra,atual,previa,salvar,ponto}=montar();
    barra.onpointerdown(ponto(97));
    barra.onpointermove(ponto(50));
    assert.equal(previa.firstChild.data,'16');
    assert.equal(+atual.value,30);
    assert.deepEqual(salvar,[]);
    barra.onpointerup(ponto(50));
    barra.onlostpointercapture(ponto(50));
    barra.onblur();
    assert.deepEqual(salvar,[16]);
});
test('PV • extremos e toque simples',()=>{
    const {barra,ponto,salvar}=montar();
    for(const x of [-20,120,49]){barra.onpointerdown(ponto(x));barra.onpointerup(ponto(x))}
    assert.deepEqual(salvar,[0,31,15]);
});
test('PV • retorno ao início, Esc, gesto interrompido e perda de captura',()=>{
    const {barra,ponto,salvar,tecla}=montar();
    barra.onpointerdown(ponto(2));barra.onpointerup(ponto(97));
    barra.onpointerdown(ponto(2));tecla('Escape');barra.onpointerup(ponto(3));
    barra.onpointerdown(ponto(1));barra.onpointercancel(ponto(1));
    barra.onpointerdown(ponto(6));barra.onlostpointercapture(ponto(6));
    assert.deepEqual(salvar,[]);
});
test('PV • setas confirmam uma vez por Enter ou saída',()=>{
    const {barra,salvar,tecla}=montar();
    tecla('ArrowLeft');tecla('ArrowLeft');tecla('Enter');barra.onblur();
    tecla('ArrowRight');barra.onblur();
    assert.deepEqual(salvar,[28,29]);
});
test('PV • máximo zero ou inferior preserva a vida digitada',()=>{
    const {barra,atual,maximo,atualizar,aviso,tecla,salvar}=montar(36);
    assert.equal(barra['aria-valuenow'],'31');
    assert.match(aviso.textContent,/preservados/);
    maximo.value='0';atualizar();tecla('ArrowLeft');tecla('Enter');
    assert.equal(barra['aria-disabled'],'true');
    assert.equal(atual.value,'36');
    assert.deepEqual(salvar,[]);
});
test('PV • sincronização durante gesto não sobrescreve alteração remota',()=>{
    const {barra,atual,atualizar,salvar,ponto}=montar();
    barra.onpointerdown(ponto(20));atual.value='13';atualizar();barra.onpointerup(ponto(30));
    assert.equal(atual.value,'13');
    assert.deepEqual(salvar,[]);
});

test('TESTE PR181 • som só na soltura com mudança, inclusive toque simples',()=>{
    const {barra,ponto,sons,tecla}=montar();
    barra.onpointerdown(ponto(10));barra.onpointermove(ponto(25));barra.onpointerup(ponto(97));
    barra.onpointerdown(ponto(10));barra.onpointercancel(ponto(10));
    barra.onpointerdown(ponto(10));barra.onpointermove(ponto(50));
    assert.deepEqual(sons,[]);
    barra.onpointerup(ponto(50));barra.onlostpointercapture(ponto(50));
    barra.onpointerdown(ponto(49));barra.onpointerup(ponto(49));
    tecla('ArrowLeft');tecla('Enter');
    assert.deepEqual(sons,[16,15]);
});
