import { oficiais, oficial, tipoDeMunicao, antigasDasFichas, chaveMunicao, descreverTipo } from './municoes.js';
import { interpretarDanoArsenal, MODELOS_ARMA } from './regras-ataque-arsenal.js?v=municoes';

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
    const status = campo('municao-retorno');
    const proprias = new Map();
    let antigas = new Map();
    const tipo = valor => tipoDeMunicao(valor, proprias);
    const opcoes = new Map([[arma,'Escolha a munição'],[item,'Não é munição'],[loot,'Escolha a munição']]);

    function selecionar(seletor, valor = seletor.value) {
        const atual = tipo(valor);
        const personalizadas = new Map([...antigas,...proprias]);
        if (atual?.antiga) personalizadas.set(chaveMunicao(valor), atual);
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
        campo(seletor.id + '-info').textContent = detalhe;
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
        const info = document.createElement('small');
        info.className = 'municao-info';
        info.id = seletor.id + '-info';
        seletor.setAttribute('aria-describedby',info.id);
        seletor.after(info);
        seletor.addEventListener('change', () => {
            informar(seletor);
            if (seletor === item && item.value && !campo('modal-nome').value.trim()) campo('modal-nome').value = item.value;
        });
    }
    usa.addEventListener('change', () => informar(arma));
    function editar() {
        const entrada = proprias.get(chaveMunicao(edicao.value)) || antigas.get(chaveMunicao(edicao.value));
        nome.value = entrada?.nome || '';
        nome.readOnly = Boolean(entrada);
        formula.value = entrada?.dano || entrada?.sugestao || '';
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
            if (!edicao.value && (anterior || antigas.has(id))) throw new Error('Esse nome já existe. Selecione o cadastro para ajustar o dano.');
            const dano = interpretarDanoArsenal(formula.value, () => 1).formula;
            if (/\s/.test(dano)) throw new Error('Use uma única fórmula por disparo, como 2d6+1.');
            await gravar(id,{nome:rotulo,dano},anterior);
            edicao.value = '';
            editar();
            selecionar(loot,rotulo);
            status.textContent = rotulo + ' · ' + dano + ' salva na lista de personalizadas.';
        } catch (erro) {
            status.textContent = erro.message;
        } finally { botao.disabled = false; }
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
            for (const dados of docs) {
                if (!dados.nome || oficial(dados.nome)) continue;
                proprias.set(chaveMunicao(dados.nome),{...dados, personalizada:true});
            }
            preencher();
            atualizarArsenal();
        },
        limpar() { antigas.clear(); proprias.clear(); preencher(); editar(); },
        falha() { status.textContent = 'Não foi possível sincronizar as munições personalizadas. Reabra a Central.'; }
    };
}
