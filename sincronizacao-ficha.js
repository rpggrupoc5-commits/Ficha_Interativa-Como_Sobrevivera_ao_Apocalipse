function porChave(itens, chave) {
    return new Map(itens.filter(item => item?.[chave]).map(item => [item[chave], item]));
}

export function diferencasDaColecao(locais, base, chave, iguais) {
    const atuais = porChave(locais, chave);
    const anteriores = porChave(base, chave);
    return new Set([...new Set([...atuais.keys(), ...anteriores.keys()])].filter(id =>
        !iguais(atuais.get(id), anteriores.get(id))));
}

export function mesclarColecaoFicha(locais, remotos, chave, alterados) {
    const locaisPorId = porChave(locais, chave);
    const resultado = remotos.flatMap(item => !alterados.has(item?.[chave]) ? [item]
        : locaisPorId.has(item[chave]) ? [locaisPorId.get(item[chave])] : []);
    const remotosPorId = porChave(remotos, chave);
    for (const [id, item] of locaisPorId) {
        if (alterados.has(id) && !remotosPorId.has(id)) resultado.push(item);
    }
    return resultado;
}
