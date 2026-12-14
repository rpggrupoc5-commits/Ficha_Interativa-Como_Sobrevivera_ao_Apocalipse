export const FAMILIAS_ARSENAL = [
    { id: 1, nome: 'Pistolas e Revólveres', semTreino: 10, tipo: 'fogo' },
    { id: 2, nome: 'Submetralhadoras', semTreino: 10, tipo: 'fogo' },
    { id: 3, nome: 'Espingardas', semTreino: 15, tipo: 'fogo' },
    { id: 4, nome: 'Carabinas e Rifles de Caça', semTreino: 10, tipo: 'fogo' },
    { id: 5, nome: 'Rifles de Precisão', semTreino: 20, tipo: 'fogo' },
    { id: 6, nome: 'Fuzis', semTreino: 15, tipo: 'fogo' },
    { id: 7, nome: 'Metralhadoras', semTreino: 20, tipo: 'fogo' },
    { id: 8, nome: 'Lança-Granadas', semTreino: 20, tipo: 'fogo' },
    { id: 9, nome: 'Lança-Mísseis', semTreino: 25, tipo: 'fogo' },
    { id: 13, nome: 'Arremesso', semTreino: 10, comTreino: 5, tipo: 'branca' },
    { id: 18, nome: 'Armas brancas', semTreino: 10, comTreino: 5, tipo: 'branca' }
];

export function ajusteTreinamentoAtaque(id, talentos = []) {
    const familia = id === 17 ? { id, semTreino: 10, comTreino: 5 } : FAMILIAS_ARSENAL.find(item => item.id === id);
    if (!familia) return { treinado: false, ajuste: 0 };
    const treinado = talentos.some(registro => registro.talentoId === id);
    return { treinado, ajuste: treinado ? familia.comTreino || 0 : -familia.semTreino };
}

export function calcularAtaqueArsenal(arma, atributos, talentos, extra = 0, inspirado = false) {
    const familia = FAMILIAS_ARSENAL.find(item => item.id === arma.familiaAtaque && item.tipo === arma.tipo);
    const atributo = arma.tipo === 'fogo' || arma.atributoAtaque === 'destreza' ? 'destreza' : 'forca';
    const base = atributos[atributo + '-acao']?.final;
    const { treinado, ajuste } = ajusteTreinamentoAtaque(familia?.id, talentos);
    const inspiracao = inspirado ? 5 - Math.max(0, ajuste) : 0;
    const chance = Number.isFinite(base) ? Math.min(100, Math.max(0, Math.floor(base) + ajuste + extra + inspiracao)) : null;
    const custo = String(arma.movimentosGastos ?? '').trim() === '' ? NaN : Number(arma.movimentosGastos);
    return { familia, atributo, base, treinado, ajuste, inspiracao, chance,
        movimento: Number.isSafeInteger(custo) && custo >= 0 ? custo : null,
        municao: arma.usaMunicao ? 1 : 0
    };
}

export function validarRecursosAtaque(perfil, movimento, municao) {
    if (!perfil.familia) return 'Escolha a família da arma para configurar o ataque.';
    if (perfil.movimento === null) return 'Informe os movimentos gastos por ataque. Use 0 se não houver custo.';
    if (!perfil.semTeste && perfil.chance === null) return 'Preencha o atributo usado no ataque.';
    if (perfil.movimento > movimento) return 'Pontos de Movimentação insuficientes.';
    if (perfil.municao > municao) return 'A arma está sem munição.';
    return '';
}

const REGRAS_RAJADA = new Map([
    [2, { movimento: 4, municao: 5, lados: 4, area: '6 × 6' }],
    [7, { movimento: 6, municao: 10, lados: 6, area: '9 × 9' }]
]);

export function modosEspeciaisArsenal(arma, talentos = []) {
    const familia = FAMILIAS_ARSENAL.find(item => item.id === arma.familiaAtaque);
    if (arma.tipo !== 'fogo' || familia?.tipo !== 'fogo' || !ajusteTreinamentoAtaque(familia.id, talentos).treinado) return {};
    const temTalento = id => talentos.some(item => item.talentoId === id);
    const modos = {};
    if (arma.usaMunicao && temTalento(10) && REGRAS_RAJADA.has(familia.id)) modos.rajada = REGRAS_RAJADA.get(familia.id);
    if (temTalento(11)) modos.cobertura = { movimento: 2, municao: 0, semTeste: true };
    return modos;
}

export function perfilJogadaArsenal(arma, atributos, talentos, modo = 'normal', extra = 0, inspirado = false) {
    const perfil = calcularAtaqueArsenal(arma, atributos, talentos, extra, inspirado);
    if (modo === 'normal') return perfil;
    const especial = modosEspeciaisArsenal(arma, talentos)[modo];
    return especial ? { ...perfil, ...especial } : null;
}

export function distribuirRajada(rajada, alvos) {
    const nomes = new Set();
    let usados = 0;
    if (!Array.isArray(alvos) || !alvos.length || alvos.length > rajada.municao) throw new Error('Informe os alvos atingidos.');
    const grupos = alvos.map(alvo => {
        const nome = String(alvo.nome || '').trim().slice(0, 24);
        const chave = nome.toLocaleLowerCase('pt-BR');
        const tiros = Number(alvo.tiros);
        if (!nome || nomes.has(chave)) throw new Error('Informe um nome diferente para cada alvo.');
        const limite = alvo.estrutura ? rajada.municao : 3;
        if (!Number.isInteger(tiros) || tiros < 1 || tiros > limite) {
            throw new Error(alvo.estrutura ? 'Confira os tiros atribuídos à estrutura.' : 'Cada criatura pode receber até 3 tiros.');
        }
        usados += tiros;
        nomes.add(chave);
        const dados = tiros * 2;
        const formula = dados > 10 ? '10d' + rajada.lados + '+' + (dados - 10) + 'd' + rajada.lados : dados + 'd' + rajada.lados;
        return { nome, tiros, formula };
    });
    if (usados > rajada.municao) throw new Error('A distribuição excede os tiros da rajada.');
    return { grupos, formula: grupos.map(grupo => grupo.formula).join(' '), semDestino: rajada.municao - usados };
}
