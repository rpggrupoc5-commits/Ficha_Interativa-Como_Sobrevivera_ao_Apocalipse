import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { validarArmadura, codificarArmadura, codificarExcluida, decodificarArmadura, descreverArmadura } from '../armaduras.js';
const ler = caminho => readFileSync(new URL('../' + caminho, import.meta.url), 'utf8');
const oficiais = [{ id: 4, nome: 'Colete balístico leve' }];

test('criar armadura personalizada valida campos e codifica dentro do limite do cadastro', () => {
    const item = validarArmadura({ nome: 'Colete de pneus', area: 'colete', protege_contra: 'Impacto',
        peso_kg: 6.5, pp_max: 12, penalidade_destreza: -1, penalidade_movimento: -1,
        penalidade_percepcao: 0, item_maior_defesa_aprimorada: true }, oficiais);
    item.id = 1000;
    const codigo = codificarArmadura(item);
    assert.ok(codigo.length <= 50, codigo);
    const lido = decodificarArmadura({ nome: item.nome, dano: codigo });
    assert.equal(lido.id, 1000);
    assert.equal(lido.area, 'colete');
    assert.equal(lido.pp_max, 12);
    assert.equal(lido.penalidade_texto, 'DES -1, Movimento -1');
    assert.match(descreverArmadura(lido), /12 PP/);
    // Pior caso de tamanho continua cabendo no campo dano (máx. 50).
    const pior = validarArmadura({ nome: 'X', area: 'articulações', protege_contra: 'Impacto e estilhaços',
        peso_kg: 59.99, pp_max: 999, penalidade_destreza: -5, penalidade_movimento: -5,
        penalidade_percepcao: -5, item_maior_defesa_aprimorada: true }, oficiais);
    pior.id = 1000;
    assert.ok(codificarArmadura(pior).length <= 50);
});

test('oficiais protegidas e valores inválidos recusados', () => {
    assert.throws(() => validarArmadura({ nome: 'Colete balístico leve', area: 'colete', peso_kg: 1, pp_max: 1 }, oficiais), /oficial/);
    assert.throws(() => validarArmadura({ nome: 'Nova', area: 'colete', peso_kg: 1, pp_max: 0 }, oficiais), /PP/);
    assert.throws(() => validarArmadura({ nome: 'Nova', area: 'colete', peso_kg: 1, pp_max: 5, penalidade_destreza: 1 }, oficiais), /penalidade/);
    const painel = ler('painel-armaduras.js');
    assert.match(painel, /grupo\(edicao, 'Personalizadas', lista\(\)\)/);
    assert.doesNotMatch(painel, /grupo\(edicao, 'Oficiais'/);
});

test('excluir registra exclusão com confirmação e não apaga fichas', () => {
    const painel = ler('painel-armaduras.js');
    assert.match(painel, /await confirmar\('Excluir “' \+ entrada\.nome/);
    assert.match(painel, /Armaduras que já estão nas fichas não serão apagadas/);
    assert.match(painel, /codificarExcluida\(entrada\.id\)/);
    assert.deepEqual(decodificarArmadura({ nome: 'X', dano: codificarExcluida(1000) }),
        { nome: 'X', excluida: true, id: 1000 });
    // Munições ignoram registros de armadura no cadastro compartilhado.
    assert.match(ler('painel-municoes.js'), /startsWith\('armadura1\|'\)/);
});

test('gerador, catálogo da ficha e área personalizada ligados', () => {
    const html = ler('index.html');
    for (const id of ['loot-armadura', 'armadura-edicao', 'armadura-nome', 'armadura-area', 'armadura-protege',
        'armadura-peso', 'armadura-pp', 'armadura-pen-des', 'armadura-pen-mov', 'armadura-pen-per',
        'armadura-maior', 'armadura-excluir']) assert.match(html, new RegExp('id="' + id + '"'));
    assert.match(html, /id="armadura-excluir" class="btn-perigo" disabled/);
    const script = ler('script.js');
    assert.match(script, /gerarLoot\('armadura', entrada\)/);
    assert.match(script, /dados\.protecaoCatalogoId = item\.protecaoCatalogoId/);
    assert.match(script, /protecoesCatalogo = \[\.\.\.protecoesOficiais, \.\.\.armaduras\.lista\(\)\]/);
    assert.match(ler('regras-defesa.js'), /itemOuId\.area/);
    assert.match(ler('painel-protecoes.js'), /id >= 1000\) return ''/);
});
