import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { oficiais, oficial, antigasDasFichas } from '../municoes.js';
const ler = caminho => readFileSync(new URL('../' + caminho, import.meta.url), 'utf8');

test('botão vermelho de excluir só habilita com personalizada selecionada', () => {
    const html = ler('index.html');
    assert.match(html, /id="municao-excluir" class="btn-perigo" disabled/);
    assert.match(html, /Excluir munição/);
    const painel = ler('painel-municoes.js');
    assert.match(painel, /excluirBotao\.disabled = !entrada \|\| Boolean\(oficial\(entrada\.nome\)\)/);
    assert.match(painel, /await confirmar\('Excluir “' \+ entrada\.nome/);
    assert.match(painel, /Armas e munições que já estão nas fichas não serão apagadas/);
    assert.match(painel, /dano dela volta a ficar a definir/);
});

test('excluir registra exclusão, some do gerador/cadastro e pode recriar', () => {
    const painel = ler('painel-municoes.js');
    assert.match(painel, /gravar\(id,\{nome:entrada\.nome,dano:DANO_EXCLUIDA\},proprias\.get\(id\)\)/);
    assert.match(painel, /filter\(\(\[id\]\) => !excluidas\.has\(id\)\)/);
    assert.match(painel, /seletor === arma \|\| seletor === item/);
    assert.match(painel, /!excluidas\.has\(id\) && \(anterior \|\| antigas\.has\(id\)\)/);
    assert.match(painel, /excluidas\.delete\(id\)/);
    // Simulação criar -> excluir -> referência antiga não reaparece na lista.
    const proprias = new Map([['teste', { nome: 'Teste', dano: '5d6' }]]);
    const antigas = antigasDasFichas([{ armas: [{ tipoMunicao: 'Teste', dano: '5d6' }] }]);
    const excluidas = new Map();
    proprias.delete('teste'); excluidas.set('teste', { nome: 'Teste' });
    const lista = [...antigas, ...proprias].filter(([id]) => !excluidas.has(id));
    assert.equal(lista.length, 0);
});

test('oficiais são 18 e nunca entram no cadastro excluível', () => {
    assert.equal(oficiais.length, 18);
    assert.ok(oficial('9 mm'));
    const painel = ler('painel-municoes.js');
    assert.match(painel, /if \(seletor !== edicao\) grupo\('Oficiais', oficiais\)/);
    assert.match(painel, /if \(!entrada \|\| oficial\(entrada\.nome\)\) return;/);
});
