const categoriasImagem = {
    comida: '🥫', bebida: '🧴', remedio: '💊', arma_branca: '⚔️', arma_de_fogo: '🎯', item_aleatorio: '📦'
};

const pesoItens = itens => itens.reduce((total, item) =>
    total + (Number(item?.dados?.qtd) || 1) * (Number(String(item?.dados?.peso || '0').replace(',', '.')) || 0), 0);

const ehCofre = item => /^COFRE:\d+$/.test(item?.posicao || '');

export function posicaoLivreCofre(itens, dados) {
    const cofre = itens.filter(ehCofre);
    const ocupados = new Set(cofre.map(item => item.posicao));
    const livre = Array.from({ length: 12 }, (_, i) => 'COFRE:' + i).find(posicao => !ocupados.has(posicao));
    if (cofre.length >= 12 || !livre) throw new Error('O cofre do destinatário está cheio.');
    if (pesoItens([...cofre, { dados }]) > 100 + 1e-9) {
        throw new Error('O cofre do destinatário ultrapassaria o limite de 100 kg.');
    }
    return livre;
}

export function preservarEntregasDoCofre(locais, remotos, entregasVistas) {
    const recebidos = remotos.filter(item => ehCofre(item) && item.entregaLootId && !entregasVistas.has(item.entregaLootId));
    if (!recebidos.length) return locais;
    const ocupados = new Set(locais.map(item => item.posicao));
    if (recebidos.some(item => ocupados.has(item.posicao))) {
        throw new Error('O Mestre enviou um item para um espaço que você também editou. Atualize a ficha antes de editar esse espaço.');
    }
    const itens = [...locais, ...recebidos];
    const cofre = itens.filter(ehCofre);
    if (cofre.length > 12 || pesoItens(cofre) > 100 + 1e-9) {
        throw new Error('Chegou um item do Mestre e o cofre atingiu o limite. Atualize a ficha antes de guardar mais itens.');
    }
    return itens;
}

// Cada entrada aponta para um arquivo conferido para o item exato do catálogo.
const fotosCommons = new Map([
    ['maçã', 'File:Red apple on white background.jpg'],
    ['banana', 'File:Banana fruit on white background.jpg'],
    ['café em grãos', 'File:Roasted coffee beans.jpg'],
    ['batata doce', 'File:Sweet Potatos.jpg']
]);

function imagemDaCategoria(item) {
    const tela = document.createElement('canvas');
    tela.width = tela.height = 192;
    const desenho = tela.getContext('2d');
    const fundo = desenho.createLinearGradient(0, 0, 192, 192);
    fundo.addColorStop(0, '#56583b');
    fundo.addColorStop(1, '#23251c');
    desenho.fillStyle = fundo;
    desenho.fillRect(0, 0, 192, 192);
    desenho.strokeStyle = '#bda477';
    desenho.lineWidth = 3;
    desenho.strokeRect(8, 8, 176, 176);
    desenho.font = '74px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
    desenho.textAlign = 'center';
    desenho.textBaseline = 'middle';
    desenho.fillText(categoriasImagem[item.categoria] || categoriasImagem.item_aleatorio, 96, 77);
    desenho.font = 'bold 22px sans-serif';
    desenho.fillStyle = '#fff1d9';
    desenho.fillText(item.nome, 96, 139, 158);
    return tela.toDataURL('image/webp', 0.72);
}

async function baixarMiniatura(url, signal) {
    const origem = new URL(url, location.href);
    const origensPermitidas = [location.origin, 'https://upload.wikimedia.org', 'https://thumb.wikimedia.org'];
    if (!origensPermitidas.includes(origem.origin)) return '';
    const resposta = await fetch(origem.href, { signal, credentials: 'omit' });
    if (!resposta.ok || !/^image\/(jpeg|png|webp|avif)(;|$)/i.test(resposta.headers.get('content-type') || '')) return '';
    const arquivo = await resposta.blob();
    if (arquivo.size > 2 * 1024 * 1024) return '';
    const imagem = await createImageBitmap(arquivo);
    try {
        const escala = Math.min(1, 210 / Math.max(imagem.width, imagem.height));
        const tela = document.createElement('canvas');
        tela.width = Math.max(1, Math.round(imagem.width * escala));
        tela.height = Math.max(1, Math.round(imagem.height * escala));
        tela.getContext('2d').drawImage(imagem, 0, 0, tela.width, tela.height);
        const miniatura = tela.toDataURL('image/webp', 0.7);
        return miniatura.length <= 32000 ? miniatura : '';
    } finally {
        imagem.close();
    }
}

function textoDosMetadados(valor) {
    return new DOMParser().parseFromString(String(valor || ''), 'text/html').body.textContent.trim();
}

async function fotoConferida(nomeArquivo, signal) {
    const consulta = new URLSearchParams({
        action: 'query', titles: nomeArquivo, prop: 'imageinfo', iiprop: 'url|extmetadata',
        iiurlwidth: '250', format: 'json', formatversion: '2', origin: '*'
    });
    const resposta = await fetch('https://commons.wikimedia.org/w/api.php?' + consulta, { signal, credentials: 'omit' });
    if (!resposta.ok) return null;
    const json = await resposta.json();
    const pagina = json.query?.pages?.find(arquivo => arquivo.title === nomeArquivo);
    const info = pagina?.imageinfo?.[0];
    const meta = info?.extmetadata;
    const licenca = meta?.License?.value;
    const cc0 = licenca === 'cc0' || licenca === 'cc-zero';
    const dominioPublico = licenca === 'pd' && meta?.Copyrighted?.value === 'False';
    const autor = textoDosMetadados(meta?.Artist?.value);
    const atribuicao = licenca === 'cc-by-4.0' && autor && autor.length <= 90;
    if (!dominioPublico && !cc0 && !atribuicao) return null;
    if (!info?.thumburl || !Number.isInteger(pagina.pageid)) return null;

    const img = await baixarMiniatura(info.thumburl, signal);
    if (!img) return null;
    const nomeLicenca = atribuicao
        ? 'CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ (miniatura redimensionada)'
        : cc0 ? 'CC0' : 'domínio público';
    const fonte = 'https://commons.wikimedia.org/?curid=' + pagina.pageid;
    const credito = ['Imagem do Wikimedia Commons', autor.slice(0, 90), nomeLicenca, fonte].filter(Boolean).join(' · ');
    return { img, credito };
}

export async function imagemParaLoot(item, limiteImagem = 900 * 1024) {
    if (item.imagemAnexada) {
        const imagem = item.imagem;
        if (typeof imagem === 'string' && imagem.length <= limiteImagem
            && /^data:image\/(?:gif|png|jpeg|webp|avif);base64,/i.test(imagem)) {
            return { img: imagem, credito: '' };
        }
        throw new Error('Não foi possível preparar a imagem escolhida. Anexe o arquivo novamente.');
    }
    const tempo = new AbortController();
    const limite = setTimeout(() => tempo.abort(), 4000);
    try {
        if (item.imagem) {
            if (/^data:image\//i.test(item.imagem)) {
                const resposta = await fetch(item.imagem, { signal: tempo.signal });
                const arquivo = await resposta.blob();
                if (arquivo.size <= 15 * 1024 * 1024) {
                    const bitmap = await createImageBitmap(arquivo);
                    try {
                        const escala = Math.min(1, 210 / Math.max(bitmap.width, bitmap.height));
                        const tela = document.createElement('canvas');
                        tela.width = Math.max(1, Math.round(bitmap.width * escala));
                        tela.height = Math.max(1, Math.round(bitmap.height * escala));
                        tela.getContext('2d').drawImage(bitmap, 0, 0, tela.width, tela.height);
                        const miniatura = tela.toDataURL('image/webp', 0.7);
                        if (miniatura.length <= 32000) return { img: miniatura, credito: '' };
                    } finally {
                        bitmap.close?.();
                    }
                }
            } else {
                const img = await baixarMiniatura(item.imagem, tempo.signal).catch(() => '');
                if (img) return { img, credito: '' };
            }
        }

        const nomeArquivo = fotosCommons.get(item.nome.trim().normalize('NFC').toLocaleLowerCase('pt-BR'));
        if (nomeArquivo) {
            const foto = await fotoConferida(nomeArquivo, tempo.signal);
            if (foto) return foto;
        }
    } catch {
        // A imagem padrão mantém o envio disponível sem conexão com o catálogo.
    } finally {
        clearTimeout(limite);
    }
    return { img: imagemDaCategoria(item), credito: '' };
}

const aspectoDoLoot = {
    'Água Mineral': 'em garrafa transparente, com tampa lacrada e rótulo simples',
    Guaraná: 'em lata de refrigerante, com ilustração discreta dos frutos e sem marca legível',
    'Suco de Caixinha': 'em embalagem cartonada pequena, com canudo lacrado por fora',
    'Lata de Feijoada': 'em lata metálica fechada, com ilustração discreta de feijão preto no rótulo',
    'Macarrão Instantâneo': 'em pacote plástico fechado, com o bloco de macarrão sugerido pelo formato',
    Refrigerante: 'em lata de alumínio, com cores vivas e sem marca legível',
    Curativo: 'em envelope estéril de papel, com o formato da bandagem visível na embalagem',
    Dipirona: 'em cartela de comprimidos dentro de uma caixa simples de farmácia',
    Kama: 'uma pequena foice de lâmina curva e cabo curto de madeira'
};

const aspectoPorCategoria = {
    comida: 'com a aparência natural do alimento e sua embalagem quando houver',
    bebida: 'no recipiente típico da bebida, com material e formato bem visíveis',
    remedio: 'na apresentação típica de farmácia, com a embalagem em destaque',
    arma_branca: 'como adereço de RPG, com a silhueta do item bem visível',
    arma_de_fogo: 'como adereço inerte de RPG, de perfil e sem pessoas',
    item_aleatorio: 'com o formato e os materiais do objeto bem visíveis'
};

export function descreverLoot({ nome, qtd, categoria, estado, detalhe }) {
    const abertura = qtd === 1 ? 'Uma unidade de ' + nome : qtd + ' unidades de ' + nome + ', separadas e inteiramente visíveis';
    const aparencia = aspectoDoLoot[nome] || aspectoPorCategoria[categoria] || aspectoPorCategoria.item_aleatorio;
    const estadoVisual = estado ? ' O estado é ' + estado.toLocaleLowerCase('pt-BR') + '.' : '';
    const detalheCatalogo = detalhe ? ' ' + detalhe.trim().replace(/[.!?]$/, '') + '.' : '';
    return abertura + ', ' + aparencia + '.' + estadoVisual + detalheCatalogo +
        ' Arte de inventário para um RPG pós-apocalíptico, com luz suave, fundo escuro simples e sem legendas.';
}
