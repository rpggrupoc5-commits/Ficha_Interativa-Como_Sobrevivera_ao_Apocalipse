import {familias,formato as fmt,referencia,inventario,disponivel,prever,rotulo,transferir,sugerir,personalizar} from './itens-sobrevivencia.js';
import {estado,nomes,faixa} from './sobrevivencia.js';

const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const pct=x=>fmt(x)+'%';
const vol=x=>x>=1000?fmt(x/1000)+' L':fmt(x)+' ml';
const aviso=t=>'<p class="warn">'+esc(t)+'</p>';
const linha=(a,b)=>'<div class="line"><b>'+esc(a)+'</b><strong>'+esc(b)+'</strong></div>';
const botao=(t,id,classe='')=>'<button type="button" data-op="'+id+'" class="'+classe+'">'+esc(t)+'</button>';
const opcoes=(lista,atual)=>lista.map(([id,n])=>'<option value="'+id+'" '+(id===atual?'selected':'')+'>'+esc(n)+'</option>').join('');
const visual={
    doce:['choco','CACAU','#6d2719'],agua:['bottle','ÁGUA','#167bac'],suja:['bottle','SUJA','#72502b'],
    energetico:['','VOLT','#3e3888'],guarana:['','MATA','#116944'],cafe:['','CAFÉ','#61331f'],cerveja:['','LAGER','#995507']
};

// Um cartão de cada ação. Só a primeira vista é preparada, sem enviar pedidos.
// Qualquer novo snapshot ou mudança de dificuldade invalida a previsão.
const prontos=new Map();
const somenteSono=new WeakSet();
export function limparCartoes(){
    for(const entrada of prontos.values())entrada.dialog.remove();
    prontos.clear();
}
export function abrirItens({f,i,mestre,enviar,ajuda,descanso,dificuldade,repor,preparar=false}){
    if(i===2&&somenteSono.has(f)){
        if(!preparar)descanso();
        return;
    }
    const anterior=prontos.get(i);
    if(anterior){
        if(anterior.f===f&&anterior.dificuldade===dificuldade&&anterior.mestre===mestre){
            if(!preparar){
                prontos.delete(i);
                anterior.dialog.inert=false;
                anterior.dialog.showModal();
            }
            return;
        }
        anterior.dialog.remove();
        prontos.delete(i);
    }
    const lista=inventario(f);
    if(i===2&&!lista.some(o=>o.local!=='Cofre'&&disponivel(o)>0&&o.s.efeitos[2]>0)){
        somenteSono.add(f);
        if(!preparar)descanso();
        return;
    }
    const dialog=document.createElement('dialog');
    dialog.setAttribute('aria-label',['Comer','Beber','Descansar','Recipientes','Itens'][i]);
    dialog.className='sv-itens';
    if(preparar)dialog.inert=true;

    dialog.onclose=()=>{dialog.remove();if(i<3)repor?.()};
    const get=k=>dialog.querySelector(k);
    let atual=0,n=1,alvos=[],ml=250;
    const op={cancelar:()=>dialog.close(),ajuda:()=>{dialog.close();ajuda()},sono:()=>{dialog.close();descanso()}};
    dialog.onclick=e=>op[e.target.closest('button')?.dataset.op]?.();
    function tela(titulo,html,confirmar,texto='✓ Confirmar'){
        dialog.innerHTML='<article><div class=line><h2>'+esc(titulo)+'</h2></div>'+html+
            '<div class=buttons>'+botao('Cancelar','cancelar','stop')+(confirmar?botao(texto,'ok','go'):'')+'</div></article>';
        op.ok=()=>{if(!dialog.open||!confirmar)return;dialog.close();enviar(confirmar)};
    }
    const seletor=itens=>'<select class=pick aria-label="Escolher item">'+opcoes(itens.map((o,k)=>[k,rotulo(o)]),atual)+'</select>';
    const selecionar=fn=>{get('select').onchange=e=>{atual=Number(e.target.value);alvos=[];n=1;fn()}};
    function consumo(){
        const itens=lista.filter(o=>o.local!=='Cofre'&&disponivel(o)>0&&o.s.efeitos[i]>0);
        const o=itens[atual];
        const topo=i===2?botao('Cochilo ou sono de 8 horas','sono')+'<h3>Itens que recuperam Cansaço</h3>':'';
        const titulo=['Comer','Beber','Descansar'][i];
        if(!o)return tela(titulo,topo+aviso('Nenhum item compatível na mochila ou nos equipamentos.')+(i===2?'':botao('Pedir ao Mestre','ajuda')));
        const s=o.s,max=disponivel(o),r=prever(f,o,n);
        const [tipo,marca,cor]=visual[s.familia]||[s.capacidade?'bottle':'',familias[s.familia][0].slice(0,5),'#614525'];
        const qtd=x=>s.capacidade?vol(x):x+(s.porcoes===1?' un.':s.familia==='doce'&&s.porcoes===4
            ? (x===1?' pedaço':' pedaços') : (x===1?' porção':' porções'));
        const html=topo+seletor(itens)+'<div class=hero><div class=image><div class="object '+tipo+'" style="--c:'+cor+';--fill:'+pct(s.capacidade?s.ml/s.capacidade*100:100)+'"><span>'+marca+'</span></div></div><div><span class=tag>'+
            esc(familias[s.familia][0]+' • '+o.local)+'</span><h1>'+esc(s.capacidade?familias[s.familia][0]:o.d.nome)+'</h1><p>'+qtd(s.capacidade?s.ml:max)+' • '+s.porcoes+' por unidade'+(s.capacidade?' • '+vol(s.capacidade/s.porcoes)+' por porção':'')+'</p></div></div>'+
            (s.ajustado?aviso('Ajustado pelo Mestre'):'')+linha('Quanto consumir?',qtd(r.ml||n))+
            '<div class=choices>'+[...new Set([1,2,3,Math.floor(max/2),max])].filter(x=>x>0&&x<=max).map(x=>{
                op['q'+x]=()=>{n=x;consumo()};
                return botao(x===max&&x>1?'Tudo · '+x:x*2===max&&x>1?'Metade · '+x:x,'q'+x,n===x?'on':'');
            }).join('')+'</div>'+(max>4?'<label>Porções<input type=number min=1 max="'+max+'" value="'+n+'"></label>':'')+
            '<div class="row labels"><span>Barra</span><span>Efeito</span><span>Antes → Após</span></div>'+
            r.efeitos.map((x,k)=>'<div class=row><div class=pair><sv-luz data-tipo="'+k+'" data-faixa="'+faixa(r.antes[k])+'" aria-hidden="true"><img loading="lazy" alt="" src="sobrevivencia-'+k+'.webp"><span class="sv-lente"></span></sv-luz>'+nomes[k]+'</div><b class="'+(x>0?'positive':'negative')+'">'+(x?(x>0?'+':'')+pct(x):'')+'</b><b>'+pct(r.antes[k])+' → '+pct(r.sv.v[k])+'</b></div>').join('')+
            '<div class=balance>Restará • '+(r.resto?qtd(r.resto):s.capacidade?'Recipiente vazio • reutilizável':'0')+
            (s.capacidade?'<br>Peso • '+fmt((s.tara+s.ml)/1000)+' → '+fmt((s.tara+r.resto)/1000)+' kg':'')+'</div>'+
            r.avisos.map(aviso).join('')+(s.familia==='suja'?aviso('Dificuldade • '+(dificuldade??'Não definida')):'');
        tela(titulo,html,{acao:'consumir',n,origem:referencia(o),antes:estado(f.sobrevivencia)});
        selecionar(consumo);
        if(get('input'))get('input').onchange=e=>{if(e.target.checkValidity())n=Number(e.target.value);consumo()};
    }
    const frascos=lista.filter(o=>o.s?.capacidade);
    function tanque(o){
        const s=o.s;
        return '<div class=bin>'+linha(rotulo(o),s.ml===0?'Vazio':s.ml===s.capacidade?'Cheio':'Parcial')+
            '<div class=tank><div style="width:'+100*s.ml/s.capacidade+'%"></div></div>'+
            linha(s.ml?familias[s.familia][0]:'Reutilizável',vol(s.ml)+' / '+vol(s.capacidade))+'Livre • '+vol(s.capacidade-s.ml)+'</div>';
    }
    function descartar(o){
        tela('Confirmar descarte',aviso('Descartar '+vol(o.s.ml)+' de '+familias[o.s.familia][0]+' de '+rotulo(o)+'? O recipiente ficará vazio.'),{acao:'esvaziar',origem:referencia(o)},'Descartar conteúdo');
    }
    function mover(){
        const o=frascos[atual];
        if(!o)return tela('Recipientes',aviso('Nenhum recipiente cadastrado.'));
        const alvosAtivos=alvos.map(k=>frascos[k]);
        const max=Math.min(Math.floor(o.s.ml/(alvos.length||1)),...alvosAtivos.map(x=>x.s.capacidade-x.s.ml));
        op.limite=()=>{ml=max;mover()};
        let html='<h3>Origem</h3>'+seletor(frascos)+tanque(o);
        if(o.s.ml){op.esvaziar=()=>descartar(o);html+=botao('Esvaziar origem','esvaziar')}
        html+='<h3>Destino</h3>'+frascos.map((x,k)=>{
            if(x===o)return '';
            op['e'+k]=()=>descartar(x);
            return '<div class=bin><label><input type=checkbox value="'+k+'" '+(alvos.includes(k)?'checked':'')+'>'+esc(rotulo(x))+'</label>'+
                linha(x.s.ml?familias[x.s.familia][0]+' · '+vol(x.s.ml):'Vazio','Livre • '+vol(x.s.capacidade-x.s.ml))+
                (alvos.includes(k)&&x.s.ml?botao('Esvaziar '+x.d.nome,'e'+k):'')+'</div>';
        }).join('')+'<label>Por destino (ml)<input id=ml type=number min=1 value="'+ml+'"></label>';
        let pedido;
        if(alvos.length)try{
            const novas=transferir(o,alvosAtivos,ml);
            html+='<div class=balance>'+linha(rotulo(o),vol(o.s.ml)+' → '+vol(o.s.ml-ml*alvos.length))+
                novas.map((s,k)=>linha(rotulo(alvosAtivos[k]),vol(s.ml-ml)+' → '+vol(s.ml))+'Livre após • '+vol(s.capacidade-s.ml)).join('')+'</div>';
            pedido={acao:'transferir',origem:referencia(o),destinos:alvosAtivos.map(referencia),ml};
        }catch(e){html+=aviso(e.message)+(max>0&&ml>max?botao('Transferir só o que cabe • '+vol(max),'limite'):'')}
        tela('Transferir conteúdo',html,pedido,'⇄ Transferir '+vol(ml*alvos.length));
        selecionar(mover);
        get('#ml').onchange=e=>{ml=Number(e.target.value);mover()};
        for(const b of dialog.querySelectorAll('[type=checkbox]'))b.onchange=()=>{
            alvos=Array.from(dialog.querySelectorAll(':checked:not(option)'),x=>Number(x.value));mover();
        };
    }
    function editar(){
        const o=lista[atual];
        if(!o)return tela('Itens',aviso('Inventário vazio.'));
        const s=o.s,k=s?.familia||sugerir(o.d.nome);
        const campo=(nome,id,v,min=0)=>'<label>'+nome+'<input type=number required min="'+min+'" id="'+id+'" step=any value="'+v+'"></label>';
        let html=seletor(lista)+(s?linha(familias[k][0],s.efeitos.map(x=>(x>0?'+':'')+pct(x)).join(' / '))+
            '<p>Fome / Sede / Cansaço • '+s.porcoes+' porção(ões) por unidade</p>':aviso('Sem classificação. Confira a família antes de salvar.'))+
            (s?.capacidade?tanque(o):'');
        if(!s||mestre)html+='<label>Família<select class=pick id=fam>'+opcoes([['','Escolher'],...Object.entries(familias).map(([id,[t]])=>[id,t])],k)+'</select></label>';
        if(mestre)html+=nomes.map((nome,j)=>campo(nome+' (%)','e'+j,s?.efeitos[j]??familias[k]?.[j+1]??0,-100)).join('')+
            campo('Porções','partes',s?.porcoes||1,1)+campo('Capacidade (ml)','cap',s?.capacidade||0)+campo('Conteúdo (ml)','conteudo',s?.ml||0)+campo('Tara (g)','tara',s?.tara||0);
        if(mestre||!s)html+=botao('Salvar classificação','salvar','go');
        op.salvar=()=>{
            const num=id=>get('#'+id).valueAsNumber;
            const p={acao:'classificar',origem:referencia(o),familia:get('#fam').value};
            if(mestre)Object.assign(p,{efeitos:[0,1,2].map(j=>num('e'+j)),porcoes:num('partes'),capacidade:num('cap'),ml:num('conteudo'),tara:num('tara')});
            try{personalizar(o,p,mestre)}catch(e){alert(e.message);return}
            dialog.close();enviar(p);
        };
        tela('Itens de sobrevivência',html);
        selecionar(editar);
        if(mestre)get('#fam').onchange=e=>[0,1,2].forEach(j=>get('#e'+j).value=familias[e.target.value]?.[j+1]??0);
    }
    if(i===3)mover();else if(i===4)editar();else consumo();
    if(!dialog.firstChild)return;
    document.body.append(dialog);
    if(preparar)prontos.set(i,{f,dificuldade,mestre,dialog});
    else dialog.showModal();
}
