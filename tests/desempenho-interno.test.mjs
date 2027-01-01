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

test('COMPLETO mantém tema, cobertura e animação em camada própria', () => {
    const css = read('desempenho.css');
    const layer = css.match(/body:not\(:has\(#site-principal\.hidden\)\)::after\s*\{([^}]+)\}/)?.[1];
    assert.match(layer, /var\(--fundo-mesa, var\(--fundo-padrao/);
    assert.match(layer, /z-index:\s*-1;/);
    assert.match(layer, /pointer-events:\s*none/);
    assert.match(layer, /will-change:\s*transform/);
    assert.match(read('index.html'), /body::before\s*\{[^}]+position:\s*fixed/);
    assert.match(css, /gm-radio-varredura 5s linear infinite/);
});

test('rádio própria é preparada uma vez e o primeiro toque já abre', () => {
    const js = read('walk-talk-radio.js').replace(/^import .*$/m, '');
    let preparos = 0, aberturas = 0, fechamentos = 0;
    const abrir = new EventTarget();
    abrir.setAttribute = () => {};
    const overlay = Object.assign(new EventTarget(), {
        hidden: true, querySelectorAll:()=>[], querySelector:()=>null
    });
    const document = Object.assign(new EventTarget(), {
        documentElement:{classList:{toggle(){}}}, getElementById:()=>overlay,
        querySelector: s=>s.includes('overlay-abrir') ? abrir : null, querySelectorAll:()=>[]
    });
    vm.runInNewContext(js, {document, CustomEvent: Event, configurarRadioAoVivoJogador(){
        preparos++;
        return {abrir(){aberturas++}, fechar(){fechamentos++}};
    }});
    assert.equal(preparos,0);
    abrir.dispatchEvent(new Event('click'));
    document.dispatchEvent(new Event('preparar-radio-ficha'));
    overlay.dispatchEvent(new Event('click'));
    abrir.dispatchEvent(new Event('click'));
    assert.deepEqual([preparos,aberturas,fechamentos],[1,2,1]);
});

test('os pré-carregamentos locais já fazem parte das importações estáticas', () => {
    const html = read('index.html');
    const vistos = new Set();
    function visitar(url) {
        if (vistos.has(url.href) || url.protocol !== 'file:') return;
        vistos.add(url.href);
        for (const [,dep] of readFileSync(url,'utf8').matchAll(/(?:from|import)\s*['"](\.\.?\/[^'"]+\.js(?:\?[^'"]*)?)['"]/g))
            visitar(new URL(dep,url));
    }
    const raiz = new URL('../',import.meta.url);
    for (const [,src] of html.matchAll(/<script type="module" src="([^"]+)"/g))
        visitar(new URL(src,raiz));
    assert.match(script, /await import\('\.\/modulos-sessao\.js\?v=radio-volume-vidro-1'\)/);
    visitar(new URL('modulos-sessao.js',raiz));
    const dicas = [...html.matchAll(/<link rel="modulepreload"[^>]*href="([^"]+)"/g)].map(m=>m[1]);
    assert.equal(new Set(dicas).size,dicas.length);
    for (const src of dicas) {
        if (src.startsWith('https:')) assert.ok(script.includes(src),src);
        else assert.ok(vistos.has(new URL(src,raiz).href),src);
    }
});

test('a abertura só desaparece depois da saída e não esconde o relógio reaberto', () => {
    assert.match(read('index.html'), /#tela-abertura\[hidden\] \{ display: none; \}/);
    const fonte = read('carregamento-relogio.js');
    const trecho = fonte.slice(fonte.indexOf('function fecharAgora()'), fonte.indexOf('api.encerrar ='));
    const timers = new Map();
    const ctx = vm.createContext({
        tela:{hidden:false, classList:{add(){},remove(){}}}, api:{}, visivel:true,
        pausas:0, retiradas:0, animacoes:[{pause(){ctx.pausas++}}], retirarPonteiros(){ctx.retiradas++},
        vigia:1, clearInterval(id){assert.equal(id,1)}, iniciarVigia(){ctx.vigia=1},
        barra:null, raf:0, aoFechar:null, performance, pararSom(){}, cancelAnimationFrame(){},
        redimensionar(){}, garantirAnimacao(){}, tentarSom(){},
        setTimeout(fn,ms){assert.equal(ms,380); timers.set(fn,fn); return fn},
        clearTimeout(fn){timers.delete(fn)}
    });
    vm.runInContext(trecho,ctx);
    ctx.fecharAgora();
    assert.equal(ctx.tela.hidden,false);
    assert.equal(ctx.vigia,0);
    ctx.api.mostrar();
    assert.equal(ctx.vigia,1);
    assert.equal(timers.size,0);
    ctx.fecharAgora();
    for(const fn of timers.values()) fn();
    assert.equal(ctx.tela.hidden,true);
    assert.equal(ctx.pausas,2);
    assert.equal(ctx.retiradas,1);
});

test('login espera sessão sem montar a ficha e libera o observador temporário', async () => {
    const inicio=script.indexOf('if (!auth.currentUser && !(ehConvite()');
    const fim=script.indexOf('async function carregarModulosDaSessao');
    assert.ok(inicio>script.indexOf("getElementById('btn-cadastrar').onclick") && fim>inicio);
    const gate=vm.runInNewContext('(async (auth, ehConvite, fichaSolicitada, identificarDesempenho, mostrarLogin, onAuthStateChanged)=>{'+script.slice(inicio,fim)+'})');
    let aceitar, etapa=[];
    const auth={currentUser:null,async authStateReady(){etapa.push('pronto')}};
    const montar=convite=>gate(auth,()=>convite,()=>'pr181j',()=>{},()=>etapa.push('cadeado'),
        (a,cb)=>{aceitar=cb;return ()=>etapa.push('parou')}).then(()=>etapa.push('montar'));
    const pendente=montar(false);
    await new Promise(r=>setImmediate(r));
    aceitar(null);
    assert.deepEqual(etapa,['pronto','cadeado']);
    aceitar({uid:'TESTE PR181'});
    await pendente;
    assert.deepEqual(etapa,['pronto','cadeado','parou','montar']);
    etapa=[];
    await montar(true);
    auth.currentUser={uid:'TESTE PR181'};
    await montar(false);
    assert.deepEqual(etapa,['montar','montar']);
});

test('o login inicia a conta antes dos scripts da mesa e aguarda a página antes de exibir o painel', async () => {
    const html = read('index.html');
    const referencias = [...html.matchAll(/<script[^>]*?src="([^"?]+)[^"]*"[^>]*>/g)].map(m=>m[1]);
    const ordem = ['carregamento-relogio.js', 'login-bunker.js', 'script.js', 'relogio-widget.js', 'ficha-abrigo.js'];
    for (const [i, nome] of ordem.entries()) {
        assert.equal(referencias.filter(f=>f===nome).length, 1);
        if (i) assert.ok(referencias.indexOf(ordem[i-1]) < referencias.indexOf(nome));
    }
    const inicio = script.indexOf("if (document.readyState !== 'complete'");
    const fim = script.indexOf('// Só a conta autenticada precisa');
    assert.ok(inicio > script.indexOf('const auth = getAuth(app)') && fim > inicio);
    const aguardar = vm.runInNewContext('(async (document, performance)=>{'+script.slice(inicio,fim)+'})');
    const documento = Object.assign(new EventTarget(), {readyState:'interactive'});
    let liberado = false;
    const pendente = aguardar(documento, {getEntriesByType:()=>[]}).then(()=>{liberado=true});
    await new Promise(r=>setImmediate(r));
    assert.equal(liberado,false);
    documento.dispatchEvent(new Event('DOMContentLoaded'));
    await pendente;
    assert.equal(liberado,true);
    await aguardar(documento, {getEntriesByType:()=>[{domContentLoadedEventStart:1}]});
});

test('o cadeado alterna a senha sem depender do pacote de ícones da mesa', () => {
    const html = read('index.html');
    assert.equal(html.includes('/js/all.min.js'), false);
    const botao = html.split('id="toggle-senha"')[1].split('</button>')[0];
    assert.equal(botao.split('<svg ').length - 1, 2);
    const campo = { type: 'password' };
    const classes = new Set();
    const alvo = {
        classList: { toggle(nome, ativo) { if (ativo) classes.add(nome); else classes.delete(nome); } },
        setAttribute(nome, valor) { this[nome] = valor; }
    };
    const inicio = script.indexOf("document.getElementById('toggle-senha').onclick");
    const fim = script.indexOf("document.getElementById('btn-esqueci-senha').onclick");
    vm.runInNewContext(script.slice(inicio, fim), {
        document: { getElementById: id => id === 'login-senha' ? campo : alvo }
    });
    for (const mostrar of [true, false]) {
        alvo.onclick({currentTarget:alvo});
        assert.equal(campo.type, mostrar ? 'text' : 'password');
        assert.equal(alvo['aria-label'], mostrar ? 'Ocultar senha' : 'Mostrar senha');
        assert.equal(classes.has('senha-visivel'), mostrar);
    }
    assert.ok(script.indexOf('/js/all.min.js') > script.indexOf('async function carregarModulosDaSessao()'));
});

test('o rodapé só muda de posição sob a abertura opaca em COMPLETO no computador', () => {
    const css = read('desempenho.css');
    const regra = css.slice(css.lastIndexOf('@media (min-width: 1024px)'));
    assert.ok(regra.includes('html[data-desempenho="completo"] #tela-abertura:not(.saindo):not([hidden]) ~ #site-principal #dashboard-mestre .gm-console-dock'));
    assert.ok(regra.includes('will-change: opacity'));
    assert.ok(regra.includes('translate3d(0, -100vh, 0)'));
    assert.ok(regra.includes('pointer-events: none'));
    const preparo = 'animation: preparar-barra 450ms step-end;';
    const etapas = '@keyframes preparar-barra {\n    from { visibility: hidden; }\n    to { visibility: visible; }\n}';
    assert.ok(regra.includes('.gm-console-dock {') && regra.includes(etapas));
    const coberta = regra.slice(regra.indexOf('#tela-abertura')).split('}')[0];
    assert.ok(coberta.includes(preparo));
    assert.equal(css.split(preparo).length,2);
    assert.doesNotMatch(regra.replace(preparo,'').replace(etapas,''), /animation:|display:|visibility:|position:|transition:/);
    assert.ok(read('carregamento-relogio.js').includes("tela.classList.add('saindo')"));
});

test('dependências diretas do login são descobertas antes dos módulos da mesa', () => {
    const html = read('index.html');
    const fim = html.indexOf('<link rel="modulepreload" fetchpriority="low"');
    assert.ok(fim > 0);
    for (const fonte of [script,read('login-bunker.js')]) {
        for (const [,src] of fonte.matchAll(/from ['"]\.\/([^'"]+)['"]/g)) {
            if (src.startsWith('desempenho.js') || src === 'prioridade-audio.js')
                assert.ok(html.slice(0,fim).includes('<link rel="modulepreload" href="' + src + '">'),src);
        }
    }
});

test('o tema do Mestre é lido uma vez enquanto as fichas carregam', async () => {
    const inicio = script.indexOf('async function carregarDashboardMestre(');
    const fim = script.indexOf('preencherFichasDaPersonalizacao(docs,', inicio);
    assert.ok(inicio >= 0 && fim > inicio);
    const chamadas = [];
    let liberar;
    const fichas = new Promise(resolve => { liberar = resolve; });
    const carregar = vm.runInNewContext('(' + script.slice(inicio, fim) +
        'return dadosMestre; } catch (erro) { throw erro; } })', {
        iniciarHistoricoMovimento(){}, encerrarCartoesSaude: new Set(),
        document: {getElementById: () => ({})}, dadosMestreRef: 'tema',
        getDoc: async ref => { chamadas.push(ref); return 'pronto'; },
        sincronizarDiretorioPersonagens: async () => { chamadas.push('diretório'); },
        carregarContasJogadores: async () => {}, iniciarListenerTransferenciasMestre(){},
        carregarSolicitacoesPendentes(){}, preencherDestinosLoot(){}, municoes:{ fichas(){} }
    });
    const resultado = carregar({fichas});
    assert.deepEqual(chamadas, ['tema']);
    liberar({docs:[]});
    assert.equal(await resultado,'pronto');
    assert.deepEqual(chamadas,['tema','diretório']);
});
