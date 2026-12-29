import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

// O runtime do servidor pode rejeitar require(ESM) mesmo quando o Node
// instalado no computador aceita. Testar em outro processo, sem credenciais.
test('sobrevivência inicia e rejeita POST sem login com require(ESM) desativado', () => {
    const resultado = spawnSync(process.execPath, [
        '--no-experimental-require-module', '--input-type=module', '-e', `
        import assert from 'node:assert/strict';
        import handler from './api/sobrevivencia.mjs';
        import { createRequire } from 'node:module';
        import { generateKeyPairSync } from 'node:crypto';
        assert.equal(process.features.require_module, false);
        let resposta;
        await handler({method:'POST',headers:{}}, {
            setHeader(){}, status(n){resposta=n;return this}, end(){}
        });
        assert.equal(resposta,401);

        // Exercita também o import dinâmico com uma chave pública temporária.
        const require = createRequire(import.meta.url);
        const { retrieveSigningKeys } = require('jwks-rsa/src/utils');
        const {publicKey} = generateKeyPairSync('ec',{namedCurve:'P-256'});
        const keys = await retrieveSigningKeys([publicKey.export({format:'jwk'})]);
        assert.equal(keys.length,1);
        assert.equal(keys[0].getPublicKey().trim(),publicKey.export({format:'pem',type:'spki'}).trim());
    `], {cwd:new URL('../',import.meta.url),encoding:'utf8',timeout:30000});
    assert.equal(resultado.status,0,resultado.stderr || resultado.error?.message);
});
