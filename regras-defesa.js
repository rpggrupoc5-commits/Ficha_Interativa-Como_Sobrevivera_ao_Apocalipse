const AREAS_PROTECAO = new Map([
    [1, 'cabeça'], [2, 'cabeça'], [3, 'face'], [4, 'colete'], [5, 'colete'], [6, 'colete'],
    [7, 'roupa'], [8, 'roupa'], [9, 'roupa'], [10, 'mãos'], [11, 'mãos'], [12, 'articulações'],
    [13, 'pernas'], [14, 'pés'], [15, 'pés'], [16, 'escudo'], [17, 'escudo']
]);

export function areaProtecao(id) {
    return AREAS_PROTECAO.get(id);
}

export function efeitosDasProtecoes(protecoes, catalogo, talentos) {
    const espec = new Set(talentos.filter(talento => talento.talentoId === 19).map(talento => talento.escolha));
    const porId = new Map(catalogo.map(item => [item.id, item]));
    return Object.values(protecoes).flatMap(protecao => {
        const item = porId.get(protecao.itemId);
        if (!item || protecao.equipada === false || protecao.pp <= 0) return [];
        const reducao = item.item_maior_defesa_aprimorada && espec.has(item.id) ? 1 : 0;
        return [
            { atributo: 'destreza', valor: Math.min(0, item.penalidade_destreza + reducao) },
            { atributo: 'movimentacao', valor: Math.min(0, item.penalidade_movimento + reducao) },
            { atributo: 'percepcao', valor: item.id === 3 ? -1 : 0 }
        ].filter(efeito => efeito.valor !== 0).map(efeito => ({ ...efeito, origem: item.nome }));
    });
}

export function pesoDasProtecoes(protecoes, catalogo) {
    return Object.values(protecoes).reduce((total, protecao) =>
        total + (protecao.equipada === false ? 0 : catalogo.find(item => item.id === protecao.itemId)?.peso_kg || 0), 0);
}

export function pontosMovimentoRestantes(capacidade, gastos) {
    return Math.max(0, (capacidade ?? 0) - (gastos ?? 0));
}

export function resolverTesteDefesa({ chance, dado, dano, pp, pv, movimento }) {
    if (!Number.isFinite(chance)) throw new Error('Preencha o valor de Destreza antes do teste.');
    if (!Number.isSafeInteger(dano) || dano < 0) throw new Error('Informe um valor de dano válido.');
    if (!Number.isFinite(pv) || pv < 0) throw new Error('Informe os pontos de vida atuais.');
    if (!Number.isInteger(pp) || pp <= 0) throw new Error('Escolha uma proteção utilizável.');
    if (movimento < 2) throw new Error('São necessários 2 Pontos de Movimentação.');
    if (!Number.isInteger(dado) || dado < 1 || dado > 100) throw new Error('Resultado inválido no d100.');
    const sucesso = dado <= chance;
    const absorvido = sucesso ? Math.min(dano, pp) : 0;
    const danoDireto = dano - absorvido;
    return { sucesso, absorvido, danoDireto, ppFinal: pp - absorvido, pvFinal: Math.max(0, pv - danoDireto) };
}

export function calcularPPDepoisDoDano(pp, dano) {
    if (!Number.isSafeInteger(pp) || pp <= 0) throw new Error('Escolha uma proteção com PP disponíveis.');
    if (!Number.isSafeInteger(dano) || dano <= 0) throw new Error('Informe um valor inteiro de dano maior que zero.');
    return Math.max(0, pp - dano);
}

export function itemCorrespondeAProtecao(dados, protecao) {
    if (!dados || !protecao) return false;
    if (dados.protecaoCatalogoId !== undefined) return dados.protecaoCatalogoId === protecao.id;
    const normalizar = nome => String(nome || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');
    return normalizar(dados.nome) === normalizar(protecao.nome) && Number(dados.qtd) === 1 &&
        Number(String(dados.peso ?? '').replace(',', '.')) === protecao.peso_kg;
}
