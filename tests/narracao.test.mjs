import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { escolherVoz, preferencias, titulos, textoNome, criarLocutor, grave } from '../voz-local.js';

import { ocupadoParaVoz, priorizar, haPrioridade } from '../prioridade-audio.js';

function bancada() {
    const window = {}, falas = [], resultado = [], avisos = [];
    vm.runInNewContext(readFileSync(new URL('../fila-sons-transicao.js',import.meta.url),'utf8'),{window,setTimeout});
    const fila = window.FilaSonsTransicao;
    const estado = {ativa:true,ganho:.42,velocidade:78,idioma:'pt-BR',completo:false,eco:18};
    const sintese = {
        getVoices:()=>Object.keys(titulos).map(lang=>({lang,localService:true})),
        speak(u){ falas.push(u); u.onstart(); },
        cancel(){ resultado.push('parou'); }
    };
    const loc = criarLocutor({sintese,criarFala:text=>({text}),fila,config:()=>estado,
        ocupado:()=>estado.bloqueio,informar:t=>avisos.push(t),andamento:()=>{},
        som:()=>{resultado.push('grave');return ()=>resultado.push('silêncio');}});
    return {loc,fila,estado,falas,resultado,avisos,sintese};
}
test('quatro títulos, sem tradução dos nomes e com pronúncia opcional',()=>{
    assert.deepEqual(Object.keys(titulos),['pt-BR','en-US','es-ES','fr-FR']);
    for(const [idioma,titulo] of Object.entries(titulos)){
        const {estado,loc,falas} = bancada();
        estado.idioma=idioma;
        loc.falar([titulo,textoNome('Íris',' '),textoNome('Xhraøn','Záron')]);
        for(const texto of [titulo,'Íris','Záron']){
            const fala=falas.at(-1);
            assert.equal(fala.text,texto);
            assert.equal(fala.lang,idioma);
            assert.equal(fala.volume,.42);
            assert.equal(fala.rate,.78);
            assert.ok(fala.pitch<1);
            fala.onend();
        }
    }
});
test('idioma local exato, variante e ausência, nunca a voz remota',()=>{
    const vozes=[{lang:'pt-BR',localService:false},{lang:'pt-PT',localService:true},{lang:'en-US',localService:true}];
    assert.equal(escolherVoz(vozes,'pt-BR'),vozes[1]);
    assert.equal(escolherVoz(vozes,'fr-FR'),undefined);
    vozes.push({lang:'pt_BR',localService:true});
    assert.equal(escolherVoz(vozes,'pt-BR'),vozes[3]);
    assert.equal(preferencias(null,'fr-CA').idioma,'fr-FR');
    assert.deepEqual([preferencias().ativa,preferencias().combate],[false,false]);
});
test('fila de transição real serializa voz e sons e libera após parada',()=>{
    const {fila,loc,falas,resultado}=bancada();
    fila.registrarLoop('abertura',[]);
    loc.falar(['Sam']);
    loc.falar(['Beatriz']);
    fila.enfileirar('depois',[],{iniciar:()=>resultado.push('depois'),loop:true});
    assert.equal(falas.length,0);
    fila.liberar('abertura');
    assert.equal(falas.length,1);
    falas[0].onend();
    assert.equal(falas[1].text,'Beatriz');
    loc.parar();
    falas[1].onend();
    assert.deepEqual(resultado,['parou','depois']);
    assert.ok(fila.nomeNaFila('depois'));
});
test('parar ainda na fila não corta a abertura e não deixa falas pendentes',()=>{
    const {fila,loc,falas}=bancada();
    fila.registrarLoop('abertura',[]);
    loc.falar(['Sam']);loc.falar(['Jane']);
    loc.parar();
    assert.ok(fila.nomeNaFila('abertura'));
    fila.liberar('abertura');
    assert.equal(falas.length,0);
    assert.equal(fila.ocupada(),false);
});
test('LEVE sem grave ou eco, mudo e desligado silenciam',()=>{
    const {estado,loc,resultado,falas}=bancada();
    loc.falar(['Lia']);falas[0].onend();
    assert.deepEqual(resultado,[]);
    estado.ganho=0;
    loc.falar(['Nina']);
    estado.ganho=1;estado.ativa=false;
    loc.falar(['Caio']);
    assert.equal(falas.length,1);
});
test('COMPLETO com grave e uma cauda mais baixa na última palavra',async()=>{
    const {estado,loc,resultado,falas}=bancada();
    estado.completo=true;
    loc.falar(['Ana Luz']);falas[0].onend();
    await new Promise(r=>setTimeout(r,215));
    assert.equal(falas[1].text,'Luz');
    assert.ok(falas[1].volume<falas[0].volume);
    falas[1].onend();
    assert.deepEqual(resultado,['grave','silêncio']);
    assert.equal(loc.ocupado(),false);
});
test('prioridade do rádio, walkie e ambiente impede e interrompe a fala',()=>{
    const {estado,loc,resultado,falas}=bancada();
    estado.bloqueio=true;loc.falar(['A']);assert.equal(falas.length,0);
    estado.bloqueio=false;loc.falar(['B']);estado.bloqueio=true;loc.rever();
    assert.deepEqual(resultado,['parou']);
    assert.equal(loc.ocupado(),false);
});
test('voz ausente e erro não deixam a fila presa',()=>{
    const {fila,loc,sintese,falas,avisos}=bancada();
    loc.falar(['B']);falas[0].onerror();
    sintese.getVoices=()=>[];
    loc.falar(['C']);
    assert.equal(fila.ocupada(),false);assert.equal(avisos.length,2);
});
test('grave original termina e desconecta a saída',()=>{
    let fim=0,desligado=false;
    grave({state:'running',currentTime:1,createGain:()=>({gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){desligado=true;}}),
        createOscillator:()=>({frequency:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},start(){},stop(t){assert.ok(t<=4.5);fim++;}})},.6)();
    assert.equal(fim,2);assert.ok(desligado);
});

test('preparo silencioso não bloqueia voz e a estação real tem prioridade',()=>{
    const audio = Object.assign(new EventTarget(),{volume:1,src:'preparo'});
    priorizar(audio,'preparo');
    audio.dispatchEvent(new Event('playing'));
    assert.equal(haPrioridade(),true);
    assert.equal(ocupadoParaVoz(),false);
    audio.src='estacao';
    audio.dispatchEvent(new Event('playing'));
    assert.equal(ocupadoParaVoz(),true);
    audio.paused=true;
    audio.dispatchEvent(new Event('pause'));
    assert.equal(ocupadoParaVoz(),false);
});
test('falha ao enumerar vozes não impede som posterior',()=>{
    const {fila,loc,sintese,avisos}=bancada();
    sintese.getVoices=()=>{throw Error()};
    loc.falar(['Teste']);
    assert.equal(fila.ocupada(),false);
    assert.equal(avisos.length,1);
});
test('mudança de volume para zero cancela também a fala seguinte',()=>{
    const {loc,falas,estado,fila}=bancada();
    loc.falar(['A']);loc.falar(['B']);
    estado.ganho=0;
    loc.rever();
    falas[0].onend();
    assert.equal(falas.length,1);
    assert.equal(fila.ocupada(),false);
});
