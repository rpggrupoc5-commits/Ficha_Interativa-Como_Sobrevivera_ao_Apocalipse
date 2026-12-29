// Capítulo 8, pp. 77–78. Só o avanço explícito do Mestre mede tempo.
export const nomes = ['Fome', 'Sede', 'Cansaço'];
export const faixa = n => n === 0 ? 'Zero' : n <= 25 ? 'Perigo' : n <= 50 ? 'Cuidado' : 'Bem';
const desconto = n => n <= 25 ? 2 : n <= 50 ? 1 : 0;
export function estado(dados) {
    const v = dados?.v || [100, 100, 100];
    if (!Array.isArray(v) || v.length !== 3 || !v.every(n => Number.isFinite(n) && n >= 0 && n <= 100))
        throw Error('Confira os níveis de sobrevivência.');
    return { v: [...v], dormindo: !!dados?.dormindo, sono: dados?.sono || 0,
        meta: dados?.meta || 0, desmaiado: v.includes(0), ...(dados?.estimulo ? {estimulo:{...dados.estimulo}} : {}) };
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
    return { ...estado(dados), dormindo: !!horas, sono: 0, meta: horas };
}

export function avancar(ficha, hora, horas) {
    if (![1,4,8].includes(horas) || !Number.isSafeInteger(hora) || hora < 0) throw Error('Passagem inválida.');
    let s = estado(ficha.sobrevivencia), perda = 0;
    const avisos = [];
    for (let i = 1; i <= horas; i++) {
        // Cair no zero ao final desta hora só custa PV na próxima.
        if (s.desmaiado) perda++;
        if (s.estimulo && (++s.estimulo.horas >= 4 || (s.dormindo && s.sono+1 >= 2))) delete s.estimulo;
        const antes = s.v.slice();
        if ((hora + i) % 4 === 0) {
            s.v[0] = Math.max(0, s.v[0] - 8);
            s.v[1] = Math.max(0, s.v[1] - 15);
            if (!s.dormindo) s.v[2] = Math.max(0, s.v[2] - 10);
        }
        if (s.dormindo) {
            s.sono++;
            if (s.sono % 2 === 0) s.v[2] = Math.min(100, s.v[2] + 25);
            if (s.sono >= s.meta) s = dormir(s, 0);
        }
        s.desmaiado = s.v.includes(0);
        s.v.forEach((n,j) => {
            if (faixa(n) !== faixa(antes[j])) avisos.push(nomes[j] + ' em ' + faixa(n));
        });
    }
    const alteracoes = { sobrevivencia: s };
    if (perda) {
        const pv = ficha.pontosVidaAtual;
        if (pv == null || String(pv).trim() === '' || !Number.isFinite(Number(pv))) throw Error('Informe os PV de ' + ficha.nome + ' antes de avançar.');
        alteracoes.pontosVidaAtual = Math.max(0, Number(pv) - perda);
        avisos.push('Desmaio • ' + (Number(pv)-alteracoes.pontosVidaAtual) + ' PV perdidos');
    }
    return { alteracoes, avisos };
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

function igual(a,b) {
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
