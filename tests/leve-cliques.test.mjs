import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const ler = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const desempenho = ler('desempenho.css');
const script = ler('script.js');
const walkie = ler('walkie.js');
const onda = ler('onda-portatil.js');
const campanha = ler('radio-campanha.js');
const index = ler('index.html');

test('LEVE para a onda do rádio, estática; COMPLETO mantém animação', () => {
  assert.match(desempenho, /data-desempenho="leve"\] #gm-radio-mestre \.gm-radio-espera::before,\s*html\[data-desempenho="leve"\] \.gm-radio-traco,\s*html\[data-desempenho="leve"\] \.gm-radio-sinal::before \{\s*animation: none !important;/);
  assert.doesNotMatch(desempenho, /leve"\] \.gm-radio-traco \{\s*animation: gm-radio-traco/);
  assert.match(onda, /parado = \(\) => false/);
  assert.match(onda, /if \(!estatica\) timer = setTimeout/);
  assert.match(walkie, /instalarOnda\(obter\('\.wt-onda'\), \(\) => leve \|\| reduzido\.matches, \(\) => modoLeve\(\)\)/);
});

test('LEVE silencia cliques de interface em Painel, ficha, walkie e rádio', () => {
  assert.match(script, /sonsCliqueInterface = new Set\(\[audioTecla, audioClique, audioBotaoFicha, audioCancelarItem\]\)/);
  assert.match(script, /if \(modoLeve\(\) && sonsCliqueInterface\.has\(audio\)\) return;/);
  assert.match(script, /sonsCliqueInterface\.add\(somCliqueCentral\)/);
  assert.match(script, /function tocarSomAtalhoCentral\(\) \{\s*if \(modoLeve\(\)\) return;/);
  assert.match(walkie, /if \(audio === clique && modoLeve\(\)\) return;/);
  assert.match(walkie, /if \(som && !modoLeve\(\)\) efeitos\.giro\(\);/);
  assert.match(campanha, /if \(modoLeve\(\) \|\| !fator \|\| !preparar\(\)\) return;/);
});

test('sons funcionais não entram no corte do LEVE', () => {
  for (const funcional of ['audioSalvarManual', 'audioEntrarPainel', 'sonsDados', 'commRadioAudio'])
    assert.doesNotMatch(script, new RegExp('sonsCliqueInterface[^;]*' + funcional));
  assert.match(walkie, /mensagem: ?\(\) => tocar\(mensagem\)/);
});

test('COMPLETO: botões das telas de rádio com clique padrão, sem duplicar', () => {
  assert.match(script, /#gm-radio-mestre :is\(button, \[role="slider"\], \[role="switch"\]\)/);
  assert.match(script, /#gm-painel-radio-ao-vivo :is\(button, \[role="button"\]\)/);
  assert.match(script, /evento\.cliquePadraoTocou = true;/);
  assert.match(script, /if \(modoLeve\(\) \|\| evento\.cliquePadraoTocou\) return;/);
  assert.match(script, /tocarSom\(controle\.closest\('#dashboard-mestre, #relogio-modal'\) \? somCliqueCentral : audioBotaoFicha\)/);
});

test('versões novas para sair do cache', () => {
  for (const v of ['desempenho.css?v=desempenho-3','script.js?v=radio-volume-vidro-1'])
    assert.ok(index.includes(v), v);
  assert.ok(ler('modulos-sessao.js').includes("walkie.js?v=leve-cliques-1"));
  assert.ok(ler('modulos-sessao.js').includes("radio-campanha.js?v=leve-cliques-1"));
});

test('COMPLETO: todos os botões do modal do relógio com clique padrão; LEVE silencioso', () => {
  // O modal fica fora do Painel (corpo da página): a captura no documento
  // precisa citá-lo, senão Relógio/Cronômetro/Alarme/Analógico/Digital,
  // cronômetro, sirenes, testar/parar e fechar ficam sem clique.
  assert.match(script, /#relogio-modal :is\(button, input\[type="checkbox"\], input\[type="time"\]\)/);
  assert.match(script, /if \(!evento\.isTrusted \|\| modoLeve\(\)\) return;\s*const controle = evento\.target\.closest/);
  assert.match(script, /sonsCliqueInterface\.add\(somCliqueCentral\)/);
  assert.match(script, /\['cliques', 'Cliques do painel', \[somCliqueCentral\]\]/);
});

test('botão DADOS usa a imagem exata do dado branco enviada, sem redesenho', () => {
  assert.match(index, /class="rc-dados"[^>]*><img class="rc-dados-icone" src="data:image\/webp;base64,[^"]+" width="42" height="42"[^>]*>DADOS/);
  assert.doesNotMatch(index, /rc-d20-claro|rc-d20-ouro/);
  assert.ok(index.includes('radio-campanha.css?v=icone-dados-4'));
});
