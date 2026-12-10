const { verify } = require('node:crypto');
const { operarCota } = require('../lib/cota-imagem');

const projeto = 'painel-ficha-apocalipse';
const emailMestre = 'rpggrupoc5@gmail.com';
const certificadosUrl = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const modelo = '@cf/black-forest-labs/flux-1-schnell';
const LIMITE_PROMPT = 1200;
const LIMITE_IMAGEM = 4 * 1024 * 1024;
let certificados = {};
let certificadosAte = 0;

async function verificarSessao(autorizacao) {
    const token = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/.exec(autorizacao || '')?.[1];
    if (!token || token.length > 8192) return false;

    const [cabecalho, dados, assinatura] = token.split('.');
    let header, claims;
    try {
        header = JSON.parse(Buffer.from(cabecalho, 'base64url'));
        claims = JSON.parse(Buffer.from(dados, 'base64url'));
    } catch { return false; }

    const agora = Math.floor(Date.now() / 1000);
    if (header?.alg !== 'RS256' || typeof header.kid !== 'string'
        || claims?.aud !== projeto
        || claims.iss !== `https://securetoken.google.com/${projeto}`
        || typeof claims.sub !== 'string' || !claims.sub || claims.sub.length > 128
        || !Number.isInteger(claims.exp) || claims.exp <= agora
        || !Number.isInteger(claims.iat) || claims.iat > agora
        || !Number.isInteger(claims.auth_time) || claims.auth_time > agora
        || typeof claims.email !== 'string' || !claims.email
        || claims.firebase?.sign_in_provider === 'anonymous'
        || (claims.email.toLowerCase() === emailMestre && claims.email_verified !== true)) return false;

    try {
        if (Date.now() >= certificadosAte) {
            const resposta = await fetch(certificadosUrl, { signal: AbortSignal.timeout(8000), redirect: 'error' });
            if (!resposta.ok) throw new Error('Não foi possível validar a sessão do Mestre.');
            certificados = await resposta.json();
            const idade = Number(/max-age=(\d+)/.exec(resposta.headers.get('cache-control') || '')?.[1] || 60);
            certificadosAte = Date.now() + idade * 1000;
        }
        if (!Object.hasOwn(certificados, header.kid)) return false;
        const valido = verify(
            'RSA-SHA256',
            Buffer.from(`${cabecalho}.${dados}`),
            certificados[header.kid],
            Buffer.from(assinatura, 'base64url')
        );
        return valido ? { uid: claims.sub, mestre: claims.email.toLowerCase() === emailMestre } : null;
    } catch {
        return false;
    }
}

module.exports = async function gerarImagem(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    function falhar(status, mensagem) {
        res.statusCode = status;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ mensagem }));
    }

    if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return falhar(405, 'Método inválido.');
    }

    const conta = await verificarSessao(req.headers.authorization);
    if (!conta) {
        return falhar(403, 'Entre na sua conta para gerar imagens.');
    }

    const dadosPedido = req.body || {};
    const acao = dadosPedido.acao || 'gerar';
    if (!['gerar', 'consultar', 'consultar-ficha', 'liberar'].includes(acao)) return falhar(400, 'Ação inválida.');
    async function cota() {
        try {
            const estado = await operarCota(conta, { ...dadosPedido, acao });
            res.setHeader('X-Cota-Imagem', JSON.stringify(estado));
            return estado;
        } catch (erro) {
            if (erro.cota) res.setHeader('X-Cota-Imagem', JSON.stringify(erro.cota));
            if (!erro.status) console.error('Contador de imagens:', erro.name);
            falhar(erro.status || 503, erro.status ? erro.message : 'Não foi possível atualizar o contador de imagens.');
            return null;
        }
    }

    if (acao !== 'gerar') {
        const estado = await cota();
        if (!estado) return;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        return res.end(JSON.stringify(estado));
    }

    const descricao = req.body?.descricao;
    if (typeof descricao !== 'string' || !descricao.trim() || descricao.length > LIMITE_PROMPT) {
        return falhar(400, 'A descrição da imagem está vazia ou longa demais.');
    }

    const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
    const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
    if (!accountId || !apiToken) {
        return falhar(503, 'Cloudflare ainda não está configurada no servidor. Adicione CLOUDFLARE_ACCOUNT_ID e CLOUDFLARE_API_TOKEN às variáveis de ambiente da Vercel.');
    }
    if (!/^[a-f0-9]{32}$/i.test(accountId)) {
        return falhar(503, 'O ID da conta Cloudflare configurado no servidor não é válido.');
    }

    if (!await cota() || res.destroyed) return;

    const conexao = new AbortController();
    res.on('close', () => { if (!res.writableEnded) conexao.abort(); });
    const timer = setTimeout(() => conexao.abort(), 120000);
    try {
        const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${modelo}`;
        const resposta = await fetch(url, {
            method: 'POST',
            redirect: 'error',
            signal: conexao.signal,
            headers: {
                'Authorization': `Bearer ${apiToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ prompt: descricao.trim(), steps: 4 })
        });

        if (!resposta.ok) {
            if (resposta.status === 429) return falhar(429, 'A cota diária gratuita da Cloudflare foi atingida ou o serviço está sem capacidade. Tente novamente mais tarde.');
            if ([401, 403].includes(resposta.status)) return falhar(503, 'A chave Cloudflare não tem permissão para executar Workers AI. Confira as variáveis e a permissão Workers AI Read.');
            const falha = await resposta.json().catch(() => null);
            const codigos = falha?.errors?.map(item => Number(item?.code)).filter(Number.isFinite) || [];
            console.error('Cloudflare Workers AI retornou HTTP', resposta.status, 'códigos:', codigos);
            return falhar(502, 'A Cloudflare não conseguiu gerar a imagem agora. Tente novamente em instantes.');
        }

        const dados = await resposta.json();
        const imagemBase64 = dados?.result?.image;
        if (!dados?.success || typeof imagemBase64 !== 'string' || !imagemBase64) {
            const codigo = dados?.errors?.[0]?.code;
            console.error('Resposta inválida do Workers AI:', codigo || 'sem código');
            return falhar(codigo === 3036 ? 429 : 502, codigo === 3036
                ? 'A cota diária gratuita da Cloudflare foi atingida. Tente novamente mais tarde.'
                : 'A Cloudflare não retornou uma imagem válida. Tente novamente.');
        }

        const imagem = Buffer.from(imagemBase64, 'base64');
        if (!imagem.length || imagem.length > LIMITE_IMAGEM || !(imagem[0] === 0xff && imagem[1] === 0xd8 && imagem[2] === 0xff)) {
            return falhar(502, 'A Cloudflare retornou uma imagem inválida ou maior que o limite aceito.');
        }

        res.statusCode = 200;
        res.setHeader('Content-Type', 'image/jpeg');
        res.setHeader('Content-Length', String(imagem.length));
        return res.end(imagem);
    } catch (erro) {
        if (res.destroyed || conexao.signal.aborted) {
            if (!res.destroyed) return falhar(504, 'A geração demorou demais. Tente novamente.');
            return;
        }
        console.error('Falha ao chamar Cloudflare Workers AI:', erro?.name || 'erro');
        return falhar(502, 'Não foi possível conectar à Cloudflare. Tente novamente em instantes.');
    } finally {
        clearTimeout(timer);
    }
};
