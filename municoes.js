// O valor gravado continua sendo texto, para aceitar as fichas anteriores.
export const oficiais = [
    ['.22 LR', '1d4', ['22','22 long rifle']],
    ['.38 Special', '1d6', ['38','38 spl','38 especial']],
    ['9 mm', '1d6+1', ['9','9x19','9x19mm','9mm luger','9mm parabellum']],
    ['.40 S&W', '1d8+1', ['40','40sw']],
    ['.357 Magnum', '1d10+1', ['357','357 mag']],
    ['.45 ACP', '1d8+1', ['45','45 auto']],
    ['Calibre 20', '2d6+2', ['20','cal20','20ga']],
    ['Calibre 12', '3d6+1', ['12','cal12','12ga']],
    ['Calibre 10', '3d6+2', ['10','cal10','10ga']],
    ['5,56 NATO', '2d6+1', ['556','556mm','556x45','556x45mm','556mm NATO','556x45 NATO','556x45mm NATO']],
    ['7,62×39 mm', '2d6+2', ['762','762mm','762x39']],
    ['.308 Winchester', '3d6+2', ['308','308 win']],
    ['.30-06 Springfield', '3d6+3', ['3006','30-06 sprg']],
    ['.50 BMG', '7d6+2', ['50']],
    ['Granada de 40 mm', '5d4', ['40mm','granada 40mm','granada de 40'], '4 × 4'],
    ['Míssil', '5d6', ['mísseis'], '9 × 9'],
    ['Flecha', '', ['flechas']],
    ['Virote', '', ['virotes']]
].map(([nome,dano,apelidos,area]) => ({ nome,dano,apelidos,area }));

const texto = valor => String(valor ?? '').normalize('NFC').trim().replace(/\s+/g, ' ');
const chave = nome => texto(nome).toLocaleLowerCase('pt-BR');
const abreviar = nome => chave(nome).normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .replace(/^cal(?:ibre)?\.?\s*(?=\.?\d)/,'').replace(/×/g,'x').replace(/[ ,.&-]/g,'');
const aliases = new Map();
for (const item of oficiais) {
    for (const nome of [item.nome,...item.apelidos]) aliases.set(abreviar(nome),item);
}
export const oficial = nome => aliases.get(abreviar(nome));
export const chaveMunicao = nome => chave(oficial(nome)?.nome || nome);

export function tipoDeMunicao(nome, catalogo) {
    if (!texto(nome)) return null;
    return oficial(nome) || catalogo?.get(chave(nome)) ||
        { nome: String(nome), dano:'', personalizada:true, antiga:true };
}

export function antigasDasFichas(fichas) {
    const tipos = new Map();
    for (const ficha of fichas) {
        const itens = [...(ficha.armas || []), ...(ficha.itensMochila || []).map(i => i.dados),
            ...(ficha.itensEquipamento || []).map(i => i.dados)];
        for (const item of itens) {
            const tipo = tipoDeMunicao(item?.tipoMunicao);
            if (!tipo?.antiga) continue;
            const id = chaveMunicao(tipo.nome);
            if (!tipos.has(id)) tipos.set(id, { ...tipo, sugestao: item.dano || '' });
        }
    }
    return tipos;
}

export function descreverTipo(tipo) {
    const { nome, dano, area } = tipo;
    if (nome === 'Flecha') return 'Conforme o arco';
    if (nome === 'Virote') return 'Conforme a besta';
    return (dano || 'Dano a definir pelo Mestre') + (nome === 'Míssil' ? ' por míssil' : '') +
        (area ? ' · Área ' + area : '');
}

// Calcula a fórmula da rajada sem alterar o número de disparos nem a área da arma.
export function danoPorTiros(formula, tiros) {
    const simples = /^(\d+)d(\d+)([+-]\d+)?$/.exec(formula);
    if (!simples) return /^\d+$/.test(formula) ? String(Number(formula) * tiros)
        : Array(tiros).fill(formula).join('+');
    const bonus = Number(simples[3] || 0) * tiros;
    return (Number(simples[1]) * tiros) + 'd' + simples[2] + (bonus > 0 ? '+' : '') + (bonus || '');
}
