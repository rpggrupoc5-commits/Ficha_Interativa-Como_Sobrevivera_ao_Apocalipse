import { priorizar } from './prioridade-audio.js';
const DURACAO_ALERTA = 30000;
const INTERVALO_ALERTA = 3000;

export function criarRadioMestre(painel, abrirConversa, {
    chatAberto = () => false,
    audio = new Audio('radio_alerta_painel_mestre.mp3'),
    audioChat = new Audio('clique.mp3')
} = {}) {
    const status = painel.querySelector('[data-radio-status]');
    priorizar(audio);
    const aviso = painel.querySelector('[data-radio-aviso]');
    const lista = painel.querySelector('[data-radio-lista]');
    const atender = painel.querySelector('[data-radio-atender]');
    const alavanca = painel.querySelector('[data-radio-som]');
    const rotuloSom = painel.querySelector('[data-radio-som-texto]');
    const volume = painel.querySelector('[data-radio-volume]');
    const valorVolume = painel.querySelector('[data-radio-valor]');
    const relogio = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });

    const naoLidas = new Set();
    let recebidas = [];
    let conhecidas = null;
    let alertaAte = 0;
    let ciclo = null;
    let fim = null;
    let amostra = null;
    let somAtivo = true;
    let aguardandoLiberacao = false;

    function tratarFalha(erro) {
        if (!somAtivo || erro.name === 'AbortError') return;
        aguardandoLiberacao = erro.name === 'NotAllowedError';
        atualizarSom();
        aviso.textContent = aguardandoLiberacao ? 'Toque em Liberar som para autorizar o áudio neste navegador.'
            : 'O som do rádio está indisponível neste momento.';
    }

    function confirmarSom() {
        aguardandoLiberacao = false;
        atualizarSom();
        aviso.textContent = '';
    }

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
        if (chatAberto()) {
            encerrarAlerta();
            return;
        }
        if (!somAtivo || alertaAte <= Date.now() || audio.volume === 0) return;
        pausar();
        audio.play().then(confirmarSom).catch(tratarFalha);
    }

    function tocarAvisoChat() {
        if (!somAtivo || audioChat.volume === 0) return;
        audioChat.currentTime = 0;
        audioChat.play().catch(() => {});
    }

    audio.preload = 'auto';
    audio.addEventListener('ended', () => {
        clearTimeout(ciclo);
        if (somAtivo && !chatAberto() && alertaAte > Date.now()) ciclo = setTimeout(tocar, INTERVALO_ALERTA);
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
        rotuloSom.textContent = aguardandoLiberacao ? 'Liberar som' : somAtivo ? 'Som ligado' : 'Ativar som';
    }

    let fatorAlertaSistema = 1;
    let fatorChatSistema = 1;

    function atualizarVolume() {
        const nivel = Number(volume.value);
        const semSom = audio.volume === 0;
        audio.volume = nivel / 100 * fatorAlertaSistema;
        audioChat.volume = nivel / 100 * fatorChatSistema;
        valorVolume.value = nivel + '%';
        if (audio.volume === 0 && alertaAte > 0) {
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
        if (!aguardandoLiberacao) somAtivo = !somAtivo;
        aguardandoLiberacao = false;
        atualizarSom();
        aviso.textContent = '';
        clearTimeout(amostra);
        clearTimeout(ciclo);
        if (!somAtivo) {
            pausar();
            audioChat.pause();
            return;
        }
        if (alertaAte > Date.now() && audio.volume > 0) {
            tocar();
            return;
        }
        if (audio.volume === 0) return;
        audio.play().then(() => {
            confirmarSom();
            if (somAtivo && alertaAte <= Date.now()) amostra = setTimeout(pausar, 450);
        }).catch(tratarFalha);
    });
    document.addEventListener('click', evento => {
        if (aguardandoLiberacao && alertaAte > Date.now() && !alavanca.contains(evento.target)) tocar();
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
            const instante = Number(mensagem.criadoEmMs) || mensagem.criadoEm?.toMillis?.() || 0;
            if (instante && Number.isFinite(new Date(instante).getTime())) horario.textContent = relogio.format(instante);
            const texto = document.createElement('span');
            texto.textContent = mensagem.texto || 'Nova comunicação';
            botao.append(nome, horario, texto);
            botao.addEventListener('click', () => atenderConversa(mensagem));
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

    function atenderConversa(mensagem) {
        encerrarAlerta();
        marcarConversa(mensagem.senderUid);
        abrirConversa(mensagem);
    }
    atender.addEventListener('click', () => {
        const mensagem = recebidas.find(item => naoLidas.has(item.id)) || recebidas[0];
        if (mensagem) atenderConversa(mensagem);
    });

    return {
        ajustarVolumesSistema(alerta, chat) {
            fatorAlertaSistema = alerta;
            fatorChatSistema = chat;
            atualizarVolume();
        },
        atualizar(mensagens, confirmado) {
            recebidas = mensagens.filter(m => m.recipientUid === 'MESTRE' && m.senderUid && m.senderUid !== 'MESTRE')
                .sort((a, b) => Number(b.criadoEmMs || 0) - Number(a.criadoEmMs || 0));
            const ids = new Set(recebidas.map(m => m.id));
            for (const id of naoLidas) if (!ids.has(id)) naoLidas.delete(id);
            if (confirmado) {
                const novas = conhecidas ? recebidas.filter(m => !conhecidas.has(m.id)) : [];
                conhecidas = ids;
                for (const mensagem of novas) naoLidas.add(mensagem.id);
                if (novas.length) {
                    if (chatAberto()) {
                        if (alertaAte) encerrarAlerta();
                        tocarAvisoChat();
                    } else alertar();
                }
            }
            if (!naoLidas.size && alertaAte) encerrarAlerta();
            renderizar();
        },
        marcarConversa,
        silenciarAlerta: encerrarAlerta,
        reiniciar() {
            encerrarAlerta();
            audioChat.pause();
            naoLidas.clear();
            recebidas = [];
            conhecidas = null;
            somAtivo = true;
            aguardandoLiberacao = false;
            atualizarSom();
            aviso.textContent = '';
            renderizar();
        }
    };
}

