import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const ler = c => readFileSync(new URL('../' + c, import.meta.url), 'utf8');
test('Gerar armadura verde no padrão, igual Gerar munição', () => {
    const html = ler('index.html');
    assert.match(html, /<button type="submit" class="btn-verde">Gerar munição<\/button>/);
    assert.match(html, /<button type="submit" class="btn-verde">Gerar armadura<\/button>/);
    assert.match(html, /<button type="submit" class="btn-verde">Salvar munição<\/button>/);
    assert.match(html, /<button type="submit" class="btn-verde">Salvar armadura<\/button>/);
    assert.match(html, /municoes\.css\?v=botao-armadura-verde-1/);
});
test('cores semânticas do Gerador vencem o marrom padrão', () => {
    const css = ler('municoes.css');
    assert.match(css, /#gm-painel-loot button\.btn-verde:enabled,[\s\S]*?#22c55e[\s\S]*?#14532d\)!important/);
    assert.match(css, /#gm-painel-loot button\.btn-perigo:enabled[\s\S]*?#dc2626[\s\S]*?#7f1d1d\)!important/);
    assert.match(css, /#gm-painel-loot button:disabled[\s\S]*?#6b7280[\s\S]*?#374151\)!important/);
    assert.match(css, /#ai-loot-generate, #ai-loot-use/);
});
