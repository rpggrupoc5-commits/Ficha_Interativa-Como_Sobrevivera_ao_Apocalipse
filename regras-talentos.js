export const TALENTO_DEFESA_APRIMORADA = 19;
export const TALENTO_USO_EPIS = 102;

export function migrarTalentosProtecao(registros) {
    return (registros || []).map(registro => {
        const item = Number(registro.escolha);
        if (registro.talentoId !== TALENTO_DEFESA_APRIMORADA || !Number.isSafeInteger(item) || item < 1) return registro;
        return { ...registro, talentoId: TALENTO_USO_EPIS, escolha: item };
    });
}

const REPETIVEIS = new Set([99, 100, 101]);
const ARMAS_FOGO = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const LIMITES_COMPRA = new Map([[100, 5]]);

export function totalPontosTalento(idade, nivel) {
    if (!Number.isInteger(idade) || idade < 1 || !Number.isInteger(nivel) || nivel < 1) return null;
    const iniciais = idade < 19 ? 4 : idade < 50 ? 6 : 8;
    return iniciais + (nivel - 1) * 2;
}

export function custoTalento(talento, registros) {
    return talento.id === TALENTO_USO_EPIS && registros.some(registro => registro.talentoId === TALENTO_USO_EPIS) ? 1 : talento.custo;
}

export function saldoPontosTalento(idade, nivel, registros) {
    const pontos = totalPontosTalento(idade, nivel);
    return pontos === null ? null : pontos - registros.reduce((total, registro) => total + registro.custo, 0);
}

function atendePreRequisito(talento, catalogo, registros, idade) {
    const texto = talento.pre_requisito;
    if (!texto || talento.id === 89) return true; // O talento ensinado é conferido no momento de usar.
    const adquiridos = new Set(registros.map(registro => registro.talentoId));
    // Corrida Aprimorada: o treinamento/perícia na arma usada é conferido em
    // cada ataque correndo, não na compra (vale para a arma de cada jogada).
    if (talento.id === 104) return [103, 22, 19, 16].every(id => adquiridos.has(id));
    if (talento.id === 10) return [2, 3, 6, 7].some(id => adquiridos.has(id));
    if (talento.id === 11) return ARMAS_FOGO.some(id => adquiridos.has(id));
    const porNome = new Map(catalogo.map(item => [item.nome, item.id]));
    return texto.split(' e ').every(grupo => grupo.split(' ou ').some(condicao => {
        const idadeMinima = condicao.match(/^idade mínima de (\d+) anos$/i);
        return idadeMinima ? idade >= Number(idadeMinima[1]) : adquiridos.has(porNome.get(condicao));
    }));
}

export function validarCompraTalento({ talento, catalogo, registros, idade, idadeInicial = idade, nivel, escolha, atributos, protecoes }) {
    if (!talento) return 'Escolha um talento.';
    const anteriores = registros.filter(registro => registro.talentoId === talento.id);
    if (talento.id !== TALENTO_USO_EPIS && talento.id !== 88 && !REPETIVEIS.has(talento.id) && anteriores.length) return 'Este talento já foi adquirido.';
    if (!atendePreRequisito(talento, catalogo, registros, idade)) return 'Pré-requisito: ' + talento.pre_requisito + '.';
    if (REPETIVEIS.has(talento.id)) {
        const ultimoNivel = Math.max(-Infinity, ...anteriores.map(registro => registro.nivel));
        if (nivel - ultimoNivel < 2) return 'Disponível novamente no nível ' + (ultimoNivel + 2) + '.';
        if (anteriores.length >= (LIMITES_COMPRA.get(talento.id) ?? Infinity)) return 'Limite de compras atingido.';
    }
    if (talento.id === 99 && !atributos.includes(escolha)) return 'Escolha o atributo para receber +1.';
    if (talento.id === 88) {
        if (typeof escolha !== 'string' || !escolha.trim() || escolha.length > 80) return 'Informe o idioma escolhido com o Mestre.';
        if (anteriores.some(registro => registro.escolha.toLocaleLowerCase('pt-BR') === escolha.toLocaleLowerCase('pt-BR'))) {
            return 'Este idioma já foi escolhido.';
        }
    }
    if (talento.id === TALENTO_USO_EPIS) {
        if (!protecoes.some(item => item.id === escolha && item.item_maior_defesa_aprimorada)) {
            return 'Escolha um item maior de proteção.';
        }
        if (anteriores.some(registro => registro.escolha === escolha)) return 'Este item já tem especialização.';
    }
    const saldo = saldoPontosTalento(idadeInicial, nivel, registros);
    if (saldo === null) return 'Preencha idade e nível da ficha para calcular os pontos.';
    if (saldo < custoTalento(talento, registros)) return 'Pontos de Talento insuficientes.';
    return '';
}

export function validarRemocaoTalento(registro, catalogo, registros, idade) {
    const restantes = registros.filter(item => item.id !== registro.id);
    const dependente = catalogo.find(talento => restantes.some(item => item.talentoId === talento.id) &&
        atendePreRequisito(talento, catalogo, registros, idade) && !atendePreRequisito(talento, catalogo, restantes, idade));
    if (dependente) return 'Remova primeiro o talento ' + dependente.nome + ', que depende deste.';
    return '';
}

export function removerRegistroTalento(registro, registros) {
    const restantes = registros.filter(item => item.id !== registro.id);
    if (registro.talentoId !== TALENTO_USO_EPIS || registro.custo !== 2) return restantes;
    const especializacao = restantes.find(item => item.talentoId === TALENTO_USO_EPIS);
    if (!especializacao) return restantes;
    return restantes.map(item => item === especializacao ? { ...item, custo: 2 } : item);
}

export function efeitosPermanentesTalentos(registros) {
    return registros.flatMap(({ talentoId, escolha, nome, efeitos }) => {
        if (talentoId === 0 && Array.isArray(efeitos)) return efeitos.map(efeito => ({ ...efeito, origem: nome }));
        if (talentoId === 99) return [{ origem: 'Atributo Extra', atributo: escolha, valor: 1 }];
        if (talentoId === 100) return [{ origem: 'Movimento Extra', atributo: 'movimentacao', valor: 1 }];
        return [];
    });
}
