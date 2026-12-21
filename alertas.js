import { modoLeve } from './desempenho.js';

export const ALERTA = 'alerta_mestre_v1';
export const RESPOSTA = 'recibo_alerta_v1';
export const registroAlerta = m => m.grupoId === ALERTA || m.grupoId === RESPOSTA;
const intervalo = 4000;
const duracao = 3 * intervalo;
const obter = id => document.getElementById('alertas-' + id);

function dados(m) {
    try { return JSON.parse(m.texto); }
    catch { return null; }
}

export function atualizarRecibos(comandos, mensagens) {
    for (const m of mensagens) {
        if (m.grupoId !== RESPOSTA || m.recipientUid !== 'MESTRE') continue;
        const resposta = dados(m);
        const destino = comandos.get(resposta?.comando);
        if (!destino || destino.uid !== m.senderUid || destino.id !== resposta.ficha) continue;
        if (resposta.estado === 'atendido' || (resposta.estado === 'recebido' && destino.estado !== 'atendido')) {
            destino.estado = resposta.estado;
        }
    }
}

export function novoAlerta(mensagens, anteriores, ficha, uid, agora) {
    // A primeira sincronização é histórico. Reabrir a ficha não deve repetir chamadas.
    if (!anteriores) return;
    let recente;
    for (const m of mensagens) {
        if (m.grupoId !== ALERTA || m.senderUid !== 'MESTRE' || m.recipientUid !== uid || anteriores.has(m.id)) continue;
        const hora = m.criadoEm?.toMillis();
        if (!Number.isFinite(hora) || agora - hora >= duracao || dados(m)?.ficha !== ficha) continue;
        if (!recente || hora > recente.criadoEm.toMillis()) recente = m;
    }
    return recente;
}

export function criarPainelAlertas(carregar, enviar) {
    const painel = obter('painel'), lista = obter('fichas'), botao = obter('enviar');
    const estado = obter('estado'), recibo = obter('recibo');
    const todos = painel.querySelector('[value="todos"]');
    let fichas = [], comandos = new Map(), mensagens = [], prazo, ocupado = false, sessao = 0;
    const textos = {
        aguardando: 'Aguardando…', ausente: 'Ficha fechada ou sem conexão',
        recebido: 'Recebeu', atendido: 'Tocou para parar'
    };

    function mostrarRecibos() {
        atualizarRecibos(comandos, mensagens);
        for (const destino of comandos.values()) {
            if (destino.saida.dataset.estado === destino.estado) continue;
            destino.saida.dataset.estado = destino.estado;
            destino.saida.textContent = textos[destino.estado];
        }
    }

    function acompanhar(envio) {
        clearTimeout(prazo);
        comandos = envio;
        const itens = [];
        for (const alvo of comandos.values()) {
            const item = document.createElement('li');
            alvo.saida = document.createElement('span');
            alvo.estado = 'aguardando';
            item.append(alvo.nome, alvo.saida);
            itens.push(item);
        }
        recibo.querySelector('ul').replaceChildren(...itens);
        recibo.hidden = false;
        mostrarRecibos();
        prazo = setTimeout(() => {
            for (const alvo of comandos.values()) {
                if (alvo.estado === 'aguardando') alvo.estado = 'ausente';
            }
            mostrarRecibos();
        }, duracao);
        if (painel.open) recibo.scrollIntoView({ block: 'nearest' });
    }

    function escolhidas() {
        if (todos.checked) return fichas;
        const ids = new Set([...lista.querySelectorAll(':checked')].map(el => el.value));
        return fichas.filter(f => ids.has(f.id));
    }
    function atualizar() {
        lista.hidden = todos.checked;
        const n = escolhidas().length;
        botao.disabled = ocupado || !n;
        estado.textContent = ocupado ? 'Enviando…' : !fichas.length ? 'Nenhuma ficha de jogador disponível.'
            : !n ? 'Marque ao menos uma ficha.' : n === 1 ? '1 ficha selecionada' : n + ' fichas selecionadas';
    }
    painel.onchange = atualizar;
    obter('fechar').onclick = () => painel.close();
    document.getElementById('alertar-jogadores').onclick = async () => {
        painel.showModal();
        if (ocupado) return;
        const atual = ++sessao;
        botao.disabled = true;
        estado.textContent = 'Buscando fichas…';
        fichas = [];
        lista.replaceChildren();
        lista.hidden = todos.checked;
        try {
            const destinos = await carregar();
            if (atual !== sessao) return;
            fichas = destinos.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
            for (const ficha of fichas) {
                const label = document.createElement('label'), input = document.createElement('input');
                input.type = 'checkbox';
                input.value = ficha.id;
                label.append(input, ficha.nome);
                lista.append(label);
            }
            atualizar();
        } catch {
            if (atual === sessao) estado.textContent = 'Falha ao buscar fichas. Feche e tente novamente.';
        }
    };
    botao.onclick = async () => {
        const alvos = escolhidas();
        if (!alvos.length || ocupado) return;
        const atual = sessao;
        ocupado = true;
        atualizar();
        painel.querySelectorAll('input').forEach(el => el.disabled = true);
        try {
            const envio = await enviar(alvos, mensagens);
            if (atual !== sessao) return;
            acompanhar(envio);
            estado.textContent = 'Alerta enviado. Duração máxima de 12 segundos.';
        } catch (erro) {
            if (atual === sessao) estado.textContent = 'Falha no envio. ' + erro.message;
        } finally {
            ocupado = false;
            painel.querySelectorAll('input').forEach(el => el.disabled = false);
            botao.disabled = !escolhidas().length;
        }
    };
    return {
        sincronizar(registros) {
            mensagens = registros.filter(registroAlerta);
            mostrarRecibos();
        },
        limpar() {
            sessao++;
            painel.close();
            clearTimeout(prazo);
            comandos.clear();
            mensagens = [];
            fichas = [];
            lista.replaceChildren();
            recibo.querySelector('ul').replaceChildren();
            recibo.hidden = true;
        }
    };
}

export function criarAlertaFicha(audioRadio, confirmar) {
    const aviso = obter('aviso'), vibrar = obter('vibrar');
    const radio = document.getElementById('wt-portatil');
    const reduzir = matchMedia('(prefers-reduced-motion: reduce)');
    const celular = matchMedia('(pointer: coarse) and (hover: none)');
    const titulo = aviso.querySelector('strong').textContent;
    let ativo, original, pisca, repeticao, prazo, som, vibrando, animacoes = [];
    try { vibrar.checked = localStorage.getItem('vibracao-alerta-mestre') !== 'off'; } catch {}
    vibrar.onchange = () => {
        try { localStorage.setItem('vibracao-alerta-mestre', vibrar.checked ? 'on' : 'off'); } catch {}
    };

    // Três notas próprias, em um contexto exclusivo. Nunca retomar o mixer da mesa.
    function tocar() {
        if (celular.matches || audioRadio.muted || !audioRadio.volume || !window.AudioContext) return;
        if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
        try {
            som ??= new AudioContext();
            if (som.state !== 'running') {
                const contexto = som, limite = Date.now() + 450;
                contexto.resume().then(() => {
                    if (som === contexto && contexto.state === 'running' && Date.now() < limite) tocar();
                }).catch(() => {});
                return;
            }
            const inicio = som.currentTime;
            for (const [atraso, hz] of [[0, 660], [.13, 988], [.32, 880]]) {
                const nota = som.createOscillator(), ganho = som.createGain();
                const t = inicio + atraso;
                nota.frequency.value = hz;
                ganho.gain.setValueAtTime(0, t);
                ganho.gain.linearRampToValueAtTime(.18 * audioRadio.volume, t + .012);
                ganho.gain.exponentialRampToValueAtTime(.0001, t + .32);
                nota.connect(ganho).connect(som.destination);
                nota.start(t);
                nota.stop(t + .33);
            }
        } catch { /* Sem áudio disponível, o aviso visual continua. */ }
    }

    function pararMovimento() {
        radio.classList.remove('alerta-mestre');
        for (const animacao of animacoes) animacao.cancel();
        animacoes = [];
        if (vibrando) {
            try { navigator.vibrate(0); } catch {}
            vibrando = false;
        }
    }
    function pulsar() {
        if (Date.now() >= ativo.fim) return parar();
        tocar();
        if (document.hidden || reduzir.matches) return;
        const leve = modoLeve();
        const passos = leve ? [0, -5, 5, -3, 2, 0] : [0, -11, 13, -13, 11, -10, 8, -7, 6, -4, 2, 0];
        const limite = celular.matches ? 7 : 13;
        const quadros = passos.map(x => ({ translate: Math.max(-limite, Math.min(limite, x)) + 'px' }));
        animacoes = [];
        for (const el of document.querySelectorAll('#area-ficha :is(.abrigo-barra, .abrigo-tabs, .abrigo-cena)')) {
            if (el.animate) animacoes.push(el.animate(quadros, leve ? 500 : 900));
        }
        if (radio.querySelector('[data-wt="luz"]').getAttribute('aria-pressed') === 'true') {
            radio.classList.add('alerta-mestre');
        }
        if (celular.matches && vibrar.checked) {
            try { vibrando = navigator.vibrate?.([180, 100, 180]); } catch {}
        }
    }

    function parar() {
        if (!ativo) return;
        ativo = null;
        clearTimeout(prazo);
        clearInterval(pisca);
        clearInterval(repeticao);
        pararMovimento();
        if (document.title === titulo) document.title = original;
        aviso.hidePopover?.();
        aviso.hidden = true;
        som?.close().catch(() => {});
        som = null;
    }
    function responder(estado) {
        confirmar(ativo, estado).catch(erro => console.error('Falha no recibo do alerta:', erro));
    }
    function atender() {
        if (!ativo) return;
        if (Date.now() < ativo.fim) responder('atendido');
        parar();
    }
    for (const evento of ['pointerdown', 'touchstart', 'click', 'keydown']) {
        document.addEventListener(evento, atender, { capture: true, passive: true });
    }
    reduzir.addEventListener?.('change', () => {
        if (!ativo || !reduzir.matches) return;
        pararMovimento();
        clearInterval(pisca);
        document.title = titulo;
    });
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) pararMovimento();
        if (ativo && Date.now() >= ativo.fim) parar();
    });
    window.addEventListener('pagehide', parar);

    return {
        parar,
        chamar(m, ficha) {
            parar();
            // A validade do envio já foi verificada. A duração local começa na entrega.
            ativo = { comando: m.id, ficha, fim: Date.now() + duracao };
            original = document.title;
            document.title = titulo;
            aviso.hidden = false;
            aviso.showPopover?.();
            prazo = setTimeout(parar, duracao);
            if (!reduzir.matches) pisca = setInterval(() => {
                document.title = document.title === titulo ? original : titulo;
            }, 900);
            repeticao = setInterval(pulsar, intervalo);
            responder('recebido');
            pulsar();
        }
    };
}
