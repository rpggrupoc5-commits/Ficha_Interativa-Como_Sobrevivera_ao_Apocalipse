const DURACAO_ALERTA = 30000;
const INTERVALO_ALERTA = 3000;

export function criarRadioMestre(painel, abrirConversa, audio = new Audio('radio_alerta.mp3')) {
    const status = painel.querySelector('[data-radio-status]');
    const aviso = painel.querySelector('[data-radio-aviso]');
    const lista = painel.querySelector('[data-radio-lista]');
    const atender = painel.querySelector('[data-radio-atender]');
    const alavanca = painel.querySelector('[data-radio-som]');
    const rotuloSom = painel.querySelector('[data-radio-som-texto]');
    const volume = painel.querySelector('[data-radio-volume]');
    const valorVolume = painel.querySelector('[data-radio-valor]');
    const relogio = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const botaoMovimento = painel.querySelector('[data-radio-movimento]');
    const chaveMovimento = 'radio-animacao-visor-mestre';

    function definirMovimentoVisor(animar) {
        painel.toggleAttribute('data-animar-visor', animar);
        botaoMovimento.setAttribute('aria-pressed', String(animar));
        botaoMovimento.textContent = animar ? 'Pausar visor' : 'Animar visor';
    }

    let animarVisor = false;
    try { animarVisor = localStorage.getItem(chaveMovimento) === 'true'; } catch {}
    definirMovimentoVisor(animarVisor);
    botaoMovimento.addEventListener('click', () => {
        animarVisor = !animarVisor;
        definirMovimentoVisor(animarVisor);
        try { localStorage.setItem(chaveMovimento, String(animarVisor)); } catch {}
    });

    const naoLidas = new Set();
    let recebidas = [];
    let conhecidas = null;
    let alertaAte = 0;
    let ciclo = null;
    let fim = null;
    let amostra = null;
    let somAtivo = false;

    function pausar() {
        audio.pause();
        audio.currentTime = 0;
    }

    function encerrarAlerta() {
        alertaAte = 0;
        clearTimeout(ciclo);
        clearTimeout(fim);
        clearTimeout(amostra);
        pausar();
        delete painel.dataset.alerta;
    }

    function tocar() {
        if (!somAtivo || alertaAte <= Date.now() || audio.volume === 0) return;
        pausar();
        audio.play().catch(erro => {
            if (!somAtivo || erro.name === 'AbortError') return;
            somAtivo = false;
            atualizarSom();
            aviso.textContent = 'Toque na alavanca para liberar o som no navegador.';
        });
    }

    audio.preload = 'auto';
    audio.addEventListener('ended', () => {
        clearTimeout(ciclo);
        if (somAtivo && alertaAte > Date.now()) ciclo = setTimeout(tocar, INTERVALO_ALERTA);
    });

    function alertar() {
        const jaTocando = alertaAte > Date.now();
        clearTimeout(amostra);
        clearTimeout(fim);
        alertaAte = Date.now() + DURACAO_ALERTA;
        painel.dataset.alerta = 'true';
        fim = setTimeout(encerrarAlerta, DURACAO_ALERTA);
        if (!jaTocando) tocar();
    }

    function atualizarSom() {
        alavanca.setAttribute('aria-checked', String(somAtivo));
        rotuloSom.textContent = somAtivo ? 'Som ligado' : 'Ativar som';
    }

    function atualizarVolume() {
        const nivel = Number(volume.value);
        const semSom = audio.volume === 0;
        audio.volume = nivel / 100;
        valorVolume.value = nivel + '%';
        if (nivel === 0 && alertaAte > 0) {
            clearTimeout(ciclo);
            pausar();
        } else if (semSom && somAtivo && alertaAte > 0) {
            tocar();
        }
    }

    try { volume.value = localStorage.getItem('radio-volume-mestre') ?? volume.defaultValue; } catch {}
    atualizarVolume();
    atualizarSom();

    volume.addEventListener('input', () => {
        atualizarVolume();
        try { localStorage.setItem('radio-volume-mestre', volume.value); } catch {}
    });
    alavanca.addEventListener('click', () => {
        somAtivo = !somAtivo;
        atualizarSom();
        aviso.textContent = '';
        clearTimeout(amostra);
        clearTimeout(ciclo);
        if (!somAtivo) {
            pausar();
            return;
        }
        if (alertaAte > Date.now() && audio.volume > 0) {
            tocar();
            return;
        }
        if (audio.volume === 0) return;
        audio.play().then(() => {
            if (somAtivo && alertaAte <= Date.now()) amostra = setTimeout(pausar, 450);
        }).catch(erro => {
            if (!somAtivo || erro.name === 'AbortError') return;
            somAtivo = false;
            atualizarSom();
            aviso.textContent = 'O navegador bloqueou o som. Toque na alavanca para tentar de novo.';
        });
    });

    function renderizar() {
        const quantidade = naoLidas.size;
        const novoStatus = quantidade ? (quantidade === 1 ? '1 mensagem nova' : quantidade + ' mensagens novas') : 'Canal de escuta';
        if (status.textContent !== novoStatus) status.textContent = novoStatus;
        painel.toggleAttribute('data-nao-lidas', quantidade > 0);
        atender.disabled = !recebidas.length;
        lista.replaceChildren();
        if (!recebidas.length) {
            const espera = document.createElement('p');
            espera.className = 'gm-radio-espera';
            espera.textContent = 'Nenhuma mensagem recebida.';
            lista.append(espera);
            return;
        }
        for (const mensagem of recebidas.slice(0, 3)) {
            const botao = document.createElement('button');
            botao.type = 'button';
            botao.className = 'gm-radio-mensagem';
            botao.toggleAttribute('data-nova', naoLidas.has(mensagem.id));
            const nome = document.createElement('strong');
            nome.textContent = mensagem.senderName || 'Jogador';
            const horario = document.createElement('time');
            if (mensagem.criadoEmMs) horario.textContent = relogio.format(new Date(mensagem.criadoEmMs));
            const texto = document.createElement('span');
            texto.textContent = mensagem.texto || 'Nova comunicação';
            botao.append(nome, horario, texto);
            botao.addEventListener('click', () => atenderConversa(mensagem.senderUid));
            lista.append(botao);
        }
    }

    function marcarConversa(uid) {
        let mudou = false;
        for (const mensagem of recebidas) {
            if (mensagem.senderUid === uid && naoLidas.delete(mensagem.id)) mudou = true;
        }
        if (!naoLidas.size && alertaAte) encerrarAlerta();
        if (mudou) renderizar();
    }

    function atenderConversa(uid) {
        encerrarAlerta();
        marcarConversa(uid);
        abrirConversa(uid);
    }
    atender.addEventListener('click', () => {
        const mensagem = recebidas.find(item => naoLidas.has(item.id)) || recebidas[0];
        if (mensagem) atenderConversa(mensagem.senderUid);
    });

    return {
        atualizar(mensagens, confirmado) {
            recebidas = mensagens.filter(m => m.recipientUid === 'MESTRE' && m.senderUid && m.senderUid !== 'MESTRE')
                .sort((a, b) => Number(b.criadoEmMs || 0) - Number(a.criadoEmMs || 0));
            const ids = new Set(recebidas.map(m => m.id));
            for (const id of naoLidas) if (!ids.has(id)) naoLidas.delete(id);
            if (confirmado) {
                const novas = conhecidas ? recebidas.filter(m => !conhecidas.has(m.id)) : [];
                conhecidas = ids;
                for (const mensagem of novas) naoLidas.add(mensagem.id);
                if (novas.length) alertar();
            }
            if (!naoLidas.size && alertaAte) encerrarAlerta();
            renderizar();
        },
        marcarConversa,
        reiniciar() {
            encerrarAlerta();
            naoLidas.clear();
            recebidas = [];
            conhecidas = null;
            somAtivo = false;
            atualizarSom();
            aviso.textContent = '';
            renderizar();
        }
    };
}
