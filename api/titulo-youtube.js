module.exports = async function tituloYoutube(req, res) {
    const id = req.query?.id;
    if (req.method !== 'GET' || typeof id !== 'string' || !/^[\w-]{11}$/.test(id)) {
        res.statusCode = req.method === 'GET' ? 400 : 405;
        res.end();
        return;
    }
    const endereco = new URL('https://www.youtube.com/oembed');
    endereco.searchParams.set('url', 'https://www.youtube.com/watch?v=' + id);
    endereco.searchParams.set('format', 'json');
    let titulo = '';
    try {
        const resposta = await fetch(endereco, { signal: AbortSignal.timeout(4500), redirect: 'error' });
        if (resposta.ok) {
            const dados = await resposta.json();
            if (typeof dados.title === 'string') titulo = dados.title.trim().slice(0, 160);
        }
    } catch {}
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=' + (titulo ? '3600' : '60'));
    res.end(JSON.stringify({ titulo }));
};
