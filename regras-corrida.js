// Regra de Correr do Livro de Regras SIGLAS-v5 (26/12/2026).
// Quadrados da corrida = Movimentação restante × 2 (+2 com o talento Corrida).
// Ao começar a correr, a Movimentação restante da rodada é consumida e vira
// quadrados; cada ação feita correndo subtrai seu custo de Movimentação dos
// quadrados restantes (ex.: 12 − 1 − 2 = 9). Sem Corrida Aprimorada, só ações
// defensivas/não ofensivas; com ela e treinamento na arma usada, pode atacar
// com −10% na AÇÃO% e o custo do ataque subtrai dos quadrados.

export const TALENTO_CORRIDA = 103;
export const TALENTO_CORRIDA_APRIMORADA = 104;
export const PENALIDADE_ATAQUE_CORRENDO = -10;

const temTalento = (talentos, id) => (talentos || []).some(registro => registro.talentoId === id);

export function quadradosDaCorrida(movimentacaoRestante, talentos = []) {
    if (!Number.isSafeInteger(movimentacaoRestante) || movimentacaoRestante < 0) return null;
    return movimentacaoRestante * 2 + (temTalento(talentos, TALENTO_CORRIDA) ? 2 : 0);
}

// Iniciar a corrida é ação da própria vez: a entrada precisa estar no grupo
// da vez atual (fila[0] — empatados agem juntos, então todos podem correr).
// Esquiva/Teste de Defesa seguem reações fora da vez durante a corrida.
export function motivoIniciarCorrida(estado, entradaId) {
    if (!estado?.rodada || !entradaId) return 'A corrida acontece durante a rodada do combate.';
    if (!(estado.fila?.[0] || []).includes(entradaId)) {
        return 'Correr só na sua vez na iniciativa. Aguarde sua vez para começar a correr.';
    }
    return '';
}

export function iniciarCorrida({ maximo, gastos = 0, talentos = [], combateId, rodada, naVez = true }) {
    if (!naVez) throw new Error('Correr só na sua vez na iniciativa. Aguarde sua vez para começar a correr.');
    if (!Number.isFinite(maximo) || maximo < 0) throw new Error('Preencha a Movimentação da ficha.');
    if (!Number.isSafeInteger(gastos) || gastos < 0) throw new Error('Gasto de Movimentação inválido.');
    const restante = Math.max(0, Math.floor(maximo) - gastos);
    if (restante < 1) throw new Error('Sem Movimentação restante para correr.');
    if (!combateId || !Number.isSafeInteger(rodada) || rodada < 1) {
        throw new Error('A corrida acontece durante a rodada do combate.');
    }
    const total = quadradosDaCorrida(restante, talentos);
    return {
        movimentoGasto: Math.floor(maximo),
        corrida: { combateId, rodada, total, restantes: total, ativa: true, gastosAntes: gastos, disponivelInicial: restante, bonus: total - restante * 2 }
    };
}

export function corridaAtiva(ficha, combateId, rodada) {
    const corrida = ficha?.corrida;
    if (corrida?.ativa !== true || corrida.combateId !== combateId || corrida.rodada !== rodada) return null;
    if (!Number.isSafeInteger(corrida.total) || !Number.isSafeInteger(corrida.restantes) || corrida.restantes <= 0 || corrida.restantes > corrida.total) return null;
    return corrida;
}

export function descontarDaCorrida(corrida, custo, acao = 'ação') {
    if (!corrida?.ativa) throw new Error('O personagem não está correndo.');
    if (!Number.isSafeInteger(custo) || custo < 0) throw new Error('Informe um custo válido para a ' + acao + '.');
    if (custo > corrida.restantes) {
        throw new Error('Quadrados de corrida insuficientes para a ' + acao +
            ' (restam ' + corrida.restantes + ', custa ' + custo + ').');
    }
    const restantes = corrida.restantes - custo;
    return { ...corrida, restantes, ativa: restantes > 0 };
}

export function encerrarCorrida(corrida) {
    return corrida ? { ...corrida, restantes: 0, ativa: false } : null;
}

// familiaId é o talento de treinamento da arma usada (1–9 fogo, 13 arremesso,
// 17 desarmado, 18 armas brancas). Retorna '' quando o ataque correndo é
// permitido, ou o motivo visível do bloqueio.
export function motivoAtaqueCorrendo(corrida, talentos = [], familiaId) {
    if (!corrida?.ativa) return '';
    if (!temTalento(talentos, TALENTO_CORRIDA_APRIMORADA)) {
        return 'Correndo: só ações defensivas ou não ofensivas. Para atacar correndo, adquira Corrida Aprimorada.';
    }
    if (!temTalento(talentos, familiaId)) {
        return 'Corrida Aprimorada exige treinamento/perícia na arma usada para atacar correndo.';
    }
    return '';
}

export const AVISO_VEZ_PASSOU = 'Sua vez já passou. A ação não foi realizada.';

// Uma entrada pode aparecer de novo na mesma rodada depois de atrasar.
export function marcaDaVez(estado, fichaId) {
    const entrada = estado?.entradas.find(item => item.membros.includes(fichaId));
    if (!entrada || !estado.fila[0]?.includes(entrada.id)) return '';
    return JSON.stringify([estado.rodada, entrada.id, estado.ordemVisitada.includes(entrada.id)]);
}

export function conferirVez(estado, fichaId, marca) {
    if (marca && marca !== marcaDaVez(estado, fichaId)) throw new Error(AVISO_VEZ_PASSOU);
}

export function ajusteCorrendo(corrida, modo) {
    return corrida?.ativa && modo !== 'cobertura' ? PENALIDADE_ATAQUE_CORRENDO : 0;
}

export function saldoParaAcao(corrida, movimento) {
    return corrida?.ativa ? corrida.restantes : movimento;
}

export function gastoInspiracao(corrida, disponivel, gastos, custo) {
    if (corrida) return { corrida: descontarDaCorrida(corrida, custo, 'inspiração') };
    if (disponivel < custo) throw new Error('Pontos de Movimentação insuficientes.');
    return { movimentoGasto: gastos + custo };
}

// Corridas iniciadas antes desta versão não gravavam o gasto anterior.
function origemCorrida(corrida, ficha) {
    const bonus = corrida.bonus ?? (temTalento(ficha.talentosAdquiridos, TALENTO_CORRIDA) ? 2 : 0);
    const gastosAntes = corrida.gastosAntes ?? Math.max(0, ficha.movimentoGasto - (corrida.total - bonus) / 2);
    const disponivelInicial = corrida.disponivelInicial ?? (corrida.total - bonus) / 2;
    return { bonus, gastosAntes, disponivelInicial };
}

export function recalcularCorrida(corrida, ficha, maximo) {
    if (!corrida?.ativa || !Number.isFinite(maximo)) return corrida;
    const { bonus, gastosAntes, disponivelInicial } = origemCorrida(corrida, ficha);
    const usados = corrida.total - corrida.restantes;
    const base = Math.max(0, Math.floor(maximo) - gastosAntes);
    const total = 2 * base + bonus;
    const restantes = Math.max(0, total - usados);
    return { ...corrida, gastosAntes, disponivelInicial, bonus, total, restantes, ativa: restantes > 0 };
}

export function finalizarCorrida(corrida, ficha, maximo) {
    if (!Number.isFinite(maximo)) throw new Error('Preencha a Movimentação da ficha.');
    const { gastosAntes, disponivelInicial } = origemCorrida(corrida, ficha);
    const devolucao = Math.min(disponivelInicial, Math.floor(corrida.restantes / 2));
    const movimentoGasto = Math.max(gastosAntes, Math.floor(maximo) - devolucao);
    return { corrida: encerrarCorrida(corrida), movimentoGasto };
}

export function estimarAtaque(base, ajuste, corrida) {
    const normal = Math.floor(base) + ajuste;
    const penalidade = ajusteCorrendo(corrida, 'normal');
    const chance = Math.max(0, Math.min(100, normal + penalidade));
    const texto = chance + '%' + (penalidade ? ' (' + normal + '% − 10% correndo)' : '');
    return { chance, texto, penalidade };
}
