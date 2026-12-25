import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const ler=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const index=ler('index.html'), js=ler('atualizacao.js'), sw=ler('sw.js'), script=ler('script.js');
const versao=JSON.parse(ler('versao.json')), vercel=JSON.parse(ler('vercel.json')), manifest=JSON.parse(ler('manifest.webmanifest'));
test('versão da página igual ao manifesto sem cache',()=>{
  assert.match(index,new RegExp(`name="apocalipse-versao" content="${versao.versao.replaceAll('.','\\.')}"`));
  assert.match(js,/fetch\('versao\.json\?agora=' \+ Date\.now\(\), \{ cache: 'no-store'/);
  for(const fonte of ['/(index.html)?','/versao.json','/sw.js','/manifest.webmanifest'])
    assert.ok(vercel.headers.some(h=>h.source===fonte&&h.headers.some(x=>x.key==='Cache-Control'&&x.value.includes('no-store'))),fonte);
});
test('verifica abrir foco online retorno e periodicamente',()=>{
  for(const trecho of ["addEventListener('focus', verificar)","addEventListener('online', verificar)","addEventListener('pageshow', verificar)","visibilitychange","setInterval(verificar, INTERVALO_MS)"]) assert.ok(js.includes(trecho),trecho);
});
test('versão antiga simulada limpa caches e recarrega uma vez sem apagar dados locais',()=>{
  assert.match(js,/nova === versaoAtual\(\)/);
  assert.match(js,/sessionStorage\.setItem\(CHAVE_TENTATIVA, destino\)/);
  assert.match(js,/tentada === nova/);
  assert.match(js,/caches\.delete\(nome\)/);
  assert.match(js,/location\.replace\(url\.toString\(\)\)/);
  assert.doesNotMatch(js,/localStorage\.clear|indexedDB\.deleteDatabase/);
});
test('adia durante digitação modal áudio combate e salvamento',()=>{
  for(const trecho of ['editando()','modalAberto()','audioTocando()','combateAtivo()','__apocalipseOcupado','setTimeout(aplicar, 5000)']) assert.ok(js.includes(trecho),trecho);
  assert.match(script,/window\.__apocalipseOcupado[\s\S]*salvandoEmProgresso[\s\S]*combateArsenalAtivo\(\)/);
});
test('service worker ativa limpa caches antigos e assume clientes',()=>{
  assert.match(sw,/skipWaiting\(\)/); assert.match(sw,/caches\.delete\(nome\)/); assert.match(sw,/clients\.claim\(\)/);
  assert.match(js,/updateViaCache: 'none'/);
});
test('ícone favicon share e manifest com cache bust novo',()=>{
  assert.match(index,/favicon-nome-16\.png\?v=icone-atualizacao-1/);
  assert.match(index,/compartilhamento\.jpg\?v=compartilhar-atualizacao-1/);
  assert.match(index,/manifest\.webmanifest\?v=atualizacao-automatica-1/);
  assert.ok(manifest.icons.every(i=>i.src.includes('icone-atualizacao-1')));
});
