import test from 'node:test';
import assert from 'node:assert/strict';
import { oficiais, oficial, antigasDasFichas, tipoDeMunicao, chaveMunicao, danoPorTiros } from '../municoes.js';
import { planejarRecargaArsenal, reservaArsenal, normalizarTipoMunicao, perfilJogadaArsenal,
    faltasTabelaArsenal, distribuirRajada, interpretarDanoArsenal } from '../regras-ataque-arsenal.js';

test('18 munições com as fórmulas aprovadas e dois projéteis dependentes do modelo', () => {
    assert.equal(new Set(oficiais.map(i => chaveMunicao(i.nome))).size,18);
    assert.deepEqual(oficiais.map(i => i.dano), ['1d4','1d6','1d6+1','1d8+1','1d10+1','1d8+1',
        '2d6+2','3d6+1','3d6+2','2d6+1','2d6+2','3d6+2','3d6+3','7d6+2','5d4','5d6','','']);
    for (const item of oficiais) {
        assert.equal(oficial(item.nome),item);
        if (item.dano) assert.equal(interpretarDanoArsenal(item.dano, () => 1).formula,item.dano);
    }
    assert.equal(oficial('40mm').area,'4 × 4');
    assert.equal(oficial('missil').area,'9 × 9');
    assert.equal(oficial('.40').nome,'.40 S&W');
});
test('grafias antigas de calibre identificam as mesmas pilhas sem consumir outro calibre', () => {
    for (const tipo of ['762','7,62','7.62','7,62 x 39 mm','7.62×39']) assert.equal(normalizarTipoMunicao(tipo),'7,62×39 mm');
    assert.equal(normalizarTipoMunicao('9mm'),'9 mm');
    assert.equal(normalizarTipoMunicao('5.56 NATO'),'5,56 NATO');
    const mochila = ['7,62','7.62x39mm','9mm'].map((tipoMunicao,i) => ({posicao:i,dados:{tipoMunicao,qtd:5}}));
    const antes = structuredClone(mochila);
    const arma = {tipoMunicao:'762',usaMunicao:true,capacidade:10,municao:3,movimentosGastos:'2'};
    const plano = planejarRecargaArsenal(arma,mochila,5);
    assert.deepEqual(mochila,antes);
    assert.equal(plano.custo,2);
    assert.equal(plano.municao,10);
    assert.equal(reservaArsenal(plano.itensMochila,'762'),3);
    assert.equal(reservaArsenal(plano.itensMochila,'9mm'),5);
});
test('nomes desconhecidos continuam personalizados, sem truncar ou alterar quantidades', () => {
    const nome = 'Cartucho de latão';
    const fichas = [{armas:[{tipoMunicao:nome,municao:7,dano:'1d6'}],
        itensMochila:[{dados:{tipoMunicao:nome.toUpperCase(),qtd:33}}],
        itensEquipamento:[{dados:{tipoMunicao:'Ponta de aço',qtd:13}}]}];
    const copia = structuredClone(fichas);
    const mapa = antigasDasFichas(fichas);
    assert.equal(mapa.size,2);
    assert.equal(mapa.get(chaveMunicao(nome)).nome,nome);
    assert.equal(tipoDeMunicao('Ponta de aço',mapa).antiga,true);
    assert.equal(reservaArsenal(fichas[0].itensMochila,nome),33);
    assert.deepEqual(fichas,copia);
});
test('dano oficial ou artesanal substitui apenas o dano da tabela', () => {
    const arma = {tipo:'fogo',modelo:'pistola',familiaAtaque:1,movimentosGastos:'2',movimentosAtaque:'3',
        capacidade:6,usaMunicao:true,tipoMunicao:'9mm',dano:'1d6+1'};
    assert.deepEqual(faltasTabelaArsenal(arma),[]);
    assert.deepEqual(faltasTabelaArsenal({...arma,capacidade:88}),['capacidade']);
    assert.deepEqual(faltasTabelaArsenal({...arma,dano:'1d4'}),['dano']);
    assert.deepEqual(faltasTabelaArsenal({...arma,tipoMunicao:'Latão',dano:'2d6+1'},{dano:'2d6+1'}),[]);
});
test('rajada conserva disparos, área e custo, com dano do calibre por tiro', () => {
    const arma = {tipo:'fogo',modelo:'fuzil-automatico',familiaAtaque:6,movimentosGastos:'5',movimentosAtaque:'5',
        municao:8,capacidade:30,usaMunicao:true,tipoMunicao:'5,56'};
    const perfil=perfilJogadaArsenal(arma,{'destreza-acao':{final:45}},[{talentoId:6},{talentoId:10}],'rajada');
    assert.deepEqual([perfil.municao,perfil.movimento,perfil.area],[5,5,'9 × 9']);
    assert.equal(distribuirRajada(perfil,[{nome:'TESTE PR181 Alvo',tiros:2}]).formula,'4d6+2');
    assert.equal(danoPorTiros('5d6',4),'20d6');
    assert.equal(danoPorTiros('1d8-1',3),'3d8-3');
});
