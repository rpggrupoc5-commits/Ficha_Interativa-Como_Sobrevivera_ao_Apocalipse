import { contaRadio } from './radio-conta.js';
import { proporcaoPV, valorNaBarra } from './pv-edicao.js';
import { definirPrioridade } from './prioridade-audio.js';
import { confirmar } from './confirmar.js';
import { acompanharAudio } from './sessao-radio.js?v=historia-vidro-1';
import { acompanharSomDasCaixas } from './caixas-mestre.js?v=desempenho';
import { montarRadioApocalipse } from './radio-apocalipse.js?v=radio-arte-alta-1';

export const GRUPO_RADIO_AO_VIVO = 'radio_ao_vivo_v1';
export const LIMITE_OUVINTES_RADIO = 200;

export function ehSinalRadioAoVivo(registro) {
    return registro.senderUid === 'MESTRE' && registro.grupoId === GRUPO_RADIO_AO_VIVO;
}

export function validarEstacaoRadio(estacao) {
    if (typeof estacao?.id !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(estacao.id)
        || typeof estacao.nome !== 'string' || !estacao.nome.trim() || typeof estacao.url !== 'string'
        || estacao.url.length > 1200) return null;
    try {
        const url = new URL(estacao.url);
        if (url.protocol !== 'https:' || url.username || url.password || !url.hostname.includes('.')
            || url.hostname.endsWith('.local') || /^\d+(?:\.\d+){3}$/.test(url.hostname)) return null;
        const limitar = (valor, tamanho) => typeof valor === 'string' ? valor.trim().slice(0, tamanho) : '';
        const resultado = {
            id: estacao.id, nome: limitar(estacao.nome, 110), url: url.href,
            pais: limitar(estacao.pais, 55), regiao: limitar(estacao.regiao, 55), codec: limitar(estacao.codec, 10)
        };
        if (estacao.animacao === 'disco' || estacao.animacao === 'fita') resultado.animacao = estacao.animacao;
        if (Number.isInteger(estacao.ouvintes) && estacao.ouvintes >= 0 && estacao.ouvintes <= LIMITE_OUVINTES_RADIO)
            resultado.ouvintes = estacao.ouvintes;
        return resultado;
    } catch {
        return null;
    }
}

export function sinaisRadioAoVivo(registros) {
    const sinais = new Map();
    const horario = registro => registro.criadoEm?.toMillis?.() ?? (Number(registro.criadoEmMs) || 0);
    const recebidos = (registros || []).filter(registro => ehSinalRadioAoVivo(registro) && registro.recipientUid);
    recebidos.sort((a, b) => horario(b) - horario(a)
        || String(b.id || '').localeCompare(String(a.id || '')));
    for (const registro of recebidos) {
        if (sinais.has(registro.recipientUid)) continue;
        try {
            const estacao = validarEstacaoRadio(JSON.parse(registro.texto));
            if (estacao) sinais.set(registro.recipientUid, estacao);
        } catch {
            // Um registro inválido não precisa interromper os demais ouvintes.
        }
    }
    return sinais;
}

function registrarEscuta(estacao) {
    void fetch('/api/radio-browser', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: estacao.id })
    }).catch(() => {});
}

export function criarReprodutorRadioAoVivo({ status, liberar, entradaVolume, avisarVolume, botaoMudo, aoReproduzir = () => {}, aoEstado = () => {} }) {
    const audio = new Audio();
    audio.preload = 'none';
    let estacao = null;
    // Uma atualização de ouvintes pode trazer a URL antiga da mesma estação.
    // Mantenha a seleção separada do endereço recuperado pelo catálogo.
    let urlSinal;
    let revisao = 0;
    let bloqueado = false;
    let pendente = false;
    let espera = null;
    let falhou = false;
    let consultaSinal = null;
    const intervalos = [1800, 4000, 8000];
    let tentativas = 0;
    let pausaPedida = false;
    let reconexao = null;
    let inicioSinal = null;
    let ultimaPosicao = 0;
    let ultimoProgresso = 0;
    let contabilizada = false;
    let mudo = false;
    let reproduzindo = false;
    let reproduzindoAudivel = false;
    // Vinheta da Rádio Apocalipse: toca ao começar a transmissão e repete a
    // cada 30 minutos de música transmitida (tempo pausado não conta).
    const VINHETA_INTERVALO_MS = 30 * 60 * 1000;
    const vinheta = new Audio();
    vinheta.preload = 'none';
    let vinhetaPendente = false;
    let vinhetaTocando = false;
    let vinhetaCarregando = false;
    let musicaTransmitidaMs = 0;
    let ultimoMarcoMusica = 0;
    const instanciaVinheta = Math.random().toString(36).slice(2);

    const sessao = acompanharAudio(audio, {
        titulo: () => estacao?.nome || 'Rádio ao vivo',
        permitido: () => Boolean(estacao) && !falhou && !pausaPedida,
        aoVivo: { pausar, tocar: retomarEscuta },
        fundo(oculto) {
            // Ocultar a página não deve derrubar o ganho para 100% nem abrir outro stream.
            if (oculto) return;
            if (reproduzindo && audio.paused) sinalInterrompido();
            else if (!audio.paused) {
                if (reforco && contexto.state !== 'running') void contexto.resume().catch(aplicarVolume);
                ajustarReforco();
            }
        }
    });

    function mostrar(texto, acao = '') {
        status.textContent = texto;
        liberar.hidden = !acao;
        if (acao) liberar.textContent = acao;
    }

    let contexto, reforco, reforcoFalhou = false;
    const Contexto = window.AudioContext || window.webkitAudioContext;

    function desligarReforco() {
        if (!reforco) return;
        const anterior = reforco;
        reforco = null;
        anterior.fonte?.disconnect();
        anterior.ganho?.disconnect();
        anterior.limitador?.disconnect();
        anterior.audio.pause();
        anterior.audio.removeAttribute('src');
        anterior.audio.load();
    }

    function aplicarVolume() {
        const volume = Number(entradaVolume.value) / 100;
        const amplificando = Boolean(reproduzindo && reforco?.ganho && contexto.state === 'running');
        audio.muted = mudo || volume === 0 || amplificando;
        // Durante a vinheta a estação abaixa para a voz do locutor aparecer.
        const fatorVinheta = vinhetaTocando ? 0.12 : 1;
        audio.volume = Math.min(1, volume) * fatorVinheta;
        if (reforco?.ganho) {
            const ganho = reforco.ganho.gain;
            const alvo = mudo || !amplificando ? 0 : volume * fatorVinheta;
            // Se o sistema suspendeu o contexto, retome a partir do nível nativo.
            // O arrasto, o mudo e a vinheta continuam respondendo imediatamente.
            if (ganho.linearRampToValueAtTime) {
                const agora = contexto.currentTime;
                ganho.cancelScheduledValues(agora);
                if (alvo && !reforco.ativo) {
                    ganho.setValueAtTime(audio.volume, agora);
                    ganho.linearRampToValueAtTime(alvo, agora + 0.12);
                } else ganho.setValueAtTime(alvo, agora);
            } else ganho.value = alvo;
            reforco.ativo = amplificando;
        }
        vinheta.muted = mudo || volume === 0;
        vinheta.volume = Math.min(1, volume);
        const audivel = reproduzindo && !mudo && volume > 0;
        if (reproduzindoAudivel !== audivel) {
            reproduzindoAudivel = audivel;
            definirPrioridade(audio, audivel);
            aoReproduzir(audivel, audivel ? audio : null);
        }
        if (avisarVolume) avisarVolume.hidden = volume <= 1 || amplificando || Boolean(reforco && !reforco.ganho);
    }

    function ajustarReforco() {
        if (!botaoMudo || !estacao || falhou || audio.paused || Number(entradaVolume.value) <= 100) {
            desligarReforco();
        } else if (!reforco && !reforcoFalhou && Contexto) {
            const extra = new Audio();
            extra.crossOrigin = 'anonymous';
            extra.muted = true;
            const tentativa = reforco = { audio: extra };
            const falhar = () => {
                if (reforco !== tentativa) return;
                reforcoFalhou = true;
                desligarReforco();
                aplicarVolume();
            };
            try {
                if (!contexto) {
                    contexto = new Contexto();
                    contexto.addEventListener('statechange', aplicarVolume);
                }
                if (contexto.state !== 'running') void contexto.resume().catch(falhar);
                extra.addEventListener('error', falhar);
                extra.addEventListener('ended', falhar);
                // Se apenas o reforço parar, o sinal principal ainda avança, mas mudo.
                extra.addEventListener('pause', () => {
                    if (!extra.paused || reforco !== tentativa) return;
                    // Uma suspensão do aparelho não invalida a emissora.
                    if (document.hidden) {
                        desligarReforco();
                        aplicarVolume();
                    } else falhar();
                });
                extra.addEventListener('waiting', () => {
                    if (tentativa.ganho) falhar();
                });
                extra.addEventListener('playing', () => {
                    if (reforco !== tentativa || tentativa.ganho) return;
                    try {
                        tentativa.fonte = contexto.createMediaElementSource(extra);
                        tentativa.ganho = contexto.createGain();
                        tentativa.ganho.gain.value = 0;
                        tentativa.limitador = contexto.createDynamicsCompressor();
                        tentativa.limitador.threshold.value = -3;
                        tentativa.limitador.ratio.value = 20;
                        tentativa.fonte.connect(tentativa.ganho);
                        tentativa.ganho.connect(tentativa.limitador);
                        tentativa.limitador.connect(contexto.destination);
                        aplicarVolume();
                        extra.muted = false;
                    } catch {
                        falhar();
                    }
                });
                extra.src = urlSinal;
                void extra.play().catch(falhar);
            } catch {
                falhar();
            }
        }
        aplicarVolume();
    }
    entradaVolume.addEventListener('input', ajustarReforco);
    function definirMudo(valor) {
        mudo = valor;
        botaoMudo?.setAttribute('aria-pressed', String(mudo));
        aplicarVolume();
    }
    botaoMudo?.addEventListener('click', () => {
        definirMudo(!mudo);
        contaRadio.sessao?.alterar('mudo', mudo);
    });
    aplicarVolume();

    function reivindicarVinheta() {
        // Várias fichas/abas no mesmo aparelho: só uma toca a vinheta.
        try {
            const agora = Date.now();
            const anterior = JSON.parse(localStorage.getItem('radio-vinheta-reivindicacao') || 'null');
            if (anterior && anterior.id !== instanciaVinheta && agora - anterior.em < 9000) return false;
            localStorage.setItem('radio-vinheta-reivindicacao',
                JSON.stringify({ id: instanciaVinheta, em: agora }));
        } catch {}
        return true;
    }

    async function tocarVinheta() {
        if (!estacao || !reproduzindo || vinhetaTocando || vinhetaCarregando || audio.paused) return;
        if (!reivindicarVinheta()) { vinhetaPendente = false; musicaTransmitidaMs = 0; return; }
        vinhetaCarregando = true;
        const atual = revisao;
        try {
            if (!vinheta.src) {
                const modulo = await import('./vinheta-radio.js?v=radio-apocalipse-7');
                vinheta.src = modulo.VINHETA_RADIO_APOCALIPSE;
            }
            if (atual !== revisao || !estacao || audio.paused) return;
            aplicarVolume();
            await vinheta.play();
            if (atual !== revisao) { vinheta.pause(); return; }
            vinhetaTocando = true;
            vinhetaPendente = false;
            musicaTransmitidaMs = 0;
            aplicarVolume();
        } catch (erro) {
            // Sem toque ainda o navegador bloqueia: fica pendente e toca na
            // primeira interação, sem prometer som antes do toque.
            if (erro?.name !== 'NotAllowedError') vinhetaPendente = false;
        } finally {
            vinhetaCarregando = false;
        }
    }

    function pararVinheta() {
        vinhetaTocando = false;
        vinheta.pause();
        try { vinheta.currentTime = 0; } catch {}
    }
    vinheta.addEventListener('ended', () => { vinhetaTocando = false; aplicarVolume(); });
    vinheta.addEventListener('error', () => { vinhetaTocando = false; aplicarVolume(); });

    // Conta só o tempo de música realmente transmitida; pausa não conta e
    // a repetição de 30 minutos não duplica em troca de animação/ouvintes,
    // porque atualizar() com a mesma estação nem chega aqui.
    setInterval(() => {
        const agora = Date.now();
        // Alguns streams param sem emitir waiting, ended ou error. O evento
        // stalled sozinho não indica falha se o áudio em buffer ainda avança.
        if (estacao && reproduzindo && !audio.paused && Number.isFinite(audio.currentTime)) {
            if (audio.currentTime !== ultimaPosicao) {
                ultimaPosicao = audio.currentTime;
                ultimoProgresso = agora;
                // Só um sinal estável repõe as tentativas. Um simples playing não basta.
                if (inicioSinal !== null && ultimaPosicao - inicioSinal >= 30) tentativas = 0;
            } else if (agora - ultimoProgresso >= 12000) {
                sinalInterrompido();
            }
        }
        if (estacao && reproduzindo && !audio.paused && ultimoMarcoMusica) {
            musicaTransmitidaMs += agora - ultimoMarcoMusica;
            if (musicaTransmitidaMs >= VINHETA_INTERVALO_MS && !vinhetaTocando) {
                vinhetaPendente = true;
                void tocarVinheta();
            }
        }
        ultimoMarcoMusica = agora;
    }, 1000);

    function cancelarEspera() {
        clearTimeout(espera);
        espera = null;
    }

    function vigiarSinal() {
        // Vários eventos waiting seguidos não prolongam o prazo da tentativa.
        if (espera !== null) return;
        const atual = revisao;
        espera = setTimeout(() => {
            if (atual === revisao && !reproduzindo) sinalInterrompido();
        }, 12000);
    }

    async function tocar() {
        if (!estacao || pendente || pausaPedida) return;
        const atual = revisao;
        try {
            pendente = true;
            bloqueado = false;
            if (falhou) {
                falhou = false;
                audio.src = urlSinal;
            }
            vigiarSinal();
            aoEstado('carregando');
            mostrar(tentativas ? 'Reconectando à emissora…' : 'Conectando à emissora…');
            await audio.play();
            if (atual !== revisao) return;
            bloqueado = false;
        } catch (erro) {
            if (atual !== revisao) return;
            if (erro.name !== 'NotAllowedError') return sinalInterrompido();
            cancelarEspera();
            bloqueado = true;
            reproduzindo = false;
            aplicarVolume();
            aoEstado('pausa');
            mostrar('O navegador pediu um toque para liberar o som.', 'Liberar áudio');
        } finally {
            if (atual === revisao) pendente = false;
        }
    }

    function cancelarConsulta() {
        clearTimeout(reconexao);
        reconexao = null;
        consultaSinal?.abort();
        consultaSinal = null;
    }

    // Uma consulta por sequência. Se o catálogo cair ou devolver a mesma
    // URL, a nova carga da estação não depende dele.
    async function recuperarEndereco() {
        const atual = revisao;
        const atraso = intervalos[tentativas++];
        const tentar = () => {
            if (atual !== revisao || !falhou || pausaPedida) return;
            cancelarConsulta();
            void tocar();
        };
        if (tentativas !== 1 || !estacao.id) {
            reconexao = setTimeout(tentar, atraso);
            return;
        }
        const consulta = consultaSinal = new AbortController();
        const inicio = Date.now();
        reconexao = setTimeout(tentar, 5000);
        try {
            const resposta = await fetch('/api/radio-browser?id=' + encodeURIComponent(estacao.id), {
                cache: 'no-store', signal: consulta.signal
            });
            if (!resposta.ok) return;
            const dados = await resposta.json();
            if (consulta !== consultaSinal || !falhou || !estacao) return;
            const nova = validarEstacaoRadio(dados.estacoes?.[0]);
            if (nova?.id === estacao.id) urlSinal = nova.url;
        } catch {
            // Sem catálogo, conservar o endereço conhecido.
        } finally {
            if (consultaSinal === consulta) {
                clearTimeout(reconexao);
                reconexao = setTimeout(tentar, Math.max(0, atraso - (Date.now() - inicio)));
            }
        }
    }

    function atualizar(proxima) {
        if (estacao?.url === proxima?.url) return;
        cancelarConsulta();
        tentativas = 0;
        pausaPedida = false;
        cancelarEspera();
        falhou = false;
        sessao.liberar();
        revisao++;
        inicioSinal = null;
        reproduzindo = false;
        aplicarVolume();
        desligarReforco();
        estacao = null;
        audio.pause();
        reforcoFalhou = false;
        estacao = proxima;
        urlSinal = proxima?.url;
        bloqueado = pendente = contabilizada = false;
        pararVinheta();
        musicaTransmitidaMs = 0;
        vinhetaPendente = Boolean(estacao);
        if (!estacao) {
            aoEstado('desligada');
            audio.removeAttribute('src');
            audio.load();
            aplicarVolume();
            mostrar('');
            return;
        }
        audio.src = urlSinal;
        void tocar();
        ajustarReforco();
    }

    function pausar() {
        if (!estacao || pausaPedida) return;
        pausaPedida = true;
        revisao++;
        cancelarConsulta();
        cancelarEspera();
        pendente = bloqueado = reproduzindo = false;
        desligarReforco();
        if (vinhetaTocando) pararVinheta();
        audio.pause();
        aplicarVolume();
        aoEstado('pausa');
        mostrar('Pausada no aparelho.', 'Retomar áudio');
    }

    function retomarEscuta() {
        if (!estacao || pendente || reproduzindo && !audio.paused) return;
        cancelarConsulta();
        pausaPedida = false;
        tentativas = 0;
        if (!falhou && !bloqueado && (audio.error || audio.ended)) audio.load();
        reforcoFalhou = false;
        void tocar();
        ajustarReforco();
    }
    liberar.onclick = retomarEscuta;
    audio.addEventListener('playing', () => {
        if (!estacao || falhou || pausaPedida || audio.paused) return;
        cancelarEspera();
        // O Chrome repete playing ao sair de waiting, mesmo sem trocar de conexão.
        // Preserve o progresso já ouvido até uma queda real ou troca de estação.
        inicioSinal ??= audio.currentTime;
        ultimaPosicao = audio.currentTime;
        ultimoMarcoMusica = ultimoProgresso = Date.now();
        reproduzindo = true;
        aplicarVolume();
        ajustarReforco();
        aoEstado('tocando');
        if (vinhetaPendente) void tocarVinheta();
        mostrar('No ar');
        if (contabilizada) return;
        contabilizada = true;
        registrarEscuta(estacao);
    });
    audio.addEventListener('pause', () => {
        // Um pause sem comando pode ocorrer com buffer cheio, sem error/ended.
        if (audio.paused && !audio.ended) sinalInterrompido();
    });
    audio.addEventListener('waiting', () => {
        if (!estacao || falhou || pausaPedida || audio.paused) return;
        vigiarSinal();
        reproduzindo = false;
        aplicarVolume();
        aoEstado('carregando');
        mostrar(tentativas ? 'Reconectando à emissora…' : 'Carregando o sinal…');
    });
    function sinalInterrompido() {
        if (!estacao || pausaPedida || bloqueado || falhou) return;
        cancelarEspera();
        falhou = true;
        inicioSinal = null;
        revisao++;
        pendente = reproduzindo = false;
        desligarReforco();
        pararVinheta();
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
        aplicarVolume();
        if (tentativas >= intervalos.length) {
            sessao.liberar();
            aoEstado('pausa');
            mostrar('Estação fora do ar no momento. Tente novamente ou escolha outra.', 'Tentar novamente');
            return;
        }
        void recuperarEndereco();
        aoEstado('carregando');
        mostrar('Reconectando à emissora… (' + tentativas + '/' + intervalos.length + ')', 'Tentar novamente');
    }
    audio.addEventListener('error', sinalInterrompido);
    audio.addEventListener('ended', sinalInterrompido);

    function podePausar() {
        return Boolean(estacao) && !pausaPedida && !bloqueado && (!falhou || reconexao !== null);
    }
    return {
        definirMudo,
        atualizar,
        podePausar,
        alternarEscuta() {
            if (podePausar()) pausar();
            else retomarEscuta();
        },
        ouvindo: () => reproduzindo && !audio.paused && !audio.ended && !audio.error,
        ouvirComInteracao() {
            if (vinhetaPendente && !audio.paused) void tocarVinheta();
            if (!bloqueado) return;
            reforcoFalhou = false;
            void tocar();
            ajustarReforco();
        }
    };
}

const PAISES_POR_REGIAO = [
    ['América Latina e Caribe', 'AG AI AR AW BB BL BO BQ BR BS BZ CL CO CR CU CW DM DO EC FK GD GF GP GT GY HN HT JM KN KY LC MF MQ MS MX NI PA PE PR PY SR SV SX TC TT UY VC VE VG VI'],
    ['América do Norte', 'CA US'],
    ['Europa', 'AD AL AT AX BA BE BG BY CH CY CZ DE DK EE ES FI FO FR GB GG GI GR HR HU IE IM IS IT JE LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SJ SK SM UA VA'],
    ['Ásia', 'AE AF AM AZ BD BH BN BT CN GE HK ID IL IN IQ IR JO JP KG KH KP KR KW KZ LA LB LK MM MN MO MV MY NP OM PH PK PS QA SA SG SY TH TJ TL TM TR TW UZ VN YE'],
    ['Oceania', 'AS AU CK FJ FM GU KI MH MP NC NF NR NU NZ PF PG PN PW SB TK TO TV VU WF WS']
];

const nomesDosPaises = new Intl.DisplayNames('pt-BR', { type: 'region' });
const ordemDosPaises = new Intl.Collator('pt-BR');

function prepararPaises(campo) {
    for (const [regiao, lista] of PAISES_POR_REGIAO) {
        const grupo = document.createElement('optgroup');
        grupo.label = regiao;
        const paises = lista.split(' ').map(codigo => [codigo, nomesDosPaises.of(codigo)]);
        paises.sort((a, b) => ordemDosPaises.compare(a[1], b[1]));
        for (const [codigo, nome] of paises) grupo.append(new Option(nome, codigo, codigo === 'BR'));
        campo.append(grupo);
    }
    campo.value = 'BR';
}


// Emissoras compactas igual às fichas: Favoritos e Escolher estação são
// duas linhas recolhíveis fechadas; abrir uma fecha a outra.
function compactarEmissoras(paineis) {
    for (const painel of paineis) {
        if (!painel) continue;
        painel.open = false;
        painel.addEventListener('toggle', () => {
            if (!painel.open) return;
            for (const outro of paineis) if (outro && outro !== painel) outro.open = false;
        });
    }
}

export function configurarRadioAoVivoMestre(painel, { publicar }) {
    const campo = seletor => painel.querySelector(seletor);
    const procura = campo('[data-vivo-procura]');
    const busca = campo('[data-vivo-buscar]');
    const lista = campo('[data-vivo-estacoes]');
    const painelFavoritos = campo('[data-vivo-favoritos]');
    const painelEscolher = campo('[data-vivo-escolher]');
    compactarEmissoras([painelFavoritos, painelEscolher]);
    const listaFavoritos = campo('[data-vivo-lista-favoritos]');
    const favoritos = new Map();
    let paisResultados = '';
    const procuraStatus = campo('[data-vivo-procura-status]');
    const publico = campo('[data-vivo-publico]');
    const listaJogadores = campo('[data-vivo-jogadores]');
    const resumo = campo('[data-vivo-resumo]');
    const volume = campo('[data-vivo-monitor-volume]');
    const valorVolume = campo('[data-vivo-monitor-volume-valor]');
    const transmitir = campo('[data-vivo-transmitir]');
    const parar = campo('[data-vivo-parar]');
    const operacaoStatus = campo('[data-vivo-operacao-status]');
    const selecionadaNome = campo('[data-vivo-escolhida]');
    const resumoNoAr = campo('[data-vivo-no-ar]');
    const monitor = campo('[data-vivo-monitor]');
    const monitorNome = campo('[data-vivo-monitor-nome]');
    prepararPaises(procura.elements.pais);
    let localReproduzindo = false;
    let estadoLocal = 'desligada';
    let animacao = 'disco';
    const apresentacao = montarRadioApocalipse(resumoNoAr, { aoEscolher: escolherAnimacao });
    resumoNoAr.append(campo('.radio-mestre-volume'));
    montarVolumeRadio(volume, valorVolume, transmitir);
    const player = criarReprodutorRadioAoVivo({
        status: campo('[data-vivo-monitor-status]'), liberar: campo('[data-vivo-monitor-liberar]'),
        entradaVolume: volume, botaoMudo: campo('[data-vivo-monitor-mudo]'), avisarVolume: campo('[data-vivo-monitor-volume-ajuda]'),
        aoReproduzir(ativo, audio) {
            localReproduzindo = ativo;
            monitor.toggleAttribute('data-vivo-reproduzindo', ativo);
            acompanharSomDasCaixas(monitor, ativo ? audio : null);
            atualizarControles();
        },
        aoEstado(estado) {
            estadoLocal = estado;
            atualizarControles();
        }
    });
    const escolhidos = new Set();
    let jogadores = [];
    let estacao = null;
    let estacoes = [];
    let transmissao = new Map();
    let ocupado = false;
    let iniciado = false;
    let consulta;
    let estacaoLocal = null;
    const chaveEscutaLocal = () => contaRadio.sessao?.prefixo + 'escuta-local';
    let escutaSomenteMestre = null;

    function guardarEscutaLocal(estacao) {
        escutaSomenteMestre = estacao;
        try {
            if (estacao) sessionStorage.setItem(chaveEscutaLocal(), JSON.stringify(estacao));
            else sessionStorage.removeItem(chaveEscutaLocal());
        } catch {}
    }

    function escolherAnimacao(nova) {
        if (ocupado || (nova !== 'disco' && nova !== 'fita') || nova === animacao) return;
        const anterior = animacao;
        animacao = nova;
        contaRadio.sessao?.alterar('animacao', nova);
        atualizarControles();
        const ativa = transmissao.values().next().value;
        if (!ativa || !transmissao.size) return;
        const ouvintes = jogadores.filter(jogador => transmissao.has(jogador.uid));
        if (ouvintes.length !== transmissao.size) return;
        void executar(async () => {
            try {
                await publicar(ativa, ouvintes, nova);
                transmissao = new Map(ouvintes.map(jogador =>
                    [jogador.uid, { ...ativa, animacao: nova, ouvintes: ouvintes.length }]));
            } catch (erro) {
                animacao = anterior;
                contaRadio.sessao?.alterar('animacao', anterior);
                throw erro;
            }
        }, 'Trocando a animação…', 'Animação enviada aos jogadores.');
    }

    function destinatarios() {
        if (publico.value === 'so-eu') return [];
        return publico.value === 'todos' ? jogadores : jogadores.filter(jogador => escolhidos.has(jogador.uid));
    }

    function atualizarControles() {
        const soEu = publico.value === 'so-eu';
        const selecaoManual = publico.value === 'eu-e-escolhidos';
        const ouvintes = destinatarios();
        const total = ouvintes.length;
        if (soEu) resumo.textContent = 'A rádio toca só no seu aparelho.';
        else if (selecaoManual && total === 0) resumo.textContent = 'Marque pelo menos um jogador.';
        else {
            const jogadoresRotulo = total === 1 ? '1 jogador' : total + ' jogadores';
            resumo.textContent = total ? 'Você e ' + jogadoresRotulo + ' vão ouvir.' : 'Você vai ouvir. Nenhum jogador disponível.';
        }
        listaJogadores.hidden = !selecaoManual;

        const ativa = transmissao.values().next().value;
        const jaEstaNoAr = estacao && transmissao.size === total &&
            ouvintes.every(jogador => transmissao.get(jogador.uid)?.id === estacao.id) &&
            estacaoLocal?.id === estacao.id;
        transmitir.disabled = ocupado || !estacao || jaEstaNoAr ||
            ((selecaoManual && total === 0) || total > LIMITE_OUVINTES_RADIO);
        publico.disabled = ocupado;
        parar.disabled = ocupado || (!estacaoLocal && !ativa);

        resumoNoAr.toggleAttribute('data-no-ar', Boolean(ativa) || localReproduzindo);
        apresentacao.atualizar({
            modo: animacao,
            estado: estacaoLocal ? estadoLocal : ativa ? 'carregando' : 'desligada',
            nome: ativa?.nome || estacaoLocal?.nome || '',
            ouvintes: transmissao.size
        });
        selecionadaNome.textContent = estacao?.nome || 'Escolha uma estação na lista';
        for (const controle of painel.querySelectorAll('.radio-vivo-play')) atualizarPlay(controle);
    }

    function atualizarPlay(controle) {
        const ouvindo = controle.dataset.estacaoId === estacaoLocal?.id && player.podePausar();
        controle.disabled = ocupado;
        controle.setAttribute('aria-pressed', String(ouvindo));
        controle.title = (ouvindo ? 'Pausar ' : 'Ouvir ') + controle.dataset.nome + ' só neste aparelho';
        controle.setAttribute('aria-label', controle.title);
    }

    function renderizarEstacoes(destino = lista) {
        const mostrandoFavoritos = destino === listaFavoritos;
        destino.replaceChildren();
        const visiveis = mostrandoFavoritos ? [...favoritos.values()] : estacoes;
        if (mostrandoFavoritos && !visiveis.length) {
            destino.textContent = 'Nenhuma rádio favorita. Use a estrela ao lado de uma emissora para adicioná-la.';
        }
        for (const registro of visiveis) {
            const item = mostrandoFavoritos ? estacoes.find(e => e.id === registro.id) || registro : registro;
            const linha = document.createElement('div');
            linha.className = 'radio-vivo-linha-estacao';
            const estrela = document.createElement('button');
            estrela.type = 'button';
            estrela.className = 'radio-vivo-estrela';
            estrela.dataset.estacaoId = item.id;
            function atualizarEstrela() {
                const marcada = favoritos.has(item.id.toLowerCase());
                estrela.textContent = '☆';
                estrela.setAttribute('aria-pressed', String(marcada));
                estrela.setAttribute('aria-label', 'Favoritar ' + item.nome);
                estrela.title = marcada ? 'Remover dos favoritos' : 'Adicionar aos favoritos';
            }
            estrela.onclick = () => alternarFavoritoConta(item, favoritos);
            atualizarEstrela();
            const botao = document.createElement('button');
            botao.type = 'button';
            botao.className = 'radio-vivo-estacao';
            botao.dataset.estacaoId = item.id;
            botao.setAttribute('aria-pressed', String(estacao?.id === item.id));
            const nome = document.createElement('strong');
            nome.textContent = item.nome;
            const local = document.createElement('small');
            const pais = !mostrandoFavoritos && paisResultados ? nomesDosPaises.of(paisResultados) : item.pais === 'Brazil' ? 'Brasil' : item.pais;
            local.textContent = [item.regiao, pais, item.codec].filter(Boolean).join(' · ');
            botao.append(nome, local);
            botao.onclick = () => {
                estacao = item;
                for (const grupo of [lista, listaFavoritos]) {
                    for (const outro of grupo.querySelectorAll('.radio-vivo-estacao')) {
                        outro.setAttribute('aria-pressed', String(outro.dataset.estacaoId === item.id));
                    }
                }
                atualizarControles();
            };
            const play = document.createElement('button');
            play.type = 'button';
            play.className = 'radio-vivo-play';
            play.dataset.estacaoId = item.id;
            play.dataset.nome = item.nome;
            atualizarPlay(play);
            play.onclick = () => {
                botao.click();
                // O atalho controla apenas o monitor. Só Transmitir altera o Walk Talk.
                if (estacaoLocal?.url !== item.url || !player.podePausar())
                    contaRadio.sessao?.alterar('ultima', estacaoDaConta(item));
                if (estacaoLocal?.url === item.url) player.alternarEscuta();
                else {
                    guardarEscutaLocal(item);
                    ouvirLocalmente(item);
                }
                atualizarControles();
            };
            linha.append(botao, play, estrela);
            destino.append(linha);
        }
    }

    painelFavoritos.addEventListener('toggle', () => {
        if (painelFavoritos.open) renderizarEstacoes(listaFavoritos);
    });

    async function buscar() {
        consulta?.abort();
        const atual = consulta = new AbortController();
        busca.disabled = true;
        procuraStatus.textContent = 'Buscando estações…';
        const parametros = new URLSearchParams({
            nome: procura.elements.nome.value.trim(),
            pais: procura.elements.pais.value
        });
        try {
            const resposta = await fetch('/api/radio-browser?' + parametros, {
                signal: AbortSignal.any([atual.signal, AbortSignal.timeout(13000)])
            });
            const dados = await resposta.json();
            if (consulta !== atual) return;
            if (!resposta.ok) throw new Error(dados.mensagem || 'Não foi possível consultar o catálogo.');
            estacoes = (dados.estacoes || []).map(validarEstacaoRadio).filter(Boolean);
            paisResultados = parametros.get('pais');
            renderizarEstacoes();
            if (painelFavoritos.open) renderizarEstacoes(listaFavoritos);
            procuraStatus.textContent = estacoes.length ? ''
                : 'Nenhuma estação compatível encontrada. Experimente outro nome ou país.';
        } catch (erro) {
            if (consulta === atual && !atual.signal.aborted) {
                procuraStatus.textContent = erro.name === 'TimeoutError'
                    ? 'A busca demorou demais. Tente novamente.' : erro.message;
            }
        } finally {
            if (consulta === atual) busca.disabled = false;
        }
    }

    procura.addEventListener('submit', evento => {
        evento.preventDefault();
        iniciado = true;
        void buscar();
    });

    publico.addEventListener('change', atualizarControles);

    function ouvirLocalmente(proxima) {
        estacaoLocal = proxima;
        monitor.hidden = !proxima;
        monitorNome.textContent = proxima?.nome || '';
        player.atualizar(proxima);
    }

    async function executar(acao, durante, depois) {
        if (ocupado) return;
        ocupado = true;
        atualizarControles();
        operacaoStatus.textContent = durante;
        try {
            await acao();
            operacaoStatus.textContent = depois;
        } catch (erro) {
            operacaoStatus.textContent = erro.message || 'Não foi possível atualizar a rádio.';
        } finally {
            ocupado = false;
            atualizarControles();
        }
    }

    transmitir.onclick = () => {
        if (transmitir.disabled) return;
        const proxima = estacao;
        const ouvintes = destinatarios();
        void executar(async () => {
            const anterior = estacaoLocal;
            // Inicia dentro do clique para aproveitar a autorização de áudio do navegador.
            ouvirLocalmente(proxima);
            try {
                if (ouvintes.length || transmissao.size) {
                    await publicar(ouvintes.length ? proxima : null, ouvintes, animacao);
                    transmissao = new Map(ouvintes.map(jogador => [jogador.uid, { ...proxima, animacao, ouvintes: ouvintes.length }]));
                }
                guardarEscutaLocal(ouvintes.length ? null : proxima);
                contaRadio.sessao?.alterar('ultima', estacaoDaConta(proxima));
            } catch (erro) {
                ouvirLocalmente(anterior);
                throw erro;
            }
        }, 'Iniciando a rádio…', ouvintes.length ? 'Estação enviada ao Walk Talk.' : '');
    };
    parar.onclick = () => {
        if (parar.disabled) return;
        void executar(async () => {
            guardarEscutaLocal(null);
            ouvirLocalmente(null);
            if (transmissao.size) {
                await publicar(null, []);
                transmissao = new Map();
            }
        }, 'Encerrando a rádio…', 'Rádio encerrada.');
    };
    ligarPreferencias({ volume, player, favoritos, painelFavoritos, listaFavoritos, lista, renderizarEstacoes,
        receber(k, valor) {
            if (k === 'sair') {
                estacao = estacaoLocal = escutaSomenteMestre = null;
                animacao = 'disco';
                monitor.hidden = true;
                monitorNome.textContent = '';
            } else if (k === 'conta') {
                try { escutaSomenteMestre = validarEstacaoRadio(JSON.parse(sessionStorage.getItem(chaveEscutaLocal()))); } catch {}
            } else if (k === 'animacao') animacao = valor;
            else if (k === 'ultima') estacao = validarEstacaoRadio(valor);
            atualizarControles();
        }
    });
    atualizarControles();

    return {
        sincronizarFavoritos(registros) {
            // Importa as estrelas antigas do Mestre sem voltar a gravar no chat.
            for (const registro of registros) {
                try {
                    const item = estacaoDaConta(JSON.parse(registro.texto));
                    if (item) contaRadio.sessao?.alterar('fav-' + item.id, item, true);
                } catch {}
            }
        },
        abrir() {
            void importarRadioLocal();
            player.ouvirComInteracao();
            if (iniciado) return;
            iniciado = true;
            void buscar();
        },
        jogadores(lista) {
            if (lista.length === jogadores.length && lista.every((jogador, i) =>
                jogador.uid === jogadores[i].uid && jogador.rotulo === jogadores[i].rotulo)) return;
            jogadores = lista;
            for (const uid of escolhidos) if (!jogadores.some(jogador => jogador.uid === uid)) escolhidos.delete(uid);
            listaJogadores.replaceChildren();
            for (const jogador of jogadores) {
                const label = document.createElement('label');
                const input = document.createElement('input');
                input.type = 'checkbox';
                input.checked = escolhidos.has(jogador.uid);
                input.onchange = () => {
                    if (input.checked) escolhidos.add(jogador.uid);
                    else escolhidos.delete(jogador.uid);
                    atualizarControles();
                };
                label.append(input, document.createTextNode(jogador.rotulo));
                listaJogadores.append(label);
            }
            atualizarControles();
        },
        atualizar(registros) {
            transmissao = sinaisRadioAoVivo(registros);
            const sinalAtivo = transmissao.values().next().value;
            if (sinalAtivo?.animacao && !ocupado && !contaRadio.sessao?.dados.has('animacao')) animacao = sinalAtivo.animacao;
            if (!ocupado) {
                const retomada = escutaSomenteMestre || transmissao.values().next().value || null;
                if (retomada?.url !== estacaoLocal?.url) ouvirLocalmente(retomada);
            }
            atualizarControles();
        },
        reiniciar() {
            consulta?.abort();
            consulta = null;
            iniciado = false;
            procuraStatus.textContent = '';
            publico.value = 'todos';
            busca.disabled = false;
            transmissao = new Map();
            jogadores = [];
            escolhidos.clear();
            listaJogadores.replaceChildren();
            guardarEscutaLocal(null);
            ouvirLocalmente(null);
            operacaoStatus.textContent = '';
            atualizarControles();
        }
    };
}


// Rádio própria do jogador: quase as mesmas funções da rádio do Mestre
// (catálogo Radio Browser, favoritos, disco/fita girando, vinheta, volume),
// mas é só dele — não transmite para ninguém — e só toca com a tela da
// rádio aberta. A conta guarda as preferências, mas só esta aba pode retomar a escuta.
export function configurarRadioAoVivoJogador(painel) {
    const campo = seletor => painel.querySelector(seletor);
    const procura = campo('[data-jogador-procura]');
    const busca = campo('[data-jogador-buscar]');
    const lista = campo('[data-jogador-estacoes]');
    const painelFavoritos = campo('[data-jogador-favoritos]');
    const painelEscolher = campo('[data-jogador-escolher]');
    compactarEmissoras([painelFavoritos, painelEscolher]);
    const listaFavoritos = campo('[data-jogador-lista-favoritos]');
    const procuraStatus = campo('[data-jogador-procura-status]');
    const selecionadaNome = campo('[data-jogador-escolhida]');
    const tocar = campo('[data-jogador-tocar]');
    const parar = campo('[data-jogador-parar]');
    const volume = campo('[data-jogador-volume]');
    const valorVolume = campo('[data-jogador-volume-valor]');
    const monitor = campo('[data-jogador-monitor]');
    const monitorNome = campo('[data-jogador-monitor-nome]');
    const chaveRetomada = () => contaRadio.sessao?.prefixo + 'retomar';
    const favoritos = new Map();
    let animacao = 'disco';
    let selecionada = null;
    let retomarAoAbrir = false;
    prepararPaises(procura.elements.pais);
    let estacoes = [];
    let paisResultados = '';
    let tocando = null;
    let estadoLocal = 'desligada';
    let iniciado = false;
    let consulta;

    const apresentacao = montarRadioApocalipse(campo('[data-jogador-apresentacao]'), {
        aoEscolher(nova) {
            if (nova !== 'disco' && nova !== 'fita') return;
            animacao = nova;
            contaRadio.sessao?.alterar('animacao', nova);
            atualizarControles();
        },
        rotuloOuvintes: estado => estado === 'tocando' || estado === 'carregando'
            ? 'Só você ouve neste aparelho'
            : estado === 'pausa' ? 'Pausada neste aparelho'
            : 'Escolha uma estação para ouvir'
    });
    campo('[data-jogador-apresentacao]').append(campo('.radio-jogador-volume'));
    montarVolumeRadio(volume, valorVolume, tocar);
    const player = criarReprodutorRadioAoVivo({
        status: campo('[data-jogador-monitor-status]'), liberar: campo('[data-jogador-monitor-liberar]'),
        entradaVolume: volume, botaoMudo: campo('[data-jogador-mudo]'),
        avisarVolume: campo('[data-jogador-volume-ajuda]'),
        aoEstado(estado) {
            estadoLocal = estado;
            atualizarControles();
        }
    });

    function guardarUltima(estavaTocando, registrar = true) {
        retomarAoAbrir = Boolean(selecionada && estavaTocando);
        if (registrar && retomarAoAbrir) contaRadio.sessao?.alterar('ultima', estacaoDaConta(selecionada));
        try {
            if (retomarAoAbrir) sessionStorage.setItem(chaveRetomada(), selecionada.id);
            else sessionStorage.removeItem(chaveRetomada());
        } catch {}
    }
    function atualizarPlay(controle) {
        const ouvindo = controle.dataset.estacaoId === tocando?.id && player.podePausar();
        controle.setAttribute('aria-pressed', String(ouvindo));
        controle.title = (ouvindo ? 'Pausar ' : 'Ouvir ') + controle.dataset.nome + ' só neste aparelho';
        controle.setAttribute('aria-label', controle.title);
    }
    function atualizarControles() {
        apresentacao.atualizar({
            modo: animacao,
            estado: tocando ? estadoLocal : 'desligada',
            nome: tocando?.nome || selecionada?.nome || ''
        });
        selecionadaNome.textContent = selecionada?.nome || 'Escolha uma estação na lista';
        const ouvindoSelecionada = tocando?.id === selecionada?.id && player.podePausar();
        tocar.disabled = !selecionada;
        tocar.innerHTML = ouvindoSelecionada
            ? '<i class="fa-solid fa-pause" aria-hidden="true"></i> Pausar'
            : '<i class="fa-solid fa-play" aria-hidden="true"></i> Ouvir rádio';
        parar.disabled = !tocando;
        for (const controle of painel.querySelectorAll('.radio-vivo-play')) atualizarPlay(controle);
        for (const outro of painel.querySelectorAll('.radio-vivo-estacao'))
            outro.setAttribute('aria-pressed', String(outro.dataset.estacaoId === selecionada?.id));
    }
    function ouvir(item) {
        selecionada = item;
        tocando = item;
        monitor.hidden = false;
        monitorNome.textContent = item.nome;
        guardarUltima(true);
        player.atualizar(item);
        atualizarControles();
    }
    function pararRadio(lembrarRetomada) {
        if (!tocando) return;
        lembrarRetomada = lembrarRetomada && selecionada?.id === tocando.id;
        tocando = null;
        estadoLocal = 'desligada';
        monitor.hidden = true;
        player.atualizar(null);
        guardarUltima(lembrarRetomada, false);
        atualizarControles();
    }
    function renderizarEstacoes(destino = lista) {
        const mostrandoFavoritos = destino === listaFavoritos;
        destino.replaceChildren();
        const visiveis = mostrandoFavoritos ? [...favoritos.values()] : estacoes;
        if (mostrandoFavoritos && !visiveis.length)
            destino.textContent = 'Nenhuma rádio favorita. Use a estrela ao lado de uma emissora para adicioná-la.';
        for (const registro of visiveis) {
            const item = mostrandoFavoritos ? estacoes.find(e => e.id === registro.id) || registro : registro;
            const linha = document.createElement('div');
            linha.className = 'radio-vivo-linha-estacao';
            const estrela = document.createElement('button');
            estrela.type = 'button';
            estrela.className = 'radio-vivo-estrela';
            estrela.dataset.estacaoId = item.id;
            function atualizarEstrela() {
                const marcada = favoritos.has(item.id.toLowerCase());
                estrela.textContent = marcada ? '★' : '☆';
                estrela.setAttribute('aria-pressed', String(marcada));
                estrela.setAttribute('aria-label', 'Favoritar ' + item.nome);
                estrela.title = marcada ? 'Remover dos favoritos' : 'Adicionar aos favoritos';
            }
            estrela.onclick = () => alternarFavoritoConta(item, favoritos);
            atualizarEstrela();
            const botao = document.createElement('button');
            botao.type = 'button';
            botao.className = 'radio-vivo-estacao';
            botao.dataset.estacaoId = item.id;
            const nome = document.createElement('strong');
            nome.textContent = item.nome;
            const local = document.createElement('small');
            const pais = !mostrandoFavoritos && paisResultados ? nomesDosPaises.of(paisResultados) : item.pais === 'Brazil' ? 'Brasil' : item.pais;
            local.textContent = [item.regiao, pais, item.codec].filter(Boolean).join(' · ');
            botao.append(nome, local);
            botao.onclick = () => {
                selecionada = item;
                guardarUltima(tocando?.id === item.id && player.ouvindo());
                atualizarControles();
            };
            const play = document.createElement('button');
            play.type = 'button';
            play.className = 'radio-vivo-play';
            play.dataset.estacaoId = item.id;
            play.dataset.nome = item.nome;
            atualizarPlay(play);
            play.onclick = () => {
                if (tocando?.url === item.url) {
                    const vaiTocar = !player.podePausar();
                    player.alternarEscuta();
                    guardarUltima(vaiTocar);
                } else ouvir(item);
                atualizarControles();
            };
            linha.append(botao, play, estrela);
            destino.append(linha);
        }
        atualizarControles();
    }
    painelFavoritos.addEventListener('toggle', () => {
        if (painelFavoritos.open) renderizarEstacoes(listaFavoritos);
    });
    async function buscar() {
        consulta?.abort();
        const atual = consulta = new AbortController();
        busca.disabled = true;
        procuraStatus.textContent = 'Buscando estações…';
        const parametros = new URLSearchParams({
            nome: procura.elements.nome.value.trim(),
            pais: procura.elements.pais.value
        });
        try {
            const resposta = await fetch('/api/radio-browser?' + parametros, {
                signal: AbortSignal.any([atual.signal, AbortSignal.timeout(13000)])
            });
            const dados = await resposta.json();
            if (consulta !== atual) return;
            if (!resposta.ok) throw new Error(dados.mensagem || 'Não foi possível consultar o catálogo.');
            estacoes = (dados.estacoes || []).map(validarEstacaoRadio).filter(Boolean);
            paisResultados = parametros.get('pais');
            renderizarEstacoes();
            if (painelFavoritos.open) renderizarEstacoes(listaFavoritos);
            procuraStatus.textContent = estacoes.length ? ''
                : 'Nenhuma estação compatível encontrada. Experimente outro nome ou país.';
        } catch (erro) {
            if (consulta === atual && !atual.signal.aborted) {
                procuraStatus.textContent = erro.name === 'TimeoutError'
                    ? 'A busca demorou demais. Tente novamente.' : erro.message;
            }
        } finally {
            if (consulta === atual) busca.disabled = false;
        }
    }
    procura.addEventListener('submit', evento => {
        evento.preventDefault();
        iniciado = true;
        void buscar();
    });
    tocar.onclick = () => {
        if (!selecionada) return;
        if (tocando?.url === selecionada.url) {
            const vaiTocar = !player.podePausar();
            player.alternarEscuta();
            guardarUltima(vaiTocar);
            atualizarControles();
        } else ouvir(selecionada);
    };
    parar.onclick = () => pararRadio(false);
    ligarPreferencias({ volume, player, favoritos, painelFavoritos, listaFavoritos, lista, renderizarEstacoes,
        jogador: true,
        receber(k, valor) {
            if (k === 'sair') {
                tocando = selecionada = null;
                retomarAoAbrir = false;
                animacao = 'disco';
                monitor.hidden = true;
                monitorNome.textContent = '';
            } else if (k === 'animacao') animacao = valor;
            else if (k === 'ultima') {
                selecionada = validarEstacaoRadio(valor);
                try { retomarAoAbrir = sessionStorage.getItem(chaveRetomada()) === selecionada?.id; } catch {}
            }
            atualizarControles();
        }
    });
    atualizarControles();

    return {
        abrir() {
            void importarRadioLocal();
            player.ouvirComInteracao();
            if (!iniciado) {
                iniciado = true;
                void buscar();
            }
            // Reabre tocando a última emissora se ela estava tocando ao fechar:
            // o toque no botão Rádio já é a interação que libera o som.
            if (retomarAoAbrir && selecionada && !tocando) ouvir(selecionada);
            atualizarControles();
        },
        fechar() {
            // Voltou para a ficha: o som para na hora (estação e vinheta).
            pararRadio(player.ouvindo() || estadoLocal === 'carregando');
        }
    };
}

// A mesma cápsula, curso e escala dos PV. Aqui o range continua sendo
// o controle acessível e cada passo do arrasto já altera o áudio.
function montarVolumeRadio(volume, valorVolume, iniciar) {

    volume.after(iniciar.closest('.radio-vivo-acoes'));
    const barra = document.createElement('span');
    barra.className = 'pv-trilho';
    barra.innerHTML = `
        <span class="pv-vidro"><span class="pv-liquido"></span></span>
        <span class="pv-curso"><span class="pv-posicao"><span class="pv-lente"></span></span></span>`;
    volume.before(barra);
    barra.append(volume);
    const curso = barra.querySelector('.pv-curso');
    const liquido = barra.querySelector('.pv-liquido');
    const posicao = barra.querySelector('.pv-posicao');
    function pintar() {
        const percentual = proporcaoPV(volume.value, volume.max) * 100;
        liquido.style.transform = 'translateX(' + (percentual - 100) + '%)';
        posicao.style.transform = 'translateX(' + percentual + '%)';
        valorVolume.value = volume.value + '%';
        volume.setAttribute('aria-valuetext', valorVolume.value);
    }
    pintar();
    volume.addEventListener('input', evento => {
        pintar();
        if (evento.detail !== 'conta') contaRadio.sessao?.alterar('volume', volume.valueAsNumber);
    });

    let gesto;
    function mover(e) {
        if (gesto?.id !== e.pointerId) return;
        if (!gesto.horizontal) {
            const dx = Math.abs(e.clientX - gesto.x), dy = Math.abs(e.clientY - gesto.y);
            if (Math.max(dx, dy) < 6) return;
            if (dy >= dx) return terminar();
            gesto.horizontal = true;
        }
        const { left, right, width } = gesto.rect;
        const x = e.clientX <= left || e.clientX >= right ? e.clientX : e.clientX - gesto.desvio;
        const n = valorNaBarra((x - left) / width, volume.max);
        if (n === volume.valueAsNumber) return;
        volume.value = n;
        volume.dispatchEvent(new Event('input', { bubbles: true }));
    }
    function terminar() {
        const { id, inicio } = gesto;
        gesto = null;
        barra.classList.remove('pv-ajustando');
        if (barra.hasPointerCapture(id)) barra.releasePointerCapture(id);
        if (inicio !== volume.value) volume.dispatchEvent(new Event('change', { bubbles: true }));
    }
    barra.onpointerdown = e => {
        if (!e.isPrimary || e.button || gesto || volume.disabled) return;
        const rect = curso.getBoundingClientRect();
        const centro = rect.left + rect.width * proporcaoPV(volume.value, volume.max);
        const desvio = Math.abs(e.clientX - centro) <= 18 ? e.clientX - centro : 0;
        gesto = { id: e.pointerId, x: e.clientX, y: e.clientY, inicio: volume.value,
            rect, desvio, horizontal: e.pointerType === 'mouse' };
        barra.setPointerCapture(e.pointerId);
        barra.classList.add('pv-ajustando');
        if (gesto.horizontal) {
            volume.focus({ preventScroll: true });
            mover(e);
        }
    };
    barra.onpointermove = mover;
    barra.onpointerup = e => {
        if (gesto?.id !== e.pointerId) return;
        if (!gesto.horizontal && Math.abs(e.clientY - gesto.y) < 6) gesto.horizontal = true;
        mover(e);
        if (gesto) terminar();
    };
    barra.onpointercancel = barra.onlostpointercapture = e => {
        if (gesto?.id === e.pointerId) terminar();
    };
}

function estacaoDaConta(candidata) {
    const item = validarEstacaoRadio(candidata);
    if (!item) return null;
    const { id, nome, url, pais, regiao, codec } = item;
    return { id: id.toLowerCase(), nome, url, pais, regiao, codec };
}

// As chaves antigas não identificavam o dono nem a data da preferência.
async function importarRadioLocal() {
    const conta = contaRadio.sessao;
    if (!conta || conta.perguntou) return;
    conta.perguntou = true;
    try {
        const marca = conta.prefixo + 'migracao';
        if (localStorage.getItem(marca)) return;
        const itens = new Map();
        const ler = k => {
            try { return JSON.parse(localStorage.getItem(k)); } catch { return null; }
        };
        const origens = ['radio-jogador-favoritos-v1', 'radio-jogador-animacao', 'radio-jogador-volume', 'radio-jogador-ultima-estacao'];
        if (conta.mestre) origens.push('radio-ao-vivo-favoritos-v1', 'radio-apocalipse-animacao', 'radio-mestre-volume');
        const anteriores = origens.map(k => localStorage.getItem(k));
        for (const k of origens) {
            const dado = ler(k);
            if (Array.isArray(dado)) {
                for (const candidato of dado) {
                    const item = estacaoDaConta(candidato);
                    if (item) itens.set('fav-' + item.id, item);
                }
            } else if (k.endsWith('volume') && Number.isInteger(dado) && dado >= 0 && dado <= 200) {
                itens.set('volume', dado);
            } else if (k.endsWith('animacao')) {
                const modo = localStorage.getItem(k);
                if (modo === 'disco' || modo === 'fita') itens.set('animacao', modo);
            } else if (k.endsWith('estacao')) {
                const ultima = estacaoDaConta(dado?.estacao);
                if (ultima) itens.set('ultima', ultima);
            }
        }
        if (!itens.size) return;
        const aceitou = await confirmar('Importar os favoritos e ajustes antigos deste navegador para ' +
            (conta.email || 'esta conta') + '? Confirme somente se forem seus. Os ajustes da conta têm prioridade.');
        if (conta !== contaRadio.sessao) return;
        if (!aceitou) { localStorage.setItem(marca, 'recusada'); return; }
        // Outra aba pode ter concluído a importação enquanto o diálogo estava aberto.
        if (origens.some((k, i) => localStorage.getItem(k) !== anteriores[i])) return;
        for (const [k, valor] of itens) conta.alterar(k, valor, true);
        for (const k of itens.keys()) {
            if (!localStorage.getItem(conta.prefixo + k)) return;
        }
        localStorage.setItem(marca, 'importada');
        for (const k of origens) localStorage.removeItem(k);
    } catch { /* Se o navegador negar o armazenamento, preserve o legado. */ }
}

async function alternarFavoritoConta(item, favoritos) {
    const conta = contaRadio.sessao;
    if (!conta) return;
    const marcado = favoritos.has(item.id.toLowerCase());
    if (marcado && !await confirmar('Remover “' + item.nome + '” dos favoritos?')) return;
    if (conta === contaRadio.sessao) conta.alterar('fav-' + item.id.toLowerCase(), marcado ? null : estacaoDaConta(item));
}

function ligarPreferencias({ volume, player, favoritos, painelFavoritos, listaFavoritos, lista,
    renderizarEstacoes, receber, jogador = false }) {
    let redesenho = false;
    function estrelas() {
        if (redesenho) return;
        redesenho = true;
        queueMicrotask(() => {
            redesenho = false;
            for (const estrela of lista.querySelectorAll('.radio-vivo-estrela')) {
                const marcada = favoritos.has(estrela.dataset.estacaoId.toLowerCase());
                estrela.setAttribute('aria-pressed', String(marcada));
                estrela.title = marcada ? 'Remover dos favoritos' : 'Adicionar aos favoritos';
                if (jogador) estrela.textContent = marcada ? '★' : '☆';
            }
            listaFavoritos.replaceChildren();
            if (painelFavoritos.open) renderizarEstacoes(listaFavoritos);
        });
    }
    contaRadio.observar((k, valor) => {
        if (k === 'sair') {
            player.atualizar(null);
            favoritos.clear();
            estrelas();
            player.definirMudo(false);
            volume.value = volume.defaultValue;
            volume.dispatchEvent(new Event('input'));
        } else if (k.startsWith('fav-')) {
            const item = estacaoDaConta(valor);
            if (item && 'fav-' + item.id === k) favoritos.set(item.id, item);
            else favoritos.delete(k.slice(4));
            estrelas();
            return;
        } else if (k === 'volume') {
            if (Number.isInteger(valor) && valor >= 0 && valor <= 200 && volume.valueAsNumber !== valor) {
                volume.value = valor;
                volume.dispatchEvent(new CustomEvent('input', { detail: 'conta' }));
            }
            return;
        } else if (k === 'mudo') {
            player.definirMudo(valor === true);
            return;
        }
        receber(k, valor);
    });
}
