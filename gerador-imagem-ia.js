const ESTILO_TRANSPARENTE = ". Keep the exact subject and item count. Show the whole subject, separated from all image edges. Use a perfectly flat vivid magenta (#FF00FF) background that reaches every edge, without texture, gradients, floor, shadow, or scenery. Do not use magenta on the subject. This background instruction overrides earlier background directions. No added text or watermark.";

export function removerCorDeFundo(pixels, largura, altura) {
    const total = largura * altura;
    const amostras = [];
    function amostrar(indice) {
        const i = indice * 4;
        amostras.push([pixels[i], pixels[i + 1], pixels[i + 2]]);
    }
    for (let x = 0; x < largura; x += 2) {
        amostrar(x);
        amostrar((altura - 1) * largura + x);
    }
    for (let y = 1; y < altura - 1; y += 2) {
        amostrar(y * largura);
        amostrar(y * largura + largura - 1);
    }
    const ordenado = valores => valores.sort((a, b) => a - b);
    const mediana = valores => ordenado(valores)[Math.floor(valores.length / 2)];
    const [r, g, b] = [0, 1, 2].map(canal => mediana(amostras.map(pixel => pixel[canal])));
    if (Math.min(r, b) - g < 9) return false;

    const distancia = (vermelho, verde, azul) => Math.max(Math.abs(vermelho - r), Math.abs(verde - g), Math.abs(azul - b));
    const desvios = ordenado(amostras.map(pixel => distancia(...pixel)));
    const desvioBorda = desvios[Math.floor(desvios.length * .8)];
    if (desvioBorda > 28) return false;
    const nucleo = Math.max(7, desvioBorda + 4);
    const tolerancia = nucleo + 10;
    const fila = new Uint32Array(total);
    const visitados = new Uint8Array(total);
    let inicio = 0;
    let fim = 0;

    function adicionar(indice) {
        if (visitados[indice]) return;
        visitados[indice] = 1;
        const i = indice * 4;
        if (distancia(pixels[i], pixels[i + 1], pixels[i + 2]) <= tolerancia) fila[fim++] = indice;
    }

    for (let x = 0; x < largura; x++) {
        adicionar(x);
        adicionar((altura - 1) * largura + x);
    }
    for (let y = 1; y < altura - 1; y++) {
        adicionar(y * largura);
        adicionar(y * largura + largura - 1);
    }

    let removidos = 0;
    let preservados = total;
    while (inicio < fim) {
        const posicao = fila[inicio++];
        const i = posicao * 4;
        const diferenca = distancia(pixels[i], pixels[i + 1], pixels[i + 2]);
        const alfa = Math.round(255 * Math.max(0, (diferenca - nucleo) / (tolerancia - nucleo)));
        pixels[i + 3] = Math.min(alfa, pixels[i + 3]);
        if (alfa === 0) removidos++;
        if (alfa < 128) preservados--;
        const coluna = posicao % largura;
        if (coluna > 0) adicionar(posicao - 1);
        if (coluna < largura - 1) adicionar(posicao + 1);
        if (posicao >= largura) adicionar(posicao - largura);
        if (posicao < total - largura) adicionar(posicao + largura);
    }
    return removidos > total * .02 && preservados >= Math.max(2, total * .001);
}

export async function recortarFundoImagem(blob) {
    const imagem = await createImageBitmap(blob);
    try {
        const canvas = document.createElement('canvas');
        canvas.width = imagem.width;
        canvas.height = imagem.height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(imagem, 0, 0);
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
        if (!removerCorDeFundo(pixels.data, canvas.width, canvas.height)) return null;
        ctx.putImageData(pixels, 0, 0);
        return await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    } finally {
        imagem.close?.();
    }
}

const ESTILO_TRAVADO = ". Create an accurate image of exactly the described item; do not substitute it with another object. Keep the item count and defining details faithful to the description. Centered portrait or product composition as appropriate, with a subtle dark neutral background, realistic materials, clear silhouette, crisp details, no text, no labels, no watermark, subtle post-apocalyptic wear.";
const TERMOS_BLOQUEADOS = [
    'pornografia', 'pornografico', 'nudez explicita', 'sexo explicito', 'estupro',
    'genitais', 'mutilacao explicita', 'desmembramento', 'decapitacao',
    'tortura explicita', 'entranhas expostas', 'orgao exposto', 'gore extremo',
    'pornography', 'explicit nudity', 'explicit sex', 'rape', 'genitals',
    'dismemberment', 'decapitation', 'graphic torture', 'exposed organs', 'extreme gore'
];

const normalizarTexto = texto => texto.toLocaleLowerCase('pt-BR')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();

export async function gerarImagemApocalipse(descricao, informarStatus = () => {}, obterToken = async () => '', contexto = {}, atualizarCota = () => {}, fundoTransparente = false) {
    const texto = String(descricao || '').trim().slice(0, 500);
    if (!texto) throw new Error('Digite uma descrição para gerar a imagem.');
    const textoNormalizado = normalizarTexto(texto);
    if (TERMOS_BLOQUEADOS.some(termo => textoNormalizado.includes(normalizarTexto(termo)))) {
        throw new Error('Essa descrição contém conteúdo que não pode ser enviado ao gerador. Ajuste o texto e tente novamente.');
    }

    let textoEmIngles = texto;
    informarStatus('Traduzindo a descrição…');
    const traducaoAbort = new AbortController();
    const traducaoTimer = setTimeout(() => traducaoAbort.abort(), 7000);
    try {
        const traducaoUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(texto)}&langpair=pt|en`;
        const resposta = await fetch(traducaoUrl, { signal: traducaoAbort.signal, credentials: 'omit' });
        if (resposta.ok) {
            const dados = await resposta.json();
            const traduzido = dados?.responseData?.translatedText?.trim();
            if (traduzido) textoEmIngles = traduzido;
        }
    } catch {
        // Se a tradução falhar ou exceder o tempo limite, usa a descrição original.
    } finally {
        clearTimeout(traducaoTimer);
    }

    informarStatus('Gerando imagem com Cloudflare Workers AI…');
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 120000);
    try {
        const token = await obterToken();
        if (!token) throw new Error('Entre na sua conta para gerar imagens.');
        const response = await fetch('/api/gerar-imagem', {
            method: 'POST',
            signal: abort.signal,
            credentials: 'same-origin',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ ...contexto, descricao: `${textoEmIngles}${fundoTransparente ? ESTILO_TRANSPARENTE : ESTILO_TRAVADO}` })
        });
        const cota = response.headers.get('X-Cota-Imagem');
        if (cota) atualizarCota(JSON.parse(cota));
        if (!response.ok) {
            let mensagem = '';
            try { mensagem = (await response.json())?.mensagem || ''; } catch {}
            if (mensagem) throw new Error(mensagem);
            if (response.status === 429) throw new Error('A cota gratuita diária do gerador foi atingida ou o serviço está ocupado. Tente novamente mais tarde.');
            if (response.status === 403) throw new Error('Entre na sua conta para gerar imagens.');
            throw new Error('O gerador Cloudflare não respondeu agora. Tente novamente em instantes.');
        }
        const tipo = response.headers.get('content-type') || '';
        if (!/^image\//i.test(tipo)) throw new Error('O serviço não retornou uma imagem válida.');
        const blob = await response.blob();
        if (blob.size > 15 * 1024 * 1024) throw new Error('A imagem retornada ultrapassa o tamanho aceito.');
        informarStatus('Imagem recebida. Preparando a prévia…');
        return blob;
    } catch (erro) {
        if (erro.name === 'AbortError') throw new Error('A geração demorou demais. Tente novamente em instantes.');
        throw erro;
    } finally {
        clearTimeout(timer);
    }
}
