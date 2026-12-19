// As imagens chegam por uma consulta independente. Não confundir uma imagem
// ainda em trânsito com a remoção explícita de um item.
export function aguardaImagem(item, imagens) {
    return Boolean(item?.imagemId && !imagens[item.imagemId] && !item.dados?.img);
}

export function criarReferenciasDeImagem() {
    const slots = new WeakMap();
    return {
        carregar(slot, id, imagem) {
            slots.set(slot, { id, imagem: imagem || '' });
        },
        liberar(slot) {
            slots.delete(slot);
        },
        obter(slot, imagem) {
            const anterior = slots.get(slot);
            if (anterior && anterior.imagem === imagem) return anterior.id;
            const id = imagem ? 'item_' + crypto.randomUUID() : '';
            slots.set(slot, { id, imagem });
            return id;
        }
    };
}

export async function confirmarImagens(gravadas, ler) {
    await Promise.all(gravadas.map(async ([id, imagem]) => {
        const registro = await ler(id);
        if (registro.metadata.hasPendingWrites || registro.metadata.fromCache || registro.data()?.imagem !== imagem) {
            throw new Error('Imagem não confirmada pelo servidor.');
        }
    }));
}
