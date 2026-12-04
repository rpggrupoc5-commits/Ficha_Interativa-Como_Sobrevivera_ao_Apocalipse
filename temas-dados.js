export const TEMA_DADOS_PADRAO = 'preto';

export const TEMAS_DADOS = Object.freeze({
    preto: { nome: 'Preto fosco', corpo: ['#282b2c'], numeros: '#a6ff36' },
    branco: { nome: 'Branco marfim', corpo: ['#ede8de'], numeros: '#18202a' },
    vermelho: { nome: 'Vermelho rubi', corpo: ['#921c36'], numeros: '#fff4db' },
    acrilico: { nome: 'Acrílico turquesa', corpo: ['#0d515d'], numeros: '#e0ffff', translucido: true },
    amarelo: { nome: 'Amarelo dourado', corpo: ['#eec13f'], numeros: '#211509' },
    misto: { nome: 'Misto azul e magenta', corpo: ['#233e79', '#782b69', '#1a5a61'], numeros: '#fff1c8' },
    azul: { nome: 'Azul cobalto', corpo: ['#204893'], numeros: '#f0f8ff' },
    verde: { nome: 'Verde militar', corpo: ['#3d5028'], numeros: '#fff2b3' },
    roxo: { nome: 'Roxo ametista', corpo: ['#532c77'], numeros: '#fff2fa' },
    laranja: { nome: 'Laranja queimado', corpo: ['#a83913'], numeros: '#fff6e0' }
});

export function normalizarTemaDados(id) {
    return Object.hasOwn(TEMAS_DADOS, id) ? id : TEMA_DADOS_PADRAO;
}
