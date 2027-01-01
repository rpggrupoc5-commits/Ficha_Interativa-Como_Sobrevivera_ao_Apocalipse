import {barras,controle} from './perigos-painel.js?v=historia-vidro-1';
import './pv-coracao.js?v=pv-capsula-1';
import {estado,faixa,nomes,periodo,instante,minutos} from './sobrevivencia.js?v=historia-vidro-1';
import {formato} from './itens-sobrevivencia.js';
import {prepararAjudas} from './ajuda-interface.js?v=historia-vidro-1';
import {dia,tempo,data,dur,prazo,planejar,reverter} from './historia.js?v=historia-vidro-1';
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const pad=x=>String(x).padStart(2,'0');
const tit=p=>esc(p.nome||'Personagem');
const icons={sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',timer:'M9 2h6m-3 0v4m6 2 2-2m0 8a8 8 0 1 1-16 0 8 8 0 1 1 16 0m-8 0V9',adjust:'M3 7h4m4 0h10M3 17h10m4 0h4M7 4h4v6H7zm6 10h4v6h-4z',book:'M5 3h14v18H5zM9 3v18m3-13h4m-4 4h4',drop:'M12 2C9 7 5 10 5 14a7 7 0 0 0 14 0c0-4-4-8-7-12Z',undo:'M4 10h10a6 6 0 0 1 0 12M9 5l-5 5 5 5',moon:'M20 15a9 9 0 0 1-11-11 9 9 0 1 0 11 11Z',team:'M14 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM3 21v-2a7 6 0 0 1 14 0v2M17 4a4 4 0 0 1 0 7m2 3q3 1 3 6'};
const ico=k=>'<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[k]+'"/></svg>';
const btn=(k,t,c='')=>'<button type="button" data-op="'+k+'" class="'+c+'">'+t+'</button>';
const dupla=(a,b)=>'<div class="par">'+a+b+'</div>';
const rot=(k,t)=>'<summary>'+ico(k)+'<span>'+t+'</span></summary>';
function card(p,j,config){const s=estado(p.sobrevivencia);const sono=minutos(s.sono,s.sonoMinutos);const cabecalho='<div class="linha"><strong>'+tit(p)+'</strong><b><pv-coracao aria-hidden="true"></pv-coracao>'+esc(p.pontosVidaAtual??'—')+' / '+esc(p.pontosVidaMaximo??'—')+' PV</b></div><div class="cond">'+((s.desmaiado?'<em>⚠ Desmaio</em> ':'')+(s.dormindo?ico('moon')+' Dormindo há '+dur(sono):s.desmaiado?'':'● Acordado'))+'</div>';
    const trio='<div class="trio">'+s.v.map((v,i)=>'<div><span>'+nomes[i]+'</span><div class="num"><sv-luz data-tipo="'+i+'" data-faixa="'+faixa(v)+'" aria-hidden="true"><img loading="lazy" alt="" src="sobrevivencia-'+i+'.webp"><span class="sv-lente"></span></sv-luz>'+formato(v)+'%</div><i style="--v:'+v+'%;--cor:'+['#ffad43','#50d6ff','#ce93ff'][i]+'"></i><small>'+faixa(v)+'</small></div>').join('')+'</div>';
    const saude=config.ativa ? btn('ficha'+j,cabecalho+trio,'cartao')
        : '<div class="cartao">'+cabecalho+'</div>';
    const perigos=config.perigosAtivos ? barras(p.perigos)+
        '<button type="button" class="largo" data-risco="tratar" data-indice="'+j+'" aria-label="Ajustar perigos de '+tit(p)+'">Ajustar perigos</button>' : '';
    return '<article class="sv ficha-historia">'+saude+perigos+'</article>';
}
const ajuda='<div class="folha"><p><b>Tempo da história.</b> Só passa quando o Mestre avança. Nunca anda sozinho, mesmo com o app fechado.</p><p><b>Batidas às 00:00, 04:00, 08:00, 12:00, 16:00 e 20:00.</b> Fome −8%, Sede −15% e, para quem está acordado, Cansaço −10%.</p><p><b>Sono.</b> Recupera 25% de Cansaço a cada 2 horas completas. Fome e Sede continuam caindo.</p><p><b>Bem</b> acima de 50%. <b>Cuidado</b> acima de 25% até 50%. <b>Perigo</b> acima de zero até 25%. No <b>zero</b>, desmaia e perde 1 PV por hora completa, mesmo com várias barras zeradas.</p><p><b>Avançar.</b> Use os atalhos ou informe horas e minutos. Confira a prévia antes de confirmar. As cenas só contam esse tempo.</p><p><b>Desfazer</b> reverte o último avanço se os dados ainda conferem. O <b>Histórico</b> guarda as ações.</p><p><b>Água suja.</b> Defina a Dificuldade do teste de Constituição. Falhar causa Doente leve.</p><p><b>Ajustar</b> muda a data e a hora sem aplicar quedas. Reinicie o relógio ou as barras separadamente. Os prazos das cenas são preservados.</p></div>';
const papel=s=>'<div class="folha">'+s+'</div>';
const aviso=s=>'<div class="alerta">'+s+'</div>';
export function painelHistoria(area,{config,turma,pendentes,resumo,salvar,ultimo,log}){
    const hora=instante(config),cenas=config.contagens||[];
    const abertos=[...area.querySelectorAll('details[open]')].map(x=>x.id);
    const campos=[...area.querySelectorAll('.manual input')];
    const foco=campos.indexOf(document.activeElement);
    // O painel recria os cartões. Preserve a leitura pelo id, mesmo se a lista mudar de ordem.
    const leituras = new Map();
    for (const icone of area.querySelectorAll('.cartao pv-coracao[visivel]')) {
        if (icone.leitura) leituras.set(icone.leitura.id, icone.leitura);
    }
    area.classList.add('hist');
    const rolagem=['.comandos-historia','.elenco-historia'].map(seletor=>[seletor,area.querySelector(seletor)?.scrollTop||0]);
    const comandos=
        '<div class="linha chave-fome"><strong>Fome <span data-ajuda-regra="fome"></span> · Sede <span data-ajuda-regra="sede"></span> · Cansaço <span data-ajuda-regra="cansaco"></span></strong>'+'<button role=switch aria-checked="'+!!config.ativa+'" class="'+(config.ativa?'ativo':'')+'">'+(config.ativa?'● Ligado':'Desligado')+'</button></div>'+controle(config)+'<details id="ajuda"><summary>Como funciona</summary>'+ajuda+'</details>'+
        '<div class="visor"><div><small>TEMPO DA HISTÓRIA</small><strong>'+ico('sun')+' '+dia(hora)+' · '+periodo(hora)+'</strong></div><time>'+tempo(hora)+'</time></div>'+
        '<div class="grade">'+[15,30,60,240,480,1440].map(n=>btn('t'+n,'+ '+dur(n))).join('')+'</div>'+
        '<div class="manual"><label><input type="number" min="0" value="0" aria-label="Horas"> h</label><label><input type="number" min="0" max="59" value="0" aria-label="Minutos"> min</label>'+btn('manual','▶ Avançar','verde')+'</div>'+
        '<details id="cenas">'+rot('timer','Contagens de cena <b>' + cenas.length + ' / 5</b>')+cenas.map(({nome,min:t,status:s},i)=>btn('cena'+i,'<span>'+esc(nome)+'<small>'+esc(s)+'</small></span><strong>'+(t>=60?dur(t):pad(t)+':00')+'</strong>','cena c'+(s==='Ativa'?0:s==='Pausada'?1:2))).join('')+(cenas.length<5?btn('nova','＋ Nova contagem','largo'):'')+'</details>'+
        '<details id="ajustes">'+rot('adjust','Ajustar e reiniciar')+['Ajustar dia e hora','Reiniciar tempo da campanha','Reiniciar barras de um personagem','Reiniciar barras de todos'].map((s,i)=>!config.ativa&&i>=2?'':btn('r'+i,s+'　›','largo')).join('')+'</details>'+
        '<div data-historia-resumo role=status class=alerta '+(resumo?'':'hidden')+'>'+esc(resumo)+'</div>'+
        (config.ultimo?btn('undo',ico('undo')+' Desfazer último avanço','largo'):'<button disabled class=largo>↶ Desfazer último avanço</button>')+dupla(btn('agua',ico('drop')+' Água suja<small>'+esc(config.dificuldade??'A definir')+'</small>'),btn('log',ico('book')+' Histórico'));
    area.innerHTML='<div class="comandos-historia">'+comandos+'</div>'+
        '<div class="elenco-historia"><div class="titulo">'+ico('team')+' Personagens <small>'+turma.length+' na mesa</small></div>'+
        pendentes+'<div class="grade-personagens">'+turma.map((p,i)=>card(p,i,config)).join('')+'</div></div>';

    prepararAjudas(area);
    area.querySelectorAll('.cartao pv-coracao').forEach((icone, i) => {
        const p = turma[i];
        icone.leitura = leituras.get(p.id);
        if (icone.leitura) icone.setAttribute('visivel', '');
        icone.mostrar(p.id, p.pontosVidaAtual, p.pontosVidaMaximo, p.sobrevivencia);
    });
    abertos.forEach(id=>{const el=area.querySelector('#'+id);if(el)el.open=true});
    area.querySelectorAll('.manual input').forEach((x,i)=>{
        if(campos[i])x.value=campos[i].value;
        if(foco===i)x.focus({preventScroll:true});
    });
    for(const [seletor,top] of rolagem)area.querySelector(seletor).scrollTop=top;
    const dialog=document.createElement('dialog');
    dialog.className='hist lugar';
    dialog.onclose=()=>{if(!dialog.open)dialog.remove()};
    const err=m=>{dialog.querySelector('[role=alert]').textContent=m};
    function abrir(t,html,ok,go,risco=false){
        dialog.innerHTML='<header>'+t+'</header>'+html+'<div role=alert class=alerta></div>'+
            (go?dupla(btn('sair','✕ Cancelar','vermelho'),btn('ok','✓ '+ok,risco?'cautela':'verde')):btn('sair','✕ Fechar','largo vermelho'));
        dialog.setAttribute('aria-label',t);
        dialog.querySelector('[data-op=sair]').autofocus=true;
        dialog.onclick=async e=>{
            const k=e.target.closest('button')?.dataset.op;
            if(!k||dialog.dataset.ocupado)return;
            if(k==='sair')return dialog.close();
            dialog.dataset.ocupado='1';
            try{
                await go(k);
            }catch(e){err(e.message)}
            finally{delete dialog.dataset.ocupado}
        };
        if(!dialog.open){document.body.append(dialog);dialog.showModal()}
        dialog.scrollTop=0;
    }
    const confirmar=(plano)=>{
        const id=crypto.randomUUID();
        return async()=>{
            if(!area.isConnected)throw Error('Reabra o relógio.');
            await salvar(id,plano);
            dialog.close();
        };
    };
    const plano=op=>planejar(config,turma,op);
    function prever(n){
        const r=plano({tipo:'avancar',min:n});
        const saida=r.detalhes.map(x=>'<p><b>'+esc(x.nome)+'</b><br>'+x.eventos.map(esc).join('<br>')+'</p>').join('');
        const b=Array.from({length:Math.min(6,r.batidas)},(_,i)=>tempo((1+Math.floor(hora/240)+i)*240));
        abrir('Avançar '+dur(n)+'?','<div class=periodo>'+data(hora)+'<br>→ '+data(r.fim)+'</div>'+
            papel('<p><b>'+r.batidas+' batida'+(r.batidas===1?'':'s')+'</b> '+b.join(' · ')+(r.batidas>6?' …':'')+'</p>'+
            (saida||'<p>Ninguém muda de faixa ou perde PV.</p>'))+r.avisos.map(x=>aviso('⚠ '+esc(x))).join(''),
            'Avançar',confirmar(r));
    }
    function lerTempo(el){
        const [a,b]=[...el.querySelectorAll('.manual input')].map(x=>x.valueAsNumber);
        const n=minutos(a,b);
        if(!n)throw Error('Informe um avanço maior que zero.');
        return n;
    }
    function cena(x){
        const ativa=x&&['Pausada','Ativa'].includes(x.status);
        const nome=x?.nome||'',min=x?.min??30;
        abrir(x?'Editar contagem':'Nova contagem','<label>Nome da cena<input required maxlength="48" type=text value="'+esc(nome)+'"></label>'+
            '<div class=manual><label><input type=number min=0 aria-label="Horas" value="'+Math.floor(min/60)+'"> h</label>'+
            '<label><input type=number min=0 max=59 aria-label="Minutos" value="'+min%60+'"> min</label></div>'+
            (ativa?dupla(x.status==='Ativa'?btn('pausar','Ⅱ Pausar'):btn('retomar','▶ Retomar'),btn('cancelar','Cancelar cena')):'')+
            (x?btn('apagar','Apagar contagem','largo'):''),
            'Salvar',k=>{
                const op={id:x?.id||crypto.randomUUID(),tipo:k==='ok'?(x?'editar':'criar'):k};
                if(k==='ok')Object.assign(op,{nome:dialog.querySelector('input[type=text]').value.trim(),min:lerTempo(dialog)});
                const r=plano(op);
                abrir('Confirmar contagem?',papel(esc(r.texto)+(op.min?' · '+dur(op.min):'')+'<p>O relógio e as fichas não mudam.</p>'),'Confirmar',confirmar(r));
            });
    }
    area.acaoHistoria=async k=>{
        if(k.startsWith('t'))return prever(Number(k.slice(1)));
        if(k==='manual')return prever(lerTempo(area));
        if(k==='nova'||k.startsWith('cena'))return cena(cenas[Number(k.slice(4))]);
        if(k==='log'){
            const lista=await log();
            if(!area.isConnected)return;
            const corpo=lista.map(x=>'<p><b>'+esc(x.texto)+'</b>'+
                (x.quando?.toDate?'<br>'+x.quando.toDate().toLocaleString('pt-BR'):'')+
                (x.detalhes||[]).map(d=>'<br>'+esc(d.nome)+' · '+d.eventos.map(esc).join(', ')).join('')+
                (x.avisos||[]).map(s=>'<br>⚠ '+esc(s)).join('')+'</p>').join('');
            return abrir('Histórico da mesa',papel(corpo||'Sem registros.'));
        }
        if(k==='undo'){
            const evento=await ultimo(config.ultimo);
            if(!area.isConnected)return;
            const p=reverter(config,turma,evento);
            return abrir('Desfazer último avanço?',papel('<p><b>'+data(hora)+' → '+data(p.fim)+'</b></p><p>Restaura as barras, o sono, os PV afetados e os prazos anteriores. Não devolve itens. Mudanças incompatíveis bloqueiam a operação.</p>'),'Desfazer',confirmar(p));
        }
        if(k==='r0')return abrir('Ajustar dia e hora','<div class=manual><label>Dia <input type=number min=1 value="'+(1+Math.floor(hora/1440))+'"></label><label><input type=time aria-label="Hora" value="'+tempo(hora)+'"></label></div>'+papel('Agora · '+data(hora)),'Revisar',()=>{
            const t=prazo(dialog.querySelector('[type=number]').valueAsNumber,dialog.querySelector('[type=time]').value);
            confirmarTempo(t,false);
        });
        function confirmarTempo(t,reset){
            abrir(reset?'Reiniciar tempo?':'Ajustar dia e hora?',papel('<p>'+data(hora)+'<br><b>→ '+data(t)+'</b></p><p>Só o relógio muda. Sem batidas. Barras, PV, sono, itens, prazos e histórico ficam iguais.</p>'),reset?'Reiniciar':'Ajustar',confirmar(plano({tipo:'tempo',t,reset})),reset);
        }
        if(k==='r1')return confirmarTempo(0,true);
        if(k==='r2'||k==='r3'){
            if(!turma.length)throw Error('Não há personagens na mesa.');
            const todos=k==='r3';
            const opcoes=turma.map((p,i)=>'<option value="'+i+'">'+tit(p)+'</option>').join('');
            let enviar;
            abrir(todos?'Reiniciar as barras de todos?':'Reiniciar um personagem?',(todos?aviso('⚠ Todos os personagens serão afetados.'):'<select aria-label="Personagem">'+opcoes+'</select>')+
                papel('<p><b>Fome, Sede e Cansaço → 100%</b></p><p>O sono continua. Quem desmaiou só pelas barras acorda.</p><p>Relógio, PV, itens, talentos, prazos e histórico ficam iguais.'+(todos?'':' Os demais personagens não mudam.')+'</p>'),
                'Reiniciar',()=>enviar(),true);
            const sel=dialog.querySelector('select');
            const preparar=()=>{enviar=confirmar(plano({tipo:'barras',id:todos?null:turma[sel.value].id}))};
            if(sel)sel.onchange=preparar;
            preparar();
        }
    };
}
