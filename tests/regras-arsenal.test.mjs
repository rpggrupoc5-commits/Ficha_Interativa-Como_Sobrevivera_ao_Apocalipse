import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';

const fonte = await readFile(new URL('../regras-ataque-arsenal.js', import.meta.url));
const {
    FAMILIAS_ARSENAL, MODELOS_ARMA, ajusteTreinamentoAtaque, perfilJogadaArsenal,
    especialArsenal, distribuirRajada, usosArmaTurno, planejarAtaqueArsenal, reservaArsenal,
    planejarRecargaArsenal, planejarAjusteMunicao, interpretarDanoArsenal, faltasTabelaArsenal, adicionarCobertura, penalidadeCobertura
} = await import('data:text/javascript;base64,' + fonte.toString('base64'));

const atributos = { 'destreza-acao': { final: 45 }, 'forca-acao': { final: 45 } };
const talentos = (...ids) => ids.map(talentoId => ({ talentoId }));
const arma = (extra = {}) => ({
    tipo: 'fogo', familiaAtaque: 1, modelo: 'pistola', municao: 10, capacidade: 15, usaMunicao: true,
    tipoMunicao: 'tipo de teste', movimentosGastos: '2', movimentosAtaque: '3', dano: '1d4', ...extra
});
const pilha = (posicao, qtd, tipoMunicao = 'tipo de teste') => ({ posicao, dados: { qtd, tipoMunicao } });

test('penalidades de arma e bônus com treinamento', () => {
    for (const [id, penalidade] of [[1, 10], [2, 10], [3, 15], [4, 10], [5, 20], [6, 15], [7, 20], [8, 20], [9, 25], [13, 10], [18, 10]]) {
        assert.equal(ajusteTreinamentoAtaque(id).ajuste, -penalidade);
        assert.equal(ajusteTreinamentoAtaque(id, talentos(id)).ajuste, id === 13 || id === 18 ? 5 : 0);
    }
    assert.equal(FAMILIAS_ARSENAL.length, 11);
    assert.equal(perfilJogadaArsenal(arma(), atributos, []).chance, 35);
});

test('Inspiração Tática soma com treinamento de arma branca ou arremesso', () => {
    for (const id of [13, 18]) {
        const branca = arma({ tipo: 'branca', familiaAtaque: id, usaMunicao: false });
        assert.equal(perfilJogadaArsenal(branca, atributos, talentos(id), 'normal', 0, true).chance, 55);
        assert.equal(perfilJogadaArsenal(branca, atributos, talentos(id), 'normal', 60, true).chance, 100);
    }
});

test('desconto de munição, Movimentação insuficiente e reinício no Novo turno', () => {
    const inicial = arma({ municao: 3, movimentosAtaque: '1' });
    const perfil = perfilJogadaArsenal(inicial, atributos, talentos(1));
    assert.equal(perfil.movimento, 2);
    assert.throws(() => planejarAtaqueArsenal(inicial, perfil, 1, 'a'), /Movimentação/);
    const usada = { ...inicial, ...planejarAtaqueArsenal(inicial, perfil, 6, 'a') };
    assert.equal(usada.municao, 2);
    assert.equal(usosArmaTurno(usada, 'a').restantes, 0);
    assert.throws(() => planejarAtaqueArsenal(usada, perfil, 4, 'a'), /Limite/);
    assert.equal(usosArmaTurno(usada, 'b').restantes, 1);
    assert.equal(usosArmaTurno({ ...usada, movimentosAtaque: '' }, 'b').limite, null);
});

test('quatro Rajadas Fixas, custo, área, dano e limite por criatura', () => {
    for (const [modelo, familiaAtaque, municao, movimento, area, danoTres] of [
        ['submetralhadora', 2, 5, 4, '6 × 6', '6d4'],
        ['espingarda-automatica', 3, 3, 5, '4 × 4', '9d6'],
        ['fuzil-automatico', 6, 5, 5, '9 × 9', '3d6+3'],
        ['metralhadora', 7, 10, 6, '9 × 9', '6d6']
    ]) {
        const ficha = arma({ modelo, familiaAtaque, movimentosAtaque: String(municao), municao });
        assert.match(especialArsenal(ficha, talentos(familiaAtaque), 'rajada').motivo, /talento Rajada/);
        assert.match(especialArsenal(ficha, talentos(10), 'rajada').motivo, /treinamento/);
        const perfil = perfilJogadaArsenal(ficha, atributos, talentos(10, familiaAtaque), 'rajada');
        assert.deepEqual([perfil.municao, perfil.movimento, perfil.area], [municao, movimento, area]);
        assert.equal(distribuirRajada(perfil, [{ nome: 'Criatura', tiros: 3 }]).formula, danoTres);
        assert.throws(() => distribuirRajada(perfil, [{ nome: 'Criatura', tiros: 4 }]), /3 tiros/);
        assert.equal(distribuirRajada(perfil, [{ nome: 'Estrutura', tiros: municao, estrutura: true }]).semDestino, 0);
        assert.equal(planejarAtaqueArsenal(ficha, perfil, movimento, 't').usosTurno, municao);
    }
    for (const [modelo, familiaAtaque] of [['espingarda-semiauto', 3], ['fuzil-semiauto', 6], ['lanca-misseis-4', 9]]) {
        assert.match(especialArsenal(arma({ modelo, familiaAtaque }), talentos(familiaAtaque, 10), 'rajada').motivo, /modelo/);
    }
});

test('granada e um a quatro mísseis fazem um ataque explosivo, sem distribuição', () => {
    const granada = perfilJogadaArsenal(arma({ familiaAtaque: 8, modelo: 'lanca-granadas' }), atributos, talentos(8));
    assert.deepEqual(granada.explosao, { formula: '5d4', area: '4 × 4' });
    assert.deepEqual([granada.movimento, granada.municao, granada.usos], [5, 1, 1]);
    for (let muni = 1; muni <= 4; muni++) {
        const missil = arma({ familiaAtaque: 9, modelo: muni === 1 ? 'lanca-misseis-1' : 'lanca-misseis-4',
            movimentosAtaque: '1', municao: muni });
        const perfil = perfilJogadaArsenal(missil, atributos, talentos(9));
        assert.deepEqual(perfil.explosao, { formula: (5 * muni) + 'd6', area: '9 × 9' });
        assert.deepEqual([perfil.movimento, perfil.municao, perfil.usos], [6, muni, 1]);
        assert.equal(planejarAtaqueArsenal(missil, perfil, 6, 't').municao, 0);
        assert.equal(planejarRecargaArsenal({ ...missil, movimentosGastos: '1', municao: 0 }, [pilha('m', 1)], 6).custo, 6);
    }
});

test('cobertura gasta 2 Movimentos e 1 munição, soma por personagem e expira', () => {
    const inicial = arma({ municao: 2 });
    const perfil = perfilJogadaArsenal(inicial, atributos, talentos(1, 11), 'cobertura');
    assert.deepEqual([perfil.movimento, perfil.municao, perfil.usos, perfil.semTeste], [2, 1, 1, true]);
    assert.equal(planejarAtaqueArsenal(inicial, perfil, 2, '').municao, 1);
    assert.throws(() => planejarAtaqueArsenal({ ...inicial, municao: 0 }, perfil, 2, ''), /munição/);
    const primeiro = { combateId: 'combate', fontes: adicionarCobertura(null, 'a', 'combate') };
    assert.throws(() => adicionarCobertura(primeiro, 'a', 'combate'), /já está dando/);
    const segundo = { ...primeiro, fontes: adicionarCobertura(primeiro, 'b', 'combate') };
    assert.throws(() => adicionarCobertura(segundo, 'c', 'combate'), /máxima/);
    assert.equal(penalidadeCobertura(segundo, { ativo: true, id: 'combate' }, true), -20);
    assert.equal(penalidadeCobertura(segundo, { ativo: true, id: 'combate' }, false), 0);
    assert.equal(penalidadeCobertura(segundo, { ativo: false, id: 'combate' }, true), 0);
    assert.equal(penalidadeCobertura({ ...segundo, encerrada: true }, { ativo: true, id: 'combate' }, true), 0);
});

test('recarga compartilha reserva por tipo e preserva pilhas de outros tipos', () => {
    const mochila = [pilha('a', 1), pilha('b', 3, 'TIPO DE TESTE '), pilha('c', 9, 'outro')];
    const inicial = arma({ municao: 3, capacidade: 6 });
    assert.equal(reservaArsenal(mochila, inicial.tipoMunicao), 4);
    const recarga = planejarRecargaArsenal(inicial, mochila, 2);
    assert.equal(recarga.municao, 6);
    assert.equal(recarga.custo, 2);
    assert.deepEqual(recarga.itensMochila, [pilha('b', 1, 'TIPO DE TESTE '), mochila[2]]);
    assert.equal(planejarRecargaArsenal(arma({ municao: 0 }), recarga.itensMochila, 2).municao, 1);
    assert.throws(() => planejarRecargaArsenal(inicial, [], 2), /Sem munição/);
    assert.throws(() => planejarRecargaArsenal(inicial, mochila, 1), /Movimentação insuficiente/);
});

test('arco, besta e estilingue usam munição no ataque e na recarga', () => {
    for (const modelo of ['arco-leve', 'besta-leve', 'estilingue']) {
        const ficha = arma({ modelo, tipo: 'branca', familiaAtaque: 18, usaMunicao: MODELOS_ARMA[modelo].usaMunicao,
            movimentosGastos: '4', dano: MODELOS_ARMA[modelo].danos[0] });
        assert.deepEqual(faltasTabelaArsenal(ficha), []);
        const perfil = perfilJogadaArsenal(ficha, atributos, talentos(18));
        assert.equal(planejarAtaqueArsenal(ficha, perfil, 4, '').municao, ficha.municao - 1);
        assert.equal(planejarRecargaArsenal(ficha, [pilha('a', 1)], 4).municao, ficha.municao + 1);
        assert.equal(planejarAjusteMunicao(ficha, -1, false, false), ficha.municao - 1);
        assert.equal(planejarAjusteMunicao(ficha, 1, true, true), ficha.municao + 1);
        assert.throws(() => planejarAjusteMunicao(ficha, 1, true, false), /somente o Mestre/);
    }
});

test('validador do editor aceita 1, 16d6, 20d6 e rejeita fórmulas inválidas', () => {
    assert.deepEqual(interpretarDanoArsenal('1').dados, []);
    assert.equal(interpretarDanoArsenal('1').total, 1);
    for (const qtd of [16, 20]) assert.equal(interpretarDanoArsenal(qtd + 'd6', () => 3).total, qtd * 3);
    assert.equal(interpretarDanoArsenal('1+1d2', () => 2).total, 3);
    for (const texto of ['abc', '20d7', '0d6', '31d6', '2d6+', '', '1d6--1']) {
        assert.throws(() => interpretarDanoArsenal(texto));
    }
    assert.match(faltasTabelaArsenal(arma({ dano: '16d6' })).join(), /dano/);
});
