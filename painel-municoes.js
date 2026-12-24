import { oficiais, oficial, tipoDeMunicao, antigasDasFichas, chaveMunicao, descreverTipo, pesoTotalMunicao, formatarPesoKg } from './municoes.js?v=alinhamento-municao-1';
import { interpretarDanoArsenal, MODELOS_ARMA } from './regras-ataque-arsenal.js?v=municoes';
import { confirmar } from './confirmar.js';

// As regras atuais de municoesMesa só aceitam {nome,dano} e não permitem delete;
// a exclusão é registrada nesse formato, sem precisar republicar regras.
const DANO_EXCLUIDA = '__excluida__';

export function configurarMunicoes({ mestre, gravar, gerar, atualizarArsenal }) {
    const campo = id => document.getElementById(id);
    const arma = campo('arma-modal-tipo-municao');
    const dano = campo('arma-modal-dano');
    const usa = campo('arma-modal-usa-municao');
    const item = campo('modal-tipo-municao');
    const loot = campo('loot-municao');
    const edicao = campo('municao-edicao');
    const nome = campo('municao-nome');
    const formula = campo('municao-dano');
    const pesoCadastro = campo('municao-peso');
    const pesoLoot = campo('loot-peso-municao');
    const qtdLoot = campo('loot-unidades');
    const pesoTotalLoot = campo('loot-peso-total-municao');
    let lootPesoNome = null;
    const status = campo('municao-retorno');
    const excluirBotao = campo('municao-excluir');
    const proprias = new Map();
    const excluidas = new Map();
    let antigas = new Map();
    const tipo = valor => tipoDeMunicao(valor, proprias);
    const decodificar = dados => {
        const partes = String(dados.dano || '').split('|peso=');
        const peso = Number(partes[1]);
        return { ...dados, dano: partes[0], ...(Number.isFinite(peso) && peso >= 0 ? { peso } : {}), personalizada: true };
    };
    const pesoManualSalvo = nome => {
        try { const bruto = localStorage.getItem('peso-municao:' + chaveMunicao(nome)); if (bruto === null) return null; const peso = Number(bruto); return Number.isFinite(peso) && peso >= 0 ? peso : null; } catch { return null; }
    };
    function atualizarPesoLoot(forcar = false) {
        const entrada = tipo(loot.value);
        if (entrada && (forcar || lootPesoNome !== entrada.nome)) {
            const peso = Number.isFinite(entrada.peso) ? entrada.peso : pesoManualSalvo(entrada.nome);
            pesoLoot.value = peso === null || peso === undefined ? '' : peso;
            lootPesoNome = entrada.nome;
        }
        if (!entrada) lootPesoNome = null;
        const total = pesoTotalMunicao(pesoLoot.valueAsNumber, qtdLoot.valueAsNumber);
        pesoTotalLoot.textContent = total === null ? 'Peso total: —' :
            'Peso total: ' + formatarPesoKg(total) + ' (' + (qtdLoot.value || 0) + ' × ' + formatarPesoKg(pesoLoot.valueAsNumber) + ')';
    }
    const opcoes = new Map([[arma,'Escolha a munição'],[item,'Não é munição'],[loot,'Escolha a munição']]);

    function selecionar(seletor, valor = seletor.value) {
        const atual = tipo(valor);
        const personalizadas = new Map([...antigas,...proprias].filter(([id]) => !excluidas.has(id)));
        // Referência antiga já gravada numa arma/item continua selecionável para não
        // ser trocada em silêncio; ela some do gerador e do cadastro.
        if (atual?.antiga && (seletor === arma || seletor === item)) personalizadas.set(chaveMunicao(valor), atual);
        const lista = [new Option(opcoes.get(seletor) || 'Criar nova munição','')];
        function grupo(titulo, tipos) {
            if (!tipos.length) return;
            const grupo = document.createElement('optgroup');
            grupo.label = titulo;
            for (const entrada of tipos) {
                const detalhe = entrada.antiga ? 'A definir' : descreverTipo(entrada);
                grupo.append(new Option(entrada.nome + ' · ' + detalhe, entrada.nome));
            }
            lista.push(grupo);
        }
        if (seletor !== edicao) grupo('Oficiais', oficiais);
        grupo('Personalizadas', [...personalizadas.values()].sort((a,b) => a.nome.localeCompare(b.nome,'pt-BR')));
        seletor.replaceChildren(...lista);
        seletor.value = atual?.nome || '';
        informar(seletor);
    }

    function informar(seletor) {
        const entrada = tipo(seletor.value);
        if (seletor === edicao) return;
        const detalhe = entrada ? (entrada.personalizada ? 'Personalizada · ' : '') + descreverTipo(entrada) : '';
        campo(seletor.id + '-info').textContent = detalhe + (seletor === loot && Number.isFinite(entrada?.peso) ? ' · ' + formatarPesoKg(entrada.peso) + ' cada' : '');
        if (seletor === loot) atualizarPesoLoot();
        if (seletor !== arma) return;
        const modelo = campo('arma-modal-modelo').value;
        const projetil = modelo.startsWith('arco-') || modelo.startsWith('besta-');
        const base = usa.checked && (entrada?.dano || (entrada && !entrada.personalizada && projetil && MODELOS_ARMA[modelo]?.danos[0]));
        dano.readOnly = Boolean(base);
        if (base) dano.value = base;
    }
    function preencher() {
        for (const seletor of [...opcoes.keys(), edicao]) selecionar(seletor);
    }
    for (const seletor of opcoes.keys()) {
        // No gerador, a ajuda já vem numa linha própria abaixo dos campos:
        // dentro do rótulo ela empurrava quantidade/peso para fora do lugar.
        let info = campo(seletor.id + '-info');
        if (!info) {
            info = document.createElement('small');
            info.className = 'municao-info';
            info.id = seletor.id + '-info';
            seletor.after(info);
        }
        seletor.setAttribute('aria-describedby',info.id);
        seletor.addEventListener('change', () => {
            informar(seletor);
            if (seletor === item && item.value && !campo('modal-nome').value.trim()) campo('modal-nome').value = item.value;
        });
    }
    usa.addEventListener('change', () => informar(arma));
    qtdLoot.addEventListener('input', () => atualizarPesoLoot());
    pesoLoot.addEventListener('input', () => {
        const entrada = tipo(loot.value);
        if (entrada?.personalizada && Number.isFinite(pesoLoot.valueAsNumber) && pesoLoot.valueAsNumber >= 0) {
            try { localStorage.setItem('peso-municao:' + chaveMunicao(entrada.nome), String(pesoLoot.valueAsNumber)); } catch {}
        }
        atualizarPesoLoot();
    });
    function editar() {
        const id = chaveMunicao(edicao.value);
        const entrada = !excluidas.has(id) && (proprias.get(id) || antigas.get(id));
        nome.value = entrada?.nome || '';
        nome.readOnly = Boolean(entrada);
        formula.value = entrada?.dano || entrada?.sugestao || '';
        pesoCadastro.value = entrada && Number.isFinite(entrada.peso) ? entrada.peso : (entrada ? (pesoManualSalvo(entrada.nome) ?? '') : '');
        excluirBotao.disabled = !entrada || Boolean(oficial(entrada.nome));
        status.textContent = '';
    }
    edicao.onchange = editar;
    campo('municao-salvar').onsubmit = async evento => {
        evento.preventDefault();
        if (!mestre()) return;
        const botao = evento.currentTarget.querySelector('button');
        if (botao.disabled) return;
        botao.disabled = true;
        try {
            const rotulo = edicao.value || nome.value.trim().replace(/\s+/g,' ');
            if (!rotulo.trim() || rotulo.length > 40 || /[<>]/.test(rotulo)) throw new Error('Informe um nome válido de até 40 caracteres.');
            if (oficial(rotulo)) throw new Error('Essa munição já faz parte da lista oficial.');
            const id = chaveMunicao(rotulo);
            const anterior = proprias.get(id);
            if (!edicao.value && !excluidas.has(id) && (anterior || antigas.has(id))) throw new Error('Esse nome já existe. Selecione o cadastro para ajustar o dano.');
            const dano = interpretarDanoArsenal(formula.value, () => 1).formula;
            const peso = pesoCadastro.value === '' ? null : pesoCadastro.valueAsNumber;
            if (peso !== null && (!Number.isFinite(peso) || peso < 0 || peso > 100)) throw new Error('Informe um peso unitário válido entre 0 e 100 kg.');
            if (/\s/.test(dano)) throw new Error('Use uma única fórmula por disparo, como 2d6+1.');
            await gravar(id,{nome:rotulo,dano:dano + (peso === null ? '' : '|peso=' + peso)},anterior ? {nome:anterior.nome,dano:anterior.dano + (Number.isFinite(anterior.peso) ? '|peso=' + anterior.peso : '')} : anterior);
            excluidas.delete(id);
            proprias.set(id,{nome:rotulo,dano,...(peso === null ? {} : {peso}),personalizada:true});
            lootPesoNome = null;
            preencher();
            edicao.value = '';
            editar();
            selecionar(loot,rotulo);
            status.textContent = rotulo + ' · ' + dano + ' salva na lista de personalizadas.';
        } catch (erro) {
            status.textContent = erro.message;
        } finally { botao.disabled = false; }
    };
    excluirBotao.onclick = async () => {
        if (!mestre() || excluirBotao.disabled) return;
        const id = chaveMunicao(edicao.value);
        const entrada = proprias.get(id) || antigas.get(id);
        if (!entrada || oficial(entrada.nome)) return;
        const aceitou = await confirmar('Excluir “' + entrada.nome + '” da lista de munições personalizadas? ' +
            'Armas e munições que já estão nas fichas não serão apagadas; se alguma usar esse tipo, o dano dela volta a ficar a definir. ' +
            'As munições oficiais não são afetadas.');
        if (!aceitou) return;
        excluirBotao.disabled = true;
        try {
            // Registro de exclusão (em vez de apagar o documento): sem ele, uma
            // referência antiga numa ficha faria o nome reaparecer como "A definir".
            const anterior = proprias.get(id); await gravar(id,{nome:entrada.nome,dano:DANO_EXCLUIDA},anterior ? {nome:anterior.nome,dano:anterior.dano + (Number.isFinite(anterior.peso) ? '|peso=' + anterior.peso : '')} : anterior);
            proprias.delete(id);
            excluidas.set(id,{nome:entrada.nome,dano:DANO_EXCLUIDA});
            preencher();
            edicao.value = '';
            editar();
            status.textContent = '“' + entrada.nome + '” foi excluída da lista de munições personalizadas.';
        } catch (erro) {
            editar();
            status.textContent = erro.message || 'Não foi possível excluir a munição.';
        }
    };
    campo('municao-gerar').onsubmit = evento => {
        evento.preventDefault();
        if (!mestre()) return;
        const entrada = tipo(loot.value);
        const qtd = campo('loot-unidades').valueAsNumber;
        const peso = campo('loot-peso-municao').valueAsNumber;
        if (!entrada || !Number.isSafeInteger(qtd) || qtd <= 0 || !Number.isFinite(peso) || peso < 0) return;
        gerar({ nome:entrada.nome, tipoMunicao:entrada.nome, peso, qtdMin:qtd, qtdMax:qtd, desc:descreverTipo(entrada) });
        campo('resultado-loot').scrollIntoView({block:'start'});
    };
    preencher();
    return {
        tipo,
        abrirArma: valor => selecionar(arma,valor),
        abrirItem: valor => selecionar(item,valor),
        atualizarDano: () => informar(arma),
        fichas(fichas) { antigas = antigasDasFichas(fichas); preencher(); },
        receber(docs) {
            proprias.clear();
            excluidas.clear();
            for (const dados of docs) {
                // Armaduras personalizadas dividem o cadastro; não são munição.
                if (!dados.nome || oficial(dados.nome) || String(dados.dano || '').startsWith('armadura1|')) continue;
                if (dados.dano === DANO_EXCLUIDA) excluidas.set(chaveMunicao(dados.nome),dados);
                else proprias.set(chaveMunicao(dados.nome),decodificar(dados));
            }
            preencher();
            if (!edicao.value) excluirBotao.disabled = true;
            atualizarArsenal();
        },
        limpar() { antigas.clear(); proprias.clear(); excluidas.clear(); preencher(); editar(); },
        falha() { status.textContent = 'Não foi possível sincronizar as munições personalizadas. Reabra a Central.'; }
    };
}
