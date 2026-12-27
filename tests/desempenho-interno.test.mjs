import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const script = read('script.js');

test('CSS local conserva utilitários e dispensa compilação no cliente', () => {
    const html = read('index.html');
    assert.doesNotMatch(html, /cdn\.tailwindcss\.com/);
    assert.match(html, /rel="stylesheet" href="utilitarios\.css/);
    const css = read('utilitarios.css');
    for (const rule of ['.hidden{display:none}', '.flex{display:flex}', '.w-full{width:100%}'])
        assert.ok(css.includes(rule), rule);
});

test('áudio da sessão só recebe a URL depois de definir preload', () => {
    class Audio {
        set src(value) { assert.equal(this.preload, 'none'); this.url = value; }
    }
    const ctx = vm.createContext({Audio});
    vm.runInContext(script.slice(script.indexOf('const sonsDaSessao'),script.indexOf('const audioSalvarManual')),ctx);
    assert.equal(vm.runInContext("somDaSessao('som') === sonsDaSessao[0]",ctx),true);
    assert.match(script,/for \(const som of sonsDaSessao\) som.preload = 'auto'/);
    assert.match(read('relogio-widget.js'),/if \(noCampoDeVisao\) desenharEm\(canvasPequeno/);
});

test('buscas mantêm categorias e reaproveitam referências e nomes', () => {
    assert.match(read('resumo-regras.js'),/if \(item.hidden === mostra\) item.hidden = !mostra/);
    assert.match(read('soundpads.js'),/if \(!nomesDeBusca.has\(s\)\)/);
});

test('abertura compartilhada tem leitura independente na atualização manual', () => {
    for (const key of ['contas','fichas'])
        assert.equal(script.split('abertura?.'+key+' ?? getDocs(').length - 1,2);
    assert.match(script,/comm-master-atualizar[^\n]+=> commCarregarJogadores\(\)/);
});

test('reentrar na ficha não duplica autosave e sair encerra ouvintes', () => {
    let agendados = 0, salvos = 0;
    const campo = new EventTarget(), window = new EventTarget();
    campo.closest = () => null;
    const ctx = vm.createContext({
        window, AbortController, modoAcesso:'TESTE PR181', autosaveTimer:null,
        document:{ getElementById:()=>({}), querySelectorAll:s=>s.includes('textarea')?[campo]:[] },
        tocarSomTecla(){}, agendarAutosave(){agendados++}, salvarFicha(){salvos++}
    });
    vm.runInContext(script.slice(script.indexOf('let ouvintesAutosave;'),script.indexOf('function agendarAutosave(')),ctx);
    for (let i=0; i<2; i++) {
        const name = i ? 'desativarAutosave()' : 'configurarAutosave(); configurarAutosave()';
        vm.runInContext(name,ctx);
        campo.dispatchEvent(new Event('input'));
        window.dispatchEvent(new Event('beforeunload'));
        assert.deepEqual([agendados,salvos],[1,1]);
    }
});
