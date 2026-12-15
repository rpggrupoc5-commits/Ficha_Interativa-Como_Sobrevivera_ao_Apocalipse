import test from 'node:test';
import assert from 'node:assert/strict';
import { iniciativa, iniciativaDoGrupo, detectarPerigo, criarCombateDeIniciativa, inscreverIniciativa, iniciarRodada,
    avancarVez, adiarVez, resolverEmpateDaVez, registrarDesempateDaVez, custoMovimentacao, reporMovimentacaoDaRodada, gravarOrdemDeIniciativa, lerOrdemDeIniciativa } from '../regras-iniciativa.js';
import { calcularSaudeFicha } from '../regras-saude.js';
import { migrarTalentosProtecao, saldoPontosTalento } from '../regras-talentos.js';

const personagem = (id, total, extras = {}) => ({id, membros:[id], iniciativa:total, ...extras});
const preparar = (...entradas) => entradas.reduce(inscreverIniciativa, criarCombateDeIniciativa());

test('Iniciativa usa Destreza efetiva, e grupo usa a menor com um único D20', () => {
    const { destreza } = calcularSaudeFicha({bases:{destreza:15},pvAtual:25,pvMaximo:100,
        efeitosEquipados:[{atributo:'destreza',valor:-1}]}).atributos;
    assert(destreza.final<15);
    assert.equal(iniciativa(destreza.final, 8),destreza.final+8);
    const membros=[{id:'a',destreza:12},{id:'b',destreza:11},{id:'c',destreza:9}];
    assert.equal(iniciativaDoGrupo(membros,14),23);
    assert.throws(() => iniciativaDoGrupo([...membros,membros[0]],14));
    const grupo=personagem('grupo',23,{membros:membros.map(membro=>membro.id)});
    const estado=iniciarRodada(preparar(grupo,personagem('solo',22)));
    assert.deepEqual(estado.fila,[['grupo'],['solo']]);
    assert.throws(() => inscreverIniciativa(estado,personagem('b',24)));
});

test('Só empatados rerrolam na segunda rodada, dentro da posição original', () => {
    let estado=iniciarRodada(preparar(personagem('alto',20),personagem('a',15),personagem('b',15),personagem('baixo',10)));
    assert.deepEqual(estado.fila,[['alto'],['a','b'],['baixo']]);
    for(let i=0;i<3;i++)estado=avancarVez(estado);
    estado=avancarVez(iniciarRodada(estado));
    assert.throws(()=>avancarVez(estado),/desempate/);
    assert.throws(()=>resolverEmpateDaVez(estado,[personagem('a',1),personagem('fora',30)]));
    estado=resolverEmpateDaVez(estado,[personagem('a',2),personagem('b',2)]);
    assert.deepEqual(estado.fila,[['a','b'],['baixo']]);
    estado=iniciarRodada(avancarVez(avancarVez(estado)));
    estado=resolverEmpateDaVez(avancarVez(estado),[personagem('a',3),personagem('b',50)]);
    assert.deepEqual(estado.ordem,[['alto'],['b'],['a'],['baixo']]);
    while(estado.fila.length)estado=avancarVez(estado);
    assert.deepEqual(iniciarRodada(estado).fila,[['alto'],['b'],['a'],['baixo']]);
});

test('Entrada tardia usa posição original; atraso só muda a rodada atual', () => {
    let estado=iniciarRodada(preparar(personagem('alto',20),personagem('medio',15),personagem('baixo',10)));
    estado=avancarVez(estado);
    estado=inscreverIniciativa(estado,personagem('tarde',25));
    estado=inscreverIniciativa(estado,personagem('novo',12));
    assert.deepEqual(estado.fila,[['medio'],['novo'],['baixo']]);
    estado=adiarVez(estado,'medio','baixo');
    assert.deepEqual(estado.fila,[['novo'],['baixo'],['medio']]);
    assert.throws(() => adiarVez(estado, 'medio', 'novo'));
    while(estado.fila.length)estado=avancarVez(estado);
    assert.deepEqual(iniciarRodada(estado).fila,[['tarde'],['alto'],['medio'],['novo'],['baixo']]);
});

test('Percepção percebe no empate contra atributo ou ambiente; prioridade e perda de vez só na primeira rodada', () => {
    assert.equal(detectarPerigo({percepcao:10,dado:10,dificuldade:20}).percebeu,true);
    assert.equal(detectarPerigo({percepcao:10,dado:10,dificuldade:iniciativa(12,8)}).percebeu,true);
    assert.equal(detectarPerigo({percepcao:10,dado:9,dificuldade:20}).percebeu,false);
    let estado=iniciarRodada(preparar(personagem('normal',14),personagem('emboscador',9,{emboscador:true}),
        personagem('surpreso',20,{surpreendido:true})));
    assert.deepEqual(estado.fila,[['emboscador'],['normal']]);
    estado=iniciarRodada(avancarVez(avancarVez(estado)));
    assert.deepEqual(estado.fila,[['surpreso'],['normal'],['emboscador']]);
});

test('Limite de 6 Mov., defesa na primeira rodada sem dívida e esquiva volta a partir da segunda', () => {
    const base={maximo:6,custo:2,rodada:1,surpreendido:true,acao:'defesa'};
    let saldo={gastos:0,defesaNaSurpresa:0};
    for(let i=0;i<3;i++)saldo=custoMovimentacao({...saldo,...base});
    assert.deepEqual(saldo,{gastos:0,defesaNaSurpresa:6});
    assert.throws(()=>custoMovimentacao({...saldo,...base}),/insuficientes/);
    assert.throws(()=>custoMovimentacao({...base,acao:'esquiva'}),/surpreendido/);
    assert.deepEqual(reporMovimentacaoDaRodada(4,6),{gastos:4,restante:0,defesaNaSurpresa:0});
    assert.equal(custoMovimentacao({...base,rodada:2,acao:'esquiva'}).gastos,2);
    saldo=custoMovimentacao({maximo:6,custo:3,acao:'andar'});
    saldo=custoMovimentacao({...saldo,maximo:6,custo:2,acao:'ataque'});
    assert.throws(()=>custoMovimentacao({...saldo,maximo:6,custo:2,acao:'esquiva'}),/insuficientes/);
});

test('Defesa e Esquiva usam seus respectivos talentos; só Esquiva recebe ajuste direto', () => {
    const regras={bases:{destreza:14},efeitosTalentos:[{atributo:'esquiva',valor:-3}]};
    let atributos=calcularSaudeFicha({...regras,esquivaAprimorada:true}).atributos;
    assert.equal(atributos.esquiva.final,18);
    assert.equal(atributos.defesa.final,14);
    atributos=calcularSaudeFicha({...regras,defesaAprimorada:true}).atributos;
    assert.equal(atributos.esquiva.final,11);
    assert.equal(atributos.defesa.final,21);
    const antigos=[{id:'a',talentoId:19,escolha:4,custo:2,nivel:3},{id:'b',talentoId:19,escolha:6,custo:1,nivel:4}];
    const novos=migrarTalentosProtecao(antigos);
    assert.deepEqual(novos,antigos.map(item=>({...item,talentoId:102})));
    assert.equal(saldoPontosTalento(21,5,antigos),saldoPontosTalento(21,5,novos));
    assert.deepEqual(migrarTalentosProtecao(novos),novos);
});


test('Entrada acima da vez em curso fica para a próxima rodada e a ordem vai ao Firestore sem listas aninhadas', () => {
    const grupo = personagem('grupo', 23, { membros: ['a', 'b', 'c'] });
    let estado = iniciarRodada(preparar(grupo));
    estado = inscreverIniciativa(estado, personagem('tardio', 24));
    assert.deepEqual(estado.fila, [['grupo']]);
    estado = avancarVez(estado);
    estado = inscreverIniciativa(estado, personagem('fim', 10));
    assert.deepEqual(estado.fila, []);
    estado = iniciarRodada(estado);
    assert.deepEqual(estado.fila, [['tardio'], ['grupo'], ['fim']]);
    const salvo = gravarOrdemDeIniciativa(estado);
    assert.deepEqual(salvo.fila.map(grupo => grupo.ids), estado.fila);
    assert.deepEqual(lerOrdemDeIniciativa(salvo), estado);
});

test('os jogadores rolam seu desempate uma vez e a ordem só muda quando todos terminam', () => {
    let estado = iniciarRodada(preparar(personagem('a', 15), personagem('b', 15), personagem('outro', 10)));
    estado = iniciarRodada(avancarVez(avancarVez(estado)));
    estado = registrarDesempateDaVez(estado, 'a', 16);
    assert.deepEqual(estado.fila, [['a', 'b'], ['outro']]);
    assert.throws(() => registrarDesempateDaVez(estado, 'a', 20), /já rolou/);
    assert.throws(() => registrarDesempateDaVez(estado, 'outro', 30), /não há/i);
    estado = registrarDesempateDaVez(estado, 'b', 19);
    assert.deepEqual(estado.ordem, [['b'], ['a'], ['outro']]);
    assert.deepEqual(estado.resultadosDesempate, {});
});
