const TIPOS = { imagem: 'Imagem', texto: 'Texto', pdf: 'PDF', audio: 'Áudio', video: 'Vídeo', outro: 'Arquivo' };
const MARCADOR = '[drive-v1] ';
const EXTENSOES = {
    imagem: /\.(?:avif|gif|jpe?g|png|svg|webp|bmp)$/i,
    texto: /\.(?:csv|md|tsv|txt)$/i,
    pdf: /\.pdf$/i,
    audio: /\.(?:aac|flac|m4a|mp3|oga|ogg|opus|wav)$/i,
    video: /\.(?:m4v|mov|mp4|ogv|webm)$/i
};

export function localizarArquivoGoogle(url) {
    let id;
    if (url.hostname === 'drive.google.com') {
        id = /^\/file\/(?:u\/\d+\/)?d\/([\w-]+)(?:\/|$)/.exec(url.pathname)?.[1]
            || (['/open', '/uc'].includes(url.pathname) && url.searchParams.get('id'));
    } else if (url.hostname === 'drive.usercontent.google.com' && url.pathname === '/download') {
        id = url.searchParams.get('id');
    }
    return id && /^[\w-]+$/.test(id) ? { id, chave: url.searchParams.get('resourcekey') } : null;
}

export function enderecoGoogleMidia(url) {
    const arquivo = localizarArquivoGoogle(url);
    if (!arquivo) return null;
    const direto = new URL('https://drive.usercontent.google.com/download');
    direto.searchParams.set('id', arquivo.id);
    direto.searchParams.set('export', 'download');
    if (arquivo.chave) direto.searchParams.set('resourcekey', arquivo.chave);
    return direto;
}

export function prepararArquivoDrive(link, tipo, nome) {
    const url = new URL(link.trim());
    if (url.protocol !== 'https:' || url.username || url.password || url.port
        || !url.hostname.includes('.') || /\.(?:local|localhost)$/.test(url.hostname)
        || /^\d+(?:\.\d+){3}$/.test(url.hostname) || url.href.length > 1500) {
        throw new Error('Cole um link público HTTPS de até 1.500 caracteres.');
    }
    if (!Object.hasOwn(TIPOS, tipo)) throw new Error('Escolha o tipo de arquivo.');
    return { url: url.href, tipo, nome: nome.trim().slice(0, 100) || TIPOS[tipo] };
}

export function codificarArquivoDrive(arquivo) {
    return MARCADOR + JSON.stringify(arquivo);
}

export function lerArquivoDrive(mensagem) {
    if (mensagem.senderUid !== 'MESTRE' || !mensagem.texto?.startsWith(MARCADOR)) return null;
    try {
        const dados = JSON.parse(mensagem.texto.slice(MARCADOR.length));
        return prepararArquivoDrive(dados.url, dados.tipo, dados.nome);
    } catch { return null; }
}

function enderecoVisualizacao(arquivo) {
    const url = new URL(arquivo.url);
    const googleDrive = localizarArquivoGoogle(url);
    if (googleDrive) {
        const previa = new URL('https://drive.google.com/file/d/' + googleDrive.id + '/preview');
        if (googleDrive.chave) previa.searchParams.set('resourcekey', googleDrive.chave);
        return { url: previa, google: true };
    }
    if (url.hostname === 'docs.google.com' && /^\/(document|spreadsheets|presentation)\/d\/[\w-]+(?:\/|$)/.test(url.pathname)) {
        url.pathname = url.pathname.split('/').slice(0, 4).join('/') + '/preview';
        const chave = url.searchParams.get('resourcekey');
        url.search = '';
        if (chave) url.searchParams.set('resourcekey', chave);
        return { url, google: true };
    }
    if (['dropbox.com', 'www.dropbox.com'].includes(url.hostname) && /^\/(?:s\/|scl\/fi\/)/.test(url.pathname)) {
        url.searchParams.delete('dl');
        url.searchParams.set('raw', '1');
    }
    return { url, google: false };
}

function tipoPorMime(mime = '') {
    const tipo = mime?.split(';')[0].trim().toLowerCase() || '';
    if (tipo === 'application/pdf') return 'pdf';
    if (/^text\/(?:plain|csv|tab-separated-values|markdown)$/.test(tipo)) return 'texto';
    const formato = tipo.split('/')[0];
    return formato === 'image' ? 'imagem' : ['audio', 'video'].includes(formato) ? formato : 'outro';
}

function detectarMidiaNoNavegador(url) {
    return new Promise(resolver => {
        const midia = document.createElement('video');
        midia.preload = 'metadata';
        function concluir(tipo) {
            clearTimeout(prazo);
            midia.onloadedmetadata = midia.onerror = null;
            midia.removeAttribute('src');
            midia.load();
            resolver(tipo);
        }
        const prazo = setTimeout(() => concluir('outro'), 5000);
        midia.onloadedmetadata = () => concluir(midia.videoWidth > 0 ? 'video' : 'audio');
        midia.onerror = () => concluir('outro');
        midia.src = url.href;
        midia.load();
    });
}

async function detectarTipoArquivo(arquivo, detectarGoogle, aoVivo) {
    const url = new URL(arquivo.url);
    const extensao = Object.keys(EXTENSOES).find(tipo => EXTENSOES[tipo].test(url.pathname));
    if (extensao) return extensao;
    const google = localizarArquivoGoogle(url);
    if (google) return tipoPorMime(await detectarGoogle(google).catch(() => ''));
    if (url.hostname === 'docs.google.com') return 'outro';
    const endereco = enderecoVisualizacao(arquivo).url;
    try {
        const resposta = await fetch(endereco, {
            method: 'HEAD', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(3000)
        });
        const tipo = resposta.ok ? tipoPorMime(resposta.headers.get('content-type')) : 'outro';
        if (tipo !== 'outro') return tipo;
    } catch {}
    return aoVivo ? detectarMidiaNoNavegador(endereco) : 'outro';
}

async function abrirTexto(url, sinal) {
    const resposta = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: sinal });
    if (!resposta.ok || !resposta.body || !/^text\/(plain|csv|tab-separated-values|markdown)(?:;|$)/i.test(resposta.headers.get('content-type') || '')) {
        await resposta.body?.cancel();
        throw new Error();
    }
    const limite = 256 * 1024;
    const leitor = resposta.body.getReader();
    const decoder = new TextDecoder();
    let tamanho = 0, texto = '';
    try {
        while (true) {
            const { value, done } = await leitor.read();
            if (done) return texto + decoder.decode();
            const parte = value.subarray(0, limite - tamanho);
            texto += decoder.decode(parte, { stream: true });
            tamanho += parte.length;
            if (tamanho >= limite) {
                await leitor.cancel();
                return texto + decoder.decode() + '\n\nPrévia limitada. Abra o original para ler o arquivo completo.';
            }
        }
    } finally { leitor.releaseLock(); }
}

export function cartaoArquivoDrive(arquivo, comTitulo = true, enderecoMidia = null) {
    const cartao = document.createElement('div');
    cartao.className = 'arquivo-drive-cartao';
    const original = document.createElement('a');
    original.href = arquivo.url;
    original.target = '_blank';
    original.rel = 'noopener noreferrer';
    original.textContent = 'Abrir original';
    if (comTitulo) {
        const titulo = document.createElement('strong');
        titulo.textContent = TIPOS[arquivo.tipo] + ' · ' + arquivo.nome;
        cartao.append(titulo);
    }
    const { url, google } = enderecoVisualizacao(arquivo);
    if (arquivo.tipo !== 'outro' || google) {
        const detalhes = document.createElement('details');
        const resumo = document.createElement('summary');
        resumo.textContent = 'Ver aqui';
        const previa = document.createElement('div');
        detalhes.append(resumo, previa);
        let leitura;
        detalhes.addEventListener('toggle', async () => {
            leitura?.abort();
            previa.replaceChildren();
            if (!detalhes.open) return;
            const aviso = () => { previa.textContent = 'Prévia indisponível. Use Abrir original.'; };
            const midia = ['audio', 'video'].includes(arquivo.tipo);
            const abrirVisualizadorGoogle = () => {
                const visor = document.createElement('iframe');
                visor.title = arquivo.nome;
                visor.setAttribute('sandbox', 'allow-scripts allow-same-origin');
                visor.referrerPolicy = 'no-referrer';
                visor.src = url.href;
                previa.replaceChildren(visor);
            };
            if (google) {
                abrirVisualizadorGoogle();
            } else if (arquivo.tipo === 'pdf') {
                const visor = document.createElement('iframe');
                visor.title = arquivo.nome;
                visor.setAttribute('sandbox', '');
                visor.referrerPolicy = 'no-referrer';
                visor.src = url.href;
                previa.append(visor);
            } else if (arquivo.tipo === 'texto') {
                const tentativa = new AbortController();
                leitura = tentativa;
                previa.textContent = 'Carregando texto…';
                try {
                    const texto = await abrirTexto(url.href, AbortSignal.any([tentativa.signal, AbortSignal.timeout(12000)]));
                    if (tentativa.signal.aborted) return;
                    const pre = document.createElement('pre');
                    pre.textContent = texto;
                    previa.replaceChildren(pre);
                } catch { if (!tentativa.signal.aborted) aviso(); }
            } else {
                const elemento = document.createElement(midia ? arquivo.tipo : 'img');
                elemento.onerror = () => {
                    if (detalhes.open && elemento.parentNode === previa) aviso();
                };
                if (midia) {
                    elemento.controls = true;
                    elemento.preload = 'metadata';
                    if (arquivo.tipo === 'video') elemento.playsInline = true;
                } else {
                    elemento.alt = arquivo.nome;
                    elemento.referrerPolicy = 'no-referrer';
                }
                elemento.src = enderecoMidia || url.href;
                previa.append(elemento);
            }
        });
        cartao.append(detalhes);
    }
    cartao.append(original);
    return cartao;
}

export function configurarLinksDrives(painel, { compartilhar, reproduzir, enderecoMidia, adicionarPlaylist, detectarGoogle }) {
    const form = painel.querySelector('form');
    const { link, nome, destino } = form.elements;
    const lista = painel.querySelector('[data-drive-jogadores]');
    const retorno = painel.querySelector('[data-drive-retorno]');
    const previa = painel.querySelector('[data-drive-previa]');
    const botoes = [...form.querySelectorAll('button')];
    let jogadores = [], ocupado = false;

    function atualizar() {
        lista.hidden = destino.value !== 'escolher';
        botoes.forEach(botao => { botao.disabled = ocupado; });
    }
    function obterArquivo() {
        try { return prepararArquivoDrive(link.value, 'outro', nome.value); }
        catch (erro) {
            if (erro instanceof TypeError) throw new Error('Cole o link público completo do arquivo.');
            throw erro;
        }
    }
    function destinos() {
        const marcados = new Set([...lista.querySelectorAll('input:checked')].map(caixa => caixa.value));
        const selecionados = jogadores.filter(jogador => destino.value === 'todos' || marcados.has(jogador.uid));
        if (!selecionados.length) throw new Error('Escolha ao menos um jogador.');
        return selecionados;
    }
    function limparPrevia() { previa.replaceChildren(); }
    form.addEventListener('input', evento => {
        if ([link, nome].includes(evento.target)) limparPrevia();
        atualizar();
    });
    form.addEventListener('submit', async evento => {
        evento.preventDefault();
        if (ocupado) return;
        ocupado = true;
        atualizar();
        retorno.textContent = '';
        try {
            const acao = evento.submitter?.value;
            const aoVivo = ['ao-vivo', 'playlist'].includes(acao);
            const arquivo = obterArquivo();
            const titulo = nome.value.trim();
            const selecionados = ['ao-vivo', 'compartilhar'].includes(acao) ? destinos() : [];
            const todos = destino.value === 'todos';
            retorno.textContent = 'Identificando o arquivo…';
            arquivo.tipo = await detectarTipoArquivo(arquivo, detectarGoogle, aoVivo);
            arquivo.nome = titulo || TIPOS[arquivo.tipo];
            retorno.textContent = '';
            if (aoVivo && !['audio', 'video'].includes(arquivo.tipo)) {
                throw new Error('A reprodução ao vivo e as playlists precisam de um link de áudio ou vídeo reconhecido. Para outros arquivos, use Compartilhar no Walk Talk.');
            }
            if (acao === 'previa') {
                let fonte;
                if (['audio', 'video'].includes(arquivo.tipo)) {
                    try { fonte = enderecoMidia(arquivo); } catch {}
                }
                const cartao = cartaoArquivoDrive(arquivo, false, fonte);
                previa.replaceChildren(cartao);
                cartao.querySelector('details')?.setAttribute('open', '');
            } else if (acao === 'playlist') {
                adicionarPlaylist(arquivo);
            } else if (acao === 'ao-vivo') {
                await reproduzir(arquivo, selecionados, mensagem => { retorno.textContent = mensagem; });
                retorno.textContent = 'Reprodução iniciada para os jogadores selecionados.';
            } else {
                await compartilhar(arquivo, selecionados, todos);
                retorno.textContent = 'Arquivo enviado para o chat do Walk Talk.';
            }
        } catch (erro) {
            retorno.textContent = erro.code ? 'Falha no envio. Tente novamente.' : erro.message;
        } finally {
            ocupado = false;
            atualizar();
        }
    });
    return {
        jogadores(novos) {
            jogadores = novos;
            const marcados = new Set([...lista.querySelectorAll('input:checked')].map(caixa => caixa.value));
            lista.replaceChildren(...novos.map(jogador => {
                const label = document.createElement('label');
                const input = document.createElement('input');
                input.type = 'checkbox';
                input.value = jogador.uid;
                input.checked = marcados.has(jogador.uid);
                label.append(input, document.createTextNode(jogador.nome || jogador.email || 'Jogador'));
                return label;
            }));
            if (!novos.length) lista.textContent = 'Nenhum jogador cadastrado.';
            atualizar();
        },
        reiniciar() {
            form.reset();
            limparPrevia();
            retorno.textContent = '';
            this.jogadores([]);
        }
    };
}
