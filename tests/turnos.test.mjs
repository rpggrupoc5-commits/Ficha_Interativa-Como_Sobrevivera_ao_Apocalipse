import test from 'node:test';
import assert from 'node:assert/strict';
import { criarCombateDeIniciativa, inscreverIniciativa, iniciarRodada, avancarVez, adiarVez } from '../regras-iniciativa.js';
import { resumirVez, chaveDaVez, validarEtapa, avisoDaVez } from '../turnos.js';

const elenco = ['Jogador','Explosivo','Alvo'].map((id,i) => ({
    nome:'TESTE PR181 '+id, id, membros:[id], iniciativa:30-5*i
}));
const inscricao = lista => lista.reduce(inscreverIniciativa, criarCombateDeIniciativa());
const preparar = () => inscricao(elenco);
const resumo = estado => resumirVez(estado, item => item.nome, elenco, new Map());

test('cada comando só vale para uma etapa e a mesma versão da fila', () => {
    const preparo = preparar();
    const primeira = iniciarRodada(preparo);
    const segunda = avancarVez(primeira);
    const terceira = avancarVez(segunda);
    const fim = avancarVez(terceira);
    for (const [estado, comando, proximo] of [[preparo,'iniciar',primeira],[primeira,'passar',segunda],
        [segunda,'passar',terceira],[terceira,'encerrar',fim],[fim,'iniciar',iniciarRodada(fim)]]) {
        assert.equal(resumo(estado).acao, comando);
        validarEtapa(estado, chaveDaVez(estado), comando);
        assert.throws(() => validarEtapa(proximo, chaveDaVez(estado), comando));
    }
    assert.equal(resumo(fim).titulo,'Iniciar rodada 2');
    assert.throws(() => validarEtapa(fim,chaveDaVez(fim),'encerrar'));
    assert.equal(resumo(segunda).numero,2);
    assert.equal(resumo(segunda).proximo,elenco[2].nome);
});
test('alerta de ausentes e passagem sem gasto registrado', () => {
    const estado = inscricao(elenco.slice(0,2));
    assert.match(avisoDaVez(resumo(estado)), /Fora da fila: TESTE PR181 Alvo/);
    assert.match(avisoDaVez(resumo(iniciarRodada(estado))), /Sem gasto/);
    assert.equal(avisoDaVez(resumirVez(iniciarRodada(preparar()), i=>i.nome, elenco,
        new Map([['Jogador',{gasto:1}]]))), '');
});
test('quem entra tarde segue a posição definida pela regra e invalida confirmação anterior', () => {
    const estado = iniciarRodada(inscricao(elenco.slice(1)));
    const novo = inscreverIniciativa(estado, elenco[0]);
    assert.throws(() => validarEtapa(novo,chaveDaVez(estado),'passar'));
    assert.equal(resumo(novo).atual,elenco[1].nome);
    assert.equal(resumo(novo).aguardando.length,0);
    assert.equal(resumo(iniciarRodada(avancarVez(avancarVez(novo)))).atual,elenco[0].nome);
});
test('surpresa e atraso não contam como vez concluída', () => {
    const surpresa = iniciarRodada(inscricao([{...elenco[0],surpreendido:true},...elenco.slice(1)]));
    assert.equal(resumo(surpresa).total,2);
    assert.equal(resumo(surpresa).numero,1);
    const atraso = adiarVez(iniciarRodada(preparar()),'Jogador','Explosivo');
    assert.equal(resumo(atraso).proximo,elenco[0].nome);
    assert.equal(resumo(atraso).numero,1);
});
