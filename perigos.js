// SIGLAS-v27, pp. 85–87. Todos os contadores são minutos de história.
export const tipos = ['Calor','Frio','Envenenado','Doente'];
export const niveis = {forte:10, extremo:20, mortal:35};
export const grau = v => v===100?'Crítico':v>=75?'Grave':v>=50?'Leve':'Normal';
export function ler(p) {
    p??={};
    return {v:[...p.v||[0,0,0,0]], minutos:[...p.minutos||[0,0,0,0]],
        definidos:[...p.definidos||[false,false]], protegido:[...p.protegido||[false,false]],
        ritmo:[...p.ritmo||[0,0]], cuidado:!!p.cuidado, descanso:p.descanso||0, perda:p.perda||0};
}
const mudar=(p,i,n)=>{
    p.v[i]=Math.min(100,Math.max(0,n));
    if(!p.v.includes(100))p.perda=0;
    if(!p.v[i])p.minutos[i]=0;
};
export function aplicar(dados,acao) {
    const p=ler(dados);
    if(/^reset[0-3]$/.test(acao)){
        const i=Number(acao.at(-1));
        mudar(p,i,0);
        if(i>=2)p.definidos[i-2]=true;
        if(i===3)p.descanso=0;
    }else if(['dose30','dose60','dose80'].includes(acao)||acao==='antidoto'){
        p.definidos[0]=true;
        mudar(p,2,p.v[2]+(acao==='antidoto'?-50:Number(acao.slice(4))));
    }else if(['doenca20','doenca50','doenca80','agua','remedio'].includes(acao)){
        p.definidos[1]=true;
        if(acao.startsWith('doenca'))p.minutos[3]=p.descanso=0;
        mudar(p,3,acao==='agua'?p.v[3]+20:acao==='remedio'?p.v[3]-30:Number(acao.slice(6)));
        if(!p.v[3])p.descanso=0;
    }else if(acao==='cuidado')p.cuidado=!p.cuidado;
    else if(['proteger0','proteger1'].includes(acao)){
        const i=Number(acao.at(-1));
        p.protegido[i]=!p.protegido[i];
    }else throw Error('Confira a ação de perigo.');
    return p;
}
export function condicoes(lista=[],p,ligado) {
    if(!ligado)return lista||[];
    const ids=['__estado_envenenado__','__estado_doente__'];
    return (lista||[]).filter(x=>!p?.definidos?.[ids.indexOf(x.id)]);
}
export function efeitos(p,ligado) {
    if(!ligado||!p)return [];
    const alvos=[['destreza','percepcao'],['destreza','forca'],['constituicao','destreza'],['forca','constituicao']];
    return p.v.flatMap((n,i)=>{
        if(n<50)return [];
        if(n>=75)alvos[i].push('movimentacao');
        return alvos[i].map(atributo=>({atributo,valor:n>=75&&atributo!=='movimentacao'?-2:-1,origem:tipos[i]+' · '+grau(n)}));
    });
}
// Particiona o avanço nos instantes em que uma penalidade pode mudar.
export function passoPerigos(p,clima,repouso,limite) {
    const ativos=[!!clima[0]||p.v[0]>0,!!clima[1]||p.v[1]>0,repouso&&p.v[2]>0,p.v[3]>0&&!p.cuidado];
    const cuidado=repouso&&p.cuidado&&p.v[3]>0;
    const duracoes=[240,240,240,480];
    const dt=Math.min(limite,cuidado?240-p.descanso:Infinity,...ativos.map((a,i)=>a?duracoes[i]-p.minutos[i]:Infinity));
    const perda=p.v.includes(100)?Math.floor((p.perda+dt)/60):0;
    p.perda=p.v.includes(100)?(p.perda+dt)%60:0;
    for(let i=0;i<4;i++){
        if(!ativos[i])continue;
        const taxa=niveis[clima[i]];
        if(i<2&&taxa)p.ritmo[i]=taxa/(p.protegido[i]?2:1);
        p.minutos[i]+=dt;
        if(p.minutos[i]<duracoes[i])continue;
        p.minutos[i]=0;
        mudar(p,i,p.v[i]+(i<2?(taxa?1:-1)*p.ritmo[i]:i===2?-10:10));
    }
    if(cuidado){
        p.descanso+=dt;
        if(p.descanso===240){p.descanso=0;mudar(p,3,p.v[3]-10)}
    }
    return {dt,perda};
}
