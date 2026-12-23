const { createSign } = require('node:crypto');

const PROJETO = 'painel-ficha-apocalipse';
const BANCO = 'projects/' + PROJETO + '/databases/(default)';
const DOCS = 'https://firestore.googleapis.com/v1/' + BANCO + '/documents';
const OAUTH = 'https://oauth2.googleapis.com/token';
const DIA = 86400000;
const JANELA = 43200000;
const LIMITE = 170;
const POR_LOCAL = 1;
const EQUIPAMENTOS = new Set(['CABEÇA', 'COLETE', 'FACE', 'ROUPA', 'MOCHILA', 'MÃO PRINCIPAL', 'MÃO SECUNDÁRIA', 'BOTAS']);
let cacheToken;
let tokenPendente;

function falha(status, mensagem, cota) {
    return Object.assign(new Error(mensagem), { status, cota });
}

async function criarTokenServico() {
    const credencial = process.env.FIREBASE_IMAGE_QUOTA_SERVICE_ACCOUNT;
    if (!credencial) throw falha(503, 'O contador de imagens ainda não está configurado.');
    const { client_email, private_key, project_id } = JSON.parse(credencial);
    if (project_id !== PROJETO || !client_email || !private_key) throw new Error('Credencial do contador inválida.');
    const agora = Math.floor(Date.now() / 1000);
    const codificar = valor => Buffer.from(JSON.stringify(valor)).toString('base64url');
    const dados = codificar({ alg: 'RS256', typ: 'JWT' }) + '.' + codificar({
        iss: client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: OAUTH, iat: agora, exp: agora + 3600
    });
    const assinatura = createSign('RSA-SHA256').update(dados).sign(private_key, 'base64url');
    const resposta = await fetch(OAUTH, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
        body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: dados + '.' + assinatura })
    });
    if (!resposta.ok) throw new Error('OAuth do contador retornou HTTP ' + resposta.status);
    const { access_token, expires_in } = await resposta.json();
    if (!access_token || !Number.isFinite(expires_in)) throw new Error('OAuth não retornou um token válido.');
    cacheToken = { valor: access_token, expira: Date.now() + expires_in * 1000 };
    return access_token;
}

async function obterTokenServico() {
    if (cacheToken?.expira > Date.now() + 60000) return cacheToken.valor;
    tokenPendente ||= criarTokenServico().finally(() => { tokenPendente = null; });
    return tokenPendente;
}

function firestore(sufixo, token, opcoes = {}) {
    return fetch(DOCS + sufixo, {
        redirect: 'error', signal: AbortSignal.timeout(8000), ...opcoes,
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }
    });
}

async function lerDoc(caminho, token, campos = []) {
    const parametro = new URLSearchParams();
    for (const campo of campos) parametro.append('mask.fieldPaths', campo);
    const resposta = await firestore('/' + caminho + (parametro.size ? '?' + parametro : ''), token);
    if (resposta.status === 404) return null;
    if (!resposta.ok) throw new Error('Leitura do contador retornou HTTP ' + resposta.status);
    return resposta.json();
}

const colecao = process.env.VERCEL_ENV === 'preview' ? 'cotasImagemIAPrevia' : 'cotasImagemIA';
const caminhoGlobal = colecao + '/global';
const caminhoJogador = id => colecao + '/ficha-' + id;
const dadosCota = doc => JSON.parse(doc?.fields?.registro?.stringValue || '{}');
const idValido = id => typeof id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(id);

function localValido(local) {
    return typeof local === 'string' && (local === 'retrato' || /^inv-(?:[0-9]|1[0-5])$/.test(local)
        || /^cofre-(?:[1-9]|1[0-2])$/.test(local)
        || (local.startsWith('equip-') && EQUIPAMENTOS.has(local.slice(6))));
}

async function autorizarFicha(token, fichaId, conta, gerenciando) {
    if (!idValido(fichaId)) throw falha(400, 'Selecione uma ficha válida.');
    const ficha = await lerDoc('fichas/' + fichaId, token, ['tipo', 'proprietarioUid', 'edicaoBloqueada']);
    if (!ficha || (gerenciando && ficha.fields?.tipo?.stringValue === 'pdm')) throw falha(404, 'Ficha de jogador indisponível.');
    if (conta.mestre) return;
    if (ficha.fields?.edicaoBloqueada?.booleanValue) throw falha(403, 'O Mestre bloqueou a edição desta ficha.');
    if (fichaId === conta.uid || ficha.fields?.proprietarioUid?.stringValue === conta.uid) return;
    if (idValido(conta.uid)) {
        const acesso = await lerDoc('fichas/' + fichaId + '/acessos/' + conta.uid, token, ['permissao']);
        if (acesso?.fields?.permissao?.stringValue === 'editar') return;
    }
    throw falha(403, 'Sua conta não pode editar esta ficha.');
}

function escrita(caminho, anterior, dados) {
    return {
        update: { name: BANCO + '/documents/' + caminho, fields: { registro: { stringValue: JSON.stringify(dados) } } },
        currentDocument: anterior ? { updateTime: anterior.updateTime } : { exists: false }
    };
}

function resumo(agora, global, ficha, local) {
    const dia = Math.floor(agora / DIA);
    const janela = local ? ficha.locais?.[local] : null;
    const janelaAtiva = janela?.ate > agora;
    return {
        global: Math.max(0, LIMITE - (global.dia === dia ? global.usadas : 0)),
        renovaDia: (dia + 1) * DIA,
        usadasHoje: ficha.dia === dia ? ficha.usadas : 0,
        extras: ficha.extras || 0,
        local: local ? Math.max(0, POR_LOCAL - (janelaAtiva ? janela.usadas : 0)) : null,
        renovaLocal: janelaAtiva ? janela.ate : null,
        agora
    };
}

async function operarCota(conta, dados) {
    const { acao, fichaId, local, quantidade } = dados;
    const gerenciando = acao === 'liberar' || acao === 'consultar-ficha';
    if (gerenciando && !conta.mestre) throw falha(403, 'Apenas o Mestre pode gerenciar as tentativas.');
    if (acao === 'liberar' && (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > LIMITE)) {
        throw falha(400, 'Escolha entre 1 e 170 tentativas extras.');
    }
    const usaCotaLocal = !conta.mestre;
    if (usaCotaLocal && !localValido(local)) throw falha(400, 'Abra um espaço válido da ficha antes de gerar.');
    const token = await obterTokenServico();
    if (usaCotaLocal || gerenciando) await autorizarFicha(token, fichaId, conta, gerenciando);
    const usaRegistroFicha = usaCotaLocal || gerenciando;
    const alterar = acao === 'gerar' || acao === 'liberar';

    for (let tentativa = 0; tentativa < 5; tentativa++) {
        const [docGlobal, docFicha] = await Promise.all([
            lerDoc(caminhoGlobal, token),
            usaRegistroFicha ? lerDoc(caminhoJogador(fichaId), token) : null
        ]);
        const global = dadosCota(docGlobal);
        const ficha = dadosCota(docFicha);
        const agora = Date.now();
        const dia = Math.floor(agora / DIA);
        const estado = resumo(agora, global, ficha, usaCotaLocal ? local : null);
        if (!alterar) return estado;

        const writes = [];
        if (acao === 'liberar') {
            ficha.extras = estado.extras + quantidade;
        } else {
            if (!estado.global) throw falha(429, 'O limite diário de imagens do site foi atingido.', estado);
            if (usaCotaLocal && !estado.local && !estado.extras) {
                throw falha(429, 'Este espaço já usou a tentativa da janela de 12 horas.', estado);
            }
            writes.push(escrita(caminhoGlobal, docGlobal, { dia, usadas: LIMITE - estado.global + 1 }));
            if (usaCotaLocal) {
                ficha.dia = dia;
                ficha.usadas = estado.usadasHoje + 1;
                if (estado.local) {
                    ficha.locais ||= {};
                    ficha.locais[local] = { ate: estado.renovaLocal || agora + JANELA, usadas: POR_LOCAL - estado.local + 1 };
                } else {
                    ficha.extras = estado.extras - 1;
                }
            }
        }
        if (usaRegistroFicha) writes.push(escrita(caminhoJogador(fichaId), docFicha, ficha));
        const resposta = await firestore(':commit', token, { method: 'POST', body: JSON.stringify({ writes }) });
        if (resposta.ok) {
            if (acao === 'gerar') { global.dia = dia; global.usadas = LIMITE - estado.global + 1; }
            return resumo(agora, global, ficha, usaCotaLocal ? local : null);
        }
        const erro = await resposta.json().catch(() => ({}));
        if (resposta.status !== 409 && erro.error?.status !== 'FAILED_PRECONDITION') {
            throw new Error('Gravação do contador retornou HTTP ' + resposta.status);
        }
    }
    throw falha(503, 'O contador está ocupado. Tente novamente daqui a pouco.');
}

module.exports = { operarCota, POR_LOCAL };
