// node tests/talentos.emulator.cjs com Playwright, emulador demo-pr181:8189 e
// PR181_ASSETS apontando para o cache local de tailwind.js e firebase-*.js 10.8.0.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path=require('path'),root=path.resolve(__dirname, '..'),local='http://127.0.0.1:8189',serve=(req,res,mestre)=>{
 let file=decodeURIComponent(new URL(req.url,local).pathname).slice(1)||'index.html';
 const filepath=path.resolve(root,file);
 if(!filepath.startsWith(root+path.sep)||!fs.existsSync(filepath)||!fs.statSync(filepath).isFile()){res.writeHead(404);return res.end()}
 let data=fs.readFileSync(filepath);
 if(file==='script.js'){
 const role=data.toString().match(/const emailMestre = "([^"]+)/)[1];
 data=data.toString().replace(/const firebaseConfig = \{[\s\S]*?const db = getFirestore\(app\);/, `
 import {connectFirestoreEmulator} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
 const jogadorLocal = ${!mestre};
 const fakeUser={displayName:'TESTE PR181',getIdToken:async()=>'local',uid:jogadorLocal?(new URLSearchParams(location.search).get('ficha')==='pr181b'?'pr181b':'pr181j'):'pr181m',email:jogadorLocal?'pr181@example.invalid':${JSON.stringify(role)},emailVerified:true};
 const app=initializeApp({apiKey:'demo',projectId:'demo-pr181',appId:'test'});
 const auth={currentUser:fakeUser};
 const db=getFirestore(app);
 connectFirestoreEmulator(db,'127.0.0.1',8189,{mockUserToken:{sub:fakeUser.uid,email:fakeUser.email,email_verified:true}});
 `).replace('onAuthStateChanged(auth, async (user) => {','queueMicrotask(async () => { const user=fakeUser;');
 if(data.includes('painel-ficha-apocalipse.firebaseapp.com'))throw Error('config');
 }
 const type={'.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.mp3':'audio/mpeg','.jpg':'image/jpeg','.png':'image/png','.gif':'image/gif','.webmanifest':'application/manifest+json'}[path.extname(file)]||'application/octet-stream';
 res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});res.end(data)
};
const base='http://127.0.0.1:8189/',db='http://127.0.0.1:8189/v1/projects/demo-pr181/databases/(default)/documents/';
async function api(url,method='GET',data){
 const r=await fetch(url,{method,headers:{Authorization:'Bearer owner','Content-Type':'application/json'},body:data?JSON.stringify({fields:Object.fromEntries(Object.entries(data).map(([k,v])=>[k,typeof v==='number'?{integerValue:v}:typeof v==='boolean'?{booleanValue:v}:{stringValue:v}]))}):undefined});
 if(!r.ok) throw Error(await r.text());return r.json()
}
async function criarPagina(browser, mestre) {
    const ctx = await browser.newContext({serviceWorkers:'block', viewport:{width:1366,height:800}});
    await ctx.route('**/*', async route => {
        const u = new URL(route.request().url());
        if (u.href.startsWith(db.slice(0,-1)) || u.href.startsWith(base+'google.firestore.')) return route.continue();
        if (u.pathname === '/api/gerar-imagem') return route.fulfill({json:{global:0,local:0,agora:Date.now(),renovaDia:Date.now()+86400000}});
        if (u.href.startsWith(base)) {
            let status, headers, body;
            serve({url:u.href}, {writeHead(s,h){status=s;headers=h},end(b){body=b}}, mestre);
            if (u.pathname === '/script.js') assert(body.includes("demo-pr181"));
            return route.fulfill({status,headers,body});
        }
        const arquivo = u.host === 'cdn.tailwindcss.com' ? 'tailwind.js'
            : u.host === 'cdnjs.cloudflare.com' ? 'icons.js'
            : u.host === 'www.gstatic.com' ? path.basename(u.pathname) : '';
        if (arquivo && fs.existsSync(path.join(process.env.PR181_ASSETS, arquivo))) {
            return route.fulfill({path:path.join(process.env.PR181_ASSETS, arquivo), contentType:'text/javascript',headers:{'access-control-allow-origin':'*'}});
        }
        return route.fulfill({body:'',contentType:'text/css',headers:{'access-control-allow-origin':'*'}});
    });
    ctx.on('page', page => {
        page.on('pageerror', err => console.error(err.stack));
        page.on('console', m => {if (/Talentos:|permission.denied/i.test(m.text())) console.error(m.text().slice(0,260))});
    });
    const p = await ctx.newPage();
    await p.goto(base + (mestre ? '' : '?ficha=pr181j'), {waitUntil:'domcontentloaded'});
    if (!mestre) return p;
    const link = p.locator('#cards-mestre a[href$="?ficha=pr181j"]').first();
    await link.waitFor({state:'attached'});
    await p.locator('[data-gm-open=jogadores]:visible').first().click();
    const grupo = link.locator('xpath=ancestor::details[1]/summary');
    if (!await link.isVisible() && await grupo.count()) await grupo.click();
    assert.match(await link.innerText(), /ABRIR . EDITAR/);
    const nova = ctx.waitForEvent('page');
    await link.click();
    return nova;
}

async function conferir(browser, mestre) {
    const p = await criarPagina(browser, mestre);
    const perfil = mestre ? 'mestre' : 'jogador';
    const abrir = async () => {
        await p.locator('[data-abrigo-tab=talentos]').click();
        await p.locator('[data-talentos-lista] button[value="1"]').waitFor({state:'attached'});
    };
    await abrir();
    const botao = p.locator('[data-talentos-catalogo]');
    const lista = p.locator('#lista-talentos');
    await botao.click();
    await lista.locator('button[value="1"]').click();
    const selecionado = await botao.textContent();
    const saldoInicial = await p.locator('[data-talentos-saldo]').textContent();
    for (const modo of ['completo','leve']) {
        await p.evaluate(async modo => {
            const url = performance.getEntriesByType('resource').find(e=>e.name.includes('/desempenho.js')).name;
            (await import(url)).escolherDesempenho(modo);
        }, modo);
        await botao.click();
        for (const width of [360,1366]) {
            await p.setViewportSize({width,height:800});
            const busca = lista.locator('[data-talentos-busca]');
            const limpar = lista.locator('[data-talentos-limpar]');
            const itens = lista.locator('[data-talentos-lista] button:visible');
            const visiveis = () => itens.evaluateAll(bs => bs.map(b => b.value));
            const todos = await visiveis();
            assert.equal(todos.length, 104);
            await lista.locator('button[value="22"]').evaluate(b => b.scrollIntoView({block:'start'}));
            const rolagem = () => lista.locator('[data-talentos-lista]').evaluate(el => el.scrollTop);
            const posicao = await rolagem();
            const topo = (await busca.boundingBox()).y;
            assert(posicao > 0);
            assert(await busca.isVisible());
            for (const [texto,id] of [['esquiva','16'], ['NATAÇÃO','27'], ['natacao','27'], ['combate','1'], ['penalidade','2']]) {
                await busca.fill(texto);
                assert.equal((await busca.boundingBox()).y, topo);
                assert((await visiveis()).includes(id), texto);
                const categoria = lista.locator('section:visible').filter({has: p.locator('button[value="'+id+'"]:visible')});
                assert(await categoria.locator('h5').isVisible());
                assert.equal(await lista.locator('section:visible:not(:has(button:visible))').count(), 0);
                if (texto === 'natacao' && process.env.PR181_PRINTS) {
                    await p.screenshot({path:path.join(process.env.PR181_PRINTS,perfil+'-'+modo+'-'+width+'-busca.png')});
                }
            }
            await busca.fill('semresultadoPR181');
            assert.equal(await itens.count(),0);
            assert.equal(await lista.locator('section:visible').count(),0);
            assert.equal(await lista.locator('[data-talentos-vazio]:visible').innerText(),'Nenhum talento encontrado com esse nome.');
            await limpar.click();
            assert.equal(await busca.inputValue(),'');
            assert.deepEqual(await visiveis(),todos);
            assert.equal(await rolagem(),posicao);
            assert.equal(await botao.textContent(),selecionado);
            assert.equal(await p.locator('[data-talentos-saldo]').textContent(),saldoInicial);
            await lista.locator('[data-talentos-lista]').evaluate(el => el.scrollTop = 0);
            console.log('OK busca e limpeza', perfil,modo,width);
            const medidas = await lista.evaluate(el => {
                const grupos = [...el.querySelectorAll('section')];
                const itens = [...el.querySelectorAll('[data-talentos-lista] section button')];
                const estilo = (el,campo) => parseFloat(getComputedStyle(el)[campo]);
                return {
                    quantidade: itens.length,
                    fontes: ['h5','strong','button span'].map(s=>estilo(el.querySelector(s),'fontSize')),
                    destaque: grupos.every(g=>estilo(g.firstChild,'fontWeight')>=700 &&
                        estilo(g.firstChild,'fontSize')>estilo(g.querySelector('strong'),'fontSize')),
                    menor: itens.every(b=>estilo(b.querySelector('span'),'fontSize')<estilo(b.firstChild,'fontSize')),
                    largura: el.scrollWidth<=el.clientWidth && itens.every(b=>b.scrollWidth<=b.clientWidth),
                    longos: itens.filter(b=>{const s=b.querySelector('span');return s.clientHeight>2*estilo(s,'lineHeight')+1}).map(b=>b.value)
                };
            });
            console.log(perfil,modo,width,medidas);
            assert.equal(await p.locator('html').getAttribute('data-desempenho'),modo);
            assert.equal(medidas.quantidade,104);
            assert(medidas.destaque && medidas.menor && medidas.largura);
            assert.deepEqual(medidas.longos, []);
            if (process.env.PR181_PRINTS) {
                await p.screenshot({path:path.join(process.env.PR181_PRINTS,perfil+'-'+modo+'-'+width+'.png')});
                if (width === 360) {
                    await lista.locator('button[value="15"]').evaluate(b => b.scrollIntoView({block:'start'}));
                    await p.screenshot({path:path.join(process.env.PR181_PRINTS,perfil+'-'+modo+'-requisito.png')});
                    await lista.locator('[data-talentos-lista]').evaluate(el => el.scrollTop = 0);
                }
            }
        }
        if (process.env.PR181_PRINTS) {
            await lista.locator('button[value="102"]').evaluate(b => b.scrollIntoView({block:'start'}));
            await p.screenshot({path:path.join(process.env.PR181_PRINTS,perfil+'-'+modo+'-categorias.png')});
        }
        await lista.locator('[data-talentos-fechar]').click();
    }
    const saldo = p.locator('[data-talentos-saldo]');
    const antes = await saldo.textContent();
    if (!mestre) await p.setViewportSize({width:360,height:800});
    await botao.click();
    await lista.locator('button[value="1"]').click();
    await p.locator('[data-talentos-comprar]').click();
    const remover = p.getByRole('button',{name:'Remover Pistolas e Revólveres'});
    console.log('Compra solicitada',perfil);
    await p.waitForFunction(()=>document.querySelector('[data-talentos-status]').textContent.length>0);
    console.log(await p.locator('[data-talentos-status]').innerText());
    await remover.waitFor();
    console.log('Compra visível');
    await p.reload();
    await abrir();
    await remover.click();
    await p.locator('.confirmacao-acao [value=cancelar]').click();
    await remover.click();
    await p.locator('.confirmacao-acao [value=confirmar]').click();
    await remover.waitFor({state:'detached'});
    await p.reload();
    await abrir();
    await p.locator('#talentos .talentos-registro').filter({hasText:'Acrobacia'}).waitFor();
    assert.equal(await remover.count(),0);
    assert.equal(await saldo.textContent(),antes);
    const dados = await api(db+'fichas/pr181j');
    assert.deepEqual(dados.fields.talentosAdquiridos.arrayValue.values,[outro]);
    console.log(perfil,'OK compra, cancelamento, remoção, recarga e saldo',antes);
    await p.context().close();
}

const outro = {mapValue:{fields:{id:{stringValue:'acrobacia'},talentoId:{integerValue:'20'},nivel:{integerValue:'1'},custo:{integerValue:'1'},escolha:{stringValue:''}}}};
async function main() {
    await api(db+'configuracoes/acessoFichas','PATCH',{exigirAprovacao:false});
    await api(db+'fichas/pr181j','PATCH',{nome:'TESTE PR181',proprietarioUid:'pr181j',tipo:'jogador',idade:30,nivel:1});
    const r = await fetch(db+'fichas/pr181j?updateMask.fieldPaths=talentosAdquiridos',{method:'PATCH',
        headers:{Authorization:'Bearer owner','Content-Type':'application/json'},
        body:JSON.stringify({fields:{talentosAdquiridos:{arrayValue:{values:[outro]}}}})});
    assert(r.ok);
    const browser = await chromium.launch({channel:'chrome',headless:true});
    try {
        await conferir(browser,false);
        await conferir(browser,true);
    } finally { await browser.close(); }
}
main().catch(e=>{console.error(e);process.exitCode=1});
