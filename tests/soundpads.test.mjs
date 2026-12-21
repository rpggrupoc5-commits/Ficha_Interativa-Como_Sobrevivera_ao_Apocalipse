import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { sons } from '../ambiente/catalogo.js';
import { haPrioridade, priorizar } from '../prioridade-audio.js';
globalThis.window = new EventTarget();
const { enviosAmbiente, situacaoAmbiente, cenaValida, ehAmbiente, GRUPO_AMBIENTE, recebimentos, RECIBO } = await import('../soundpads.js');
const { padrao, periodos, suavizarLoop } = await import('../mixer-ambiente.js');

test('Pessoas e Vozes contém os 32 sons, incluindo as seis novas vozes', () => {
    const nomes = sons.filter(s => s.categoria === 'Pessoas e Vozes').map(s => s.nome);
    assert.equal(nomes.length, 32);
    for (const nome of ['Risada de criança', 'Soluço', 'Suspiro', 'Engasgo', 'Murmúrio de oração', 'Canto ao longe']) {
        assert.ok(nomes.includes(nome));
    }
});

test('recebimento exige o comando, a ficha e a conta certos e separa a simulação', () => {
    const comandos = new Map([
        ['a', { uid: 'j', id: '1', nome: 'TESTE PR181 A' }],
        ['b', { uid: 'm', id: '2', nome: 'TESTE PR181 B' }]
    ]);
    const recibo = (comando, ficha, senderUid, recipientUid = 'MESTRE') => ({
        grupoId: RECIBO, senderUid, recipientUid, texto: JSON.stringify({ comando, ficha })
    });
    const lista = [recibo('antigo', '1', 'j'), recibo('a', '2', 'j'), recibo('a', '1', 'x'),
        recibo('a', '1', 'MESTRE', 'm'), recibo('b', '2', 'MESTRE', 'm')];
    assert.deepEqual(recebimentos(comandos, lista), {
        nomes: ['TESTE PR181 B'], pendentes: ['TESTE PR181 A'], simulacoes: ['TESTE PR181 A']
    });
    lista.push(recibo('a', '1', 'j'), recibo('a', '1', 'j'));
    assert.equal(recebimentos(comandos, lista).nomes.length, 2);
});

test('recibo de entrega não confirma reprodução e simulação não conta como jogador', () => {
    const comandos = new Map([['a', { uid: 'j', id: '1', nome: 'TESTE PR181' }]]);
    const registro = (estado, senderUid = 'j', recipientUid = 'MESTRE') => ({
        senderUid, recipientUid, grupoId: RECIBO, texto: JSON.stringify({ comando: 'a', ficha: '1', estado })
    });
    const estados = new Map();
    const lista = [registro('recebido'), registro('toque'), registro('iniciou', 'MESTRE', 'm')];
    assert.equal(recebimentos(comandos, lista, estados).nomes.length, 1);
    assert.equal(estados.get('1').has('iniciou'), false);
    lista.push(registro('iniciou'));
    assert.equal(recebimentos(comandos, lista, estados).nomes.length, 1);
    assert.equal(estados.get('1').has('iniciou'), true);
});

test('a transição do loop termina na amostra anterior ao ponto de retorno nos dois canais', () => {
    const canais = [1, -1].map(sinal => Float32Array.from({ length: 600 }, (_, i) => sinal * i / 600));
    const inicio = suavizarLoop({ sampleRate: 1000, length: 600, numberOfChannels: 2, getChannelData: i => canais[i] });
    assert.equal(inicio, 0.1);
    for (const canal of canais) assert.equal(canal.at(-1), canal[99]);
});

test('MONSTROS separa os eventos e as repetições e registra cada camada de áudio', () => {
    const registro = JSON.parse(readFileSync(new URL('../ambiente/registro.json', import.meta.url)));
    const monstros = sons.filter(s => s.categoria === 'MONSTROS');
    assert.ok(monstros.length >= 42);
    for (const nome of ['Zumbi', 'Alien', 'Monstro marinho', 'Dinossauro', 'Dragão', 'Lobisomem']) {
        assert.ok(monstros.filter(s => s.nome.startsWith(nome + ' · ')).length >= 5);
    }
    for (const som of monstros) {
        assert.equal(padrao(som), som.tipo === 'Evento' ? 0 : -1);
        assert.ok(cenaValida({ nome: 'TESTE PR181', mix: [[som.id, 70, padrao(som)]] }));
        const principal = registro.find(r => r.id === som.id);
        for (const r of [principal, ...(principal.fontesAdicionais || [])]) {
            assert.ok(r.autor && r.original && r.fonteId);
            assert.equal(r.fonte, 'Freesound');
            assert.equal(r.licenca, 'CC0 1.0');
            assert.equal(decodeURIComponent(r.link), 'https://freesound.org/people/' + r.autor + '/sounds/' + r.fonteId + '/');
        }
    }
});

test('o registro de origem cobre os arquivos locais e as 26 categorias', () => {
    const registros = JSON.parse(readFileSync(new URL('../ambiente/registro.json', import.meta.url)));
    const categorias = [
        'Pessoas e Vozes', 'Cidade Destruída', 'Floresta', 'Chuva e Tempestade', 'Bunker',
        'Hospital Abandonado', 'Estrada e Veículos', 'Noite e Perigo', 'Combate', 'Base e Descanso',
        'Rádio e Comunicação', 'Animais', 'Água', 'Fogo', 'Interior de Casa', 'Escola e Prédio',
        'Esgoto e Túnel', 'Praia e Rio', 'Montanha e Neve', 'Laboratório', 'Prisão', 'Cemitério',
        'Igreja', 'Mercado e Feira', 'Oficina', 'MONSTROS'
    ];
    assert.deepEqual([...new Set(sons.map(s => s.categoria))], categorias);
    assert.equal(new Set(sons.map(s => s.id)).size, sons.length);
    assert.equal(registros.length, sons.length);
    const arquivos = readdirSync(new URL('../ambiente/', import.meta.url)).filter(f => f.endsWith('.mp3'));
    assert.deepEqual(arquivos.sort(), sons.filter(s => !s.faltando).map(s => s.id + '.mp3').sort());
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
            const pad = sons.find(s => s.id === id);
            if (pad.faltando) {
                assert.equal(origem.status, 'Faltando');
                assert.ok(!arquivos.includes(id + '.mp3'));
                continue;
            }
            assert.ok(Number.isFinite(pad.ganhoDb));
            assert.equal(typeof pad.limitador, 'boolean');
            assert.ok(origem.autor && origem.original);
            assert.equal(origem.licenca, 'CC0 1.0');
            assert.equal(origem.fonte, 'Freesound');
            const url = new URL(origem.link);
            assert.equal(url.origin, 'https://freesound.org');
            assert.equal(decodeURIComponent(url.pathname), '/people/' + origem.autor + '/sounds/' + (origem.fonteId || id) + '/');
            const mp3 = readFileSync(new URL('../ambiente/' + id + '.mp3', import.meta.url));
            assert.ok(mp3.length > 500 && mp3.length < 260000);
            hashes.add(createHash('sha256').update(mp3).digest('hex'));
        }
    }
    assert.equal(hashes.size, arquivos.length);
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

test('Repetição por som mantém cenas antigas e aceita apenas os intervalos oferecidos', () => {
    assert.deepEqual(periodos, [0, 3, 5, 10, 15, 30, 60, 120, 180, 300, 900, 1800]);
    for (const som of sons) {
        assert.equal(padrao(som), som.tipo === 'Evento' ? 0 : -1);
        const valida = (...tempo) => cenaValida({ nome: 'TESTE PR181', mix: [[som.id, 60, ...tempo]] });
        assert.ok(valida());
        for (const t of [-1, ...periodos]) assert.ok(valida(t));
        for (const t of [-2, 1, 9, '10', null, 3600]) assert.equal(valida(t), false);
    }
});

test('Recibos distinguem ausência de resposta, bloqueio, falha e início confirmado', () => {
    assert.match(situacaoAmbiente(undefined, false), /12 s/);
    assert.match(situacaoAmbiente(undefined, true), /offline/);
    assert.match(situacaoAmbiente(new Set(['recebido']), true), /sem confirmação/);
    assert.equal(situacaoAmbiente(new Set(['recebido','toque']), true), 'Aguardando toque');
    assert.match(situacaoAmbiente(new Set(['recebido','falhou']), false), /Falha/);
    assert.equal(situacaoAmbiente(new Set(['toque','iniciou']), true), 'Tocando');
    assert.match(situacaoAmbiente(new Set(['iniciou','terminou']), true), /concluída/);
});

test('Parada individual mantém outras faixas, avulsos e novos envios inclusive após reconectar', () => {
    const [a, b] = sons.map(s => s.id);
    const mensagem = (id, dados, ficha = 'TESTE PR181') => ({
        id, grupoId: GRUPO_AMBIENTE, senderUid: 'MESTRE', criadoEmMs: 20,
        texto: JSON.stringify({ ficha, ...dados })
    });
    const cena = { nome: 'TESTE PR181', mix: [[a, 50, 3], [b, 70, -1]] };
    const original = mensagem('c1', cena);
    const avulso = mensagem('a1', { ...cena, avulso: true, mix: [[a, 20, 5]] });
    const parada = mensagem('p1', { comando: 'c1', pararSom: a });
    const lista = [parada, original, avulso, parada, mensagem('c2', cena)];
    const ler = registros => enviosAmbiente(registros, 'TESTE PR181', 30).map(e => e.cena.mix);
    assert.deepEqual(ler(lista), [[[b, 70, -1]], [[a, 20, 5]], cena.mix]);
    assert.deepEqual(ler([...lista, mensagem('p2', { comando: 'c1', pararSom: b })])[0], []);
    const outra = mensagem('p3', { comando: 'c1', pararSom: b }, 'TESTE PR181 Bravo');
    assert.deepEqual(ler([original, outra, { ...parada, senderUid: 'jogador' }]), [cena.mix]);
    assert.equal(enviosAmbiente(lista, 'TESTE PR181', 28800020).length, 0);
});

test('Ajuste ao vivo é restrito ao comando, à ficha e ao som e não anula uma parada', () => {
    const [a, b] = sons.map(s => s.id);
    const msg = (id, dados, hora = 20, ficha = 'TESTE PR181') => ({
        id, grupoId: GRUPO_AMBIENTE, senderUid: 'MESTRE', criadoEmMs: hora,
        texto: JSON.stringify({ ficha, ...dados })
    });
    const cena = msg('c', { nome: 'Chuva', mix: [[a, 70, -1], [b, 45, 10]] });
    const ajuste = (id, valor, tempo, hora) => msg(id, { comando: 'c', ajuste: [a, valor, tempo] }, hora);
    const registros = [
        ajuste('novo', 15, 5, 80), ajuste('antigo', 60, 0, 50), cena,
        ajuste('invalido', 130, 10, 90), ajuste('tempo', 50, 4, 91),
        msg('outra', { comando: 'c', ajuste: [a, 90, 3] }, 92, 'TESTE PR181 Bravo'),
        msg('outro', { comando: 'antigo', ajuste: [a, 99, 0] }, 95),
        { ...ajuste('falso', 0, 0, 100), senderUid: 'jogador' }
    ];
    const [resultado] = enviosAmbiente(registros, undefined, 120);
    assert.deepEqual(resultado.cena.mix, [[a, 15, 5], [b, 45, 10]]);
    assert.equal(resultado.ajustes.get(a), 'novo');
    registros.unshift(msg('parar', { comando: 'c', pararSom: a }));
    assert.deepEqual(enviosAmbiente(registros, 'TESTE PR181', 120)[0].cena.mix, [[b, 45, 10]]);
});
