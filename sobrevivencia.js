import {ler,passoPerigos,tipos} from './perigos.js';
// Capítulo 8, pp. 77–78. Só o avanço explícito do Mestre mede tempo.
export const nomes = ['Fome', 'Sede', 'Cansaço'];
export const faixa = n => n === 0 ? 'Zero' : n <= 25 ? 'Perigo' : n <= 50 ? 'Cuidado' : 'Bem';
const desconto = n => n <= 25 ? 2 : n <= 50 ? 1 : 0;
export function estado(dados) {
    const v = dados?.v || [100, 100, 100];
    if (!Array.isArray(v) || v.length !== 3 || !v.every(n => Number.isFinite(n) && n >= 0 && n <= 100))
        throw Error('Confira os níveis de sobrevivência.');
    return { v: [...v], dormindo: !!dados?.dormindo, sono: dados?.sono || 0,
        meta: dados?.meta || 0,
        sonoMinutos:dados?.dormindo?dados.sonoMinutos??0:0,
        desmaioMinutos:v.includes(0)?dados?.desmaioMinutos??0:0,
        ...(dados?.estimulo?{estimuloMinutos:dados.estimuloMinutos??0}:{}), desmaiado: v.includes(0), ...(dados?.estimulo ? {estimulo:{...dados.estimulo}} : {}) };
}

export function penalidades(dados, ativa) {
    if (!ativa) return [];
    const alvos = [['forca','constituicao'], ['destreza','percepcao'], ['inteligencia','percepcao']];
    return estado(dados).v.flatMap((n,i) => desconto(n) ? alvos[i].map(atributo => ({
        atributo, valor: -desconto(n), origem: nomes[i] + ' (' + faixa(n) + ')'
    })) : []);
}
export const penalidadeIniciativa = (dados, ativa) => ativa ? desconto(estado(dados).v[2]) : 0;

export function ajustar(dados, i, n) {
    const s = estado(dados);
    if (![0,1,2].includes(i)) throw Error('Indicador inválido.');
    s.v[i] = n;
    return estado(s);
}
export function dormir(dados, horas) {
    if (![0,2,8].includes(horas)) throw Error('Duração inválida.');
    return { ...estado(dados), dormindo: !!horas, sono: 0, sonoMinutos:0, meta: horas };
}

const inteiro = n => Number.isSafeInteger(n) && n >= 0;
export function minutos(h,m=0){
    if(!inteiro(h)||!inteiro(m)||m>=60||!inteiro(h*60+m))throw Error('Confira as horas e os minutos.');
    return h*60+m;
}
export function periodo(t){
    return ['Madrugada','Manhã','Tarde','Noite'][Math.floor(t/360)%4];
}
export function instante(c){
    return minutos(c.hora??0,c.minuto??0);
}
export function avancar(ficha,hora,horas){
    return avancarMinutos(ficha,minutos(hora),minutos(horas));
}

// A prévia e a gravação usam a mesma sequência de eventos, sem relógio real.
// O intervalo é aberto no início e fechado no fim, inclusive à meia-noite.
export function avancarMinutos(ficha,inicio,quantidade,c={}){
    const p=c.perigosAtivos?ler(ficha.perigos):null, basicas=c.ativa!==false;
    const fim=inicio+quantidade;
    if(!inteiro(inicio)||!inteiro(quantidade)||!quantidade||!inteiro(fim))throw Error('Passagem inválida.');
    let s=estado(basicas?ficha.sobrevivencia:null),perda=0,t=inicio;
    const avisos=[],mudancas=[];
    let sono=minutos(s.sono,s.sonoMinutos),queda=s.desmaioMinutos||0;
    let estimulo=s.estimulo?minutos(s.estimulo.horas||0,s.estimuloMinutos):0;
    while(t<fim){
        // Quando todas as barras já zeraram, só resta contar as horas de desmaio.
        const estavel=!s.dormindo&&!s.estimulo&&s.v.every(n=>!n);
        let passo=estavel||!basicas?fim-t:Math.min(fim-t,240-t%240,s.dormindo?120-sono%120:Infinity);
        const calor=p?.v[0]>=50, frio=p?.v[1]>=50;
        if(p){
            const anterior=[...p.v];
            const r=passoPerigos(p,c.clima||[],s.dormindo,passo);
            passo=r.dt;
            perda+=r.perda;
            p.v.forEach((n,i)=>{
                if(n!==anterior[i])mudancas.push({t:t+passo,texto:tipos[i]+' '+anterior[i]+'% → '+n+'%'});
            });
            if(!basicas){t+=passo;continue}
        }
        const antes=s.v.slice(),desmaiado=s.desmaiado;
        if(desmaiado){
            perda+=Math.floor(passo/60)+Math.floor((queda+passo%60)/60);
            queda=(queda+passo%60)%60;
        }
        t+=passo;
        if(s.estimulo){
            estimulo+=passo;
            if(estimulo>=240||(s.dormindo&&sono+passo>=120)){
                delete s.estimulo;
                delete s.estimuloMinutos;
            }else{
                s.estimulo.horas=Math.floor(estimulo/60);
                s.estimuloMinutos=estimulo%60;
            }
        }
        if(t%240===0){
            s.v[0]=Math.max(0,s.v[0]-8);
            s.v[1]=Math.max(0,s.v[1]-(calor?30:15));
            if(!s.dormindo)s.v[2]=Math.max(0,s.v[2]-(frio?20:10));
        }
        if(s.dormindo){
            sono+=passo;
            if(sono%120===0)s.v[2]=Math.min(100,s.v[2]+25);
            s.sono=Math.floor(sono/60);
            s.sonoMinutos=sono%60;
            if(sono>=s.meta*60)s=dormir(s,0);
        }
        s.desmaiado=s.v.includes(0);
        if(!s.desmaiado)queda=0;
        if(!desmaiado&&s.desmaiado)mudancas.push({t,texto:'Desmaio'});
        if(desmaiado&&!s.desmaiado)mudancas.push({t,texto:'Fim do desmaio'});
        s.v.forEach((n,j)=>{
            if(faixa(n)!==faixa(antes[j])){
                const texto=nomes[j]+' em '+faixa(n);
                avisos.push(texto);
                mudancas.push({t,texto});
            }
        });
    }
    s.desmaioMinutos=queda;
    const alteracoes=basicas?{sobrevivencia:s}:{};
    if(p)alteracoes.perigos=p;
    if(perda){
        const pv=ficha.pontosVidaAtual;
        if(pv==null||String(pv).trim()===''||!Number.isFinite(Number(pv)))throw Error('Informe os PV de '+ficha.nome+' antes de avançar.');
        alteracoes.pontosVidaAtual=Math.max(0,Number(pv)-perda);
        avisos.push((p?'História':'Desmaio')+' • '+(Number(pv)-alteracoes.pontosVidaAtual)+' PV perdidos');
    }
    return {alteracoes,avisos,mudancas};
}

export const porcoes = {
    refeicao: { nome: 'Refeição completa', i: 0, ganho: 40 },
    lanche: { nome: 'Lanche', i: 0, ganho: 15 },
    cantil: { nome: 'Cantil cheio', i: 1, ganho: 50 },
    gole: { nome: 'Gole', i: 1, ganho: 10 }
};
export function recuperar(dados, tipo, suja = false) {
    const p = Object.hasOwn(porcoes,tipo) && porcoes[tipo];
    if (!p || (suja && p.i !== 1)) throw Error('Porção inválida.');
    const s = estado(dados);
    if (s.v[p.i] === 100) throw Error(nomes[p.i] + ' já está em 100%.');
    return ajustar(s, p.i, Math.min(100, s.v[p.i] + p.ganho / (suja ? 2 : 1)));
}

const texto = nome => String(nome).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function opcoes(ficha) {
    const lista = [];
    for (const campo of ['itensMochila','itensEquipamento']) {
        for (const item of ficha[campo] || []) {
            const { posicao, dados } = item;
            if (!dados?.nome || String(posicao).startsWith('COFRE:') || dados.protecaoCatalogoId || dados.tipoMunicao) continue;
            const nome = dados.nome, n = texto(nome), qtd = Number(dados.qtd ?? 1);
            if (!Number.isInteger(qtd) || qtd < 1 || /\b(vazi[oa]|sem agua|impropri[oa]|veneno|combustivel|gasolina)\b/.test(n)) continue;
            const suja = /\b(suj[ao]|contaminad[ao]|barrent[ao])\b/.test(n);
            function incluir(acao, goles = 0) {
                const { i, ganho } = porcoes[acao];
                lista.push({ campo, posicao, nome, acao, qtd, goles, i, suja: i === 1 && suja,
                    ganho: i === 1 && suja ? ganho / 2 : ganho });
            }
            if (/\b(gole|goles)\b/.test(n)) incluir('gole');
            else if (/\b(cantil|garrafa|agua|suco|refrigerante|isotonico)\b/.test(n) && !/\b(filtro|purificador|pastilha|oxigenada|sanitaria|perfume|alcool|quebra|destilada)\b/.test(n)) {
                const goles = dados.goles ?? 5;
                if (goles === 5) incluir('cantil', goles);
                incluir('gole', goles);
            } else if (/\b(lanche|biscoito|bolacha|fruta|maca|banana|pao|barra de cereal|chocolate|sanduiche)\b/.test(n)) incluir('lanche');
            else if (/\b(refeicao|racao|comida|alimento|enlatado|marmita|carne|sopa|feijao|arroz|conserva|atum|sardinha)\b/.test(n)) incluir('refeicao');
        }
    }
    return lista;
}
export function consumir(ficha, pedido) {
    const opcao = opcoes(ficha).find(o => ['campo','posicao','nome','acao','qtd','goles'].every(k => o[k] === pedido[k]));
    if (!opcao) throw Error('O item mudou ou acabou. Confira a mochila e tente de novo.');
    const { campo, posicao, acao, qtd, goles, suja } = opcao;
    const itens = [...ficha[campo]];
    const idx = itens.findIndex(item => item.posicao === posicao && item.dados.nome === opcao.nome);
    const dados = { ...itens[idx].dados };
    if (acao === 'gole' && goles > 1) dados.goles = goles - 1;
    else {
        delete dados.goles;
        dados.qtd = qtd - 1;
    }
    if (dados.qtd === 0) itens.splice(idx,1);
    else itens[idx] = { ...itens[idx], dados };
    return { [campo]: itens, sobrevivencia: recuperar(ficha.sobrevivencia, acao, suja) };
}

export function testarAgua(constituicao, d20, dificuldade) {
    if (!Number.isSafeInteger(dificuldade)) throw Error('O Mestre precisa definir a Dificuldade da água suja no Relógio.');
    if (!Number.isFinite(constituicao)) throw Error('Preencha a Constituição antes de beber água suja.');
    if (!Number.isInteger(d20) || d20 < 1 || d20 > 20) throw Error('D20 inválido.');
    return d20 !== 1 && constituicao + d20 >= dificuldade;
}

export function igual(a,b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
    const chaves = Object.keys(a);
    return chaves.length === Object.keys(b).length && chaves.every(k => Object.hasOwn(b,k) && igual(a[k],b[k]));
}
export function desfazer(ficha, registro) {
    const volta = {};
    for (const [campo, valor] of Object.entries(registro.depois)) {
        if (!igual(ficha[campo], valor)) throw Error('A ficha mudou. Confira ' + ficha.nome + ' antes de desfazer.');
        volta[campo] = registro.antes[campo];
    }
    return volta;
}
