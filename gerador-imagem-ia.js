const ESTILO_TRAVADO = ", gritty post-apocalyptic survival style, hyperrealistic, dark atmospheric lighting, dramatic warm rim light, weathered dirty textures, ruins and smoke background, cinematic unreal engine 5 render, highly detailed";
const TERMOS_BLOQUEADOS = [
    'pornografia', 'pornografico', 'nudez explicita', 'sexo explicito', 'estupro',
    'genitais', 'mutilacao explicita', 'desmembramento', 'decapitacao',
    'tortura explicita', 'entranhas expostas', 'orgao exposto', 'gore extremo',
    'pornography', 'explicit nudity', 'explicit sex', 'rape', 'genitals',
    'dismemberment', 'decapitation', 'graphic torture', 'exposed organs', 'extreme gore'
];

const normalizarTexto = texto => texto.toLocaleLowerCase('pt-BR')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();

export async function gerarImagemApocalipse(descricao, informarStatus = () => {}) {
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

    informarStatus('Gerando imagem nos escombros…');
    const seed = Math.floor(Math.random() * 999999);
    const promptFinal = encodeURIComponent(textoEmIngles + ESTILO_TRAVADO);
    const url = `https://image.pollinations.ai/prompt/${promptFinal}?width=576&height=1024&seed=${seed}&nologo=true&model=flux`;
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 120000);
    try {
        const response = await fetch(url, { signal: abort.signal, credentials: 'omit', mode: 'cors' });
        if (!response.ok) {
            if (response.status === 429) throw new Error('O gerador gratuito está ocupado. Aguarde um pouco e tente novamente.');
            throw new Error('O gerador não respondeu agora. Tente novamente em instantes.');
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
