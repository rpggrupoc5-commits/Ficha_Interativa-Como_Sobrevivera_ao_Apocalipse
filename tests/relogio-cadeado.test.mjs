import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const fonte = readFileSync(new URL('../script.js', import.meta.url), 'utf8');
const trecho = (inicio, fim) => fonte.slice(fonte.indexOf(inicio), fonte.indexOf(fim, fonte.indexOf(inicio)));
const transicao = trecho('let transicaoSeguradaLogin', 'function iniciarSomVerificacaoAcesso') +
    trecho('function encerrarTransicaoAcesso()', 'function mostrarLogin()') +
    trecho("document.getElementById('campos-login').addEventListener", "document.getElementById('btn-cadastrar').onclick");

for (const modo of ['leve', 'completo']) {
    for (const cedo of [true, false]) {
        test(modo + ' • painel termina ' + (cedo ? 'antes' : 'depois') + ' do cadeado', async () => {
            let entrar, liberar;
            const eventos = [];
            const telaTransicao = { hidden: true };
            const ctx = vm.createContext({
                document: {
                    documentElement: { dataset: { desempenho: modo } },
                    getElementById: () => ({ value: 'TESTE PR181', addEventListener(_, fn) { entrar = fn; } })
                },
                window: { carregamentoRelogio: {
                    mostrar() { eventos.push('abrir'); },
                    encerrar(fn) { eventos.push('concluir'); fn(); }
                } },
                telaTransicao, telaLogin: {}, auth: {}, iniciarSomVerificacaoAcesso() {},
                audioVerificacaoAcesso: { pause() {} },
                commRadioAudio: { play: async () => {}, pause() {} },
                mensagemErro: { classList: { add() {} } },
                signInWithEmailAndPassword: async () => {},
                setTimeout(fn) { liberar = fn; }
            });
            vm.runInContext(transicao, ctx);
            const fim = entrar({ preventDefault() {} });
            await new Promise(resolve => setImmediate(resolve));
            ctx.mostrarTransicaoAcesso('TESTE PR181');
            if (cedo) ctx.encerrarTransicaoAcesso();
            assert.deepEqual(eventos, []);
            liberar();
            await fim;
            if (!cedo) {
                assert.deepEqual(eventos, ['abrir']);
                ctx.encerrarTransicaoAcesso();
            }
            assert.deepEqual(eventos, ['abrir', 'concluir']);
            assert.equal(telaTransicao.hidden, true);
        });
    }
}
