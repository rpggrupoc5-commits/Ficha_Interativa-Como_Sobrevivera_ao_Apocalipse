export const SAUDE_ID_VENENO = '__estado_envenenado__';
export const SAUDE_ID_DOENTE = '__estado_doente__';

export const ATRIBUTOS_BASE = ['forca', 'destreza', 'constituicao', 'inteligencia', 'percepcao', 'vontade', 'carisma', 'movimentacao'];
export const ATRIBUTOS_DERIVADOS = ['forca-acao', 'destreza-acao', 'esquiva'];

export function estadoPontosVida(atual, maximo) {
    const limite = Number(maximo);
    const vida = String(atual ?? '').trim() === '' ? NaN : Number(atual);
    if (!Number.isFinite(limite) || limite <= 0 || !Number.isFinite(vida)) {
        return { classe: 'pv-status-sem-dados', rotulo: 'PV NÃO DEFINIDO', percentual: null,
            detalhe: limite > 0 ? 'Informe o PV atual' : 'Informe o PV máximo', ferimentos: null };
    }
    const proporcao = Math.max(0, Math.min(vida, limite)) / limite;
    const percentual = Math.round(proporcao * 100);
    const detalhe = percentual + '% dos PV';
    if (proporcao > .75) return { classe: 'pv-status-bem', rotulo: 'BEM', percentual, detalhe, ferimentos: null };
    if (proporcao > .5) return { classe: 'pv-status-atencao', rotulo: 'ATENÇÃO', percentual, detalhe, ferimentos: null };
    if (proporcao > .25) return { classe: 'pv-status-cuidado', rotulo: 'CUIDADO', percentual, detalhe,
        ferimentos: { nome: 'Cuidado', atributos: -1, movimento: -1 } };
    return { classe: 'pv-status-perigo', rotulo: 'PERIGO', percentual, detalhe,
        ferimentos: { nome: 'Perigo', atributos: -3, movimento: -2 } };
}

export function configuracaoEstadoSaude(condicao) {
    const atributo = condicao?.atributoGrave;
    if (condicao?.intensidade === 'grave') {
        if (condicao.id === SAUDE_ID_VENENO) return 'grave';
        if (atributo === 'inteligencia' || atributo === 'vontade') return atributo;
    }
    return 'leve';
}

export function ajustarEstadoSaude(condicoes, estado, alteracao) {
    const anterior = condicoes.find(condicao => condicao?.id === estado.id);
    const ativo = alteracao.ativo ?? (anterior != null && anterior.ativo !== false);
    if (!anterior && !ativo) return condicoes;
    const configuracao = alteracao.configuracao ?? configuracaoEstadoSaude(anterior);
    const dados = { ...anterior, id: estado.id, nome: estado.nome, efeitos: anterior?.efeitos || [],
        intensidade: configuracao === 'leve' ? 'leve' : 'grave' };
    delete dados.ativo;
    delete dados.atributoGrave;
    if (!ativo) dados.ativo = false;
    if (configuracao === 'inteligencia' || configuracao === 'vontade') dados.atributoGrave = configuracao;
    return anterior ? condicoes.map(condicao => condicao === anterior ? dados : condicao) : [...condicoes, dados];
}

function efeitosCondicao(condicao) {
    const configuracao = configuracaoEstadoSaude(condicao);
    if (condicao.id === SAUDE_ID_VENENO) {
        return configuracao === 'grave'
            ? ['Envenenado grave', { destreza: -2, constituicao: -2, movimentacao: -1 }]
            : ['Envenenado leve', { destreza: -1, percepcao: -1 }];
    }
    if (condicao.id === SAUDE_ID_DOENTE) {
        return configuracao === 'leve'
            ? ['Doente leve', { forca: -1, constituicao: -1 }]
            : ['Doente grave', { forca: -2, constituicao: -2, [configuracao]: -1, movimentacao: -1 }];
    }
    return [condicao.nome || 'Condição de saúde', null];
}

function valorNumerico(valor) {
    if (String(valor ?? '').trim() === '') return null;
    const numero = Number(valor);
    return Number.isFinite(numero) ? numero : null;
}

function total(efeitos) {
    return efeitos.reduce((soma, efeito) => soma + efeito.valor, 0);
}

function resultado(base, efeitos) {
    const ajuste = total(efeitos);
    return { base, efeitos, ajuste, final: base === null ? null : base + ajuste };
}

function comLimite(base, efeitos, limitar, origem) {
    if (base === null) return resultado(base, efeitos);
    const final = base + total(efeitos);
    const correcao = limitar(final) - final;
    return resultado(base, correcao ? [...efeitos, { origem, valor: correcao }] : efeitos);
}

const maximoAcao = valor => Math.min(30, valor);

export function calcularSaudeFicha({ bases, pvAtual, pvMaximo, condicoes = [], esquivaAprimorada = false, defesaAprimorada = false, efeitosEquipados = [], efeitosTalentos = [] }) {
    const estado = estadoPontosVida(pvAtual, pvMaximo);
    const ids = [...ATRIBUTOS_BASE, ...ATRIBUTOS_DERIVADOS];
    const efeitos = Object.fromEntries(ids.map(id => [id, []]));
    if (estado.ferimentos) {
        const { nome, movimento, atributos } = estado.ferimentos;
        for (const id of ATRIBUTOS_BASE) {
            efeitos[id].push({ origem: 'Ferimentos (' + nome + ')', valor: id === 'movimentacao' ? movimento : atributos });
        }
    }
    for (const condicao of condicoes) {
        if (!condicao || condicao.ativo === false) continue;
        const [origem, oficiais] = efeitosCondicao(condicao);
        const lista = oficiais
            ? Object.entries(oficiais).map(([atributo, valor]) => ({ atributo, valor })) : condicao.efeitos || [];
        for (const efeito of lista) {
            const valor = Number(efeito?.valor);
            if (Object.hasOwn(efeitos, efeito?.atributo) && Number.isFinite(valor) && valor !== 0) {
                efeitos[efeito.atributo].push({ origem, valor });
            }
        }
    }
    for (const { atributo, valor, origem } of [...efeitosTalentos, ...efeitosEquipados]) {
        if (Object.hasOwn(efeitos, atributo) && Number.isFinite(valor) && valor !== 0) {
            efeitos[atributo].push({ origem, valor });
        }
    }

    const atributos = Object.fromEntries(ATRIBUTOS_BASE.map(id => [id, resultado(valorNumerico(bases[id]), efeitos[id])]));
    atributos.movimentacao = comLimite(valorNumerico(bases.movimentacao ?? 6), efeitos.movimentacao,
        valor => Math.max(0, valor), 'Mínimo de 0 Movimento');

    for (const id of ['forca', 'destreza']) {
        const { base, final, ajuste } = atributos[id];
        const acaoBase = base === null ? null : maximoAcao(base) * 3;
        const efeitosAcao = efeitos[id].map(efeito => ({ ...efeito, valor: efeito.valor * 3 }));
        const correcao = base === null ? 0 : (maximoAcao(final) - maximoAcao(base) - ajuste) * 3;
        if (correcao) efeitosAcao.push({ origem: 'Teto de 30 no atributo usado na AÇÃO%', valor: correcao });
        const idAcao = id + '-acao';
        atributos[idAcao] = resultado(acaoBase, [...efeitosAcao, ...efeitos[idAcao]]);
    }

    function reacao(aprimorada, ajustesDiretos) {
        const origem = atributos[aprimorada ? 'destreza-acao' : 'destreza'];
        const fator = aprimorada ? .5 : 1;
        const efeitosReacao = [
            ...origem.efeitos.map(efeito => ({ ...efeito, valor: efeito.valor * fator })), ...ajustesDiretos
        ];
        return comLimite(origem.base === null ? null : origem.base * fator, efeitosReacao,
            valor => Math.max(0, Math.min(100, valor)), 'Limite de 0% a 100%');
    }
    atributos.esquiva = reacao(esquivaAprimorada, efeitos.esquiva);
    atributos.defesa = reacao(defesaAprimorada, []);
    return { estado, atributos };
}
