import { chaveMunicao, oficial, danoPorTiros } from './municoes.js';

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
    const inspiracao = inspirado ? 5 : 0;
    const chance = Number.isFinite(base) ? Math.min(100, Math.max(0, Math.floor(base) + ajuste + extra + inspiracao)) : null;
    return { familia, atributo, base, treinado, ajuste, inspiracao, chance,
        movimento: custoAtaqueNormalArsenal(arma),
        municao: arma.usaMunicao ? 1 : 0
    };
}

export function custoAtaqueNormalArsenal(arma) {
    if (arma.tipo === 'fogo' && arma.familiaAtaque === 8) return 5;
    if (arma.tipo === 'fogo' && arma.familiaAtaque === 9) return 6;
    const valor = String(arma.movimentosGastos ?? '').trim() === '' ? NaN : Number(arma.movimentosGastos);
    return Number.isSafeInteger(valor) && valor >= 0 ? valor : null;
}

export function validarRecursosAtaque(perfil, movimento, municao) {
    if (perfil.requisito) return perfil.requisito;
    if (!perfil.familia) return 'Escolha a família da arma para configurar o ataque.';
    if (perfil.movimento === null) return 'Informe os movimentos gastos por ataque. Use 0 se não houver custo.';
    if (!perfil.semTeste && perfil.chance === null) return 'Preencha o atributo usado no ataque.';
    if (perfil.movimento > movimento) return 'Pontos de Movimentação insuficientes.';
    if (perfil.municao > municao) return 'A arma está sem munição.';
    return '';
}

const fogo = (familia, nome, pente, limite, movimento, danos, area) =>
    ({ familia, nome, pente, limite, movimento, danos, area, usaMunicao: true });
const brancas = [
    ['faca', 'Faca', 2, '1d4'], ['canivete', 'Canivete', 2, '1d2'],
    ['soco-ingles', 'Soco-inglês', 2, '1+1d2'], ['estilingue', 'Estilingue', 4, '1d4', true],
    ['porrete', 'Porrete ou cacetete', 3, '1d6'], ['taco', 'Taco de beisebol', 3, '1d6+1'],
    ['remo', 'Remo de barco', 4, '1d4+1'], ['martelo', 'Martelo pequeno', 3, '1d6'],
    ['foice', 'Foice pequena', 3, '1d6'], ['facao', 'Facão', 3, '1d6+1'],
    ['machado-mao', 'Machado de mão', 3, '1d8'], ['espada-curta', 'Espada curta ou faca de combate', 3, '1d6+1'],
    ['lanca', 'Lança', 3, '1d6'], ['bastao', 'Bastão pesado', 3, '1d8'],
    ['correntes', 'Correntes', 4, '1d4'], ['arco-leve', 'Arco leve', 4, '1d6', true],
    ['besta-leve', 'Besta leve', 4, '1d6+1', true], ['mangual', 'Mangual', 4, '1d8+1'],
    ['espada-longa', 'Espada longa', 4, '1d10+1'], ['machado-bombeiro', 'Machado de bombeiro', 4, '1d10+1'],
    ['marreta', 'Marreta', 5, '1d10'], ['lanca-pesada', 'Lança pesada', 4, '1d8'],
    ['arco-pesado', 'Arco pesado', 4, '1d8', true], ['besta-pesada', 'Besta pesada', 4, '1d8+1', true],
    ['katana', 'Katana', 4, '1d10+1'], ['picareta', 'Picareta', 4, '1d8'],
    ['marreta-pesada', 'Marreta pesada', 5, '1d12'], ['motosserra-pequena', 'Motosserra pequena', 4, '3d4'],
    ['motosserra-grande', 'Motosserra grande', 5, '3d6']
];

export const MODELOS_ARMA = {
    pistola: fogo(1, 'Pistola ou revólver', [5, 17], [1, 3], 2, ['1d4', '1d6']),
    submetralhadora: fogo(2, 'Submetralhadora', [15, 25, 30], [5, 5], 4, ['2d4'], '6 × 6'),
    'espingarda-semiauto': fogo(3, 'Espingarda semiautomática', [1, 6], [1, 3], 3, ['3d6']),
    'espingarda-automatica': fogo(3, 'Espingarda automática', [6, 12], [3, 3], 5, ['3d6'], '4 × 4'),
    carabina: fogo(4, 'Carabina ou rifle de caça', [1, 25], [1, 3], 2, ['2d6', '2d8', '2d10']),
    'rifle-precisao': fogo(5, 'Rifle de precisão', [4, 10], [1, 1], 6, ['5d6']),
    'fuzil-semiauto': fogo(6, 'Fuzil semiautomático', [25, 45], [1, 3], 2, ['1d6+1']),
    'fuzil-automatico': fogo(6, 'Fuzil automático', [25, 45], [5, 5], 5, ['1d6+1'], '9 × 9'),
    metralhadora: fogo(7, 'Metralhadora', [100, 300], [10, 10], 6, ['2d6'], '9 × 9'),
    'lanca-granadas': fogo(8, 'Lança-Granadas', [1, 6], [1, 1], 5, ['5d4'], '4 × 4'),
    'lanca-misseis-1': fogo(9, 'Lança-Mísseis de 1 míssil', [1, 1], [1, 1], 6, ['5d6'], '9 × 9'),
    'lanca-misseis-4': fogo(9, 'Lança-Mísseis de 4 mísseis', [4, 4], [1, 1], 6, ['5d6'], '9 × 9'),
    ...Object.fromEntries(brancas.map(([id, nome, movimento, dano, usaMunicao = false]) =>
        [id, { familia: 18, nome, movimento, danos: [dano], usaMunicao }]))
};

export function normalizarTipoMunicao(valor) {
    return oficial(valor)?.nome || String(valor || '').trim();
}

export function faltasTabelaArsenal(arma, municao = oficial(arma.tipoMunicao)) {
    const modelo = MODELOS_ARMA[modeloArsenal(arma)];
    if (!modelo || (modelo.familia !== arma.familiaAtaque && !(modelo.familia === 18 && arma.familiaAtaque === 13))) return ['modelo'];
    const faltas = [];
    const danos = arma.usaMunicao && municao?.dano ? [municao.dano] : modelo.danos;
    if (!danos.includes(String(arma.dano).toLowerCase().replace(/\s/g, ''))) faltas.push('dano');
    if (String(arma.movimentosGastos).trim() === '' || Number(arma.movimentosGastos) !== modelo.movimento) faltas.push('Movimentação');
    if (modelo.usaMunicao !== arma.usaMunicao) faltas.push('uso de munição');
    if (arma.area && arma.area !== (modelo.area || '')) faltas.push('área');
    if (modelo.pente) {
        const [min, max] = modelo.pente;
        if (modelo.pente.length > 2 ? !modelo.pente.includes(arma.capacidade) : arma.capacidade < min || arma.capacidade > max) faltas.push('capacidade');
    }
    if (modelo.limite) {
        const [min, max] = modelo.limite;
        const limite = Number(arma.movimentosAtaque);
        if (limite < min || limite > max) faltas.push('limite por turno');
    }
    return faltas;
}

export function usosArmaTurno(arma, turno) {
    const marcouLimite = String(arma.movimentosAtaque ?? '').trim() !== '';
    const limite = marcouLimite ? Number(arma.movimentosAtaque) : null;
    const usados = (arma.turnoUso || '') === (turno || '') ? (arma.usosTurno || 0) : 0;
    return { usados, limite, restantes: limite === null ? null : Math.max(0, limite - usados) };
}

export function planejarAtaqueArsenal(arma, perfil, movimento, turno) {
    const erro = validarRecursosAtaque(perfil, movimento, arma.municao);
    if (erro) throw new Error(erro);
    const { usados, restantes } = usosArmaTurno(arma, turno);
    if (restantes !== null && restantes < perfil.usos) throw new Error('Limite de tiros ou ataques deste turno atingido.');
    return { municao: arma.municao - perfil.municao, usosTurno: usados + perfil.usos, turnoUso: turno || '' };
}

export function reservaArsenal(mochila, tipo) {
    const chave = chaveMunicao(tipo);
    return chave ? mochila.reduce((total, entrada) => total + quantidadeReserva(entrada, chave), 0) : 0;
}

function quantidadeReserva(entrada, tipo) {
    const qtd = Number(entrada.dados?.qtd);
    return chaveMunicao(entrada.dados?.tipoMunicao) === tipo && Number.isSafeInteger(qtd) && qtd > 0 ? qtd : 0;
}

export function custoRecargaArsenal(arma) {
    // Livro SIGLAS-v7: fuzil seletivo (automático) recarrega por 2; a rajada continua 5.
    if (arma.tipo === 'fogo' && arma.familiaAtaque === 6 && modeloArsenal(arma) === 'fuzil-automatico') return 2;
    return custoAtaqueNormalArsenal(arma);
}

export function planejarRecargaArsenal(arma, mochila, movimento) {
    const tipo = chaveMunicao(arma.tipoMunicao);
    if (!arma.usaMunicao || !tipo || arma.capacidade <= 0) throw new Error('Configure a capacidade e o tipo de munição.');
    if (arma.municao >= arma.capacidade) throw new Error('O pente já está cheio.');
    const reserva = reservaArsenal(mochila, tipo);
    if (!reserva) throw new Error('Sem munição compatível na Mochila.');
    const custo = custoRecargaArsenal(arma);
    if (custo === null) throw new Error('Configure o custo do ataque normal.');
    if (movimento < custo) throw new Error('Movimentação insuficiente para recarregar.');
    const transferir = Math.min(arma.capacidade - arma.municao, reserva);
    let falta = transferir;
    const itensMochila = mochila.flatMap(entrada => {
        const qtd = quantidadeReserva(entrada, tipo);
        if (!qtd || !falta) return [entrada];
        const usa = Math.min(qtd, falta);
        falta -= usa;
        return qtd === usa ? [] : [{ ...entrada, dados: { ...entrada.dados, qtd: qtd - usa } }];
    });
    return { itensMochila, municao: arma.municao + transferir, transferir, custo };
}

export function planejarAjusteMunicao(arma, ajuste, ativo, mestre) {
    if (!arma.usaMunicao) throw new Error('Esta arma não usa munição.');
    if (ativo && !mestre) throw new Error('Durante o combate, somente o Mestre ajusta a munição manualmente.');
    const nova = arma.municao + ajuste;
    if (![-1, 1].includes(ajuste) || nova < 0 || (arma.capacidade && nova > arma.capacidade)) {
        throw new Error('Ajuste fora da capacidade do pente.');
    }
    return nova;
}

export function interpretarDanoArsenal(texto, rolar = lados => Math.floor(Math.random() * lados) + 1) {
    const formula = String(texto || '').trim().toLowerCase().replaceAll('−', '-').replace(/\s*([+-])\s*/g, '$1');
    const dados = [];
    const subtotais = formula.split(/\s+/).map(grupo => {
        const valores = [];
        let ajuste = 0;
        if (!/^\d{1,4}(?:d(?:100|20|12|10|8|6|4|2))?(?:[+-]\d{1,4}(?:d(?:100|20|12|10|8|6|4|2))?)*$/.test(grupo)) {
            throw new Error('Dano inválido. Use um valor inteiro ou uma fórmula como 1d6+2.');
        }
        for (const termo of grupo.match(/[+-]?\d+(?:d\d+)?/g)) {
            if (!termo.includes('d')) { ajuste += Number(termo); continue; }
            const [quantidade, lados] = termo.split('d').map(Number);
            if (!quantidade || dados.length + Math.abs(quantidade) > 30) throw new Error('O dano aceita até 30 dados por rolagem.');
            for (let i = 0; i < Math.abs(quantidade); i++) {
                const valor = rolar(lados, dados.length);
                dados.push(valor);
                valores.push(quantidade < 0 ? -valor : valor);
            }
        }
        return { formula: grupo, total: ajuste + valores.reduce((soma, valor) => soma + valor, 0), valores, ajuste };
    });
    if (formula.length > 50) throw new Error('A fórmula de dano pode ter até 50 caracteres.');
    if (!dados.length && !/^\d{1,4}$/.test(formula)) throw new Error('Para dano fixo, informe um único número inteiro.');
    return { formula, dados, subtotais, total: subtotais.reduce((soma, grupo) => soma + grupo.total, 0), ajusteGeral: 0 };
}

export function adicionarCobertura(cobertura, origem, combateId) {
    const fontes = cobertura?.combateId === combateId ? cobertura.fontes : [];
    if (fontes.includes(origem)) throw new Error('Este personagem já está dando cobertura contra esse inimigo.');
    if (fontes.length >= 2) throw new Error('Este inimigo já está sob a penalidade máxima de −20%.');
    return [...fontes, origem];
}

export function penalidadeCobertura(cobertura, combate, contraAliado) {
    return combate?.ativo && contraAliado && !cobertura?.encerrada && cobertura?.combateId === combate.id
        ? -10 * Math.min(2, cobertura.fontes.length) : 0;
}

const REGRAS_RAJADA = {
    submetralhadora: { movimento: 4, municao: 5, dados: 2, lados: 4, area: '6 × 6' },
    'espingarda-automatica': { movimento: 5, municao: 3, dados: 3, lados: 6, area: '4 × 4' },
    'fuzil-automatico': { movimento: 5, municao: 5, dados: 1, lados: 6, bonus: 1, area: '9 × 9' },
    metralhadora: { movimento: 6, municao: 10, dados: 2, lados: 6, area: '9 × 9' }
};

export function modeloArsenal(arma) {
    return arma.modelo || ({ 2: 'submetralhadora', 7: 'metralhadora', 8: 'lanca-granadas' })[arma.familiaAtaque] || '';
}

export function especialArsenal(arma, talentos = [], modo) {
    const familia = FAMILIAS_ARSENAL.find(item => item.id === arma.familiaAtaque);
    if (arma.tipo !== 'fogo' || familia?.tipo !== 'fogo') return { motivo: 'Requer arma de fogo com família configurada.' };
    const modelo = modeloArsenal(arma);
    const rajada = REGRAS_RAJADA[modelo];
    if (modo === 'rajada' && (!rajada || MODELOS_ARMA[modelo]?.familia !== familia.id)) return { motivo: 'Requer um modelo de Rajada Fixa.' };
    if (!talentos.some(item => item.talentoId === (modo === 'rajada' ? 10 : 11))) {
        return { motivo: 'Requer o talento ' + (modo === 'rajada' ? 'Rajada Fixa.' : 'Tiro de Cobertura.') };
    }
    if (!ajusteTreinamentoAtaque(familia.id, talentos).treinado) return { motivo: 'Requer treinamento em ' + familia.nome + '.' };
    if (!arma.usaMunicao) return { motivo: 'Configure a munição da arma.' };
    return { perfil: modo === 'rajada' ? { ...rajada, usos: rajada.municao } : { movimento: 2, municao: 1, usos: 1, semTeste: true } };
}

export function modosEspeciaisArsenal(arma, talentos = []) {
    const modos = {};
    for (const modo of ['rajada', 'cobertura']) {
        const { perfil } = especialArsenal(arma, talentos, modo);
        if (perfil) modos[modo] = perfil;
    }
    return modos;
}

export function perfilJogadaArsenal(arma, atributos, talentos, modo = 'normal', extra = 0, inspirado = false, municaoBase = oficial(arma.tipoMunicao)) {
    const perfil = calcularAtaqueArsenal(arma, atributos, talentos, extra, inspirado);
    if (modo === 'normal') {
        if (arma.tipo !== 'fogo' || ![8, 9].includes(arma.familiaAtaque)) return { ...perfil, usos: 1 };
        const modelo = modeloArsenal(arma);
        const granadas = arma.familiaAtaque === 8 && modelo === 'lanca-granadas';
        const misseis = arma.familiaAtaque === 9 && ['lanca-misseis-1', 'lanca-misseis-4'].includes(modelo);
        if (!granadas && !misseis) return { ...perfil, requisito: 'Escolha o modelo do lança-mísseis.' };
        const municao = modelo === 'lanca-misseis-4' ? Math.max(1, Math.min(4, arma.municao)) : 1;
        return { ...perfil, municao, usos: 1,
            explosao: { area: granadas ? '4 × 4' : '9 × 9', formula: municaoBase?.dano ? danoPorTiros(municaoBase.dano, municao) : granadas ? '5d4' : (municao * 5) + 'd6' } };
    }
    const especial = modosEspeciaisArsenal(arma, talentos)[modo];
    return especial ? { ...perfil, ...especial,
        ...(modo === 'rajada' && municaoBase?.dano ? { danoBase:municaoBase.dano } : {}) } : null;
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
        const dados = tiros * (rajada.dados ?? 2);
        const formula = rajada.danoBase ? danoPorTiros(rajada.danoBase, tiros) : dados + 'd' + rajada.lados + (rajada.bonus ? '+' + (tiros * rajada.bonus) : '');
        return { nome, tiros, formula };
    });
    if (usados > rajada.municao) throw new Error('A distribuição excede os tiros da rajada.');
    return { grupos, formula: grupos.map(grupo => grupo.formula).join(' '), semDestino: rajada.municao - usados };
}
