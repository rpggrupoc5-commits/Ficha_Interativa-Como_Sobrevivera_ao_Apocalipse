import {tipos,ler,grau,niveis} from './perigos.js';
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
export function escolhas(p) {
    const dados=ler(p);
    const atual={proteger0:dados.protegido[0],proteger1:dados.protegido[1],cuidado:dados.cuidado};
    return '<label>Ação<select required name="acao"><option value="">Escolha uma ação</option>'+opcoes.map(([id,nome])=>
        '<option value="'+id+'">'+(id in atual?(atual[id]?'Desligar ':'Ligar '):'')+nome+'</option>').join('')+'</select></label>'+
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
