export function iniciativa(destreza, dado) {
    if (!Number.isFinite(destreza) || !Number.isInteger(dado) || dado < 1 || dado > 20) {
        throw new Error('A iniciativa exige Destreza atual e um resultado de D20.');
    }
    return destreza + dado;
}

export function detectarPerigo({ percepcao, dado, dificuldade }) {
    if (!Number.isFinite(dificuldade)) throw new Error('Informe a Dificuldade.');
    const total = iniciativa(percepcao, dado);
    return { total, dificuldade, percebeu: total >= dificuldade };
}

export function agruparIniciativas(participantes, valor = 'iniciativa') {
    const grupos = new Map();
    for (const participante of [...participantes].sort((a, b) => b[valor] - a[valor])) {
        const resultado = participante[valor];
        if (!grupos.has(resultado)) grupos.set(resultado, []);
        grupos.get(resultado).push(participante.id);
    }
    return [...grupos.values()];
}

export function ordemDaRodada(ordem, participantes, rodada) {
    if (rodada !== 1) return ordem.map(grupo => [...grupo]);
    const porId = new Map(participantes.map(item => [item.id, item]));
    return [true, false].flatMap(prioritarios => ordem.map(grupo =>
        grupo.filter(id => Boolean(porId.get(id)?.emboscador) === prioritarios)).filter(grupo => grupo.length));
}

export function desempatarGrupo(ordem, grupo, rolagens) {
    const ids = new Set(grupo);
    if (ids.size < 2 || rolagens.length !== ids.size || new Set(rolagens.map(item => item.id)).size !== ids.size ||
        rolagens.some(item => !ids.has(item.id) || !Number.isFinite(item.iniciativa))) {
        throw new Error('Role somente para os participantes empatados.');
    }
    const alvos = ordem.find(entrada => entrada.some(id => ids.has(id)));
    if (!alvos || alvos.length !== ids.size || alvos.some(id => !ids.has(id))) throw new Error('O empate mudou.');
    return ordem.flatMap(entrada => entrada === alvos ? agruparIniciativas(rolagens) : [entrada]);
}

export function inserirIniciativa(ordem, participantes, novo) {
    if (participantes.some(item => item.id === novo.id)) throw new Error('O participante já está na ordem.');
    const valores = new Map(participantes.map(item => [item.id, item.iniciativa]));
    const resultado = ordem.map(grupo => [...grupo]);
    const anterior = resultado.findIndex(grupo => valores.get(grupo[0]) < novo.iniciativa);
    const iguais = resultado.filter(grupo => valores.get(grupo[0]) === novo.iniciativa);
    if (iguais.length === 1) iguais[0].push(novo.id);
    else resultado.splice(anterior === -1 ? resultado.length : anterior, 0, [novo.id]);
    return resultado;
}

export function adiarParticipante(fila, atual, destino) {
    if (!fila[0]?.includes(atual) || !fila.slice(1).some(grupo => grupo.includes(destino))) {
        throw new Error('Escolha um participante que ainda vai agir nesta rodada.');
    }
    return fila.flatMap((grupo, indice) => {
        if (indice === 0) {
            const restantes = grupo.filter(id => id !== atual);
            return restantes.length ? [restantes] : [];
        }
        return grupo.includes(destino) ? [grupo, [atual]] : [grupo];
    });
}

export function custoMovimentacao({ maximo, gastos = 0, custo, rodada, surpreendido, acao, defesaNaSurpresa = 0 }) {
    const surpresa = rodada === 1 && surpreendido;
    if (surpresa && acao === 'esquiva') throw new Error('O personagem surpreendido não pode esquivar na primeira rodada.');
    if (!Number.isFinite(maximo) || maximo < 0) throw new Error('Preencha a Movimentação da ficha.');
    if (!Number.isSafeInteger(custo) || custo < 0) throw new Error('Informe um custo de Movimentação válido.');
    const defesaAdiada = surpresa && acao === 'defesa';
    const usado = defesaAdiada ? defesaNaSurpresa : gastos;
    if (custo > Math.max(0, maximo - usado)) throw new Error('Pontos de Movimentação insuficientes.');
    return {
        gastos: defesaAdiada ? gastos : gastos + custo,
        defesaNaSurpresa: defesaAdiada ? defesaNaSurpresa + custo : defesaNaSurpresa
    };
}

export function reporMovimentacaoDaRodada(maximo, defesaNaSurpresa = 0) {
    if (!Number.isFinite(maximo) || maximo < 0) throw new Error('Preencha a Movimentação da ficha.');
    const gastos = Math.min(maximo, defesaNaSurpresa);
    return { gastos, restante: maximo - gastos, defesaNaSurpresa: 0 };
}

export function iniciativaDoGrupo(membros, dado) {
    if (!membros.length) throw new Error('Selecione pelo menos um integrante para o grupo.');
    if (new Set(membros.map(membro => membro.id)).size !== membros.length) {
        throw new Error('Cada integrante deve aparecer uma única vez no grupo.');
    }
    if (membros.some(membro => !Number.isFinite(membro.destreza))) {
        throw new Error('Todos os integrantes precisam ter Destreza atual definida.');
    }
    return iniciativa(Math.min(...membros.map(membro => membro.destreza)), dado);
}

export function criarCombateDeIniciativa() {
    return { rodada: 0, entradas: [], ordem: [], fila: [], agiram: [], ordemVisitada: [], empatesPendentes: [] };
}

export function inscreverIniciativa(estado, entrada) {
    const membros = new Set(entrada.membros);
    if (!entrada.id || !entrada.membros.length || membros.size !== entrada.membros.length ||
        !Number.isFinite(entrada.iniciativa) ||
        estado.entradas.some(item => item.id === entrada.id || item.membros.some(id => membros.has(id)))) {
        throw new Error('A entrada de iniciativa deve ter integrantes únicos e um resultado válido.');
    }

    const entradas = [...estado.entradas, entrada];
    const ordem = inserirIniciativa(estado.ordem, estado.entradas, entrada);
    if (!estado.rodada || !estado.fila.length) return { ...estado, entradas, ordem };

    const ordenada = ordemDaRodada(ordem, entradas, estado.rodada);
    const posicao = ordenada.findIndex(grupo => grupo.includes(entrada.id));
    const visitados = new Set(estado.ordemVisitada);
    const posicaoEmAndamento = ordenada.findIndex(grupo => grupo.some(id => estado.fila[0].includes(id)));
    if (posicao < 0 || (posicaoEmAndamento >= 0 && posicao < posicaoEmAndamento) || ordenada[posicao].some(id => visitados.has(id)) ||
        ordenada.slice(posicao + 1).some(grupo => grupo.some(id => visitados.has(id)))) {
        return { ...estado, entradas, ordem };
    }

    const fila = estado.fila.map(grupo => [...grupo]);
    const seguinte = fila.findIndex(grupo => {
        const posicaoSeguinte = ordenada.findIndex(item => item.some(id => grupo.includes(id)));
        return posicaoSeguinte >= posicao;
    });
    if (seguinte >= 0 && fila[seguinte].some(id => ordenada[posicao].includes(id))) {
        fila[seguinte].push(entrada.id);
    } else {
        fila.splice(seguinte < 0 ? fila.length : seguinte, 0, [entrada.id]);
    }
    const empatesPendentes = estado.empatesPendentes.map(grupo =>
        grupo.some(id => ordenada[posicao].includes(id)) ? [...grupo, entrada.id] : grupo);
    return { ...estado, entradas, ordem, fila, empatesPendentes };
}

export function iniciarRodada(estado) {
    if (estado.fila.length) throw new Error('Ainda há participantes na rodada atual.');
    if (!estado.entradas.length) throw new Error('Registre pelo menos uma iniciativa antes de iniciar a rodada.');
    const rodada = estado.rodada + 1;
    const filaInicial = ordemDaRodada(estado.ordem, estado.entradas, rodada);
    const perdidos = new Set(rodada === 1 ? estado.entradas.filter(entrada => entrada.surpreendido).map(entrada => entrada.id) : []);
    const fila = filaInicial.map(grupo => grupo.filter(id => !perdidos.has(id))).filter(grupo => grupo.length);
    return {
        ...estado, rodada, fila, agiram: [...perdidos], ordemVisitada: [],
        empatesPendentes: rodada === 1 ? [] : estado.ordem.filter(grupo => grupo.length > 1)
    };
}

export function avancarVez(estado) {
    const [atual, ...fila] = estado.fila;
    if (!atual) throw new Error('A rodada terminou. Inicie a próxima rodada.');
    if (estado.empatesPendentes.some(grupo => grupo.some(id => atual.includes(id)))) {
        throw new Error('Role o desempate deste grupo antes de avançar.');
    }
    return { ...estado, fila, agiram: [...estado.agiram, ...atual],
        ordemVisitada: [...new Set([...estado.ordemVisitada, ...atual])] };
}

export function adiarVez(estado, atual, destino) {
    if (estado.ordemVisitada.includes(atual)) throw new Error('Este participante já adiou a vez nesta rodada.');
    const fila = adiarParticipante(estado.fila, atual, destino);
    if (estado.empatesPendentes.some(grupo => grupo.includes(atual))) throw new Error('Resolva o empate antes de atrasar.');
    return { ...estado, fila, ordemVisitada: [...new Set([...estado.ordemVisitada, atual])] };
}

export function resolverEmpateDaVez(estado, rolagens) {
    const agora = estado.fila[0] || [];
    const grupo = estado.empatesPendentes.find(item => item.some(id => agora.includes(id)));
    if (!grupo || grupo.some(id => !agora.includes(id))) throw new Error('Não há empate pendente nesta vez.');
    const ordem = desempatarGrupo(estado.ordem, grupo, rolagens);
    const fila = [...agruparIniciativas(rolagens), ...estado.fila.slice(1)];
    return { ...estado, ordem, fila, empatesPendentes: estado.empatesPendentes.filter(item => item !== grupo) };
}


export function registrarDesempateDaVez(estado, id, total) {
    const empatados = estado.empatesPendentes.find(grupo => grupo.includes(id) && estado.fila[0]?.includes(id));
    if (!empatados || !Number.isFinite(total)) throw new Error('Não há desempate disponível para este participante.');
    const resultados = estado.resultadosDesempate || {};
    if (Object.hasOwn(resultados, id)) throw new Error('Este participante já rolou o desempate.');
    const proximo = { ...resultados, [id]: total };
    if (empatados.some(participante => !Object.hasOwn(proximo, participante))) return { ...estado, resultadosDesempate: proximo };
    const resolvido = resolverEmpateDaVez(estado, empatados.map(id => ({ id, iniciativa: proximo[id] })));
    return { ...resolvido, resultadosDesempate: {} };
}

const camposDeOrdem = ['ordem', 'fila', 'empatesPendentes'];

export function gravarOrdemDeIniciativa(estado) {
    const surpreendidos = estado.entradas.filter(item => item.surpreendido).flatMap(item => item.membros);
    const dados = { ...estado, surpreendidos };
    for (const campo of camposDeOrdem) dados[campo] = estado[campo].map(ids => ({ ids }));
    return dados;
}

export function lerOrdemDeIniciativa(dados) {
    if (!dados) return null;
    const { surpreendidos, ...estado } = dados;
    for (const campo of camposDeOrdem) estado[campo] = dados[campo].map(grupo => grupo.ids);
    return estado;
}
