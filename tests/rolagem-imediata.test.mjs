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

test('LEVE anima no computador e preserva a imagem parada no celular, com um só impacto', () => {
    const inicio = fonte.indexOf('const rolagemNoComputador =');
    const fim = fonte.indexOf('function rolagemMostrarResultado(', inicio);
    for (const computador of [true, false]) {
        const eventos = [];
        const elemento = {
            classList: { toggle() {}, remove() {} },
            removeAttribute() {}, replaceChildren() {}
        };
        const contexto = vm.createContext({
            document: { getElementById: () => elemento, createElement: () => ({}) },
            window: { matchMedia: consulta => ({ matches: computador && consulta === '(pointer: fine)' }) },
            rolagensAnimadas: new Set(), usuarioAtual: null, modoLeve: () => true,
            rolagemLimparDados3D() {}, rolagemMostrarDadosVisuais() {}, rolagemMostrarResultado() {},
            tocarSomDado: () => eventos.push('impacto'),
            desenharRepouso: () => eventos.push('repouso'),
            rolagemAtivarDados3D(palco, animacao) {
                eventos.push('giro');
                animacao.impacto();
            }
        });
        vm.runInContext(fonte.slice(inicio, fim), contexto);
        contexto.rolagemMostrarAnimacao({ id: 'TESTE PR181', dados: [17], expressao: '1d20' });
        assert.deepEqual(eventos, ['impacto', computador ? 'giro' : 'repouso']);
    }
});
