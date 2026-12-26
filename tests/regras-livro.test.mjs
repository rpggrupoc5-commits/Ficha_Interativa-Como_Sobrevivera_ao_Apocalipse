import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';

async function importarRegra(nome) {
    return import(new URL('../' + nome, import.meta.url).href);
}
const { calcularSaudeFicha, estadoPontosVida, ajustarEstadoSaude, SAUDE_ID_VENENO, SAUDE_ID_DOENTE } =
    await importarRegra('regras-saude.js');
const { totalPontosTalento, saldoPontosTalento, validarCompraTalento, custoTalento, removerRegistroTalento } =
    await importarRegra('regras-talentos.js');
const { efeitosDasProtecoes, pesoDasProtecoes, resolverTesteDefesa, pontosMovimentoRestantes } =
    await importarRegra('regras-defesa.js');

const lerCatalogo = async nome => JSON.parse(await readFile(new URL('../' + nome, import.meta.url), 'utf8'));
const { talentos } = await lerCatalogo('catalogo-talentos-central.json');
const { itens } = await lerCatalogo('catalogo-armaduras-central.json');

test('faixas de PV nos pontos de transição', () => {
    for (const [pv, rotulo] of [[76, 'BEM'], [75, 'ATENÇÃO'], [51, 'ATENÇÃO'], [50, 'CUIDADO'],
        [26, 'CUIDADO'], [25, 'PERIGO'], [0, 'PERIGO']]) {
        assert.equal(estadoPontosVida(pv, 100).rotulo, rotulo);
    }
    assert.equal(estadoPontosVida('', 100).rotulo, 'PV NÃO DEFINIDO');
});

test('ferimentos, veneno, doença e condição personalizada coexistem', () => {
    const { atributos } = calcularSaudeFicha({
        bases: { forca: 15, destreza: 16, constituicao: 13, inteligencia: 12, percepcao: 12, vontade: 11, movimentacao: 6 },
        pvAtual: 25, pvMaximo: 100, esquivaAprimorada: true,
        condicoes: [
            { id: SAUDE_ID_VENENO, intensidade: 'grave' },
            { id: SAUDE_ID_DOENTE, intensidade: 'grave', atributoGrave: 'vontade' },
            { id: 'torcao', nome: 'Torção', efeitos: [{ atributo: 'movimentacao', valor: -3 }] }
        ]
    });
    assert.equal(atributos.forca.final, 10);
    assert.equal(atributos.destreza.final, 11);
    assert.equal(atributos['destreza-acao'].final, 33);
    assert.equal(atributos.esquiva.final, 16.5);
    assert.equal(atributos.vontade.final, 7);
    assert.equal(atributos.movimentacao.final, 0);
});

test('o teto de AÇÃO% não altera o atributo base e a condição antiga é preservada', () => {
    const efeitosAntigos = [{ atributo: 'carisma', valor: -9 }];
    const dados = [{ id: SAUDE_ID_VENENO, efeitos: efeitosAntigos }];
    const estado = { id: SAUDE_ID_VENENO, nome: 'Envenenado' };
    const desligada = ajustarEstadoSaude(dados, estado, { ativo: false });
    assert.deepEqual(desligada[0].efeitos, efeitosAntigos);
    assert.equal(desligada[0].intensidade, 'leve');
    const { atributos } = calcularSaudeFicha({ bases: { destreza: 32 }, pvAtual: 100, pvMaximo: 100, condicoes: desligada });
    assert.equal(atributos.destreza.final, 32);
    assert.equal(atributos['destreza-acao'].final, 90);
    assert.equal(atributos.movimentacao.final, 6);
});

test('catálogo, saldo por idade, pré-requisitos, gastos e cooldown dos talentos', () => {
    assert.equal(talentos.length, 104);
    assert.equal(talentos.find(item => item.id === 19).nome, 'Defesa Aprimorada');
    assert.equal(talentos.find(item => item.id === 101).nome, 'Pontos de Vida Extra');
    assert.deepEqual([1, 2, 3].map(custo => talentos.filter(item => item.custo === custo).length), [74, 23, 7]);
    assert.deepEqual([18, 19, 50].map(idade => totalPontosTalento(idade, 1)), [4, 6, 8]);
    const testar = (id, registros = [], nivel = 1, escolha = '') => validarCompraTalento({
        talento: talentos.find(item => item.id === id), catalogo: talentos, registros, idade: 27,
        idadeInicial: 18, nivel, escolha, atributos: ['forca'], protecoes: itens
    });
    assert.match(testar(16), /Artes Marciais/);
    assert.equal(testar(16, [{ talentoId: 15, custo: 2 }]), '');
    assert.match(testar(99, [{ talentoId: 99, nivel: 1, custo: 3 }], 2, 'forca'), /nível 3/);
    assert.equal(testar(99, [{ talentoId: 99, nivel: 1, custo: 3 }], 3, 'forca'), '');
    assert.match(testar(100, [{ talentoId: 99, nivel: 1, custo: 3 }]), /insuficientes/);
    assert.equal(saldoPontosTalento(18, 3, [{ custo: 3 }]), 5);
});

test('árvore da Defesa cobra 2 no primeiro item e 1 por especialização', () => {
    const primeira = { id: 'a', talentoId: 102, escolha: 4, custo: 2 };
    const outra = { id: 'b', talentoId: 102, escolha: 6, custo: 1 };
    const epi = talentos.find(item => item.id === 102);
    assert.equal(custoTalento(epi, []), 2);
    assert.equal(custoTalento(epi, [primeira]), 1);
    assert.throws(() => removerRegistroTalento(primeira, [primeira, outra]), /não pode ser removido/);
    assert.equal(pesoDasProtecoes({ 6: { itemId: 6, pp: 5 } }, itens), 14);
    assert.deepEqual(efeitosDasProtecoes({ 6: { itemId: 6, pp: 5 }, 3: { itemId: 3, pp: 0 } }, itens, [outra]),
        [{ atributo: 'destreza', origem: 'Colete de placas pesado', valor: -1 }]);
});

test('teste de Defesa desconta PP antes dos PV somente no sucesso', () => {
    const entrada = { chance: 25, dano: 14, pp: 10, pv: 20, movimento: 2 };
    assert.equal(itens.length, 17);
    assert.deepEqual(resolverTesteDefesa({ ...entrada, dado: 25 }),
        { sucesso: true, absorvido: 10, danoDireto: 4, ppFinal: 0, pvFinal: 16 });
    assert.deepEqual(resolverTesteDefesa({ ...entrada, dado: 26 }),
        { sucesso: false, absorvido: 0, danoDireto: 14, ppFinal: 10, pvFinal: 6 });
    assert.throws(() => resolverTesteDefesa({ ...entrada, dado: 1, movimento: 1 }), /2 Pontos/);
    assert.equal(pontosMovimentoRestantes(3, 4), 0);
});

test('teste de Defesa sem dano rola mesmo sem PV preenchidos e mantém PP e PV', () => {
    const entrada = { chance: 22.5, dano: 0, pp: 12, pv: null, movimento: 5 };
    assert.deepEqual(resolverTesteDefesa({ ...entrada, dado: 22 }),
        { sucesso: true, absorvido: 0, danoDireto: 0, ppFinal: 12, pvFinal: null });
    assert.deepEqual(resolverTesteDefesa({ ...entrada, dado: 23, pv: 30 }),
        { sucesso: false, absorvido: 0, danoDireto: 0, ppFinal: 12, pvFinal: 30 });
    assert.throws(() => resolverTesteDefesa({ ...entrada, dado: 1, dano: 5 }), /pontos de vida/);
    assert.throws(() => resolverTesteDefesa({ ...entrada, dado: 1, pp: 0 }), /proteção utilizável/);
});
