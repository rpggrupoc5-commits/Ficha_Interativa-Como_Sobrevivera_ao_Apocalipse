// jwks-rsa 4.1.0 usa require('jose'), mas jose 6 é ESM. Na Vercel,
// require(ESM) pode estar desativado. Carregar jose por import() nos
// dois pontos de uso, preservando algoritmos e validações do pacote.
const fs = require('node:fs');
const path = require('node:path');
const pasta = path.dirname(require.resolve('jwks-rsa'));
const versao = JSON.parse(fs.readFileSync(path.join(pasta, '..', 'package.json'), 'utf8')).version;
if (versao !== '4.1.0') throw Error('Reavaliar compatibilidade do jwks-rsa ' + versao);

function adaptar(nome, antes, depois) {
    const arquivo = path.join(pasta,nome);
    const fonte = fs.readFileSync(arquivo,'utf8');
    const anterior = "const jose = require('jose');";
    if (fonte.includes(depois) && !fonte.includes(anterior)) return;
    if (!fonte.startsWith(anterior) || !fonte.includes(antes))
        throw Error('O carregamento de jose mudou em ' + nome + '. Revisar antes de publicar.');
    fs.writeFileSync(arquivo, fonte.slice(anterior.length).replace(antes,depois));
}

const funcao = 'async function retrieveSigningKeys(jwks) {';
adaptar('utils.js',funcao,funcao + "\n  const jose = await import('jose');");
// A entrada do jwks-rsa carrega Passport mesmo quando o app não o utiliza.
const provedor = 'function secretProvider(req, rawJwtToken, cb) {';
adaptar('integrations/passport.js',provedor,
    'async ' + provedor + "\n    let jose;\n    try { jose = await import('jose'); } catch (err) { return cb(err); }");
