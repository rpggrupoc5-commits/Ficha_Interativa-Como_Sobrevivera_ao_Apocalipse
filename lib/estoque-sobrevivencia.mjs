import { isDeepStrictEqual as igual } from 'node:util';
import { randomUUID } from 'node:crypto';
import { conferirIdentidade,conferirVinculo,inventario,referencia,prever,transferir,personalizar,rotulo,formato,familias } from '../itens-sobrevivencia.js';
import { estado } from '../sobrevivencia.js';

export const operacoes=['consumir','transferir','esvaziar','classificar'];
// As listas na ficha são editáveis. Nunca aceitar efeitos, líquidos ou ajustes
// enviados pelo cliente sem conferir a versão mantida exclusivamente no servidor.
const registro=(d,ficha)=>({ficha,nome:d.nome,sv:d.sv,frascos:d.frascos||{},qtd:Number(d.qtd??1)});
export async function estoque(db,tx,f,p,mestre){
    const patch={},alterados=new Map();
    const lista=inventario(f);
    const localizar=r=>{
        const itens=lista.filter(o=>o.campo===r?.campo&&o.posicao===r.posicao&&o.indice===r.indice);
        if(itens.length!==1||!igual(referencia(itens[0]),r))throw Error('O item mudou. Confira novamente.');
        return itens[0];
    };
    const o=localizar(p.origem);
    const destinos=p.acao==='transferir'?p.destinos.map(localizar):[];
    const docs=db.doc('configuracoes/sobrevivencia').collection('estoque');
    for(const x of [o,...destinos]){
        if(alterados.has(x.d))continue;
        const d=x.d;
        const entradas=f[x.campo].filter(e=>e.posicao===x.posicao);
        if(entradas.length!==1)throw Error('Confira a posição do item.');
        conferirVinculo(f,entradas[0]);
        if(d.sv||d.reciboItem||d.frascos){
            const copia=(await tx.get(docs.doc(d.reciboItem))).data();
            conferirIdentidade(copia,entradas[0]);
            delete copia.repasse;
            if(!Object.hasOwn(copia,'nome'))copia.nome=d.nome;
            if(!igual(copia,registro(d,p.ficha)))throw Error('Inventário desatualizado. Confira a ficha.');
        }
        alterados.set(d,{...d});
    }
    let mensagem,suja=false;
    const a=o.s;
    if(p.acao==='consumir'){
        if(!igual(estado(f.sobrevivencia),p.antes))throw Error('Os indicadores mudaram. Confira a previsão.');
        const r=prever(f,o,p.n);
        patch.sobrevivencia=r.sv;
        suja=a.familia==='suja';
        if(a.capacidade)o.s={...a,ml:r.resto};
        else{
            const d=alterados.get(o.d);
            d.qtd=Math.ceil(r.resto/a.porcoes);
            o.s={...a,restante:r.resto%a.porcoes||a.porcoes};
        }
        mensagem=rotulo(o)+' • '+(r.ml?r.ml+' ml':p.n+(p.n===1?' porção':' porções'))+' • '+r.antes.map(formato).join('/')+' → '+r.sv.v.map(formato).join('/');
    } else if(p.acao==='transferir'){
        const novas=transferir(o,destinos,p.ml);
        destinos.forEach((x,i)=>x.s=novas[i]);
        o.s={...a,ml:a.ml-p.ml*destinos.length};
        mensagem=familias[a.familia][0]+' • '+rotulo(o)+' → '+destinos.map(rotulo).join(', ')+' • '+p.ml+' ml por destino';
    } else if(p.acao==='esvaziar'){
        if(!a?.ml)throw Error('Recipiente vazio.');
        o.s={...a,ml:0};
        mensagem='Descarte de '+a.ml+' ml de '+familias[a.familia][0]+' • '+rotulo(o);
    } else {
        o.s=personalizar(o,p,mestre);
        mensagem=rotulo(o)+' • '+familias[o.s.familia][0]+' • '+o.s.efeitos.join('/')+' • '+o.s.porcoes+' porção(ões) • '+o.s.ml+' ml';
    }
    const gravacoes=[];
    for(const [original,d] of alterados){
        const pilha=lista.filter(x=>x.d===original);
        const {campo,s}=pilha[0];
        delete d.goles;
        delete d.familia;
        d.sv=s;
        if(s.capacidade){
            d.frascos=Object.fromEntries(pilha.slice(1).map(x=>[x.indice,x.s]));
            d.peso=String(pilha.reduce((n,x)=>n+x.s.ml+x.s.tara,0)/1000/pilha.length);
        }else if(d.qtd>0)d.peso=String(s.unidade*(d.qtd-1+s.restante/s.porcoes)/d.qtd);
        if(d.reciboItem)gravacoes.push(()=>tx.set(docs.doc(original.reciboItem),{substituido:true}));
        d.reciboItem=randomUUID();
        if(d.qtd!==0)gravacoes.push(()=>tx.create(docs.doc(d.reciboItem),registro(d,p.ficha)));
        patch[campo]=(patch[campo]||f[campo]).flatMap(item=>item.dados!==original?[item]:d.qtd===0?[]:[{...item,dados:d,versaoEstoque:d.reciboItem}]);
    }
    const peso=itens=>(itens||[]).filter(x=>String(x.posicao).startsWith('COFRE:')).reduce((s,{dados:d})=>
        s+Number(String(d.peso||0).replace(',','.'))*Number(d.qtd??1),0);
    if(patch.itensEquipamento&&peso(patch.itensEquipamento)>Math.max(100,peso(f.itensEquipamento))+1e-9)
        throw Error('O cofre comporta no máximo 100 kg.');
    return {patch,mensagem,suja,gravar:()=>gravacoes.forEach(fn=>fn())};
}
