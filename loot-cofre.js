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

const normalizarBusca = texto => texto.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();

const nomesCommons = {
    'maçã': 'apple fruit', 'banana': 'banana fruit', 'água mineral': 'mineral water bottle',
    'mel em pote': 'honey jar', 'café em grãos': 'coffee beans', 'ovo cozido': 'boiled egg',
    'atum enlatado': 'canned tuna', 'batata doce': 'sweet potato', 'lanterna': 'flashlight',
    'bússola': 'compass', 'pilhas aa': 'AA batteries'
};

function imagemDaCategoria(categoria) {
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
    desenho.font = '86px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
    desenho.textAlign = 'center';
    desenho.textBaseline = 'middle';
    desenho.fillText(categoriasImagem[categoria] || categoriasImagem.item_aleatorio, 96, 96);
    return tela.toDataURL('image/webp', 0.72);
}

async function baixarMiniatura(url, signal) {
    const origem = new URL(url, location.href);
    if (origem.origin !== location.origin && origem.origin !== 'https://upload.wikimedia.org') return '';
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

export async function imagemParaLoot(item) {
    const tempo = new AbortController();
    const limite = setTimeout(() => tempo.abort(), 4000);
    try {
        if (item.imagem) {
            const img = await baixarMiniatura(item.imagem, tempo.signal).catch(() => '');
            if (img) return { img, credito: '' };
        }

        const termo = (nomesCommons[item.nome.toLowerCase()] || item.nome).replace(/["\\]/g, '').trim();
        const busca = new URLSearchParams({
            action: 'query', generator: 'search', gsrsearch: 'intitle:"' + termo + '" filetype:bitmap',
            gsrnamespace: '6', gsrlimit: '8', prop: 'imageinfo', iiprop: 'url|extmetadata',
            iiurlwidth: '250', format: 'json', formatversion: '2', origin: '*'
        });
        const resposta = await fetch('https://commons.wikimedia.org/w/api.php?' + busca, {
            signal: tempo.signal, credentials: 'omit'
        });
        if (resposta.ok) {
            const json = await resposta.json();
            const termoNormalizado = ' ' + normalizarBusca(termo) + ' ';
            for (const pagina of json.query?.pages || []) {
                const info = pagina.imageinfo?.[0];
                const meta = info?.extmetadata;
                const titulo = ' ' + normalizarBusca((pagina.title || '').replace(/^File:/, '').replace(/\.[^.]+$/, '')) + ' ';
                if (!titulo.includes(termoNormalizado)) continue;
                const licenca = meta?.License?.value;
                const dominioPublico = licenca === 'pd' && meta?.Copyrighted?.value === 'False';
                const autor = textoDosMetadados(meta?.Artist?.value);
                const atribuicao = licenca === 'cc-by-4.0' && autor && autor.length <= 90 && Number.isInteger(pagina.pageid);
                if (!dominioPublico && licenca !== 'cc-zero' && !atribuicao) continue;
                if (!info.thumburl || !info.descriptionurl?.startsWith('https://commons.wikimedia.org/wiki/')) continue;
                const img = await baixarMiniatura(info.thumburl, tempo.signal).catch(() => '');
                if (img) {
                    const nomeLicenca = atribuicao
                        ? 'CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ (miniatura redimensionada)'
                        : licenca === 'cc-zero' ? 'CC0' : 'domínio público';
                    const fonte = Number.isInteger(pagina.pageid) ? 'https://commons.wikimedia.org/?curid=' + pagina.pageid : info.descriptionurl;
                    return { img, credito: ['Imagem do Wikimedia Commons', autor.slice(0, 90), nomeLicenca, fonte].filter(Boolean).join(' · ') };
                }
            }
        }
    } catch {
        // A imagem padrão mantém o envio disponível sem conexão com o catálogo.
    } finally {
        clearTimeout(limite);
    }
    return { img: imagemDaCategoria(item.categoria), credito: '' };
}
