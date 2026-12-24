import { AREAS_ARMADURA, PROTECOES_ARMADURA, chaveArmadura, validarArmadura,
    codificarArmadura, codificarExcluida, decodificarArmadura, descreverArmadura } from './armaduras.js';
import { confirmar } from './confirmar.js';

export function configurarArmaduras({ mestre, gravar, gerar, obterOficiais, atualizarCatalogo }) {
    const campo = id => document.getElementById(id);
    const loot = campo('loot-armadura');
    const edicao = campo('armadura-edicao');
    const status = campo('armadura-retorno');
    const excluirBotao = campo('armadura-excluir');
    const campos = {
        nome: campo('armadura-nome'), area: campo('armadura-area'),
        protege_contra: campo('armadura-protege'), peso_kg: campo('armadura-peso'),
        pp_max: campo('armadura-pp'), penalidade_destreza: campo('armadura-pen-des'),
        penalidade_movimento: campo('armadura-pen-mov'), penalidade_percepcao: campo('armadura-pen-per'),
        item_maior_defesa_aprimorada: campo('armadura-maior')
    };
    for (const [valor, rotulo] of AREAS_ARMADURA) campos.area.append(new Option(rotulo, valor));
    for (const protecao of PROTECOES_ARMADURA) campos.protege_contra.append(new Option(protecao, protecao));

    const proprias = new Map();
    const excluidas = new Map();
    const oficiais = () => obterOficiais() || [];
    const lista = () => [...proprias.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

    function grupo(seletor, titulo, itens) {
        if (!itens.length) return;
        const optgroup = document.createElement('optgroup');
        optgroup.label = titulo;
        for (const item of itens) optgroup.append(new Option(item.nome + ' · ' + descreverArmadura(item), item.nome));
        seletor.append(optgroup);
    }

    function preencher() {
        const selecionadoLoot = loot.value;
        loot.replaceChildren(new Option('Escolha a armadura', ''));
        grupo(loot, 'Oficiais', oficiais());
        grupo(loot, 'Personalizadas', lista());
        loot.value = [...oficiais(), ...lista()].some(item => item.nome === selecionadoLoot) ? selecionadoLoot : '';
        const selecionadoEdicao = edicao.value;
        edicao.replaceChildren(new Option('Criar nova armadura', ''));
        grupo(edicao, 'Personalizadas', lista());
        edicao.value = proprias.has(chaveArmadura(selecionadoEdicao)) ? selecionadoEdicao : '';
        editar();
    }

    function editar() {
        const entrada = proprias.get(chaveArmadura(edicao.value));
        campos.nome.value = entrada?.nome || '';
        campos.nome.readOnly = Boolean(entrada);
        campos.area.value = entrada?.area || 'colete';
        campos.protege_contra.value = entrada?.protege_contra || PROTECOES_ARMADURA[0];
        campos.peso_kg.value = entrada ? entrada.peso_kg : '';
        campos.pp_max.value = entrada ? entrada.pp_max : '';
        campos.penalidade_destreza.value = entrada?.penalidade_destreza ?? 0;
        campos.penalidade_movimento.value = entrada?.penalidade_movimento ?? 0;
        campos.penalidade_percepcao.value = entrada?.penalidade_percepcao ?? 0;
        campos.item_maior_defesa_aprimorada.checked = Boolean(entrada?.item_maior_defesa_aprimorada);
        excluirBotao.disabled = !entrada;
        status.textContent = '';
    }
    edicao.onchange = editar;

    campo('armadura-salvar').onsubmit = async evento => {
        evento.preventDefault();
        if (!mestre()) return;
        const botao = evento.currentTarget.querySelector('button[type="submit"]');
        if (botao.disabled) return;
        botao.disabled = true;
        try {
            const item = validarArmadura({
                nome: edicao.value || campos.nome.value, area: campos.area.value,
                protege_contra: campos.protege_contra.value, peso_kg: campos.peso_kg.valueAsNumber,
                pp_max: campos.pp_max.valueAsNumber, penalidade_destreza: campos.penalidade_destreza.valueAsNumber,
                penalidade_movimento: campos.penalidade_movimento.valueAsNumber,
                penalidade_percepcao: campos.penalidade_percepcao.valueAsNumber,
                item_maior_defesa_aprimorada: campos.item_maior_defesa_aprimorada.checked
            }, oficiais());
            const chave = chaveArmadura(item.nome);
            const anterior = proprias.get(chave);
            if (!edicao.value && anterior) throw new Error('Esse nome já existe. Selecione o cadastro para ajustar.');
            const maiorId = Math.max(999, ...[...proprias.values(), ...excluidas.values()].map(entrada => entrada.id || 0));
            item.id = anterior?.id || maiorId + 1;
            await gravar(chave, { nome: item.nome, dano: codificarArmadura(item) },
                anterior ? codificarArmadura(anterior) : excluidas.has(chave) ? codificarExcluida(excluidas.get(chave).id) : undefined);
            excluidas.delete(chave);
            proprias.set(chave, item);
            preencher();
            edicao.value = '';
            editar();
            loot.value = item.nome;
            atualizarCatalogo();
            status.textContent = item.nome + ' salva na lista de armaduras personalizadas.';
        } catch (erro) {
            status.textContent = erro.message;
        } finally { botao.disabled = false; }
    };

    excluirBotao.onclick = async () => {
        if (!mestre() || excluirBotao.disabled) return;
        const chave = chaveArmadura(edicao.value);
        const entrada = proprias.get(chave);
        if (!entrada) return;
        const aceitou = await confirmar('Excluir “' + entrada.nome + '” da lista de armaduras personalizadas? ' +
            'Armaduras que já estão nas fichas não serão apagadas; elas só deixam de poder ser equipadas de novo pelo catálogo. ' +
            'As 17 armaduras oficiais não são afetadas.');
        if (!aceitou) return;
        excluirBotao.disabled = true;
        try {
            await gravar(chave, { nome: entrada.nome, dano: codificarExcluida(entrada.id) }, codificarArmadura(entrada));
            proprias.delete(chave);
            excluidas.set(chave, { nome: entrada.nome, id: entrada.id });
            preencher();
            edicao.value = '';
            editar();
            atualizarCatalogo();
            status.textContent = '“' + entrada.nome + '” foi excluída da lista de armaduras personalizadas.';
        } catch (erro) {
            editar();
            status.textContent = erro.message || 'Não foi possível excluir a armadura.';
        }
    };

    campo('armadura-gerar').onsubmit = evento => {
        evento.preventDefault();
        if (!mestre()) return;
        const item = [...oficiais(), ...lista()].find(entrada => entrada.nome === loot.value);
        if (!item) return;
        gerar({ nome: item.nome, peso: item.peso_kg, qtdMin: 1, qtdMax: 1,
            desc: descreverArmadura(item), protecaoCatalogoId: item.id });
        campo('resultado-loot').scrollIntoView({ block: 'start' });
    };

    preencher();
    return {
        lista,
        preencher,
        receber(docs) {
            proprias.clear();
            excluidas.clear();
            for (const dados of docs) {
                const item = decodificarArmadura(dados);
                if (!item) continue;
                if (item.excluida) excluidas.set(chaveArmadura(item.nome), item);
                else if (!oficiais().some(oficial => chaveArmadura(oficial.nome) === chaveArmadura(item.nome))) {
                    proprias.set(chaveArmadura(item.nome), item);
                }
            }
            preencher();
            atualizarCatalogo();
        },
        limpar() { proprias.clear(); excluidas.clear(); preencher(); atualizarCatalogo(); },
        falha() { status.textContent = 'Não foi possível sincronizar as armaduras personalizadas. Reabra a Central.'; }
    };
}
