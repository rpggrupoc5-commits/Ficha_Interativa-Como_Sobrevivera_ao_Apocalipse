import { conferirIdentidade, conferirVinculo } from './itens-sobrevivencia.js';
import { posicaoLivreCofre } from './loot-cofre.js';

const ordenar=(_,valor)=>valor&&typeof valor==='object'&&!Array.isArray(valor)
    ?Object.fromEntries(Object.entries(valor).sort(([a],[b])=>a.localeCompare(b))):valor;
const igual=(a,b)=>JSON.stringify(a,ordenar)===JSON.stringify(b,ordenar);

export function transferenciaDadosItemEquivalentes(a = {}, b = {}) {
    return ['nome', 'qtd', 'peso', 'desc', 'tipo', 'mochilaCapacidade', 'mochilaAtiva', 'tipoMunicao','familia','goles','reciboItem']
        .every(chave => String(a[chave] ?? '') === String(b[chave] ?? ''));
}

// A mesma transação é exercitada no emulador com o SDK cliente e as regras do Mestre.
export async function repassarItem({db,runTransaction,doc,serverTimestamp,usuarioAtual},transferenciaId,fichaDestinoId) {
    const transferenciaRef = doc(db, 'transferenciasItens', transferenciaId);
    await runTransaction(db, async tx => {
        const transferenciaSnap = await tx.get(transferenciaRef);
        if (!transferenciaSnap.exists()) throw new Error('A solicitação não existe mais.');
        const pedido = transferenciaSnap.data();
        if (pedido.status !== 'pendente') throw new Error('Esta solicitação já foi resolvida.');
        if (pedido.fichaOrigemId === fichaDestinoId) throw new Error('O destino precisa ser outro personagem.');
        if (!['itensMochila', 'itensEquipamento'].includes(pedido.origemCampo)) throw new Error('Origem inválida.');

        const origemRef = doc(db, 'fichas', pedido.fichaOrigemId);
        const destinoRef = doc(db, 'fichas', fichaDestinoId);
        const [origemSnap, destinoSnap] = await Promise.all([tx.get(origemRef), tx.get(destinoRef)]);
        if (!origemSnap.exists() || !destinoSnap.exists()) throw new Error('A ficha de origem ou de destino não foi encontrada.');
        const origem = origemSnap.data(), destino = destinoSnap.data();
        if ((origem.proprietarioUid || pedido.fichaOrigemId) === (destino.proprietarioUid || fichaDestinoId)) throw new Error('Escolha uma ficha de outro jogador.');
        if (destino.tipo === 'pdm') throw new Error('O destino precisa ser uma ficha de jogador.');

        const listaOrigem = Array.isArray(origem[pedido.origemCampo]) ? origem[pedido.origemCampo] : [];
        if(listaOrigem.filter(x=>x.posicao===pedido.origemPosicao).length!==1)
            throw Error('Confira a posição do item na origem.');
        const indiceOrigem = listaOrigem.findIndex(item => item?.posicao === pedido.origemPosicao);
        if (indiceOrigem < 0) throw new Error('O item não está mais na posição original. Atualize ou recuse o pedido.');
        const registro = listaOrigem[indiceOrigem];
        conferirVinculo(origem,registro);
        if (!transferenciaDadosItemEquivalentes(registro.dados || {}, pedido.item || {})) throw new Error('O item mudou depois do pedido. Atualize ou recuse a solicitação.');
        if((registro.imagemId||'')!==(pedido.imagemId||''))throw Error('A imagem mudou após o pedido.');
        if ((pedido.item?.tipo === 'mochila' || pedido.item?.mochilaCapacidade) && pedido.item?.mochilaAtiva
            && Array.isArray(origem.itensMochila) && origem.itensMochila.length > 0) {
            throw new Error('A mochila ainda contém itens. Esvazie-a antes de aprovar.');
        }

        const itensDestino = Array.isArray(destino.itensEquipamento) ? [...destino.itensEquipamento] : [];
        const posicao = posicaoLivreCofre(itensDestino, pedido.item);

        const imagemOrigemRef = pedido.imagemId ? doc(db, 'fichas', pedido.fichaOrigemId, 'imagens', pedido.imagemId) : null;
        const imagemSnap = imagemOrigemRef ? await tx.get(imagemOrigemRef) : null;
        if (pedido.imagemId?.startsWith('item_') && !imagemSnap?.data()?.imagem) {
            throw new Error('A imagem ainda não está disponível. Tente novamente antes de transferir o item.');
        }
        const imagemDestinoId = imagemSnap?.data()?.imagem ? 'transferencia_' + transferenciaId : '';
        const imagemDestinoRef = imagemDestinoId ? doc(db, 'fichas', fichaDestinoId, 'imagens', imagemDestinoId) : null;
        const dadosDestino = { ...registro.dados, img: imagemDestinoId ? '' : registro.dados?.img || '' };
        if (dadosDestino.tipo === 'mochila' || dadosDestino.mochilaCapacidade) dadosDestino.mochilaAtiva = false;
        const itemDestino = { dados: dadosDestino, posicao,
            ...(imagemDestinoId ? { imagemId: imagemDestinoId } : {}) };

        if(dadosDestino.reciboItem){
            itemDestino.versaoEstoque=dadosDestino.reciboItem;
            conferirVinculo({...destino,itensEquipamento:[...itensDestino,itemDestino]},itemDestino);
            const estoqueRef=doc(db,'configuracoes','sobrevivencia','estoque',dadosDestino.reciboItem);
            const estoque=(await tx.get(estoqueRef)).data();
            conferirIdentidade(estoque,registro);
            if(estoque.ficha!==pedido.fichaOrigemId||estoque.qtd!==Number(dadosDestino.qtd??1)
                ||!igual(estoque.sv,dadosDestino.sv)||!igual(estoque.frascos,dadosDestino.frascos||{}))throw Error('O registro de item mudou. Confira a origem.');
            tx.update(estoqueRef,{ficha:fichaDestinoId,repasse:transferenciaId});
        }
        tx.update(origemRef, { [pedido.origemCampo]: listaOrigem.filter((_, i) => i !== indiceOrigem) });
        tx.update(destinoRef, { itensEquipamento: [...itensDestino, itemDestino] });
        // A transferência copia a arte sem remover o arquivo da ficha de origem.
        if (imagemDestinoRef) {
            tx.set(imagemDestinoRef, { imagem: imagemSnap.data().imagem });
        }
        tx.update(transferenciaRef, {
            status: 'aceita', revisadoPor: usuarioAtual.uid, revisadoEm: serverTimestamp(),
            fichaDestinoId, fichaDestinoNome: String(destino.nome || 'Personagem sem nome'),
            posicaoDestino: itemDestino.posicao
        });
    });
}
