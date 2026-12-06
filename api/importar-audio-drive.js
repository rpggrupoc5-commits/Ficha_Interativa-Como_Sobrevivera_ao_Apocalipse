const { verify } = require('node:crypto');
const { Readable, Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');

const projeto = 'painel-ficha-apocalipse';
const certificadosUrl = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const formatos = new Set(['audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/mp4', 'audio/aac', 'audio/flac', 'audio/opus', 'video/mp4', 'video/webm', 'video/quicktime']);
const MB = 1024 * 1024;
let certificados = {}, certificadosAte = 0;

async function mestre(autorizacao) {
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
        || claims?.aud !== projeto || claims.iss !== 'https://securetoken.google.com/' + projeto
        || typeof claims.sub !== 'string' || !claims.sub || claims.sub.length > 128
        || !Number.isInteger(claims.exp) || claims.exp <= agora
        || !Number.isInteger(claims.iat) || claims.iat > agora
        || !Number.isInteger(claims.auth_time) || claims.auth_time > agora
        || claims.email !== 'rpggrupoc5@gmail.com' || claims.email_verified !== true) return false;
    if (Date.now() >= certificadosAte) {
        const resposta = await fetch(certificadosUrl, { signal: AbortSignal.timeout(8000), redirect: 'error' });
        if (!resposta.ok) throw new Error('Certificados indisponíveis.');
        certificados = await resposta.json();
        const idade = Number(/max-age=(\d+)/.exec(resposta.headers.get('cache-control') || '')?.[1] || 60);
        certificadosAte = Date.now() + idade * 1000;
    }
    if (!Object.hasOwn(certificados, header.kid)) return false;
    return verify('RSA-SHA256', Buffer.from(cabecalho + '.' + dados), certificados[header.kid], Buffer.from(assinatura, 'base64url'));
}

module.exports = async function importarAudioDrive(req, res) {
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
    const { id, chave = '', detectar = false } = req.body || {};
    if (typeof id !== 'string' || !/^[\w-]{1,200}$/.test(id)
        || typeof chave !== 'string' || !/^[\w-]{0,200}$/.test(chave)) {
        return falhar(400, 'Link do Google Drive inválido.');
    }
    const conexao = new AbortController();
    res.on('close', () => conexao.abort());
    try {
        if (!await mestre(req.headers.authorization)) {
            return falhar(403, 'Entre com a conta verificada do Mestre para importar o arquivo.');
        }
        const url = new URL('https://drive.usercontent.google.com/download');
        url.searchParams.set('id', id);
        url.searchParams.set('export', 'download');
        if (chave) url.searchParams.set('resourcekey', chave);
        const arquivo = await fetch(url, {
            signal: AbortSignal.any([conexao.signal, AbortSignal.timeout(120000)]),
            redirect: 'manual',
            method: detectar === true ? 'HEAD' : 'GET'
        });
        const tipo = arquivo.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
        if (detectar === true && arquivo.ok) {
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ tipo }));
            return;
        }
        if (arquivo.status !== 200 || !arquivo.body || !formatos.has(tipo)) {
            await arquivo.body?.cancel();
            return falhar(422, 'O Google Drive não liberou o download direto deste arquivo. Confira se o leitor pode baixar ou envie o arquivo do aparelho.');
        }
        const limite = (tipo === 'audio/mpeg' ? 200 : 20) * MB;
        const tamanho = Number(arquivo.headers.get('content-length') || 0);
        if (tamanho > limite) {
            await arquivo.body.cancel();
            return falhar(413, 'O arquivo excede o limite da Central de Mídia.');
        }
        res.setHeader('Content-Type', tipo);
        if (tamanho > 0 && !arquivo.headers.has('content-encoding')) res.setHeader('Content-Length', tamanho);
        let enviados = 0;
        const limitar = new Transform({
            transform(bloco, encoding, callback) {
                enviados += bloco.length;
                if (enviados > limite) callback(new Error('Arquivo excede o limite.'));
                else callback(null, bloco);
            }
        });
        await pipeline(Readable.fromWeb(arquivo.body), limitar, res);
    } catch {
        if (res.destroyed || conexao.signal.aborted) return;
        if (res.headersSent) res.destroy();
        else {
            res.removeHeader('Content-Length');
            falhar(502, 'A importação foi interrompida. Tente novamente ou envie o arquivo do aparelho.');
        }
    }
};
