// Compartilhado entre previsão e transação. Volumes sempre em ml inteiros.
import { bancoDeItens } from './itens.js';
import { estado, nomes } from './sobrevivencia.js';
export const familias = {
    refeicao:['Refeição completa',40,0,0], lanche:['Lanche',15,0,0],
    doce:['Doce',20,-10,5], fruta:['Fruta',10,5,0], ingrediente:['Ingrediente',0,0,0],
    agua:['Água limpa',0,50,0], suja:['Água suja',0,25,0], suco:['Suco',5,25,0],
    refrigerante:['Refrigerante',0,20,5], guarana:['Guaraná',0,20,10],
    energetico:['Energético',0,10,20], cafe:['Café',0,5,15], isotonico:['Isotônico',0,30,5],
    cerveja:['Cerveja',0,10,-15], vinho:['Vinho',0,10,-20], destilado:['Destilado',0,5,-30],
    cha:['Chá',0,25,5], leite:['Leite',10,15,0], uht:['Leite UHT',10,20,0],
    achocolatado:['Achocolatado',15,15,5], lactea:['Bebida láctea',10,15,0],
    vazio:['Recipiente vazio',0,0,0]
};
export const bebidas = Object.keys(familias).slice(5,-1);
export const normal = t=>String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
const mapa = new Map();
for(const [k,[nome]] of Object.entries(familias)) mapa.set(normal(nome),k);
for(const [k,lista] of Object.entries({
    refeicao:'lata de feijoada|lata de feijao|racao militar|macarrao instantaneo|atum enlatado|lata de milho|carne seca|sopa em po|refeicao|feijao',
    lanche:'barra de proteina|pacote de bolacha|batata doce|ovo cozido|queijo fatiado|pao de forma|salgadinho|barra de cereal',
    doce:'chocolate amargo|chocolate|mel em pote', fruta:'maca|banana',
    ingrediente:'cafe em graos|leite em po', agua:'agua|agua mineral|agua com gas|cantil|cantil de agua|cantil de agua limpa|garrafa de agua|garrafao de agua',
    suja:'garrafa de agua suja|cantil de agua suja', suco:'suco de caixinha|suco de uva',
    cerveja:'cerveja enlatada', energetico:'bebida energetica', cafe:'cafe gelado',
    destilado:'whisky|vodka|cachaca|licor', vinho:'champanhe', cha:'cha em garrafa',
    vazio:'garrafa vazia|cantil vazio|vasilha vazia|garrafao vazio'
})) for(const nome of lista.split('|')) mapa.set(nome,k);

const numeros = new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3});
export const formato = n=>numeros.format(n);
const seguro = n=>Number.isSafeInteger(n)&&n>0;
const agua = k=>['agua','suja'].includes(k);
const kg = d=>Number(String(d.peso||0).replace(',','.'));
const pesosOficiais=new Map([...bancoDeItens.comida,...bancoDeItens.bebida].map(d=>[normal(d.nome),d.peso]));
const naoConsumiveis=new Set([...bancoDeItens.arma,...bancoDeItens.remedio].map(d=>normal(d.nome)));
const proibido = n=>naoConsumiveis.has(n)||/\b(sanitaria|gel|filtro|purificador|oxigenada|veneno|combustivel|gasolina|perfume|impropria|pastilha)\b/.test(n);
export function identificar(nome){
    const n=normal(nome);
    if(proibido(n))return '';
    return mapa.get(n.replace(/\s*\(?\d+(?:[.,]\d+)?\s*(ml|litros?|l)\)?$/,''))||'';
}
export function sugerir(nome){
    const n=normal(nome);
    return proibido(n)?'':([...mapa].find(([t])=>n.split(' ').includes(t))?.[1]||'');
}
export function padrao(d, escolha=''){
    const n=normal(d.nome), familia=identificar(n)||escolha;
    if(proibido(n)||!Object.hasOwn(familias,familia))return null;
    const medida=n.match(/(\d+(?:[.,]\d+)?)\s*(ml|litros?|l)\b/);
    const cantil=/\bcantil\b/.test(n);
    const frasco=/\b(garrafa|garrafao|cantil|vasilha)\b/.test(n);
    const reusar=frasco||agua(familia)||familia==='vazio'||/^(whisky|vinho|vodka|cachaca|licor|champanhe)$/.test(n);
    // A massa de uma bebida oficial não pode ser aumentada pelo editor de peso.
    const oficial=pesosOficiais.get(n);
    const litros=oficial??(medida?Number(medida[1].replace(',','.'))*(medida[2]==='ml'?0.001:1)
        :cantil?1:kg(d)||1);
    const capacidade=reusar?Math.round(litros*1000):0;
    const base=agua(familia)?1000:capacidade||0;
    // Garrafões antigos maiores que um litro só têm volume confiável com
    // capacidade expressa. Peso livre sozinho não comprova água adicional.
    if(agua(familia)&&!oficial&&!medida&&capacidade>1000)return null;
    const porcoes=cantil||d.goles!=null?5:(agua(familia)||frasco)&&capacidade===1000?4:/\bchocolate\b/.test(n)?4:1;
    const restante=familia==='vazio'?0:Number(d.goles??porcoes);
    if(!Number.isSafeInteger(restante)||restante<0||restante>porcoes||
        !Number.isSafeInteger(capacidade)||capacidade<0||!Number.isFinite(kg(d))||kg(d)<0)return null;
    return {familia,efeitos:familias[familia].slice(1),porcoes,restante,capacidade,base,
        ml:Math.round(capacidade*restante/porcoes),tara:Math.max(0,Math.round(kg(d)*1000)-capacidade),
        unidade:kg(d),conteudo:agua(familia)?familia:n};
}
export const campos=['itensMochila','itensEquipamento'];
function estrutura(s){
    return !!s && Object.hasOwn(familias,s.familia) && seguro(s.porcoes)
        && Array.isArray(s.efeitos) && s.efeitos.length===3 && s.efeitos.every(Number.isFinite)
        && [s.tara,s.capacidade,s.ml,s.base].every(x=>Number.isSafeInteger(x)&&x>=0)
        && s.ml<=s.capacidade && Number.isFinite(s.restante) && s.restante>=0;
}
export function inventario(f){
    return campos.flatMap(campo=>(f[campo]||[]).flatMap(({posicao,dados:d})=>{
        const qtd=Number(d?.qtd??1);
        if(!d?.nome||(!d.sv&&proibido(normal(d.nome)))||d.tipoMunicao||d.protecaoCatalogoId||d.mochilaCapacidade||!seguro(qtd))return [];
        const s=d.sv||padrao(d,d.familia);
        if(s&&!estrutura(s)||d.frascos&&!Object.values(d.frascos).every(estrutura))return [];
        const local=String(posicao).startsWith('COFRE:')?'Cofre':campo===campos[0]?'Mochila':'Equipamento';
        // Não expandir uma pilha adulterada além do limite físico de um documento.
        if(s?.capacidade && qtd>1000)return [];
        // Só a primeira unidade da pilha era aberta no formato antigo.
        const fechada=!d.sv&&s?.capacidade&&qtd>1&&d.goles!=null
            ?padrao({...d,goles:undefined},d.familia):s;
        return Array.from({length:s?.capacidade?qtd:1},(_,indice)=>({
            campo,posicao,d,qtd,local,indice,s:indice?(d.frascos?.[indice]||fechada):s
        }));
    }));
}
export function referencia(o){
    return {campo:o.campo,posicao:o.posicao,indice:o.indice,nome:o.d.nome,qtd:o.qtd,s:o.s,versao:o.d.reciboItem||null};
}
export function disponivel(o){
    return !o.s?0:o.s.capacidade?Math.ceil(o.s.ml*o.s.porcoes/o.s.capacidade):o.s.restante+(o.qtd-1)*o.s.porcoes;
}
export function prever(f,o,n){
    const s=o.s,sv=estado(f.sobrevivencia);
    if(!s||!seguro(n)||n>disponivel(o)||o.local==='Cofre'||!s.efeitos.some(Boolean))throw Error('Confira a quantidade disponível.');
    const ml=s.capacidade?Math.min(s.ml,Math.round(s.capacidade*n/s.porcoes)):0;
    const parte=s.capacidade?ml/s.base:n/s.porcoes;
    if(!Number.isFinite(parte)||parte<=0)throw Error('Volume inválido.');
    const estimulo=['energetico','guarana','cafe'].includes(s.familia);
    const indice=sv.estimulo?.unidades||0;
    // Integral por faixas para porções que atravessam a fronteira de duas unidades.
    const acumulado=x=>Math.min(1,x)+Math.min(1,Math.max(0,x-1))/2+Math.max(0,x-2)/4;
    const fator=estimulo?acumulado(indice+parte)-acumulado(indice):parte;
    const avisos=[];
    if(estimulo){
        avisos.push('Estimulantes • '+formato(fator/parte*100)+'% do benefício de Cansaço. Reinicia em 4 h de história ou 2 h de sono.');
        sv.estimulo={unidades:indice+parte,horas:0};
        sv.estimuloMinutos=0;
    }
    if(s.familia==='suja')avisos.push('Água suja • Teste de Constituição. Falha causa Doente leve.');
    if(['vinho','cerveja','destilado'].includes(s.familia))avisos.push('Álcool • Reduz a barra de Cansaço.');
    const efeitos=s.efeitos.map((e,i)=>e*(i===2?fator:parte));
    const antes=sv.v;
    sv.v=antes.map((v,i)=>{
        const teto=i===2&&efeitos[i]>0?Math.max(75,v):100;
        const depois=Math.min(teto,Math.max(0,v+efeitos[i]));
        if(v+efeitos[i]>teto+1e-10)avisos.push(nomes[i]+' • '+(i===2?'Limite de 75%. ':'Barra cheia. ')+formato(v+efeitos[i]-teto)+'% sem aproveitamento.');
        if(v&&!depois)avisos.push('Risco de desmaio • '+nomes[i]+' chega a zero. Perda total de 1 PV por hora.');
        return depois;
    });
    return {antes,efeitos,avisos,ml,resto:s.capacidade?s.ml-ml:disponivel(o)-n,sv:estado(sv)};
}

export function transferir(origem,destinos,ml){
    if(!seguro(ml)||!destinos.length||!origem.s?.capacidade||ml*destinos.length>origem.s.ml)
        throw Error('Confira o volume disponível na origem.');
    const a=origem.s;
    if(new Set([origem,...destinos]).size!==destinos.length+1)throw Error('Destino repetido.');
    return destinos.map(o=>{
        const b=o.s;
        if(!b?.capacidade)throw Error('Selecione um recipiente.');
        if(b.ml && (b.conteudo!==a.conteudo||b.familia!==a.familia||b.base!==a.base||
            b.efeitos.some((e,i)=>e!==a.efeitos[i])))throw Error('Mistura bloqueada. Esvazie o destino primeiro.');
        if(ml+b.ml>b.capacidade)throw Error('Capacidade insuficiente.');
        return {...b,ml:b.ml+ml,conteudo:a.conteudo,base:a.base,familia:a.familia,efeitos:a.efeitos,ajustado:!!a.ajustado};
    });
}
export const rotulo=o=>(o.s?.ml?o.d.nome.replace(/\s+vazi[ao]\b/i,''):o.d.nome)+(o.s?.capacidade&&o.qtd>1?' #'+(o.indice+1):'')+' · '+o.local;
export function personalizar(o,p,mestre){
    const k=p.familia;
    if(!Object.hasOwn(familias,k))throw Error('Escolha uma família.');
    const inicial=padrao(o.d,k);
    if(!inicial&&!o.s)throw Error('Este item não é consumível.');
    if(!mestre){
        if(o.s||inicial.familia!==k)throw Error('Apenas o Mestre pode corrigir a classificação.');
        return inicial;
    }
    const s={...(o.s||inicial),familia:k,ajustado:true};
    if(!Array.isArray(p.efeitos)||p.efeitos.length!==3||!p.efeitos.every(x=>Number.isFinite(x)&&Math.abs(x)<=100)
        ||!seguro(p.porcoes))throw Error('Confira os efeitos e as porções.');
    if(k==='ingrediente'&&p.efeitos.some(Boolean))throw Error('Prepare o ingrediente antes.');
    if(!Number.isSafeInteger(p.capacidade)||p.capacidade<0||!Number.isSafeInteger(p.tara)||p.tara<0||
        !Number.isSafeInteger(p.ml)||p.ml<0||p.ml>p.capacidade||p.capacidade&&p.porcoes>p.capacidade||
        (p.capacidade&&!bebidas.includes(k)&&k!=='vazio')||(k==='vazio'&&(!p.capacidade||p.ml)))
        throw Error('Confira conteúdo, capacidade e tara.');
    if(s.capacidade&&!p.capacidade)throw Error('O recipiente deve permanecer reutilizável.');
    if(o.s?.ml&&k!==o.s.familia&&p.ml)throw Error('Esvazie o recipiente antes de trocar o conteúdo.');
    const restante=s.restante*p.porcoes/s.porcoes;
    if(!p.capacidade&&!Number.isSafeInteger(restante))throw Error('A nova divisão não preserva a fração restante.');
    return {...s,efeitos:p.efeitos,porcoes:p.porcoes,restante,capacidade:p.capacidade,ml:p.ml,tara:p.tara,
        conteudo:agua(k)?k:o.s?.familia===k?s.conteudo:k,base:agua(k)?1000:o.s?.familia===k&&s.base?s.base:p.capacidade};
}

// O vínculo externo acompanha o item ao mover entre espaços. Um cadastro
// inteiramente novo continua livre. Uma versão existente nunca volta ao
// cálculo legado só porque alguém limpou os dados dentro do item.
export function conferirVinculo(f,registro){
    const d=registro.dados;
    const camposVersao=['reciboItem','sv','frascos'];
    if(!Object.hasOwn(registro,'versaoEstoque')&&!camposVersao.some(k=>Object.hasOwn(d,k)))return;
    const id=d.reciboItem;
    if(typeof id!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)
        ||!d.sv||(Object.hasOwn(registro,'versaoEstoque')&&registro.versaoEstoque!==id)||d.goles!=null||d.familia!=null)
        throw Error('O registro do item mudou. Confira o inventário.');
    // Inclui cópias escondidas por um tipo inválido ou por quantidade zero.
    const ocorrencias=campos.flatMap(c=>f[c]||[]).filter(x=>x?.dados?.reciboItem===id||x?.versaoEstoque===id);
    if(ocorrencias.length!==1)throw Error('Registro de item ausente ou repetido.');
}

// O primeiro rascunho gravava o saldo sem nome. Só o registro privado
// do servidor pode indicar esse formato, nunca um campo enviado pela ficha.
export function conferirIdentidade(estoque,entrada){
    if(!estoque||estoque.substituido)throw Error('Versão do item expirada.');
    if(Object.hasOwn(estoque,'nome')&&
        (estoque.nome!==entrada.dados.nome||entrada.versaoEstoque!==entrada.dados.reciboItem))
        throw Error('A identidade do item mudou. Confira o inventário.');
}
