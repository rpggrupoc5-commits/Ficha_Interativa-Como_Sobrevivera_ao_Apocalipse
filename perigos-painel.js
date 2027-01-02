import {tipos,ler,grau,niveis,aplicar} from './perigos.js';
export const chaves=['calor','frio','veneno','doenca'];
const cores=['#ff6829','#51cdff','#d687ff','#ffd159'];
export function barras(p) {
    return '<div class="perigos">'+ler(p).v.map((n,i)=>{
        const texto=n.toLocaleString('pt-BR')+'%';
        return `<div class="risco" data-grau="${grau(n)}" style="--t:${cores[i]};--nivel:${n}%;--pulso:${n===100?1:n>=75?1.6:n>=50?2.3:4}s">
            <span class="risco-nome">${tipos[i]}</span>
            <span data-ajuda-regra="${chaves[i]}"></span>
            <perigo-luz aria-hidden="true"><img loading="lazy" decoding="async" src="perigo-${chaves[i]}.webp" alt=""></perigo-luz>
            <span class="ampola" role="meter" aria-label="${tipos[i]}" aria-valuenow="${n}" aria-valuemin="0" aria-valuemax="100"><span></span></span>
            <span class="risco-num">${texto}</span><span class="risco-estado">${grau(n)}</span></div>`;
    }).join('')+'</div>';
}
export const opcoes=[
    ['dose30','Veneno leve +30%'],['dose60','Veneno médio +60%'],['dose80','Veneno forte +80%'],
    ['antidoto','Antídoto −50%'],['doenca20','Doença em 20%'],['doenca50','Doença em 50%'],['doenca80','Doença em 80%'],
    ['remedio','Remédio −30%'],['proteger0','Proteção contra calor'],['proteger1','Proteção contra frio'],['cuidado','Descanso com cuidado']
];
export const resets=['Calor','Frio','Envenenamento','Doente'].map(nome=>'Resetar '+nome);
const atributos=['Destreza e Percepção','Destreza e Força','Constituição e Destreza','Força e Constituição'];
const extras=['Sede cai em dobro','Cansaço cai em dobro','',''];
function penalidade(i,n){
    if(n<50)return 'sem penalidade';
    if(n<75)return '−1 em '+atributos[i]+(extras[i]?'; '+extras[i]:'');
    return '−2 em '+atributos[i]+', −1 Movimento'+(extras[i]?'; '+extras[i]:'')+(n===100?'; −1 PV/hora no total':'');
}
const categorias=[
    ['ENVENENAMENTO',['dose30','dose60','dose80']],
    ['DOENÇA',['doenca20','doenca50','doenca80']],
    ['CURA',['antidoto','remedio']],
    ['PROTEÇÃO E DESCANSO',['proteger0','proteger1','cuidado']]
];
const indice={dose30:2,dose60:2,dose80:2,antidoto:2,doenca20:3,doenca50:3,doenca80:3,remedio:3,proteger0:0,proteger1:1,cuidado:3};
export function escolhas(p) {
    const dados=ler(p);
    const atual={proteger0:dados.protegido[0],proteger1:dados.protegido[1],cuidado:dados.cuidado};
    const rotulo=([id,nome])=>{
        const i=indice[id],antes=dados.v[i],depois=aplicar(dados,id).v[i];
        let efeito;
        if(id==='proteger0'||id==='proteger1')efeito=(atual[id]?'desliga':'liga')+' a proteção: subida do '+tipos[i]+' '+(atual[id]?'volta ao ritmo cheio':'cai pela metade');
        else if(id==='cuidado')efeito=(atual[id]?'desliga':'liga')+' o cuidado: '+(atual[id]?'Doente volta a subir +10% a cada 8 h':'Doente cai −10% a cada 4 h de descanso');
        else efeito=tipos[i]+' '+antes+'% → '+depois+'%';
        return '<option value="'+id+'">'+(id in atual?(atual[id]?'Desligar ':'Ligar '):'')+nome+' · '+efeito+' · '+grau(depois)+': '+penalidade(i,depois)+'</option>';
    };
    const porId=Object.fromEntries(opcoes);
    return '<label>Ação<select required name="acao"><option value="">Escolha uma ação</option>'+
        categorias.map(([categoria,ids])=>'<optgroup label="'+categoria+'">'+ids.map(id=>rotulo([id,porId[id]])).join('')+'</optgroup>').join('')+
        '</select></label>'+
        resets.map((nome,i)=>'<button type="button" class="btn-cinza" data-reset-perigo="'+i+'"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i> '+nome+'</button>').join('');
}
export function controle(c){
    return '<div class="switchline chave-perigos"><strong>Perigos</strong><button type="button" data-risco="ligar" role="switch" aria-checked="'+!!c.perigosAtivos+'">'+(c.perigosAtivos?'● Ligado':'Desligado')+'</button></div>'+
        (c.perigosAtivos?'<button type="button" class="largo" data-risco="clima">Clima · '+[0,1].map(i=>tipos[i]+' '+(c.clima?.[i]||'desligado')).join(' · ')+'</button>':'');
}
export function clima(c){
    return [0,1].map(i=>'<label>'+tipos[i]+'<select name="clima'+i+'"><option value="">Fora do clima</option>'+
        Object.entries(niveis).map(([k,v])=>'<option value="'+k+'" '+(c.clima?.[i]===k?'selected':'')+'>'+k+' +'+v+'% / 4 h</option>').join('')+'</select></label>').join('');
}
