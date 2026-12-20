// Ganhos medidos por gravação, em dB. Aplicar no buffer uma vez, antes do volume do pad.
// Mantém o MP3 original e evita uma segunda compressão com perdas.
export function nivelar(dados, db, dinamico = true, taxa = 32000) {
    const ganho = 10 ** (db / 20);
    const retorno = 1 - .996 ** (32000 / taxa);
    let atenuacao = 1;
    for (let i = 0; i < dados.length; i++) {
        const x = dados[i] * ganho;
        const pico = Math.abs(x);
        if (!dinamico) {
            dados[i] = pico <= .54 ? x : Math.sign(x) * (.54 + .18 * Math.tanh((pico - .54) / .18));
            continue;
        }
        if (pico > .48 && pico * atenuacao > .48) atenuacao = .48 / pico;
        dados[i] = x * atenuacao;
        atenuacao += (1 - atenuacao) * retorno;
    }
}
