// O valor gravado continua sendo texto, para aceitar as fichas anteriores.
// Peso unitário = cartucho COMPLETO (projétil+estojo+propelente), carga padrão
// representativa de fabricante/militar (ex.: S&B .38 158gr=15,1g, 9mm 115gr=12,2g,
// .40 180gr=16,7g, .357 158gr=15,7g, .45 230gr=20,9g, .308 FMJ 147gr=23,5g;
// 5,56 M855=12,3g; 7,62x39 militar estojo de aço=16,3g; .50 M33=114,2g;
// granada 40mm M433=230g; míssil tipo PG-7VL=2,6kg; flecha ~400gr; virote ~420gr).
// Não existe peso único oficial: varia por marca/carga/estojo; o Mestre pode ajustar.
export const oficiais = [
    ['.22 LR', '1d4', 0.0034, ['22','22 long rifle']],
    ['.38 Special', '1d6', 0.0151, ['38','38 spl','38 especial']],
    ['9 mm', '1d6+1', 0.0122, ['9','9x19','9x19mm','9mm luger','9mm parabellum']],
    ['.40 S&W', '1d8+1', 0.0167, ['40','40sw']],
    ['.357 Magnum', '1d10+1', 0.0157, ['357','357 mag']],
    ['.45 ACP', '1d8+1', 0.0209, ['45','45 auto']],
    ['Calibre 20', '2d6+2', 0.028, ['20','cal20','20ga']],
    ['Calibre 12', '3d6+1', 0.045, ['12','cal12','12ga']],
    ['Calibre 10', '3d6+2', 0.055, ['10','cal10','10ga']],
    ['5,56 NATO', '2d6+1', 0.0123, ['556','556mm','556x45','556x45mm','556mm NATO','556x45 NATO','556x45mm NATO']],
    ['7,62×39 mm', '2d6+2', 0.0163, ['762','762mm','762x39']],
    ['.308 Winchester', '3d6+2', 0.0235, ['308','308 win']],
    ['.30-06 Springfield', '3d6+3', 0.027, ['3006','30-06 sprg']],
    ['.50 BMG', '7d6+2', 0.1142, ['50']],
    ['Granada de 40 mm', '5d4', 0.23, ['40mm','granada 40mm','granada de 40'], '4 × 4'],
    ['Míssil', '5d6', 2.6, ['mísseis'], '9 × 9'],
    ['Flecha', '', 0.026, ['flechas']],
    ['Virote', '', 0.027, ['virotes']]
].map(([nome,dano,peso,apelidos,area]) => ({ nome,dano,peso,apelidos,area }));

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

export function pesoTotalMunicao(pesoUnitario, quantidade) {
    const peso = Number(pesoUnitario), qtd = Number(quantidade);
    if (!Number.isFinite(peso) || peso < 0 || !Number.isFinite(qtd) || qtd < 0) return null;
    return Math.round(peso * qtd * 10000) / 10000;
}
export function formatarPesoKg(peso) {
    const numero = Number(peso);
    if (!Number.isFinite(numero)) return '';
    return numero.toLocaleString('pt-BR', { minimumFractionDigits: numero < 0.01 ? 4 : 3, maximumFractionDigits: 4 }) + ' kg';
}
