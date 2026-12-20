import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { sons } from '../ambiente/catalogo.js';
import { haPrioridade, priorizar } from '../prioridade-audio.js';
globalThis.window = new EventTarget();
const { ehAmbiente, GRUPO_AMBIENTE } = await import('../soundpads.js');

test('o registro de origem cobre os arquivos locais e as 25 categorias', () => {
    const registros = JSON.parse(readFileSync(new URL('../ambiente/registro.json', import.meta.url)));
    const categorias = [
        'Pessoas e Vozes', 'Cidade Destruída', 'Floresta', 'Chuva e Tempestade', 'Bunker',
        'Hospital Abandonado', 'Estrada e Veículos', 'Noite e Perigo', 'Combate', 'Base e Descanso',
        'Rádio e Comunicação', 'Animais', 'Água', 'Fogo', 'Interior de Casa', 'Escola e Prédio',
        'Esgoto e Túnel', 'Praia e Rio', 'Montanha e Neve', 'Laboratório', 'Prisão', 'Cemitério',
        'Igreja', 'Mercado e Feira', 'Oficina'
    ];
    assert.deepEqual([...new Set(sons.map(s => s.categoria))], categorias);
    assert.equal(new Set(sons.map(s => s.id)).size, sons.length);
    assert.equal(registros.length, sons.length);
    const arquivos = readdirSync(new URL('../ambiente/', import.meta.url)).filter(f => f.endsWith('.mp3'));
    assert.deepEqual(arquivos.sort(), sons.map(s => s.id + '.mp3').sort());
    const hashes = new Set();
    for (const categoria of categorias) {
        const lista = sons.filter(s => s.categoria === categoria);
        assert.ok(lista.length >= 24);
        assert.equal(new Set(lista.map(s => s.nome)).size, lista.length);
        assert.deepEqual(new Set(lista.map(s => s.tipo)), new Set(['Fundo', 'Camada', 'Evento']));
        for (const { id, nome, icone } of lista) {
            assert.ok(icone && nome);
            const origem = registros.find(r => r.id === id);
            assert.equal(origem.nome, nome);
            assert.equal(origem.categoria, categoria);
            assert.ok(origem.autor && origem.original);
            assert.equal(origem.licenca, 'CC0 1.0');
            assert.equal(origem.fonte, 'Freesound');
            const url = new URL(origem.link);
            assert.equal(url.origin, 'https://freesound.org');
            assert.equal(decodeURIComponent(url.pathname), '/people/' + origem.autor + '/sounds/' + id + '/');
            const mp3 = readFileSync(new URL('../ambiente/' + id + '.mp3', import.meta.url));
            assert.ok(mp3.length > 500 && mp3.length < 260000);
            hashes.add(createHash('sha256').update(mp3).digest('hex'));
        }
    }
    assert.equal(hashes.size, sons.length);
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
