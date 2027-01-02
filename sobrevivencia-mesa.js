import {aplicar,ler} from './perigos.js?v=ajustar-perigo-1';
import {barras,controle,escolhas,clima,opcoes,resets} from './perigos-painel.js?v=ajustar-perigo-1';
import { painelHistoria } from './historia-painel.js?v=historia-vidro-1';
import { confirmarHistoria } from './historia-transacao.js?v=historia-vidro-1';
import { dur } from './historia.js?v=historia-vidro-1';
import { abrirItens,limparCartoes } from './cartao-sobrevivencia.js?v=icones-1';
import { bebidas, formato } from './itens-sobrevivencia.js';
import { collection, doc, query, where, getDocsFromServer, getDocFromServer, onSnapshot, runTransaction, serverTimestamp, deleteField, orderBy, limit } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';
import { igual, nomes, estado, faixa, ajustar, recuperar, porcoes } from './sobrevivencia.js?v=historia-vidro-1';
import { acompanharDesempenho } from './desempenho.js';
import { prepararAjudas } from './ajuda-interface.js?v=historia-vidro-1';

// Um observador para todos os cartões, inclusive os recriados ao sincronizar a História.
const visiveis = new Set();
// Nestes três indicadores, o modo do aplicativo controla o movimento.
function iluminar(el) {
    el.toggleAttribute('aceso', !document.hidden &&
        document.documentElement.dataset.desempenho === 'completo');
}
const observarIcones = new IntersectionObserver(entradas => {
    for (const {target, isIntersecting} of entradas) {
        if (isIntersecting && target.isConnected) {
            visiveis.add(target);
            iluminar(target);
        } else {
            visiveis.delete(target);
            target.removeAttribute('aceso');
        }
    }
});
const retomarIcones = () => visiveis.forEach(iluminar);
document.addEventListener('visibilitychange', retomarIcones);
window.addEventListener('pageshow', retomarIcones);
acompanharDesempenho(retomarIcones);

customElements.define('perigo-luz',class extends HTMLElement {
    connectedCallback(){observarIcones.observe(this)}
    disconnectedCallback(){observarIcones.unobserve(this);visiveis.delete(this)}
});
customElements.define('sv-luz', class extends HTMLElement {
    connectedCallback() {
        observarIcones.observe(this);
    }
    disconnectedCallback() {
        observarIcones.unobserve(this);
        visiveis.delete(this);
        this.removeAttribute('aceso');
    }
    reagir() {
        if (!this.hasAttribute('aceso')) return;
        const efeito = document.createElement('span');
        efeito.className = 'sv-pulso';
        this.append(efeito);
        const limpar = () => efeito.remove();
        efeito.onanimationend = efeito.onanimationcancel = e => {
            if (!e.pseudoElement) limpar();
        };
    }
});

const esc = s => String(s ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const erro = e => alert(e.message || 'Não foi possível concluir. Confira a conexão.');
const vazio = {ativa:false,hora:0,ciclo:'',ultimo:null};
const unico = () => crypto.randomUUID();
const pode = (f,id,uid) => (f.proprietarioUid ?? id) === uid && !f.edicaoBloqueada;
const foto = s => ({...s.data(),id:s.id});

export function criarSobrevivencia({db, calcular, registrar, confirmar, tocarSobrevivencia}) {
    const cfg = doc(db,'configuracoes','sobrevivencia');
    const historico = collection(cfg,'historico');
    const pasta = collection(db,'fichas');
    const pedidos = collection(db,'pedidosSobrevivencia');
    let config = vazio, mestre = false, painel = false, uid, ficha, pedido, turma = [], fila = [];
    let resumo = '', aviso = '', pararConfig, pararGrupo, pararFila, pararPedido;
    let grupoAtivo = false, montada = false;
    const emCurso = new Set();
    const $ = s => document.querySelector(s);
    const validar = c => {
        if (!c?.ativa || c.ciclo !== config.ciclo) throw Error('O relógio mudou. Confira a mesa.');
    };
    function log(tx, texto, dados={}) {
        const ref = doc(historico);
        tx.set(ref, {texto, quando: serverTimestamp(), autor:uid, ...dados});
        return ref.id;
    }
    function gravar(tx, ref, f, mudanca) {
        registrar(tx, ref, f, mudanca);
        tx.update(ref,mudanca);
    }
    async function configurar(campos) {
        const anterior = config.ciclo;
        await runTransaction(db, async tx => {
            const c = (await tx.get(cfg)).data() || vazio;
            if (anterior !== c.ciclo || !igual({...vazio,...c},config)) throw Error('A mesa mudou. Tente de novo.');
            const nova = {...c,...campos};
            if ('ativa' in campos) nova.ciclo = unico();
            tx.set(cfg,nova);
            log(tx, 'perigosAtivos' in campos ? (nova.perigosAtivos?'Perigos ligados':'Perigos desligados') :
                campos.clima ? 'Calor e frio · '+campos.clima.map(x=>x||'desligado').join(' / ') : 'ativa' in campos ? (nova.ativa?'Regra ligada':'Regra desligada') : 'Água suja • Dificuldade '+nova.dificuldade);
        });
    }
    function mostrarHistoria(pendentes){
        const base={db,doc,runTransaction,getDocsFromServer,serverTimestamp,
            deleteField,cfg,pasta,historico,gravar,uid,config,turma,
            confirmado(tempo,copias){
                // Não substituir uma notificação recebida enquanto a prévia estava aberta.
                if(!painel||uid!==base.uid||config!==base.config||turma!==base.turma)return;
                config={...config,...tempo};
                const mudancas=new Map(copias.map(x=>[x.id,x.depois]));
                turma=turma.map(f=>{
                    const patch=mudancas.get(f.id);
                    if(!patch)return f;
                    const novo={...f,...patch};
                    for(const k in patch)if(patch[k]===null)delete novo[k];
                    return novo;
                });
                atualizar();
            }};
        painelHistoria(ruler,{config,turma,pendentes,resumo,
            async salvar(id,plano){
                if(!mestre||!painel||uid!==base.uid)throw Error('Sessão do Mestre encerrada.');
                resumo=await confirmarHistoria(base,id,plano);
                if(quadroHistoria){
                    cancelAnimationFrame(quadroHistoria);
                    quadroHistoria=0;
                    desenharHistoria();
                }
                const texto=ruler?.querySelector('[data-historia-resumo]');
                if(texto){
                    texto.textContent=resumo;
                    texto.hidden=false;
                    if(plano.avisos?.length)texto.scrollIntoView({block:'nearest'});
                }
            },
            async ultimo(id){return foto(await getDocFromServer(doc(historico,id)))},
            async log(){return (await getDocsFromServer(query(historico,orderBy('quando','desc'),limit(30)))).docs.map(foto)}
        });
    }
    async function corrigir(id,i,valor,motivo,anterior) {
        const ref=doc(pasta,id);
        const evento=doc(historico,'ajuste-'+unico());
        await runTransaction(db,async tx=>{
            if((await tx.get(evento)).exists())return;
            validar((await tx.get(cfg)).data());
            const f=(await tx.get(ref)).data();
            if (estado(f.sobrevivencia).v[i]!==anterior) throw Error('O nível mudou. Confira a ficha.');
            const s=ajustar(f.sobrevivencia,i,valor);
            gravar(tx,ref,f,{sobrevivencia:s});
            tx.set(evento,{texto:f.nome+' • '+nomes[i]+' '+anterior+'% → '+valor+'% • '+motivo,
                autor:uid,quando:serverTimestamp(),ficha:id,antes:anterior,depois:valor});
        });
    }

    let usuario, retorno = '', tentativa, executando;
    const chave = () => 'sv-acao:'+uid+':'+ficha.id;
    const ajuda = p => ['ajudaFome','ajudaSede'].includes(p?.acao);
    function guardar(p) {
        tentativa=p;
        try {
            if (p) sessionStorage.setItem(chave(), JSON.stringify(p));
            else sessionStorage.removeItem(chave());
        } catch { /* O recibo no servidor independe do armazenamento local. */ }
    }
    let ultimoPulso;
    function somDaAcao(p) {
        if (p.acao==='cochilo'||p.acao==='dormir') return 2;
        // O mesmo item pode aparecer em mais de uma barra. Um café continua
        // sendo bebida mesmo quando escolhido pelo cartão de Cansaço.
        if (p.acao==='consumir' && p.origem?.s?.familia) {
            return bebidas.includes(p.origem.s.familia)?1:0;
        }
    }
    async function direto(p,consultar=false) {
        if (executando) return;
        const user=usuario;
        const controle=new AbortController();
        executando=controle;
        guardar(p);
        retorno='Confirmando ação…';
        exibirFicha();
        let timer;
        try {
            const enviarHttp=async()=>{
                const token=await user.getIdToken();
                const r=await fetch('/api/sobrevivencia',{
                    method:'POST', signal:controle.signal, cache:'no-store',
                    headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
                    body:JSON.stringify(consultar ? {...p,acao:'consultar'} : p)
                });
                const dados=await r.json();
                if (!r.ok && r.status!==409) throw Error(dados.erro || 'Serviço indisponível.');
                if (!dados.semRecibo && !dados.erro && !dados.mensagem) throw Error('Resposta inválida.');
                return dados;
            };
            const limite=new Promise((_,reject)=>{
                timer=setTimeout(()=>{controle.abort();reject(Error('Tempo de espera esgotado.'));},15000);
            });
            const dados=await Promise.race([enviarHttp(),limite]);
            if (executando!==controle) return;
            if (dados.semRecibo) {
                retorno='Ainda sem confirmação. Tente novamente pelo mesmo recibo.';
                return;
            }
            guardar(null);
            const canal=somDaAcao(p);
            if(!consultar&&!dados.erro&&dados.mensagem&&canal!=null){
                if (ultimoPulso !== p.id) {
                    ultimoPulso = p.id;
                    root.querySelectorAll('.meter sv-luz')[canal]?.reagir();
                }
                try { tocarSobrevivencia?.(p.id,canal); } catch { /* Áudio bloqueado não afeta o recibo. */ }
            }
            retorno=dados.erro ? dados.erro+' Selecione a ação novamente.' : dados.mensagem;
        } catch(e) {
            if (executando===controle) retorno='Não foi possível confirmar. Confira a conexão e tente novamente pelo mesmo recibo.';
        } finally {
            clearTimeout(timer);
            if (executando===controle) {
                executando=null;
                exibirFicha();
            }
        }
    }
    function enviar(acao,o={}) {
        return direto({id:unico(),ficha:ficha.id,ciclo:config.ciclo,acao,campo:o.campo,
            posicao:o.posicao,nome:o.nome,qtd:o.qtd,goles:o.goles,quando:o.quando?.toMillis()});
    }
    async function pedirAjuda(acao) {
        const ref=doc(pedidos,ficha.id);
        const p={uid,acao,ciclo:config.ciclo,pendente:true,quando:serverTimestamp(),
            campo:'',posicao:'',nome:'',qtd:0,goles:0};
        await runTransaction(db,async tx=>{
            if ((await tx.get(ref)).data()?.pendente) throw Error('Já existe um pedido. Confira o aviso abaixo das barras.');
            tx.set(ref,p);
        });
        retorno='';
        exibirFicha();
    }
    async function resolver(id,autorizacao) {
        if (!mestre || emCurso.has(id)) return;
        emCurso.add(id);

        try {
            await runTransaction(db,async tx=>{
                const ref=doc(pedidos,id), alvo=doc(pasta,id);
                const p=(await tx.get(ref)).data();
                if (!p?.pendente) return;
                const c=(await tx.get(cfg)).data();
                const f=(await tx.get(alvo)).data();
                const concluir = resposta=>tx.update(ref,{pendente:false,resposta});
                if (!c?.ativa || c.ciclo!==p.ciclo || !f || (p.uid!==uid && !pode(f,id,p.uid)))
                    return concluir('Pedido expirado ou sem permissão.');
                let patch, msg;
                try {
                    const s=estado(f.sobrevivencia);
                    if (p.acao.startsWith('ajuda')) {
                        if (!autorizacao) return;
                        if (autorizacao==='recusar') return concluir('O Mestre recusou a liberação.');
                        const tipo=porcoes[autorizacao];
                        if (tipo.i!==(p.acao==='ajudaFome'?0:1)) return;
                        patch={sobrevivencia:recuperar(s,autorizacao)};
                        msg='Liberado pelo Mestre • '+tipo.nome;
                    } else return concluir('Pedido antigo cancelado sem gasto. Escolha a ação novamente.');
                } catch(e) { return concluir(e.message); }
                gravar(tx,alvo,f,patch);
                log(tx,(f.nome || id)+' • '+msg,{ficha:id,solicitante:p.uid});
                concluir(msg);
            });
        } finally { emCurso.delete(id); }
    }

const names=nomes.map(n=>n.toUpperCase()), colors=[['#ff8a18','#ffe5a0','#9a3903'],['#10c3ff','#bffaff','#035198'],['#b45bff','#f4d4ff','#581292']];
const rows=[{v:[100,100,100]}];
const signal=x=>x<=25?'#ff8e7e':x<=50?'#ffce62':'#9ae5a6';
const icon=(i,v=100)=>'<sv-luz class="medal" data-tipo="'+i+'" data-faixa="'+faixa(v)+'" aria-hidden="true"><img loading="lazy" alt="" src="sobrevivencia-'+i+'.webp"><span class="sv-lente"></span></sv-luz>';
const meter=i=>'<div class="meter" style="--tone:'+colors[i][0]+';--light:'+colors[i][1]+';--deep:'+colors[i][2]+'">'+icon(i)+'<div><div class="legend"><b>'+names[i]+'</b><span data-ajuda-regra="'+['fome','sede','cansaco'][i]+'"></span><span class="state"></span><strong></strong></div><div class="gauge"><div class="tube"><div class="fluid"><i class="wave"></i>'+Array.from({length:13},(_,k)=>'<i class="bubble" style="--at:'+(5+k*7.5)+'%;--size:'+(2+k%4)+'px;--speed:'+(1.4+k%5*.37)+'s;--delay:-'+(k*.43)+'s"></i>').join('')+'</div></div></div></div></div>';
const root=document.createElement('div');root.className='sv';root.innerHTML='<div class="alarm" hidden></div>'+[0,1,2].map(meter).join('')+'<div class="actions"><button>COMER</button><button>BEBER</button><button>DESCANSAR</button></div><div class="note" role="status"></div>';
root.hidden=true;
root.insertAdjacentHTML('beforeend','<div class="note" role="status" data-recibo></div>');
let emTela = false;
const rafs = [];
function sincronizarMovimento(){
    const completo = document.documentElement.dataset.desempenho === 'completo';
    const ativo = montada && emTela && !document.hidden && completo;
    root.classList.toggle('live', ativo);
    if (!ativo) {
        rafs.forEach((id,i) => {
            if (!id) return;
            cancelAnimationFrame(id);
            rafs[i] = 0;
            render(i,rows[0].v[i]);
        });
        for (const efeito of root.querySelectorAll('.gauge > i')) efeito.remove();
        for (const el of root.querySelectorAll('.gauge, .legend strong'))
            for (const efeito of el.getAnimations()) efeito.cancel();
    }
}
const observer = new IntersectionObserver(entradas => {
    emTela = entradas[entradas.length - 1].isIntersecting;
    sincronizarMovimento();
});
document.addEventListener('visibilitychange', sincronizarMovimento);
window.addEventListener('pageshow', sincronizarMovimento);
const box=document.createElement('dialog');box.className='sv-box';document.body.append(box);
acompanharDesempenho(sincronizarMovimento);
function ask(title,body,ok,go,preparar=false,menuDeSono=false){
 if(preparar&&(box.open||box.dataset.sono==='1'))return;
 const conteudo='<form method="dialog"><h3>'+esc(title)+'</h3>'+body+'<footer><button value="cancel" formnovalidate class="btn-perigo">Cancelar</button><button value="ok" class="btn-verde">'+ok+'</button></footer></form>';
 if(menuDeSono && box.dataset.sono==='1')box.querySelector('form').reset();
 else box.innerHTML=conteudo;
 box.dataset.sono=menuDeSono?'1':'';
 if(preparar)return;
 box.returnValue='';box.onclose=()=>{if(box.returnValue==='ok')Promise.resolve().then(()=>go(new FormData(box.querySelector('form')))).catch(erro)};box.showModal();
}
function render(i,n){let m=root.querySelectorAll('.meter')[i];const luz=m.querySelector('sv-luz');if(luz.dataset.faixa!==faixa(n))luz.dataset.faixa=faixa(n);m.querySelector('strong').textContent=formato(n)+'%';m.querySelector('.state').textContent=faixa(n);m.style.setProperty('--signal',signal(n));m.style.setProperty('--level',(n-100)+'%');m.querySelector('.fluid').style.visibility=n?'visible':'hidden'}
function notice(t=''){
 let [f,s,c]=rows[0].v,pen=x=>x<=25?2:x<=50?1:0;
 const a=root.querySelector('.alarm');a.hidden=!!(f*s*c);a.textContent='DESMAIADO  ·  −1 PV por hora de história';
 root.querySelector('.note').textContent=t||[pen(f)?'Fome −'+pen(f)+' em FOR e CON':'',pen(s)?'Sede −'+pen(s)+' em DES e PER':'',pen(c)?'Cansaço −'+pen(c)+' em INT, PER e iniciativa':''].filter(Boolean).join(' • ');
}
function change(i,to){
 const m=root.querySelectorAll('.meter')[i],start=rows[0].v[i];to=Math.max(0,Math.min(100,to));rows[0].v[i]=to;
 if(start===to && rafs[i])return;
 cancelAnimationFrame(rafs[i]);rafs[i]=0;let now=performance.now();if(start===to){render(i,to);return;}
 if(!root.classList.contains('live')){
    render(i,to);
    notice();
    return;
 }
 const tube=m.querySelector('.gauge');
 if(to>start&&i===1){const drop=document.createElement('i');drop.style.cssText='position:absolute;z-index:2;left:'+Math.max(8,start-5)+'%;top:0;background:radial-gradient(at 35% 65%,#fff,#3adfff 30%,#066eb6);width:12px;height:12px;border-radius:0 50% 50% 50%;pointer-events:none';tube.append(drop);drop.animate([{transform:'translateY(-28px) rotate(45deg)',opacity:0},{opacity:1,offset:.25},{transform:'translateY(9px) rotate(45deg)',opacity:1,offset:.83},{transform:'translateY(10px) scale(1.7,.4) rotate(45deg)',opacity:0}],390).onfinish=()=>drop.remove();now+=290}
 function frame(t){let k=Math.max(0,Math.min(1,(t-now)/1250)),v=Math.round(start+(to-start)*(1-Math.pow(1-k,3)));render(i,k===1?to:v);
 if(k<1)rafs[i]=requestAnimationFrame(frame);else{rafs[i]=0;notice();if(to===100)tube.animate([{boxShadow:'0 0 0 transparent'},{boxShadow:'0 0 18px '+colors[i][0]},{boxShadow:'0 0 0 transparent'}],780)}}
 rafs[i]=requestAnimationFrame(frame);
}

    const quadro=document.createElement('div');
    quadro.className='sv perigos-ficha';
    function exibirFicha(){
        if(config.perigosAtivos && ficha){
            const html=barras(ficha.perigos);
            if(quadro._html!==html){
                const anteriores=[...quadro.querySelectorAll('[role=meter]')].map(el=>Number(el.getAttribute('aria-valuenow')));
                quadro.innerHTML=html;
                quadro.querySelectorAll('[role=meter]').forEach((el,i)=>{
                    if(quadro._id===ficha.id&&Number(el.getAttribute('aria-valuenow'))>anteriores[i])
                        el.closest('.risco').classList.add('acendeu');
                });
                quadro._id=ficha.id;
                quadro._html=html;
                prepararAjudas(quadro);
            }
            if(!quadro.isConnected)$('.pv-card').append(quadro);
        }else quadro.remove();
        const visivel = config.ativa && !!ficha;
        root.hidden=!visivel;
        if (!visivel) {
            limparCartoes();
            observer.unobserve(root);
            emTela=false;
            sincronizarMovimento();
            rafs.forEach(cancelAnimationFrame.bind(window));
            rafs.length=0;
            root.remove();
            montada=false;
            return;
        }
        if(mestre||pode(ficha,ficha.id,uid))prepararCartoes();
        const s=estado(ficha.sobrevivencia);
        if(!montada){
            if(quadro.isConnected)quadro.before(root);else $('.pv-card').append(root);
            prepararAjudas(root);
            observer.observe(root);
            montada=true;
        }
        const mudancas=[];
        s.v.forEach((v,i)=>{
            if (rows[0].v[i]!==v && faixa(rows[0].v[i])!==faixa(v)) mudancas.push(nomes[i]+' em '+faixa(v));
            change(i,v);
        });
        if (mudancas.length) aviso=mudancas.join(' • ');
        notice();
        const editar = mestre || pode(ficha,ficha.id,uid);
        const actions=root.querySelector('.actions');
        actions.hidden=mais.hidden=!editar;
        actions.lastElementChild.textContent=s.dormindo?'ACORDAR':'DESCANSAR';
        const manual=pedido?.pendente && ajuda(pedido) && pedido.ciclo===config.ciclo;
        const texto=manual?'Liberação manual aguardando o Mestre.':(!retorno && pedido?.resposta);
        const recibo=root.querySelector('[data-recibo]');
        recibo.textContent=[s.dormindo?'Dormindo • '+dur(s.sono*60+s.sonoMinutos)+' de '+s.meta+' h':'',aviso,retorno,texto].filter(Boolean).join(' · ');
        const botao=(titulo,acao)=>{
            const b=document.createElement('button');
            b.type='button'; b.textContent=titulo; b.onclick=acao;
            recibo.append(' ',b);
        };
        if (!executando && editar) {
            if (tentativa) {
                botao('Tentar novamente',()=>direto(tentativa));
                botao('Dispensar aviso',()=>{guardar(null);retorno='';exibirFicha();});
            } else if (manual) botao('Cancelar pedido',()=>enviar('cancelarAjuda',pedido));
        }
    }
    let pendenteCartoes=0;
    function prepararCartoes(){
        if(pendenteCartoes||!ficha||painel||!config.ativa)return;
        const tarefas=[0,1,2];
        function proxima(){
            pendenteCartoes=0;
            if(!ficha||painel||!config.ativa||!montada||(!mestre&&!pode(ficha,ficha.id,uid)))return;
            const indice=tarefas.shift();
            if(indice===2)menuSono(true);
            itens(ficha,indice,true);
            if(tarefas.length)agendar();
        }
        function agendar(){
            pendenteCartoes=window.requestIdleCallback?requestIdleCallback(proxima,{timeout:600}):setTimeout(proxima,80);
        }
        agendar();
    }
    function itens(f,i,preparar=false){
        abrirItens({f,i,mestre,preparar,repor:prepararCartoes,dificuldade:config.dificuldade,
            ajuda:()=>pedirAjuda(i?'ajudaSede':'ajudaFome'),
            descanso:()=>escolher(2,true),
            enviar:p=>{
                const pedido={...p,id:unico(),ficha:f.id,ciclo:config.ciclo};
                if(!painel)return direto(pedido);
                const enviarPainel=async()=>{
                    try{
                        const token=await usuario.getIdToken();
                        const r=await fetch('/api/sobrevivencia',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(pedido)});
                        const resultado=await r.json();
                        if(!r.ok&&r.status!==409)throw Error();
                        alert(resultado.mensagem||resultado.erro);
                    }catch{
                        ask('Falha ao confirmar','<p>Confira a conexão. Repetir usa o mesmo recibo.</p>','Tentar novamente',enviarPainel);
                    }
                };
                enviarPainel();
            }
        });
    }
    function menuSono(preparar=false){
        return ask('Descansar','<p>O Mestre controla o tempo da história.</p>'+
                '<label><input type="radio" name="item" value="cochilo" checked>Cochilo · 2 h<b>+25%</b></label>'+
                '<label><input type="radio" name="item" value="dormir">Dormir · 8 h<b>100%</b></label>','Confirmar',d=>enviar(d.get('item')),preparar,true);
    }
    function escolher(i,sono=false) {
        if (executando) {retorno='Aguarde a confirmação da ação em andamento.';exibirFicha();return;}
        if (tentativa && tentativa.acao!=='limpar' && tentativa.acao!=='cancelarAjuda') {
            return ask('Ação sem confirmação','<p>Repetir pelo mesmo recibo evita consumo em dobro. Confira o inventário antes de iniciar outra ação.</p>','Tentar novamente',()=>direto(tentativa));
        }
        const s=estado(ficha.sobrevivencia);
        if(!sono&&!(i===2&&s.dormindo))return itens(ficha,i);
        if (i===2) {
            if (s.dormindo) return ask('Acordar agora?','<p>Encerrar o descanso em andamento.</p>','Acordar',()=>enviar('acordar'));
            return menuSono();
        }

    }
    root.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>escolher(i));
    const mais=document.createElement('div');
    mais.className='actions';
    mais.innerHTML='<button type="button">⇄ Recipientes</button><button type="button">▤ Itens</button>';
    mais.onclick=e=>{if(e.target.matches('button'))escolher(e.target===mais.firstChild?3:4)};
    root.querySelector('.actions').after(mais);
    function mini(f){
        const s=estado(f.sobrevivencia);
        const situacao=s.desmaiado?'DESMAIADO · ':s.dormindo?'DORMINDO · ':'';
        return '<div class="member"><button type="button" data-ajuste="'+esc(f.id)+'" title="Ajustar indicadores"><header>'+esc(f.nome||'Personagem')+' <small>'+situacao+esc(f.pontosVidaAtual??'—')+' PV ✎</small></header><div class="minis">'+s.v.map((x,i)=>'<span aria-label="'+nomes[i]+' '+formato(x)+'% '+faixa(x)+'" style="--tone:'+colors[i][0]+'">'+icon(i,x)+'<span>'+formato(x)+'%<i style="--fill:'+x+'%"></i></span></span>').join('')+'</div></button></div>';
    }
    function ajustarFicha(id) {
        const f=turma.find(x=>x.id===id);
        if(!f)return;
        const s=estado(f.sobrevivencia);
        const valores=s.v.slice();
        ask(f.nome||'Ajustar','<label>Indicador<select name="indice">'+nomes.map((n,i)=>'<option value="'+i+'">'+n+' • '+s.v[i]+'%</option>').join('')+'</select></label>'+
            '<label>Nível (%)<input name="valor" type="number" step="any" min="0" max="100" required value="'+s.v[0]+'"></label>'+
            '<label>Motivo<input name="motivo" type="text" maxlength="120" required></label>','Ajustar',d=>{
                const i=Number(d.get('indice'));
                return corrigir(id,i,Number(d.get('valor')),d.get('motivo'),valores[i]);
            });
        for(const [i,nome] of [[3,'⇄ Recipientes'],[4,'▤ Itens']]){
            const b=document.createElement('button');
            b.textContent=nome;b.type='button';b.onclick=()=>{box.close('cancel');itens(f,i)};
            box.querySelector('footer').before(b);
        }
        box.querySelector('select').onchange=e=>box.querySelector('[name=valor]').value=valores[e.target.value];
    }
    let ruler,aba;
    // O relógio e as fichas chegam em listeners separados na mesma transação.
    // Juntar as notificações evita reconstruir todos os cartões duas vezes.
    let quadroHistoria=0;
    function atualizar() {
        if(!painel||!ruler||quadroHistoria)return;
        quadroHistoria=requestAnimationFrame(()=>{
            quadroHistoria=0;
            desenharHistoria();
        });
    }
    function desenharHistoria() {
        if (!painel || !ruler) return;
        const pedidosManuais=fila.filter(p=>p.acao.startsWith('ajuda') && p.ciclo===config.ciclo);
        const pendentes=pedidosManuais.map(p=>{
            const nome=turma.find(f=>f.id===p.id)?.nome;
            return '<button class="undo" data-ajuda="'+esc(p.id)+'">Liberar '+(p.acao==='ajudaSede'?'bebida':'comida')+' • '+esc(nome)+'</button>';
        }).join('');
        aba.textContent='História'+(pendentes?' •':'');
        if(config.ativa||config.perigosAtivos)mostrarHistoria(pendentes);
        else {
            ruler.classList.remove('hist');
            ruler.innerHTML='<div class="switchline"><b>Fome, sede e cansaço</b><button role="switch" aria-checked="false">Desligado</button></div><div class="summary">Desligado. Nenhuma penalidade de sobrevivência.</div>';
        }
        if(!config.ativa&&!config.perigosAtivos)ruler.insertAdjacentHTML('beforeend',controle(config));
        for(const item of document.querySelectorAll('[data-sv-card]')) preencherCard(item);
        const widget=$('#relogio-widget');
        if(widget)widget.classList.toggle('sv-pedido',config.ativa && !!pendentes);
    }
    function preencherCard(el){
        const f=turma.find(x=>x.id===el.dataset.svCard);
        el.hidden=!((config.ativa||config.perigosAtivos) && f && painel);
        const html=el.hidden?'':(config.ativa?mini(f):'')+(config.perigosAtivos?barras(f.perigos):'');
        if(el._resumoSV===html)return;
        el._resumoSV=html;
        el.innerHTML=html;
        prepararAjudas(el);
        el.onclick=e=>{if(e.target.closest('[data-ajuste]'))ajustarFicha(el.dataset.svCard)};
    }
    function tratar(f){
        if(!f||!config.perigosAtivos)return;
        const id=f.id, ref=doc(pasta,id);
        async function salvar(acao,nome){
            const evento=doc(historico,'perigo-'+unico());
            await runTransaction(db,async tx=>{
                const [mesa,atual,recibo]=await Promise.all([tx.get(cfg),tx.get(ref),tx.get(evento)]);
                if(recibo.exists())return;
                const anterior=atual.data();
                if(!mesa.data()?.perigosAtivos||!anterior||!igual(anterior.perigos,f.perigos))
                    throw Error('Os perigos mudaram. Confira e tente novamente.');
                const perigos=aplicar(anterior.perigos,acao);
                gravar(tx,ref,anterior,{perigos});
                tx.set(evento,{texto:anterior.nome+' · '+nome,autor:uid,quando:serverTimestamp(),
                    ficha:id,antes:ler(anterior.perigos),depois:perigos});
            });
        }
        ask(f.nome||'Perigos',escolhas(f.perigos),'Aplicar',form=>{
            const acao=form.get('acao');
            return salvar(acao,opcoes.find(x=>x[0]===acao)[1]);
        });
        for(const botao of box.querySelectorAll('[data-reset-perigo]')){
            botao.onclick=()=>{
                const i=Number(botao.dataset.resetPerigo);
                ask(resets[i]+'?', '<p>'+esc(f.nome)+' · '+ler(f.perigos).v[i]+
                    '% → 0% (Normal). As outras categorias permanecem iguais.</p>',
                    'Confirmar',()=>salvar('reset'+i,resets[i]));
            };
        }
    }
    function painelRelogio(){
        const nav=$('#relogio-modal .relogio-abas');
        if(!painel || !nav || aba?.isConnected)return;
        ruler=document.createElement('section');
        ruler.dataset.pagina='historia';
        ruler.className='history sv';
        ruler.hidden=true;
        $('#relogio-modal .relogio-direita').append(ruler);
        aba=document.createElement('button');
        aba.type='button';
        aba.dataset.aba='historia';
        nav.append(aba);
        aba.onclick=()=>{
            nav.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===aba)));
            $('#relogio-modal').querySelectorAll('[data-pagina]').forEach(el=>el.hidden=el!==ruler);
            if(!ruler.firstChild)desenharHistoria();
        };
        ruler.onclick=async e=>{
            const b=e.target.closest('button');
            if(!b)return;
            b.disabled=true;
            try{
                const d=b.dataset;
                if(d.risco==='ligar')await configurar({perigosAtivos:!config.perigosAtivos});
                else if(d.risco==='clima')ask('Clima da mesa',clima(config),'Aplicar',form=>
                    configurar({clima:[form.get('clima0'),form.get('clima1')]}));
                else if(d.risco==='tratar')tratar(turma[Number(d.indice)]);
                else if(b.matches('[role=switch]'))await configurar({ativa:!config.ativa});
                else if(d.op?.startsWith('ficha'))ajustarFicha(turma[Number(d.op.slice(5))].id);
                else if(d.op&&d.op!=='agua')await ruler.acaoHistoria(d.op);
                else if(d.ajuste)ajustarFicha(d.ajuste);
                else if(d.op==='agua')ask('Água suja','<label>Dificuldade de Constituição<input name="d" type="number" required value="'+(config.dificuldade??'')+'"></label>','Salvar',form=>configurar({dificuldade:Number(form.get('d'))}));
                else if(d.ajuda){
                    const p=fila.find(x=>x.id===d.ajuda);
                    if(!p)return;
                    const tipos=p.acao==='ajudaSede'?['cantil','gole']:['refeicao','lanche'];
                    ask('Liberação manual',tipos.map((k,i)=>'<label><input type="radio" name="a" value="'+k+'" '+(!i?'checked':'')+'>'+porcoes[k].nome+' +'+porcoes[k].ganho+'%</label>').join('')+'<label><input type="radio" name="a" value="recusar">Recusar</label>','Confirmar',form=>resolver(p.id,form.get('a')));
                }
            }catch(e){erro(e)}finally{b.disabled=false}
        };
        atualizar();
    }

    function ouvirPedidos(){
        pararPedido?.();
        pedido=null;
        executando?.abort();
        executando=tentativa=null;
        retorno='';
        if(config.ativa && ficha && (mestre || pode(ficha,ficha.id,uid))){
            try {
                const salvo=JSON.parse(sessionStorage.getItem(chave()));
                if (salvo?.ciclo===config.ciclo && salvo.ficha===ficha.id) {
                    direto(salvo,true);
                }
            } catch { /* Armazenamento local indisponível. */ }
            const id=ficha.id;
            pararPedido=onSnapshot(doc(pedidos,id),{includeMetadataChanges:true},snap=>{
                if (ficha?.id!==id) return;
                const p=snap.data();
                if (pedido?.pendente && ajuda(pedido) && !p?.pendente && !executando) retorno='';
                pedido=p?.ciclo===config.ciclo?p:null;
                if (p?.pendente && (!ajuda(p) || p.ciclo!==config.ciclo) &&
                    !snap.metadata.fromCache && !tentativa && !executando) enviar('limpar');
                exibirFicha();
            },()=>{retorno='Não foi possível consultar pedidos antigos. Confira sua conexão.';exibirFicha();});
        }
    }
    function sair(){
        cancelAnimationFrame(quadroHistoria);quadroHistoria=0;
        limparCartoes();
        pararConfig?.(); pararGrupo?.(); pararFila?.(); pararPedido?.();
        executando?.abort(); executando=tentativa=usuario=null; retorno='';
        config=vazio;
        pedido=ficha=null;
        grupoAtivo=mestre=painel=false;
        fila=[];turma=[];resumo=aviso='';
        document.querySelector('dialog.hist')?.close();
        ruler?.remove();aba?.remove();
        if(box.open)box.close('cancel');
        exibirFicha();
    }
    function iniciar(user,ehMestre,naCentral){
        usuario=user;
        uid=user.uid;
        mestre=ehMestre;
        painel=naCentral;
        if(painel){
            painelRelogio();
            $('#relogio-widget')?.addEventListener('click',painelRelogio);
            pararFila=onSnapshot(query(pedidos,where('pendente','==',true)),snap=>{
                fila=snap.docs.map(foto);
                for(const p of fila)if(!p.acao.startsWith('ajuda') || p.ciclo!==config.ciclo)
                    resolver(p.id).catch(erro);
                atualizar();
            },e=>console.warn('Fila de sobrevivência indisponível',e));
        }
        pararConfig=onSnapshot(cfg,snap=>{
            const anterior=config;
            const recebido={...vazio,...snap.data()};
            if(grupoAtivo && igual(config,recebido))return;
            config=recebido;
            if(painel && !!(config.ativa||config.perigosAtivos)!==grupoAtivo){
                pararGrupo?.();
                grupoAtivo=!!(config.ativa||config.perigosAtivos);
                turma=[];
                if (grupoAtivo) pararGrupo=onSnapshot(pasta,lista=>{
                    const novas=lista.docs.map(foto);
                    const mudou=novas.length!==turma.length||novas.some((f,i)=>
                        ['id','nome','pontosVidaAtual','pontosVidaMaximo','sobrevivencia','perigos'].some(k=>!igual(f[k],turma[i][k])));
                    if(mudou){
                        turma=novas;
                        atualizar();
                    }
                },erro);
                for(const p of fila)if(p.ciclo!==config.ciclo)resolver(p.id).catch(erro);
            }
            if(anterior.ciclo!==config.ciclo||anterior.perigosAtivos!==config.perigosAtivos){
                aviso=resumo='';
                ouvirPedidos();
                if(ficha)calcular();
            }
            atualizar();
            exibirFicha();
        },e=>console.warn('Sobrevivência indisponível',e));
    }
    return {
        iniciar, sair,
        get ativa(){return config.ativa},
        get perigosAtivos(){return !!config.perigosAtivos},
        get perigos(){return ficha?.perigos},
        get dados(){return ficha?.sobrevivencia},
        receber(id,dados){
            const mudou=ficha?.id!==id || ficha.edicaoBloqueada!==dados.edicaoBloqueada || ficha.proprietarioUid!==dados.proprietarioUid;
            const atualizarPerigos=config.perigosAtivos&&ficha?.id===id&&!igual(ficha.perigos,dados.perigos);
            ficha={...dados,id};
            if(atualizarPerigos)calcular();
            if(mudou)ouvirPedidos();
            exibirFicha();
        },
        card(id){
            const el=document.createElement('div');
            el.className='sv';
            el.dataset.svCard=id;
            preencherCard(el);
            return el;
        }
    };
}
