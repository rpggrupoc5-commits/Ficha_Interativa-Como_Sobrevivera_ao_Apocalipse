// A interface lê a fila efetiva, inclusive atrasos, surpresa e grupos.
export function resumirVez(estado, nome, elenco, movimento) {
    const { fila, entradas, rodada, agiram, empatesPendentes } = estado;
    const inscritos = new Set(entradas.flatMap(item => item.membros));
    const aguardando = elenco.filter(item => !inscritos.has(item.id));
    const atual = fila[0] || [];
    const desempatando = empatesPendentes.some(grupo => grupo.some(id => atual.includes(id)));
    const porId = new Map(entradas.map(item => [item.id, item]));
    const nomes = grupo => grupo?.map(id => nome(porId.get(id))).join(' e ') || '';
    const passaram = agiram.filter(id => !(rodada === 1 && porId.get(id)?.surpreendido)).length;
    const semRegistro = atual.flatMap(id => porId.get(id).membros)
        .filter(id => !(movimento.get(id)?.gasto > 0))
        .map(id => elenco.find(item => item.id === id)?.nome || porId.get(id)?.nome || 'Participante');
    const acao = !fila.length ? 'iniciar' : desempatando ? 'desempatar' : fila.length === 1 ? 'encerrar' : 'passar';
    return {
        acao, aguardando, semRegistro, atual: nomes(atual), proximo: nomes(fila[1]),
        numero: passaram + (atual.length ? 1 : 0), total: passaram + fila.flat().length,
        titulo: {
            iniciar: 'Iniciar rodada ' + (rodada + 1),
            passar: 'Passar a vez para ' + nomes(fila[1]),
            encerrar: 'Encerrar rodada ' + rodada,
            desempatar: 'Desempatar a vez'
        }[acao]
    };
}

// O comando confirmado pertence a esta versão da fila. Não reinterpretar
// um clique antigo como início de rodada durante uma repetição da transação.
export function chaveDaVez(estado) {
    return JSON.stringify([estado.rodada, estado.fila, estado.ordem, estado.empatesPendentes,
        estado.entradas.map(item => item.membros), estado.resultadosDesempate]);
}

export function validarEtapa(estado, chave, acao) {
    const n = estado.fila.length;
    if (chave !== chaveDaVez(estado) || !({ iniciar: n === 0, encerrar: n === 1, passar: n > 1,
        desempatar: n > 0 })[acao]) throw new Error('A fila mudou. Confira a vez antes de continuar.');
}

export function avisoDaVez(resumo) {
    if (resumo.acao === 'desempatar') return '';
    const avisos = [];
    if (resumo.aguardando.length) avisos.push('Fora da fila: ' + resumo.aguardando.map(i => i.nome).join(', ') + '.');
    if (resumo.semRegistro.length) avisos.push('Sem gasto de Movimentação registrado: ' +
        resumo.semRegistro.join(', ') + '. Já terminou de agir?');
    return avisos.length ? avisos.join(' ') + ' ' + resumo.titulo + '?' : '';
}
