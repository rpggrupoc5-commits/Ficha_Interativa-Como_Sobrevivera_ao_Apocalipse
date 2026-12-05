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
    laranja: { nome: 'Laranja queimado', corpo: ['#a83913'], numeros: '#fff6e0' },
    ouro: { nome: 'Ouro', corpo: ['#e5b448', '#c7952d', '#f4cb65'], numeros: '#251605', metalico: .32, verniz: .55, rugosidade: .31 },
    vidro: { nome: 'Vidro', corpo: ['#bee9e9'], numeros: '#102b3a', translucido: true, opacidade: .74, verniz: .9, rugosidade: .18 },
    rajadaverde: { nome: 'Rajada militar verde', corpo: ['#435433', '#596746', '#292e21'], numeros: '#fff6d9', camuflagem: true },
    rajadaamarela: { nome: 'Rajada militar amarelo', corpo: ['#d6ac59', '#ecd18f', '#a68141'], numeros: '#1c150b', camuflagem: true },
    fogo: { nome: 'Fogo', corpo: ['#a33114', '#85202a', '#b7460d'], numeros: '#fff2c3', verniz: .54, rugosidade: .43 },
    neve: { nome: 'Neve', corpo: ['#f4f9fd', '#c6dced', '#e2edf8'], numeros: '#20334b', rugosidade: .66 },
    dragao: { nome: 'Dragão', corpo: ['#1d6653', '#55447e', '#1b343b'], numeros: '#fff0aa', metalico: .18, verniz: .63, rugosidade: .42 },
    vampiro: { nome: 'Vampiro', corpo: ['#68182d', '#391321', '#7c2338'], numeros: '#fff0ee', verniz: .56, rugosidade: .36 }
});

export function normalizarTemaDados(id) {
    return Object.hasOwn(TEMAS_DADOS, id) ? id : TEMA_DADOS_PADRAO;
}

export const TIPOS_DE_DADOS = [4, 6, 8, 10, 12, 20, 100];

export function normalizarPerfilDados(perfil) {
    if (perfil === 'aleatorio') return perfil;
    if (typeof perfil === 'string' && perfil.startsWith('tipos:')) {
        const cores = perfil.slice(6).split(',');
        if (cores.length === TIPOS_DE_DADOS.length && cores.every(cor => Object.hasOwn(TEMAS_DADOS, cor))) return perfil;
    }
    return normalizarTemaDados(perfil);
}

export function coresDaRolagem(perfil, id) {
    if (perfil.startsWith('tipos:')) {
        const cores = perfil.slice(6).split(',');
        return lados => cores[TIPOS_DE_DADOS.indexOf(lados)] || TEMA_DADOS_PADRAO;
    }
    if (perfil !== 'aleatorio') return () => perfil;

    // O ID é igual para todos que recebem a rolagem.
    let estado = 2166136261;
    for (const letra of String(id)) estado = Math.imul(estado ^ letra.charCodeAt(0), 16777619) >>> 0;
    const cores = Object.keys(TEMAS_DADOS);
    for (let i = cores.length - 1; i > 0; i -= 1) {
        estado = (Math.imul(estado, 1664525) + 1013904223) >>> 0;
        const j = Math.floor(estado / 2 ** 32 * (i + 1));
        [cores[i], cores[j]] = [cores[j], cores[i]];
    }
    return (lados, indice) => cores[indice % cores.length];
}

