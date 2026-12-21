import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const fonte = readFileSync(new URL('../script.js', import.meta.url), 'utf8');
function montarContexto() {
    const eventos = [];
    const palco = {
        classList: { remove() {} },
        removeAttribute() {}
    };
    const contexto = vm.createContext({
        fichaAtualId: 'ficha',
        fichaRemotaAoVivo: { temaDados: 'preto' },
        fichasParaPersonalizar: new Map(),
        ID_DADOS_MESTRE: '',
        rolagemAnimacaoAtual: null,
        document: { getElementById: () => palco },
        rolagemThreeAtivo: { atualizar: () => eventos.push(['mesa']) },
        rolagemMostrarAnimacao(dados, pendente) {
            eventos.push(['animacao', dados.id, pendente, dados.dados]);
            contexto.rolagemAnimacaoAtual = Symbol(dados.id);
            return contexto.rolagemAnimacaoAtual;
        },
        rolagemMostrarResultado: resultado => eventos.push(['resultado', resultado.total]),
        rolagemOcultarAnimacao: () => {
            contexto.rolagemAnimacaoAtual = null;
            eventos.push(['fechar']);
        }
    });

    const inicio = fonte.indexOf('function rolagemIniciarLocal(');
    const fim = fonte.indexOf('function rolagemOcultarAnimacao(', inicio);
    vm.runInContext(fonte.slice(inicio, fim), contexto);
    return { contexto, eventos };
}

test('a rolagem começa antes do registro e revela o resultado confirmado na mesma mesa', async () => {
    const { contexto, eventos } = montarContexto();
    const animacao = contexto.rolagemIniciarLocal({ id: 'teste' }, { dados: [13] }, 'ficha');
    const resposta = Promise.withResolvers();
    const gravacao = contexto.rolagemConfirmarNoServidor(animacao, () => resposta.promise);

    assert.deepEqual(eventos, [['animacao', 'teste', true, [13]]]);
    resposta.resolve({ total: 17 });
    await gravacao;
    assert.deepEqual(eventos, [['animacao', 'teste', true, [13]], ['resultado', 17], ['mesa']]);
});

test('uma rolagem recusada não exibe resultado e uma rolagem fechada não reabre', async () => {
    const { contexto, eventos } = montarContexto();
    const recusada = contexto.rolagemIniciarLocal({ id: 'recusada' }, { dados: [1] }, 'ficha');
    await assert.rejects(contexto.rolagemConfirmarNoServidor(recusada, () => Promise.reject(new Error('Recusada'))), /Recusada/);

    const fechada = contexto.rolagemIniciarLocal({ id: 'fechada' }, { dados: [5] }, 'ficha');
    contexto.rolagemOcultarAnimacao();
    await contexto.rolagemConfirmarNoServidor(fechada, () => Promise.resolve({ total: 5 }));
    assert.deepEqual(eventos, [['animacao', 'recusada', true, [1]], ['fechar'], ['animacao', 'fechada', true, [5]], ['fechar']]);
});

test('LEVE no computador e celular espera o desenho visível e a confirmação para tocar uma vez', async () => {
    const inicio = fonte.indexOf('async function rolagemExibirRepouso(');
    const fim = fonte.indexOf('function rolagemMostrarResultado(', inicio);
    for (const computador of [true, false]) {
        for (const ordem of ['desenho', 'confirmação', 'fechada', 'recebida']) {
            const { contexto } = montarContexto();
            const classes = new Set();
            const elemento = {
                classList: {
                    add: nome => classes.add(nome), remove: nome => classes.delete(nome),
                    contains: nome => classes.has(nome),
                    toggle: (nome, ativo) => ativo ? classes.add(nome) : classes.delete(nome)
                },
                setAttribute() {}, removeAttribute() {}, replaceChildren() {}
            };
            const desenho = Promise.withResolvers();
            const quadros = [];
            const eventos = [];
            Object.assign(contexto, {
                document: { getElementById: () => elemento, createElement: () => ({}) },
                window: { matchMedia: consulta => ({ matches: computador && consulta === '(pointer: fine)' }) },
                requestAnimationFrame: fn => quadros.push(fn),
                rolagensAnimadas: new Set(), usuarioAtual: null, modoLeve: () => true,
                rolagemLimparDados3D() {}, rolagemMostrarDadosVisuais() {},
                tocarSomDado() {
                    assert.equal(classes.has('rolagem-preparando-3d'), false);
                    assert.equal(classes.has('rolagem-aguardando-confirmacao'), false);
                    eventos.push('impacto');
                },
                desenharRepouso: () => { eventos.push('repouso'); return desenho.promise; },
                rolagemAtivarDados3D: () => assert.fail('LEVE não deve iniciar a mesa animada')
            });
            vm.runInContext(fonte.slice(inicio, fim), contexto);
            const dados = { id: 'TESTE PR181', dados: [17], expressao: '1d20', total: 17 };
            const local = ordem !== 'recebida';
            const envio = local ? contexto.rolagemIniciarLocal(dados, dados, 'ficha')
                : contexto.rolagemMostrarAnimacao(dados);
            if (ordem === 'confirmação') envio.confirmar(dados);
            assert.deepEqual(eventos, ['repouso']);
            assert.equal(quadros.length, 0);
            desenho.resolve();
            await new Promise(resolve => setImmediate(resolve));
            if (local && ordem !== 'confirmação') {
                assert.equal(quadros.length, 0);
                envio.confirmar(dados);
            }
            assert.equal(classes.has('rolagem-aguardando-confirmacao'), false);
            assert.equal(classes.has('rolagem-preparando-3d'), true);
            assert.deepEqual(eventos, ['repouso']);
            if (ordem === 'fechada') contexto.rolagemOcultarAnimacao();
            quadros.shift()();
            assert.deepEqual(eventos, ordem === 'fechada' ? ['repouso'] : ['repouso', 'impacto']);
            assert.equal(quadros.length, 0);
        }
    }
});
