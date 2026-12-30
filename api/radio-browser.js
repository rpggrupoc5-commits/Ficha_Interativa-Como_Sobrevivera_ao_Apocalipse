const { lookup, reverse } = require('node:dns/promises');

const DOMINIO = 'all.api.radio-browser.info';
const PADRAO = 'de1.api.radio-browser.info';
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const HOST_RADIO = /^[a-z0-9-]+\.api\.radio-browser\.info$/i;
let espelhos = [];
let renovarEm = 0;

async function listarEspelhos() {
    if (Date.now() < renovarEm) return espelhos;
    let encontrados = [];
    try {
        const enderecos = await lookup(DOMINIO, { all: true, family: 4 });
        const resultados = await Promise.allSettled(enderecos.map(({ address }) => reverse(address)));
        encontrados = resultados.flatMap(resultado => resultado.status === 'fulfilled' ? resultado.value : [])
            .map(host => host.replace(/\.$/, '').toLowerCase()).filter(host => HOST_RADIO.test(host));
    } catch (erro) {
        console.warn('Lista de espelhos do Radio Browser indisponível:', erro.code || erro.message);
    }
    espelhos = [...new Set([...encontrados, PADRAO])];
    renovarEm = Date.now() + 10 * 60 * 1000;
    return espelhos;
}

async function consultarRadioBrowser(caminho) {
    const hosts = await listarEspelhos();
    const inicio = Math.floor(Math.random() * hosts.length);
    for (let i = 0; i < Math.min(3, hosts.length); i++) {
        const host = hosts[(inicio + i) % hosts.length];
        try {
            const resposta = await fetch('https://' + host + caminho, {
                headers: { Accept: 'application/json', 'User-Agent': 'Ficha-Apocalipse/1.0 (radio ao vivo)' },
                redirect: 'error',
                signal: AbortSignal.timeout(3200)
            });
            if (resposta.ok) return await resposta.json();
        } catch (erro) {
            console.warn('Espelho do Radio Browser indisponível:', host, erro.code || erro.name);
        }
    }
    throw new Error('Radio Browser indisponível.');
}

function streamSeguro(valor) {
    if (typeof valor !== 'string' || valor.length > 1200) return null;
    try {
        const url = new URL(valor);
        if (url.protocol === 'https:' && !url.username && !url.password && url.hostname.includes('.')
            && !url.hostname.endsWith('.local') && !/^\d+(?:\.\d+){3}$/.test(url.hostname)) return url.href;
    } catch {
        // A estação pode ter sido cadastrada com um endereço inválido.
    }
    return null;
}

function listarEstacoes(resultados) {
    const vistos = new Set();
    const estacoes = [];
    for (const item of resultados) {
        const codec = String(item.codec || '').toUpperCase();
        if (Number(item.hls) === 1 || Number(item.ssl_error) === 1
            || !['MP3', 'AAC', 'AAC+', 'HE-AAC'].includes(codec) || !UUID.test(item.stationuuid)) continue;
        const url = streamSeguro(item.url_resolved || item.url);
        const nome = String(item.name || '').trim().slice(0, 110);
        if (!nome || !url || vistos.has(url)) continue;
        vistos.add(url);
        estacoes.push({ id: item.stationuuid, nome, url, pais: String(item.country || '').trim().slice(0, 55),
            regiao: String(item.state || '').trim().slice(0, 55), codec });
        if (estacoes.length === 24) break;
    }
    return estacoes;
}

module.exports = async function handler(req, res) {
    if (req.method !== 'GET' && req.method !== 'POST') {
        res.setHeader('Allow', 'GET, POST');
        return res.status(405).json({ mensagem: 'Método indisponível.' });
    }
    try {
        if (req.method === 'POST') {
            const id = req.body?.id;
            if (typeof id !== 'string' || !UUID.test(id)) return res.status(400).json({ mensagem: 'Estação inválida.' });
            await consultarRadioBrowser('/json/url/' + id);
            return res.status(204).end();
        }
        if (req.query?.id !== undefined) {
            const id = req.query.id;
            if (typeof id !== 'string' || !UUID.test(id)) return res.status(400).json({ mensagem: 'Estação inválida.' });
            const dados = await consultarRadioBrowser('/json/stations/byuuid?uuids=' + id);
            const mesma = dados.filter(item => item.stationuuid === id);
            res.setHeader('Cache-Control', 'no-store');
            return res.status(200).json({ estacoes: listarEstacoes(mesma) });
        }
        const nome = typeof req.query?.nome === 'string' ? req.query.nome.trim().slice(0, 80) : '';
        const pais = typeof req.query?.pais === 'string' ? req.query.pais.toUpperCase() : '';
        const params = new URLSearchParams({
            hidebroken: 'true', is_https: 'true', order: nome ? 'votes' : 'clicktrend', reverse: 'true', limit: '90'
        });
        if (nome) params.set('name', nome);
        if (/^[A-Z]{2}$/.test(pais)) params.set('countrycode', pais);
        const encontrados = await consultarRadioBrowser('/json/stations/search?' + params);
        res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=300');
        return res.status(200).json({ estacoes: listarEstacoes(encontrados) });
    } catch {
        return res.status(503).json({ mensagem: 'O catálogo de rádios está indisponível. Tente buscar novamente.' });
    }
};
