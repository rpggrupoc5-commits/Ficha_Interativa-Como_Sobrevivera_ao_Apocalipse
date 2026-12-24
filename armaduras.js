// Armaduras personalizadas do Mestre, no mesmo cadastro compartilhado das
// munições (municoesMesa só aceita {nome, dano} nas regras atuais do banco,
// sem precisar republicar regras). Os dados da armadura vão codificados no
// campo dano com o prefixo abaixo; o painel de munições ignora esses registros.
export const PREFIXO_ARMADURA = 'armadura1|';

export const AREAS_ARMADURA = [
    ['cabeça', 'Cabeça'], ['face', 'Face'], ['colete', 'Tronco (colete)'],
    ['roupa', 'Corpo (roupa)'], ['mãos', 'Mãos'], ['articulações', 'Articulações'],
    ['pernas', 'Pernas'], ['pés', 'Pés'], ['escudo', 'Escudo']
];

export const PROTECOES_ARMADURA = [
    'Impacto', 'Tiros', 'Cortes', 'Tiros e cortes', 'Fogo e calor',
    'Gás e contaminação', 'Químico e biológico', 'Quedas', 'Perfuração',
    'Impacto e estilhaços'
];

const texto = valor => String(valor ?? '').normalize('NFC').trim().replace(/\s+/g, ' ');
export const chaveArmadura = nome => texto(nome).toLocaleLowerCase('pt-BR');

export function textoPenalidades(item) {
    const partes = [];
    if (item.penalidade_destreza) partes.push('DES ' + item.penalidade_destreza);
    if (item.penalidade_movimento) partes.push('Movimento ' + item.penalidade_movimento);
    if (item.penalidade_percepcao) partes.push('PER ' + item.penalidade_percepcao);
    return partes.length ? partes.join(', ') : '—';
}

export function descreverArmadura(item) {
    return [item.protege_contra, item.peso_kg.toLocaleString('pt-BR') + ' kg',
        item.pp_max + ' PP', textoPenalidades(item)].filter(Boolean).join(' · ');
}

// Valida os campos do formulário e devolve o item no formato do catálogo oficial.
export function validarArmadura(campos, oficiais = []) {
    const nome = texto(campos.nome);
    if (!nome || nome.length > 40 || /[<>|]/.test(nome)) throw new Error('Informe um nome válido de até 40 caracteres.');
    if (oficiais.some(item => chaveArmadura(item.nome) === chaveArmadura(nome))) {
        throw new Error('Essa armadura já faz parte da lista oficial.');
    }
    const area = AREAS_ARMADURA.find(([valor]) => valor === campos.area)?.[0];
    if (!area) throw new Error('Escolha a parte do corpo que a armadura protege.');
    const protege = PROTECOES_ARMADURA.includes(campos.protege_contra) ? campos.protege_contra : PROTECOES_ARMADURA[0];
    const peso = Number(campos.peso_kg);
    if (!Number.isFinite(peso) || peso < 0 || peso > 60) throw new Error('Informe um peso válido entre 0 e 60 kg.');
    const pp = Number(campos.pp_max);
    if (!Number.isSafeInteger(pp) || pp <= 0 || pp > 999) throw new Error('Informe os PP como número inteiro maior que zero.');
    const penalidade = (valor, rotulo) => {
        const numero = Number(valor || 0);
        if (!Number.isSafeInteger(numero) || numero > 0 || numero < -5) {
            throw new Error('A penalidade de ' + rotulo + ' deve ser 0 ou negativa, até -5.');
        }
        return numero;
    };
    const item = {
        nome, area, protege_contra: protege,
        peso_kg: Math.round(peso * 100) / 100, pp_max: pp,
        penalidade_destreza: penalidade(campos.penalidade_destreza, 'Destreza'),
        penalidade_movimento: penalidade(campos.penalidade_movimento, 'Movimento'),
        penalidade_percepcao: penalidade(campos.penalidade_percepcao, 'Percepção'),
        item_maior_defesa_aprimorada: Boolean(campos.item_maior_defesa_aprimorada),
        personalizada: true
    };
    item.penalidade_texto = textoPenalidades(item);
    return item;
}

export function codificarArmadura(item) {
    return PREFIXO_ARMADURA + [item.id, item.area, PROTECOES_ARMADURA.indexOf(item.protege_contra),
        item.peso_kg, item.pp_max, item.penalidade_destreza, item.penalidade_movimento,
        item.penalidade_percepcao, item.item_maior_defesa_aprimorada ? 1 : 0].join('|');
}

export function codificarExcluida(id) {
    return PREFIXO_ARMADURA + 'excluida|' + id;
}

// Lê um registro do cadastro compartilhado; devolve null se não for armadura.
export function decodificarArmadura(dados) {
    if (!dados?.nome || typeof dados.dano !== 'string' || !dados.dano.startsWith(PREFIXO_ARMADURA)) return null;
    const partes = dados.dano.slice(PREFIXO_ARMADURA.length).split('|');
    if (partes[0] === 'excluida') return { nome: dados.nome, excluida: true, id: Number(partes[1]) || 0 };
    const [id, area, protege, peso, pp, des, mov, per, maior] = partes;
    const item = {
        id: Number(id), nome: dados.nome, area,
        protege_contra: PROTECOES_ARMADURA[Number(protege)] || PROTECOES_ARMADURA[0],
        peso_kg: Number(peso), pp_max: Number(pp),
        penalidade_destreza: Number(des) || 0, penalidade_movimento: Number(mov) || 0,
        penalidade_percepcao: Number(per) || 0,
        item_maior_defesa_aprimorada: maior === '1', personalizada: true
    };
    if (!Number.isSafeInteger(item.id) || item.id < 1000 || !AREAS_ARMADURA.some(([valor]) => valor === area) ||
        !Number.isFinite(item.peso_kg) || !Number.isSafeInteger(item.pp_max) || item.pp_max <= 0) return null;
    item.penalidade_texto = textoPenalidades(item);
    return item;
}
