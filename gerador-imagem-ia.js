const ESTILO_ITEM = 'Realistic tabletop RPG inventory product photograph. Use a clean light neutral gray background and bright diffuse lighting from the front and sides. Show the full object and exact requested count, large and centered with a narrow margin. Frame long props diagonally from tip to base, with a recognizable silhouette. Make materials and colors easy to distinguish. Include no extra props, people, floating labels or watermarks.';
const ESTILO_RETRATO = 'Realistic character portrait for a tabletop survival RPG. Frame the person prominently with balanced front lighting, natural colors, sharp facial details and a simple light neutral background. Preserve the requested appearance, expression and clothing. No captions or watermark.';

export function montarDescricaoImagem(descricao, perfil) {
    const estilo = perfil === 'retrato' ? ESTILO_RETRATO : ESTILO_ITEM;
    return descricao.trim().slice(0, 730) + '\\n\\n' + estilo;
}
const TERMOS_BLOQUEADOS = [
    'pornografia', 'pornografico', 'nudez explicita', 'sexo explicito', 'estupro',
    'genitais', 'mutilacao explicita', 'desmembramento', 'decapitacao',
    'tortura explicita', 'entranhas expostas', 'orgao exposto', 'gore extremo',
    'pornography', 'explicit nudity', 'explicit sex', 'rape', 'genitals',
    'dismemberment', 'decapitation', 'graphic torture', 'exposed organs', 'extreme gore'
];

const normalizarTexto = texto => texto.toLocaleLowerCase('pt-BR')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();

export async function gerarImagemApocalipse(descricao, informarStatus = () => {}, obterToken = async () => '', contexto = {}, atualizarCota = () => {}, perfil = 'item') {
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
            const traduzido = dados?.responseStatus === 200 ? dados.responseData?.translatedText?.trim() : null;
            if (traduzido && traduzido.length <= 730) textoEmIngles = traduzido;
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
            body: JSON.stringify({ ...contexto, descricao: montarDescricaoImagem(textoEmIngles, perfil) })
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
