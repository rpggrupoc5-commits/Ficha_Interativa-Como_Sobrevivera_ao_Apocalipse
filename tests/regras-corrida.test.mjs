import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
    quadradosDaCorrida, iniciarCorrida, corridaAtiva, descontarDaCorrida,
    encerrarCorrida, motivoAtaqueCorrendo, motivoIniciarCorrida, PENALIDADE_ATAQUE_CORRENDO
} from '../regras-corrida.js';
import { validarCompraTalento, validarRemocaoTalento } from '../regras-talentos.js';
import { ajusteTreinamentoAtaque } from '../regras-ataque-arsenal.js';

const catalogo = JSON.parse(readFileSync(new URL('../catalogo-talentos-central.json', import.meta.url)));
const registro = talentoId => ({ id: 'r' + talentoId, talentoId, custo: 1, nivel: 1 });

test('catálogo tem 104 talentos, com Corrida e Corrida Aprimorada', () => {
    assert.equal(catalogo.total_talentos, 104);
    assert.equal(catalogo.talentos.length, 104);
    const corrida = catalogo.talentos.find(item => item.id === 103);
    const aprimorada = catalogo.talentos.find(item => item.id === 104);
    assert.deepEqual([corrida.nome, corrida.custo, corrida.categoria, corrida.pre_requisito],
        ['Corrida', 1, 'Corpo e Exploração', null]);
    assert.deepEqual([aprimorada.nome, aprimorada.custo, aprimorada.categoria],
        ['Corrida Aprimorada', 3, 'Corpo e Exploração']);
    assert.match(aprimorada.pre_requisito, /Corrida e Atletismo e Defesa Aprimorada e Esquiva Aprimorada/);
    assert.match(aprimorada.bonus, /-10% na AÇÃO%/);
});

test('ataque desarmado sem treinamento sofre -10% e com treinamento +5%', () => {
    assert.deepEqual(ajusteTreinamentoAtaque(17, []), { treinado: false, ajuste: -10 });
    assert.deepEqual(ajusteTreinamentoAtaque(17, [registro(17)]), { treinado: true, ajuste: 5 });
    const talento = catalogo.talentos.find(item => item.id === 17);
    assert.match(talento.bonus, /Sem este talento, ataques desarmados sofrem -10%/);
});

test('correr dobra os quadrados da Movimentação restante (6 vira 12)', () => {
    assert.equal(quadradosDaCorrida(6, []), 12);
    const inicio = iniciarCorrida({ maximo: 6, gastos: 0, talentos: [], combateId: 'c1', rodada: 1 });
    assert.equal(inicio.corrida.total, 12);
    assert.equal(inicio.corrida.restantes, 12);
    assert.equal(inicio.movimentoGasto, 6);
});

test('talento Corrida dá +2 quadrados além do dobro', () => {
    assert.equal(quadradosDaCorrida(6, [registro(103)]), 14);
    const inicio = iniciarCorrida({ maximo: 6, gastos: 2, talentos: [registro(103)], combateId: 'c1', rodada: 2 });
    assert.equal(inicio.corrida.total, 10); // restante 4 × 2 + 2
});

test('ações defensivas correndo descontam dos quadrados (12 − 1 − 2 = 9)', () => {
    let { corrida } = iniciarCorrida({ maximo: 6, gastos: 0, talentos: [], combateId: 'c1', rodada: 1 });
    corrida = descontarDaCorrida(corrida, 1, 'pegar arma');
    corrida = descontarDaCorrida(corrida, 2, 'Esquiva');
    assert.equal(corrida.restantes, 9);
    assert.equal(corrida.ativa, true);
});

test('limites: sem Movimentação não corre e desconto não passa do saldo', () => {
    assert.throws(() => iniciarCorrida({ maximo: 6, gastos: 6, talentos: [], combateId: 'c1', rodada: 1 }),
        /Sem Movimentação restante/);
    const { corrida } = iniciarCorrida({ maximo: 3, gastos: 0, talentos: [], combateId: 'c1', rodada: 1 });
    assert.throws(() => descontarDaCorrida(corrida, 7, 'Esquiva'), /insuficientes/);
    const fim = descontarDaCorrida(corrida, 6, 'andar correndo');
    assert.equal(fim.restantes, 0);
    assert.equal(fim.ativa, false);
    assert.throws(() => descontarDaCorrida(fim, 1, 'Esquiva'), /não está correndo/);
});

test('corrida só vale no combate e na rodada em que começou', () => {
    const { corrida } = iniciarCorrida({ maximo: 6, gastos: 0, talentos: [], combateId: 'c1', rodada: 2 });
    assert.equal(corridaAtiva({ corrida }, 'c1', 2), corrida);
    assert.equal(corridaAtiva({ corrida }, 'c1', 3), null);
    assert.equal(corridaAtiva({ corrida }, 'outro', 2), null);
    assert.equal(corridaAtiva({}, 'c1', 2), null);
    assert.equal(encerrarCorrida(corrida).ativa, false);
});

test('sem Corrida Aprimorada, ataque correndo é bloqueado com motivo', () => {
    const { corrida } = iniciarCorrida({ maximo: 6, gastos: 0, talentos: [registro(1)], combateId: 'c1', rodada: 1 });
    assert.match(motivoAtaqueCorrendo(corrida, [registro(1)], 1), /Corrida Aprimorada/);
    assert.equal(motivoAtaqueCorrendo(null, [], 1), '');
});

test('com Corrida Aprimorada e treinamento na arma, ataque correndo libera com -10%', () => {
    const talentos = [registro(103), registro(104), registro(1)];
    const { corrida } = iniciarCorrida({ maximo: 6, gastos: 0, talentos, combateId: 'c1', rodada: 1 });
    assert.equal(motivoAtaqueCorrendo(corrida, talentos, 1), '');
    assert.equal(PENALIDADE_ATAQUE_CORRENDO, -10);
    const depois = descontarDaCorrida(corrida, 2, 'ataque correndo');
    assert.equal(depois.restantes, corrida.total - 2);
    // Sem treinamento na arma usada, continua bloqueado.
    assert.match(motivoAtaqueCorrendo(corrida, talentos, 6), /treinamento\/perícia na arma usada/);
});

test('compra de Corrida e Corrida Aprimorada confere custo e pré-requisitos', () => {
    const corrida = catalogo.talentos.find(item => item.id === 103);
    const aprimorada = catalogo.talentos.find(item => item.id === 104);
    const base = { catalogo: catalogo.talentos, idade: 30, nivel: 5 };
    assert.equal(validarCompraTalento({ ...base, talento: corrida, registros: [] }), '');
    assert.match(validarCompraTalento({ ...base, talento: aprimorada, registros: [] }), /Pré-requisito/);
    const prontos = [103, 22, 19, 16].map(registro);
    assert.equal(validarCompraTalento({ ...base, talento: aprimorada, registros: prontos }), '');
    const semEsquiva = [103, 22, 19].map(registro);
    assert.match(validarCompraTalento({ ...base, talento: aprimorada, registros: semEsquiva }), /Pré-requisito/);
    // Remover um pré-requisito com Corrida Aprimorada comprada é bloqueado.
    const todos = [...prontos, registro(104)];
    assert.match(validarRemocaoTalento(registro(103), catalogo.talentos, todos, 30), /Corrida Aprimorada/);
});

test('corrida dobra a Movimentação RESTANTE: gastou 2 de 6, corre 8', () => {
    const inicio = iniciarCorrida({ maximo: 6, gastos: 2, talentos: [], combateId: 'c1', rodada: 1, naVez: true });
    assert.equal(inicio.corrida.total, 8);
});

test('corrida só dentro do combate: sem combate/rodada não inicia', () => {
    assert.throws(() => iniciarCorrida({ maximo: 6, gastos: 0, talentos: [], combateId: null, rodada: 0 }),
        /durante a rodada do combate/);
    assert.match(motivoIniciarCorrida({ rodada: 0, fila: [['a']] }, 'a'), /rodada do combate/);
    assert.match(motivoIniciarCorrida(null, 'a'), /rodada do combate/);
});

test('iniciar corrida só na própria vez; empatados agem juntos', () => {
    const estado = { rodada: 1, fila: [['a', 'b'], ['c']] };
    assert.equal(motivoIniciarCorrida(estado, 'a'), '');
    assert.equal(motivoIniciarCorrida(estado, 'b'), ''); // empate: mesma vez
    assert.match(motivoIniciarCorrida(estado, 'c'), /só na sua vez/);
    assert.throws(() => iniciarCorrida({ maximo: 6, gastos: 0, talentos: [], combateId: 'c1', rodada: 1, naVez: false }),
        /só na sua vez/);
    const inicio = iniciarCorrida({ maximo: 6, gastos: 0, talentos: [], combateId: 'c1', rodada: 1, naVez: true });
    assert.equal(inicio.corrida.total, 12);
});

test('reação fora da vez durante corrida já iniciada continua descontando', () => {
    // Corrida iniciada na vez; Mestre avança a vez e o personagem esquiva/defende
    // fora da vez: descontarDaCorrida não depende da vez.
    let { corrida } = iniciarCorrida({ maximo: 6, gastos: 0, talentos: [], combateId: 'c1', rodada: 1, naVez: true });
    corrida = descontarDaCorrida(corrida, 2, 'Esquiva');
    corrida = descontarDaCorrida(corrida, 2, 'Teste de Defesa');
    assert.equal(corrida.restantes, 8);
    // Fim da rodada: corrida da rodada anterior não vale na seguinte.
    assert.equal(corridaAtiva({ corrida }, 'c1', 2), null);
});
