import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { sons } from '../ambiente/catalogo.js';
import { haPrioridade, priorizar } from '../prioridade-audio.js';
globalThis.window = new EventTarget();
const { ehAmbiente, GRUPO_AMBIENTE } = await import('../soundpads.js');

test('o registro de origem cobre os arquivos locais e as cinco categorias iniciais', () => {
    const registros = JSON.parse(readFileSync(new URL('../ambiente/registro.json', import.meta.url)));
    assert.equal(new Set(sons.map(s => s.id)).size, sons.length);
    for (const categoria of ['Pessoas e Vozes', 'Cidade Destruída', 'Floresta', 'Chuva e Tempestade', 'Bunker']) {
        const lista = sons.filter(s => s.categoria === categoria);
        assert.ok(lista.length >= 24);
        assert.deepEqual(new Set(lista.map(s => s.tipo)), new Set(['Fundo', 'Camada', 'Evento']));
        for (const { id, nome, icone } of lista) {
            assert.ok(icone && nome);
            const origem = registros.find(r => r.id === id);
            assert.equal(origem.nome, nome);
            assert.equal(origem.licenca, 'CC0 1.0');
            assert.equal(origem.fonte, 'Freesound');
            const url = new URL(origem.link);
            assert.equal(url.origin, 'https://freesound.org');
            assert.equal(decodeURIComponent(url.pathname), '/people/' + origem.autor + '/sounds/' + id + '/');
            const tamanho = statSync(new URL('../ambiente/' + id + '.mp3', import.meta.url)).size;
            assert.ok(tamanho > 500 && tamanho < 260000);
        }
    }
});

test('apenas o canal de ambiente do Mestre é tratado como comando', () => {
    assert.equal(ehAmbiente({ senderUid: 'TESTE PR181', grupoId: GRUPO_AMBIENTE }), false);
    assert.equal(ehAmbiente({ senderUid: 'MESTRE', grupoId: 'geral' }), false);
    assert.ok(ehAmbiente({ senderUid: 'MESTRE', grupoId: GRUPO_AMBIENTE }));
});

test('o ambiente só volta ao volume normal quando rádio e alerta terminam', () => {
    const fontes = [new EventTarget(), new EventTarget()];
    for (const audio of fontes) {
        audio.volume = 1;
        priorizar(audio);
        audio.dispatchEvent(new Event('playing'));
    }
    fontes[0].paused = true;
    fontes[0].dispatchEvent(new Event('pause'));
    assert.ok(haPrioridade());
    fontes[1].ended = true;
    fontes[1].dispatchEvent(new Event('ended'));
    assert.equal(haPrioridade(), false);
});
