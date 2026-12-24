import { migrarTalentosProtecao, TALENTO_USO_EPIS } from './regras-talentos.js?v=iniciativa-rodadas';

const AREAS_PROTECAO = new Map([
    [1, 'cabeça'], [2, 'cabeça'], [3, 'face'], [4, 'colete'], [5, 'colete'], [6, 'colete'],
    [7, 'roupa'], [8, 'roupa'], [9, 'roupa'], [10, 'mãos'], [11, 'mãos'], [12, 'articulações'],
    [13, 'pernas'], [14, 'pés'], [15, 'pés'], [16, 'escudo'], [17, 'escudo']
]);

export function areaProtecao(itemOuId) {
    // Armaduras personalizadas carregam a própria área no cadastro.
    if (itemOuId && typeof itemOuId === 'object') return itemOuId.area || AREAS_PROTECAO.get(itemOuId.id);
    return AREAS_PROTECAO.get(itemOuId);
}

export function efeitosDasProtecoes(protecoes, catalogo, talentos) {
    const espec = new Set(migrarTalentosProtecao(talentos).filter(talento => talento.talentoId === TALENTO_USO_EPIS).map(talento => talento.escolha));
    const porId = new Map(catalogo.map(item => [item.id, item]));
    return Object.values(protecoes).flatMap(protecao => {
        const item = porId.get(protecao.itemId);
        if (!item || protecao.equipada === false || protecao.pp <= 0) return [];
        const reducao = item.item_maior_defesa_aprimorada && espec.has(item.id) ? 1 : 0;
        return [
            { atributo: 'destreza', valor: Math.min(0, item.penalidade_destreza + reducao) },
            { atributo: 'movimentacao', valor: Math.min(0, item.penalidade_movimento + reducao) },
            { atributo: 'percepcao', valor: item.penalidade_percepcao ?? (item.id === 3 ? -1 : 0) }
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
    if (dano > 0 && (!Number.isFinite(pv) || pv < 0)) throw new Error('Informe os pontos de vida atuais para aplicar o dano.');
    if (!Number.isInteger(pp) || pp <= 0) throw new Error('Escolha uma proteção utilizável.');
    if (movimento < 2) throw new Error('São necessários 2 Pontos de Movimentação.');
    if (!Number.isInteger(dado) || dado < 1 || dado > 100) throw new Error('Resultado inválido no d100.');
    const sucesso = dado <= chance;
    const absorvido = sucesso ? Math.min(dano, pp) : 0;
    const danoDireto = dano - absorvido;
    return { sucesso, absorvido, danoDireto, ppFinal: pp - absorvido, pvFinal: danoDireto > 0 ? Math.max(0, pv - danoDireto) : pv };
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

export const CAMPOS_INVENTARIO_PROTECAO = ['itensEquipamento', 'itensMochila'];

export function entradaProtecaoGerenciada(entrada) {
    return entrada?.dados?.protecaoInventario === true;
}

export function preservarProtecoesNoInventario(itens, remotos) {
    const protecoes = (remotos || []).filter(entradaProtecaoGerenciada);
    const reservados = new Set(protecoes.map(entrada => entrada.posicao));
    return [...itens.filter(entrada => !entradaProtecaoGerenciada(entrada) && !reservados.has(entrada.posicao)), ...protecoes];
}

export function planejarPosicaoProtecao(ficha, item, destino, imagem) {
    const { campo, posicao } = destino;
    if (!CAMPOS_INVENTARIO_PROTECAO.includes(campo) || !posicao) throw new Error('Escolha um destino válido.');
    const inventario = Object.fromEntries(CAMPOS_INVENTARIO_PROTECAO.map(chave => [chave, ficha[chave] || []]));
    const naMochila = campo === 'itensMochila';
    const noCofre = !naMochila && posicao.startsWith('COFRE:');
    const todas = CAMPOS_INVENTARIO_PROTECAO.flatMap(chave => inventario[chave]);
    const registrado = todas.find(entrada => entradaProtecaoGerenciada(entrada) && entrada.dados.protecaoCatalogoId === item.id)
        || todas.find(entrada => itemCorrespondeAProtecao(entrada?.dados, item));
    const remover = entrada => entrada === registrado ||
        (entradaProtecaoGerenciada(entrada) && entrada.dados.protecaoCatalogoId === item.id);

    if (naMochila) {
        const mochilasEquipadas = inventario.itensEquipamento.filter(entrada =>
            !String(entrada?.posicao).startsWith('COFRE:') &&
            (entrada?.dados?.tipo === 'mochila' || entrada?.dados?.mochilaCapacidade));
        const mochila = mochilasEquipadas.find(entrada => String(entrada.posicao).trim().endsWith('MOCHILA'))
            || mochilasEquipadas[0];
        const indice = /^inv-(\d+)$/.exec(posicao);
        if (!mochila?.dados.mochilaAtiva || !indice || Number(indice[1]) >= Number(mochila.dados.mochilaCapacidade)) {
            throw new Error('Equipe e ative uma mochila com espaço disponível.');
        }
    }
    for (const chave of CAMPOS_INVENTARIO_PROTECAO) {
        inventario[chave] = inventario[chave].filter(entrada => !remover(entrada));
    }
    if (inventario[campo].some(entrada => entrada?.posicao === posicao)) throw new Error('O espaço foi ocupado. Escolha outro.');
    if (noCofre) {
        const pesoExistente = inventario.itensEquipamento
            .filter(entrada => String(entrada?.posicao).startsWith('COFRE:'))
            .reduce((peso, entrada) => {
                const qtd = Number(entrada?.dados?.qtd) || 1;
                const massa = Number(String(entrada?.dados?.peso || '0').replace(',', '.')) || 0;
                return peso + qtd * massa;
            }, 0);
        if (pesoExistente + item.peso_kg > 100) throw new Error('O Cofre comporta no máximo 100 kg.');
    }
    const dados = {
        nome: item.nome, qtd: 1, peso: String(item.peso_kg),
        desc: registrado?.dados?.desc || item.protege_contra,
        img: imagem,
        protecaoCatalogoId: item.id, protecaoInventario: true
    };
    inventario[campo].push({ posicao, dados, imagemId: '' });
    return inventario;
}
