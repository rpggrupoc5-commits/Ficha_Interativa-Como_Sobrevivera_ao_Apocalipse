// O aviso contém apenas o identificador da solicitação e, depois da resposta, a conta.
export function criarDialogoTeste({ acompanhar, enviar, naFila, aoExibir }) {
    const caixa = document.createElement('dialog');
    caixa.id = 'teste-emboscada';
    caixa.setAttribute('aria-labelledby', 'titulo-teste-mesa');
    caixa.innerHTML = `<h2 id="titulo-teste-mesa"></h2>
        <div class="dado-teste" aria-hidden="true">20</div>
        <p role="status" aria-live="polite"></p>
        <button class="btn-verde" type="button"></button>
        <button class="btn-metal" type="button">Fechar</button>`;
    document.body.append(caixa);
    const titulo = caixa.querySelector('h2');
    const dado = caixa.querySelector('.dado-teste');
    const texto = caixa.querySelector('p');
    const [rolar, fechar] = caixa.querySelectorAll('button');
    const nomes = { perceber: 'Percepção', esgueirar: 'Furtividade' };
    let chave, cancelar, atual, avisos = {}, animacao, erro = '';
    const vistos = new Set();
    const minimizados = new Set();

    function visto(id, tipo) {
        try { return vistos.has(id) || localStorage.getItem('teste-lido-' + chave + tipo) === id; }
        catch { return vistos.has(id); }
    }

    function mostrar() {
        if (animacao) return;
        const acao = Object.keys(nomes).find(tipo => {
            const teste = avisos[tipo];
            if (!teste || visto(teste.id, tipo)) return false;
            return teste.resultado || !naFila(tipo) || !minimizados.has(teste.id);
        });
        if (!acao) {
            atual = null;
            caixa.close();
            return;
        }
        const teste = avisos[acao];
        atual = { acao, id: teste.id };
        const pronto = Boolean(teste.resultado);
        const esperando = naFila(acao);
        titulo.textContent = nomes[acao];
        dado.textContent = pronto ? teste.dado : 'D20';
        texto.textContent = teste.resultado || erro || (esperando
            ? 'Pedido na fila. Aguardando a Central do Mestre. Não precisa rolar novamente.'
            : 'O Mestre solicitou um teste de ' + nomes[acao] + '.');
        texto.classList.toggle('resultado-teste', pronto);
        rolar.hidden = pronto;
        rolar.disabled = esperando;
        rolar.textContent = esperando ? 'Aguardando o Mestre' : 'Rolar ' + nomes[acao];
        fechar.hidden = !pronto && !esperando;
        fechar.textContent = pronto ? 'Fechar' : 'Aguardar na ficha';
        if (!caixa.open) caixa.showModal();
    }

    caixa.oncancel = evento => {
        evento.preventDefault();
        if (!fechar.hidden) fechar.click();
    };
    fechar.onclick = () => {
        if (!atual || fechar.hidden) return;
        if (avisos[atual.acao]?.resultado) {
            vistos.add(atual.id);
            try { localStorage.setItem('teste-lido-' + chave + atual.acao, atual.id); } catch {}
        } else minimizados.add(atual.id);
        caixa.close();
        mostrar();
    };
    rolar.onclick = async () => {
        if (rolar.disabled || !atual) return;
        const { acao, id } = atual;
        erro = '';
        aoExibir(id);
        rolar.disabled = true;
        texto.textContent = 'Rolando o D20…';
        dado.classList.add('girando');
        animacao = setInterval(() => { dado.textContent = 1 + Math.floor(Math.random() * 20); }, 80);
        setTimeout(() => {
            if (atual?.id !== id) return;
            clearInterval(animacao);
            animacao = null;
            dado.classList.remove('girando');
            mostrar();
        }, 900);
        try { await enviar(acao, id); }
        catch (e) {
            if (atual?.id === id) {
                erro = 'Não foi possível enviar. ' + e.message;
                mostrar();
            }
        }
    };
    return {
        atualizar(combate, ficha) {
            const nova = combate && ficha ? combate + '/' + ficha : '';
            if (chave !== nova) {
                cancelar?.();
                clearInterval(animacao);
                animacao = atual = null;
                dado.classList.remove('girando');
                caixa.close();
                chave = nova;
                avisos = {};
                erro = '';
                if (nova) cancelar = acompanhar(combate, ficha, dados => {
                    if (chave !== nova) return;
                    avisos = dados || {};
                    mostrar();
                });
            }
            mostrar();
        },
        recusado(acao, motivo) {
            if (atual?.acao === acao) {
                erro = motivo;
                mostrar();
            }
        }
    };
}
