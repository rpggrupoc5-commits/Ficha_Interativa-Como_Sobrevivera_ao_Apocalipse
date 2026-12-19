import test from 'node:test';
import assert from 'node:assert/strict';
import { criarReferenciasDeImagem, aguardaImagem, confirmarImagens } from '../imagens-itens.js';

test('a imagem atrasada mantém o item anterior até a segunda leitura', () => {
    const cache = { antiga: 'A' };
    const item = { imagemId: 'nova', dados: { img: '' } };
    assert.equal(aguardaImagem(item, cache), true);
    cache.nova = 'B';
    assert.equal(aguardaImagem(item, cache), false);
    assert.equal(aguardaImagem({ dados: { img: 'inline' } }, cache), false);
    assert.equal(aguardaImagem(null, cache), false);
});

test('a troca da arte não reutiliza o arquivo da posição nem altera a referência ao repetir o salvamento', () => {
    const ref = criarReferenciasDeImagem();
    const slot = {};
    ref.carregar(slot, 'mochila_inv-2', 'A');
    assert.equal(ref.obter(slot, 'A'), 'mochila_inv-2');
    const nova = ref.obter(slot, 'B');
    assert.match(nova, /^item_/);
    assert.equal(ref.obter(slot, 'B'), nova);
    ref.liberar(slot);
    assert.notEqual(ref.obter(slot, 'B'), nova);
    ref.carregar(slot, 'transferencia_teste', 'C');
    assert.equal(ref.obter(slot, 'C'), 'transferencia_teste');
});

test('somente confirma todas as imagens quando o servidor devolve o conteúdo salvo', async () => {
    const lote = [['foto1', 'A'], ['foto2', 'B']];
    const ler = (metadata, imagem) => async id => ({ metadata, data: () => ({ imagem: id === 'foto1' ? 'A' : imagem }) });
    await confirmarImagens(lote, ler({}, 'B'));
    await assert.rejects(confirmarImagens(lote, ler({}, '')), /não confirmada/);
    await assert.rejects(confirmarImagens(lote, ler({ fromCache: true }, 'B')), /não confirmada/);
    await assert.rejects(confirmarImagens(lote, ler({ hasPendingWrites: true }, 'B')), /não confirmada/);
    await assert.rejects(confirmarImagens(lote, async () => { throw Error('offline'); }), /offline/);
});
