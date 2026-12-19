export function confirmar(mensagem) {
    return new Promise(resolve => {
        const caixa = document.createElement('dialog');
        caixa.className = 'confirmacao-acao';
        caixa.setAttribute('aria-labelledby', 'pergunta-acao');
        caixa.innerHTML = `<form method="dialog">
            <p id="pergunta-acao"></p>
            <button type="submit" value="cancelar" autofocus>Cancelar</button>
            <button type="submit" value="confirmar">Confirmar</button>
        </form>`;
        caixa.querySelector('p').textContent = mensagem;
        caixa.addEventListener('keydown', evento => evento.stopPropagation());
        caixa.addEventListener('close', () => {
            caixa.remove();
            resolve(caixa.returnValue === 'confirmar');
        }, { once: true });
        document.body.append(caixa);
        caixa.showModal();
    });
}
