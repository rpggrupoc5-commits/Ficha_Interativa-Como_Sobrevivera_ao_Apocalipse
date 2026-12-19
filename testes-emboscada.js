// Mensagens e testes usam o mesmo ritmo, com temporizadores independentes.
export function criarAlertaRadio(audio, aoParar = () => {}, volume = 0.85) {
    let fim = 0, limite, pausa;
    audio.volume = volume;
    function parar() {
        fim = 0;
        clearTimeout(limite);
        clearTimeout(pausa);
        audio.onended = null;
        audio.pause();
        audio.currentTime = 0;
        aoParar();
    }
    function tocar() {
        if (Date.now() >= fim) return parar();
        const repetir = () => {
            if (audio.onended === repetir) pausa = setTimeout(tocar, 3000);
        };
        audio.onended = repetir;
        audio.currentTime = 0;
        audio.play().catch(repetir);
    }
    function iniciar(ate) {
        if (ate <= Date.now()) return;
        const ativo = Boolean(fim);
        fim = ate;
        clearTimeout(limite);
        limite = setTimeout(parar, fim - Date.now());
        if (!ativo) tocar();
    }
    return { iniciar, parar };
}

// O aviso contém apenas o identificador da solicitação e, depois da resposta, a conta.
export function criarDialogoTeste({ acompanhar, enviar, naFila, alerta, mesa, lancar, reservas, sinalizar }) {
    const caixa = document.createElement('dialog');
    caixa.id = 'teste-emboscada';
    caixa.setAttribute('aria-labelledby', 'titulo-teste-mesa');
    caixa.innerHTML = `<h2 id="titulo-teste-mesa"></h2>
        <img alt="" src="dado-d20-3d.png?v=branco-neve" width="96" height="96">
        <p role="status" aria-live="polite"></p>
        <button class="btn-verde" type="button"></button>
        <button class="btn-metal" type="button">Fechar</button>`;
    document.body.append(caixa);
    const titulo = caixa.querySelector('h2');
    const icone = caixa.querySelector('img');
    const texto = caixa.querySelector('p');
    const [rolar, fechar] = caixa.querySelectorAll('button');
    const nomes = { perceber: 'Percepção', esgueirar: 'Furtividade' };
    let chave, cancelar, atual, avisos = {}, animacao, erro = '';
    const alertados = new Set();
    const vistos = new Set();
    function marcarLido({ id, acao }) {
        vistos.add(id);
        try { localStorage.setItem('teste-lido-' + chave + acao, id); } catch {}
    }

    function avisar(id) {
        if (alertados.has(id)) return;
        alertados.add(id);
        let ate = Date.now() + 30000;
        // Recarregar a ficha não deve reiniciar os 30 segundos.
        try {
            const item = 'alerta-teste-' + chave + atual.acao;
            const anterior = JSON.parse(sessionStorage.getItem(item));
            if (anterior?.id === id) ate = anterior.ate;
            else sessionStorage.setItem(item, JSON.stringify({ id, ate }));
        } catch {}
        alerta.iniciar(ate);
    }
    let confirmado;
    const minimizados = new Set();
    for (const [acao, botao] of Object.entries(reservas)) {
        botao.onclick = () => {
            const item = avisos[acao];
            if (!item || item.resultado || naFila(acao) || animacao || caixa.open || !mesa.classList.contains('hidden')) return;
            atual = { acao, id: item.id };
            rolar.disabled = false;
            void lancarTeste();
        };
    }

    function visto(id, tipo) {
        try { return vistos.has(id) || localStorage.getItem('teste-lido-' + chave + tipo) === id; }
        catch { return vistos.has(id); }
    }

    function mostrar() {
        for (const [acao, botao] of Object.entries(reservas)) {
            const item = avisos[acao];
            botao.disabled = !item || Boolean(item.resultado || naFila(acao) || animacao);
        }
        if (animacao) {
            const teste = avisos[atual.acao];
            if (teste?.id === atual.id && animacao.ativa()) {
                if (!teste.resultado) return;
                animacao.confirmar({ expressao: teste.resultado,
                    contaTeste: teste.resultado.replace(/^Percepção: 1d20 (SUCESSO|FALHA) · /, '') });
                // Recarregar durante o lançamento deve recuperar o resultado ainda não dispensado.
                confirmado = atual;
            } else {
                animacao.cancelar();
                minimizados.add(atual.id);
            }
            animacao = null;
        }
        if (!mesa.classList.contains('hidden') && !caixa.open) return;
        if (confirmado) {
            marcarLido(confirmado);
            confirmado = null;
        }
        const acao = Object.keys(nomes).find(tipo => {
            const teste = avisos[tipo];
            if (!teste || visto(teste.id, tipo)) return false;
            return teste.resultado || !minimizados.has(teste.id);
        });
        if (!acao) {
            if (atual) alerta.parar();
            atual = null;
            caixa.close();
            return;
        }
        const teste = avisos[acao];
        if (atual?.id !== teste.id) {
            alerta.parar();
            erro = '';
        }
        atual = { acao, id: teste.id };
        const pronto = Boolean(teste.resultado);
        const esperando = naFila(acao);
        titulo.textContent = teste.resultado?.startsWith('Percepção: 1d20 ')
            ? (teste.resultado.includes('SUCESSO') ? 'Você percebeu' : 'Você não percebeu') : nomes[acao];
        icone.hidden = pronto || esperando;
        texto.textContent = teste.resultado?.replace(/^Percepção: 1d20 (SUCESSO|FALHA) · /, '') || erro || (esperando
            ? 'Pedido na fila. Aguardando a Central do Mestre. Não precisa rolar novamente.'
            : 'O Mestre solicitou um teste de ' + nomes[acao] + '.');
        texto.classList.toggle('resultado-teste', pronto);
        rolar.hidden = pronto;
        rolar.disabled = esperando;
        rolar.textContent = esperando ? 'Aguardando o Mestre' : 'Rolar ' + nomes[acao];
        fechar.hidden = false;
        fechar.textContent = pronto ? 'Fechar' : esperando ? 'Aguardar na ficha' : 'Rolar depois na Iniciativa';
        if (!caixa.open) caixa.showModal();
        if (pronto || esperando) alerta.parar();
        else avisar(teste.id);
    }

    caixa.oncancel = evento => {
        evento.preventDefault();
        if (!fechar.hidden) fechar.click();
    };
    fechar.onclick = () => {
        if (!atual || fechar.hidden) return;
        if (avisos[atual.acao]?.resultado) {
            marcarLido(atual);
        } else { minimizados.add(atual.id); alerta.parar(); }
        caixa.close();
        mostrar();
    };
    rolar.onclick = lancarTeste;
    async function lancarTeste() {
        if (rolar.disabled || !atual) return;
        const { acao, id } = atual;
        erro = '';
        alerta.parar();
        try {
            sessionStorage.setItem('alerta-teste-' + chave + acao, JSON.stringify({ id, ate: 0 }));
        } catch {}
        rolar.disabled = true;
        reservas[acao].disabled = true;
        try {
            await enviar(acao, id, valor => {
                caixa.close();
                animacao = lancar(id, nomes[acao], valor);
            });
        } catch (e) {
            if (atual?.id !== id) return;
            animacao?.cancelar();
            animacao = null;
            minimizados.delete(id);
            erro = 'Não foi possível enviar. ' + e.message;
            mostrar();
        }
    }
    new MutationObserver(mostrar).observe(mesa, { attributes: true, attributeFilter: ['class'] });
    return {
        atualizar(combate, ficha) {
            const nova = combate && ficha ? combate + '/' + ficha : '';
            if (chave !== nova) {
                cancelar?.();
                alerta.parar();
                animacao?.cancelar();
                confirmado = animacao = atual = null;
                caixa.close();
                chave = nova;
                avisos = {};
                for (const tipo of Object.keys(nomes)) sinalizar(tipo, null);
                erro = '';
                if (nova) cancelar = acompanhar(combate, ficha, dados => {
                    if (chave !== nova) return;
                    avisos = dados || {};
                    for (const tipo of Object.keys(nomes)) {
                        const pedido = avisos[tipo];
                        sinalizar(tipo, pedido && !pedido.resultado ? pedido.id : null);
                    }
                    mostrar();
                });
            }
            mostrar();
        },
        recusado(acao, motivo) {
            if (atual?.acao === acao) {
                animacao?.cancelar();
                animacao = null;
                minimizados.delete(atual.id);
                erro = motivo;
                mostrar();
            }
        }
    };
}
