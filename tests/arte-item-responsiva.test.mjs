import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const ler = caminho => readFileSync(new URL('../' + caminho, import.meta.url), 'utf8');

test('Arte do item não estoura a tela no celular nem no computador', () => {
    const css = ler('central-mestre.css');
    // Grade travada na largura do pai: filho nenhum empurra para a direita.
    assert.match(css, /\.ai-image-generator\{display:grid;grid-template-columns:minmax\(0,1fr\);[^}]*max-width:100%;box-sizing:border-box/);
    assert.match(css, /\.ai-image-generator>\*\{min-width:0;max-width:100%;box-sizing:border-box\}/);
    // Prazo da cota quebra linha em vez de forçar largura (causa do corte).
    assert.match(css, /\.ai-image-cota-prazo \{\s*white-space: normal;\s*overflow-wrap: anywhere;/);
    assert.doesNotMatch(css, /\.ai-image-cota-prazo \{[^}]*white-space: nowrap/);
    // Botões Copiar/Anexar/Gerar/Usar/Baixar quebram texto, sem corte.
    assert.match(css, /\.ai-image-generator button\{white-space:normal;text-align:center\}/);
    // Bloco do gerador de munição/itens limitado ao pai, centrado no PC.
    assert.match(css, /\.gm-loot-ai\{margin:16px auto;width:min\(100%,760px\);max-width:100%;box-sizing:border-box\}/);
    assert.match(css, /#resultado-loot\{max-width:100%;box-sizing:border-box/);
    // Celular: ações em uma coluna.
    assert.match(css, /@media\(max-width:520px\)\{\.ai-image-generator\{padding:10px\}\.ai-image-actions\{grid-template-columns:1fr\}/);
    const html = ler('index.html');
    assert.match(html, /central-mestre\.css\?v=arte-item-responsiva-1/);
    assert.match(html, /class="ai-image-generator gm-loot-ai"/);
});
