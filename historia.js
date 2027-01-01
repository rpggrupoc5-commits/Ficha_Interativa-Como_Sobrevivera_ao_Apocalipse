import {avancarMinutos,instante,periodo,estado,desfazer,igual} from './sobrevivencia.js?v=historia-vidro-1';

const pad=n=>String(n).padStart(2,'0');
export const tempo=t=>pad(Math.floor(t/60)%24)+':'+pad(t%60);
export const dia=t=>'Dia '+(1+Math.floor(t/1440));
export const data=t=>[dia(t),periodo(t),tempo(t)].join(' · ');
export const dur=n=>n<60?n+' min':Math.floor(n/60)+' h'+(n%60?' '+n%60+' min':'');
export const relogio=t=>({hora:Math.floor(t/60),minuto:t%60});
export function prazo(dia,hora){
    if(!Number.isSafeInteger(dia)||dia<1||!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora))throw Error('Confira o dia e a hora.');
    const t=(dia-1)*1440+Number(hora.slice(0,2))*60+Number(hora.slice(3));
    if(!Number.isSafeInteger(t))throw Error('Dia inválido.');
    return t;
}
export function editarCena(lista,op){
    const cenas=lista.slice();
    const i=cenas.findIndex(x=>x.id===op.id);
    const cena=cenas[i];
    if(op.tipo==='criar'||op.tipo==='editar'){
        const nome=op.nome.trim();
        if(!nome||nome.length>48||!Number.isSafeInteger(op.min)||op.min<=0)throw Error('Confira o nome e o prazo da cena.');
        if(op.tipo==='criar'){
            if(cenas.length>=5||i>=0)throw Error('Limite de cinco contagens. Apague uma para criar outra.');
            cenas.push({id:op.id,nome,min:op.min,status:'Ativa'});
        }else if(cena)cenas[i]={...cena,nome,min:op.min,status:cena.status==='Pausada'?'Pausada':'Ativa'};
        else throw Error('Cena não encontrada.');
    }else if(!cena)throw Error('Cena não encontrada.');
    else if(op.tipo==='apagar')cenas.splice(i,1);
    else{
        const status={pausar:'Pausada',retomar:'Ativa',cancelar:'Cancelada'}[op.tipo];
        if(!status||!['Ativa','Pausada'].includes(cena.status)||status===cena.status)throw Error('Confira o estado da contagem.');
        cenas[i]={...cena,status};
    }
    return cenas;
}
export function planejar(c,fichas,op){
    const inicio=instante(c),cenas=c.contagens||[],detalhes=[],avisos=[],copias=[];
    let fim=inicio,contagens=cenas,texto,batidas=0;
    if(op.tipo==='avancar'){
        fim+=op.min;
        if(!Number.isSafeInteger(fim)||!Number.isSafeInteger(op.min)||op.min<=0)throw Error('Informe um avanço válido.');
        batidas=Math.floor(fim/240)-Math.floor(inicio/240);
        contagens=cenas.map(x=>{
            if(x.status!=='Ativa')return x;
            if(x.min>op.min)return {...x,min:x.min-op.min};
            avisos.push(x.nome+' · prazo em '+data(inicio+x.min));
            return {...x,min:0,status:'Encerrada'};
        });
        texto='+'+dur(op.min)+' · '+data(fim)+' · '+batidas+(batidas===1?' batida':' batidas');
    }else if(op.tipo==='tempo'){
        fim=op.t;
        if(!Number.isSafeInteger(fim)||fim<0)throw Error('Confira o horário.');
        texto=(op.reset?'Reinício do tempo':'Ajuste de horário')+' · '+data(inicio)+' → '+data(fim);
    }else if(op.tipo==='barras'){
        if(op.id&&!fichas.some(f=>f.id===op.id))throw Error('Personagem não encontrado.');
        texto='Barras em 100% · '+(op.id?fichas.find(f=>f.id===op.id).nome:'Todos');
    }else{
        contagens=editarCena(cenas,op);
        texto='Cena · '+op.tipo+' · '+(op.nome||cenas.find(x=>x.id===op.id).nome);
    }
    for(const f of fichas){
        let depois;
        if(op.tipo==='avancar'){
            const r=avancarMinutos(f,inicio,op.min,c);
            depois=r.alteracoes;
            const eventos=r.mudancas.map(x=>x.texto+' às '+tempo(x.t));
            if(depois.pontosVidaAtual!=null)eventos.push('−'+(Number(f.pontosVidaAtual)-depois.pontosVidaAtual)+' PV ('+f.pontosVidaAtual+' → '+depois.pontosVidaAtual+')');
            if(eventos.length)detalhes.push({nome:f.nome||f.id,eventos});
        }else if(op.tipo==='barras'&&(!op.id||op.id===f.id)){
            depois={sobrevivencia:estado({...f.sobrevivencia,v:[100,100,100]})};
        }else continue;
        const antes=Object.fromEntries(Object.keys(depois).map(k=>[k,f[k]??null]));
        copias.push({id:f.id,antes,depois});
    }
    return {avanco:op.tipo==='avancar',todos:op.tipo==='barras'&&!op.id,inicio,fim,batidas,detalhes,avisos,copias,texto,contagens};
}
export function reverter(c,fichas,r){
    if(!r||!c.ultimo||r.id!==c.ultimo||!Array.isArray(r.copias))throw Error('Não há avanço seguro para desfazer.');
    if(r.fim!=null&&(r.fim!==instante(c)||!igual(c.contagens||[],r.contagens)))
        throw Error('O relógio ou as cenas mudaram. Confira o histórico.');
    const copias=r.copias.map(x=>{
        const f=fichas.find(f=>f.id===x.id);
        if(!f)throw Error('Uma ficha foi removida.');
        return {id:x.id,antes:x.depois,depois:desfazer(f,x)};
    });
    const fim=r.inicio??r.hora*60;
    return {inicio:instante(c),fim,copias,contagens:r.cenasAntes||[],texto:'Desfeito · '+data(fim),desfeito:r.id};
}
