import {condicoes as filtrarSaude, efeitos as efeitosPerigos} from './perigos.js';
import { contaRadio } from './radio-conta.js';
import { editarPV, instalarBarraPV } from './pv-edicao.js?v=pv-capsula-1';
import './pv-coracao.js?v=pv-capsula-1';
import { familias as familiasSV, identificar as identificarSV } from './itens-sobrevivencia.js';
function metadadosSV(d) {
    return Object.fromEntries(['familia','sv','reciboItem','frascos'].filter(k=>d[k]!=null).map(k=>[k,d[k]]));
}
import { priorizar } from './prioridade-audio.js';

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import {
    getAuth,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    signInAnonymously,
    onAuthStateChanged,
    signOut,
    sendPasswordResetEmail,
    sendEmailVerification
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";

import {
    getFirestore,
    Bytes,
    doc,
    setDoc,
    getDoc,
    getDocFromServer,
    collection,
    getDocs,
    getDocsFromServer,
    query,
    where,
    documentId,
    limit,
    startAfter,
    orderBy,
    deleteField,
    deleteDoc,
    writeBatch,
    addDoc,
    onSnapshot,
    updateDoc,
    arrayUnion,
    serverTimestamp,
    runTransaction
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

import { acompanharDesempenho, escolherDesempenho, identificarDesempenho, modoLeve } from './desempenho.js';

const firebaseConfig = {
    apiKey: "AIzaSyAdjZy-eaJmeGlvvEMTQXDZmy5WOOKNoGg",
    authDomain: "painel-ficha-apocalipse.firebaseapp.com",
    projectId: "painel-ficha-apocalipse",
    storageBucket: "painel-ficha-apocalipse.firebasestorage.app",
    messagingSenderId: "277003324514",
    appId: "1:277003324514:web:80644b98aa895afdac553b"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const commRadioAudio = new Audio('radio_alerta.mp3');
priorizar(commRadioAudio);
commRadioAudio.preload = 'auto';
commRadioAudio.volume = 0.85;
const COMM_LIMITE_ARQUIVO = 10 * 1024 * 1024;

// ==========================================
// GERENCIADOR DE ÁUDIO
// ==========================================
// A mixagem do celular mantém o volume e o mudo escolhidos pelo usuário.
const audioCelular = window.matchMedia('(pointer: coarse) and (max-width: 600px), (pointer: coarse) and (max-height: 600px)').matches;
const audioTecla = new Audio(audioCelular ? 'tecla-celular.mp3' : 'tecla.mp3');
const audioClique = new Audio('clique.mp3');
const audioBotaoFicha = new Audio('Button_da_ficha_Jogador.mp3');
audioBotaoFicha.preload = 'auto';
// O navegador pode iniciar uma transferência mesmo antes de um play().
// Deixe o login livre desses arquivos. Prepará-los na autenticação preserva
// a primeira interação da ficha, os mesmos objetos e a fila de transições.
const sonsDaSessao = [];
function somDaSessao(url) {
    const audio = new Audio();
    audio.preload = 'none';
    audio.src = url;
    sonsDaSessao.push(audio);
    return audio;
}
const audioSalvarManual = somDaSessao('salvar_manual.mp3');
const audioEntrarFicha = new Audio('entrar_ficha.mp3');
const audioSairFicha = somDaSessao('sair_ficha.mp3');
const audioEntrarPainel = new Audio('entrar_painel.mp3');
const audioSairPainel = somDaSessao('sair_painel.mp3');
const audioCancelarItem = somDaSessao('cancelar_item.mp3');

audioTecla.volume = 0.4;
audioClique.volume = 0.7;
audioBotaoFicha.volume = 0.7;
audioSalvarManual.volume = 0.9;
audioEntrarFicha.volume = 0.8;
audioSairFicha.volume = 0.8;
audioEntrarPainel.volume = 0.8;
audioSairPainel.volume = 1.0;
audioCancelarItem.volume = 0.8;

const sonsDados = [somDaSessao('dados1.mp3'), somDaSessao('dados2.mp3'), somDaSessao('dados3.mp3')];
sonsDados.forEach(som => { som.volume = 0.9; });
let ultimoSomDado = -1;

function tocarSomDado() {
    if (!sonsDados.length) return;
    let indice = Math.floor(Math.random() * sonsDados.length);
    if (sonsDados.length > 1 && indice === ultimoSomDado) indice = (indice + 1 + Math.floor(Math.random() * (sonsDados.length - 1))) % sonsDados.length;
    ultimoSomDado = indice;
    const som = sonsDados[indice];
    tocarSom(som, som.currentTime > 0);
}

let cliqueCentralEmCurso = false;
let cliqueFichaEmCurso = null;
// LEVE: nenhum som de clique de interface, em nenhuma tela. Sons funcionais
// (abertura, alarme, vinheta, rádio, testes, dados, salvar) continuam.
const sonsCliqueInterface = new Set([audioTecla, audioClique, audioBotaoFicha, audioCancelarItem]);

function tocarSom(audio, pausarAnterior = true) {
    if (!audio || (cliqueCentralEmCurso && audio === audioClique)) return;
    if (modoLeve() && sonsCliqueInterface.has(audio)) return;
    // Clique de interface não toca por cima de som de transição (fila).
    if (sonsCliqueInterface.has(audio) && window.FilaSonsTransicao?.ocupada()) return;
    if (cliqueFichaEmCurso) cliqueFichaEmCurso.somExistente = true;
    try {
        if (pausarAnterior) audio.currentTime = 0;
        audio.play().catch(e => {});
    } catch (e) {}
}

const telaLogin = document.getElementById('tela-login');
const telaTransicao = document.getElementById('tela-transicao');
const audioVerificacaoAcesso = document.getElementById('audio-verificacao-acesso');
const sitePrincipal = document.getElementById('site-principal');
const mensagemErro = document.getElementById('mensagem-erro');

let transicaoSeguradaLogin = null;
let concluirRelogioAposCadeado = false;
let saindoParaLogin = false;
let falhaAoCarregarSessao = false;
function mostrarTransicaoAcesso(texto) {
    if (window.__loginBunkerSegurando) { transicaoSeguradaLogin = texto; return; }
    document.getElementById('transicao-status').textContent = texto;
    telaLogin.hidden = true;
    telaTransicao.hidden = false;
    // Tela de carregamento do relógio por cima, com o som que já existe.
    window.carregamentoRelogio?.mostrar(texto);
    iniciarSomVerificacaoAcesso();
}

function iniciarSomVerificacaoAcesso() {
    if (!audioVerificacaoAcesso || (telaTransicao.hidden && !window.carregamentoRelogio?.estaVisivel())) return;
    // Quem controla é a tela do relógio (desde o início, com pendência
    // para o primeiro toque se o navegador bloquear o autoplay).
    if (window.carregamentoRelogio?.tentarSom) {
        window.carregamentoRelogio.tentarSom();
        return;
    }
    audioVerificacaoAcesso.loop = true;
    if (audioVerificacaoAcesso.paused) audioVerificacaoAcesso.play().catch(() => {});
}

function encerrarTransicaoAcesso() {
    // O painel pode terminar antes da animação do cadeado. Guarde o fim
    // para o relógio que ainda vai abrir, respeitando o mínimo de 3 s.
    if (window.__loginBunkerSegurando) {
        concluirRelogioAposCadeado = true;
        return;
    }
    // Painel/ficha carregou, mas a tela do relógio só sai depois do
    // mínimo de 3 segundos; o som de carregamento acompanha até sair.
    const fechar = () => {
        audioVerificacaoAcesso.pause();
        audioVerificacaoAcesso.currentTime = 0;
        telaTransicao.hidden = true;
    };
    if (window.carregamentoRelogio) window.carregamentoRelogio.encerrar(fechar);
    else fechar();
}

function mostrarLogin() {
    // Ao sair, o relógio já está por cima e o recarregamento vem a seguir:
    // o onAuthStateChanged(null) do signOut não pode revelar o cadeado
    // (flash) nem encerrar a transição antes da hora.
    if (saindoParaLogin) {
        telaLogin.hidden = true;
        sitePrincipal.classList.add('hidden');
        return;
    }
    window.__loginBunkerSegurando = false;
    transicaoSeguradaLogin = null;
    sitePrincipal.classList.add('hidden');
    encerrarTransicaoAcesso();
    telaLogin.hidden = false;
}

window.addEventListener('pageshow', iniciarSomVerificacaoAcesso);
document.addEventListener('pointerdown', iniciarSomVerificacaoAcesso, true);
document.addEventListener('keydown', iniciarSomVerificacaoAcesso, true);

document.getElementById('toggle-senha').onclick = evento => {
    const inputSenha = document.getElementById('login-senha');
    const mostrar = inputSenha.type === 'password';
    inputSenha.type = mostrar ? 'text' : 'password';
    const botao = evento.currentTarget;
    botao.setAttribute('aria-label', mostrar ? 'Ocultar senha' : 'Mostrar senha');
    botao.classList.toggle('senha-visivel', mostrar);
};

document.getElementById('btn-esqueci-senha').onclick = () => {
    const email = document.getElementById('login-email').value.trim();
    if (!email) return alert("Digite seu e-mail no campo acima para recuperar a senha.");
    sendPasswordResetEmail(auth, email)
        .then(() => alert(`E-mail de recuperação enviado para ${email}. Verifique sua caixa de entrada e spam.`))
        .catch((error) => alert(`Erro ao enviar e-mail: ${error.message}`));
};

document.getElementById('campos-login').addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const email = document.getElementById('login-email').value;
    const senha = document.getElementById('login-senha').value;
    const botao = document.getElementById('btn-entrar');
    if (!email || !senha) {
        mensagemErro.innerText = 'Digite e-mail e senha para entrar.';
        mensagemErro.classList.remove('hidden');
        window.loginBunker?.definirEstado('erro', 'Senha incorreta');
        return;
    }
    commRadioAudio.play().then(() => {
        commRadioAudio.pause();
        commRadioAudio.currentTime = 0;
    }).catch(() => {});
    mensagemErro.classList.add('hidden');
    botao.disabled = true;
    concluirRelogioAposCadeado = false;
    window.__loginBunkerSegurando = true;
    window.loginBunker?.definirEstado('verificando', 'Verificando…');
    try {
        await signInWithEmailAndPassword(auth, email, senha);
        window.loginBunker?.definirEstado('aberto', 'Acesso liberado');
        await new Promise(resolver => setTimeout(resolver, document.documentElement.dataset.desempenho === 'leve' ? 900 : 1600));
        if (falhaAoCarregarSessao) return;
        window.__loginBunkerSegurando = false;
        mostrarTransicaoAcesso(transicaoSeguradaLogin || 'Verificando acesso…');
        transicaoSeguradaLogin = null;
        if (concluirRelogioAposCadeado) {
            concluirRelogioAposCadeado = false;
            encerrarTransicaoAcesso();
        }
    } catch (error) {
        console.error("Falha no login Firebase:", error);
        window.__loginBunkerSegurando = false;
        mensagemErro.innerText = `Erro no login (${error.code || "desconhecido"}): ${error.message}`;
        mensagemErro.classList.remove('hidden');
        mostrarLogin();
        window.loginBunker?.definirEstado('erro', 'Senha incorreta');
    } finally {
        botao.disabled = false;
    }
});

document.getElementById('btn-cadastrar').onclick = () => {
    tocarSom(audioClique);
    const email = document.getElementById('login-email').value;
    const senha = document.getElementById('login-senha').value;
    mensagemErro.classList.add('hidden');
    window.loginBunker?.definirEstado('verificando', 'Verificando…');
    createUserWithEmailAndPassword(auth, email, senha).then(() => {
        window.loginBunker?.definirEstado('aberto', 'Acesso liberado');
        alert("Conta criada! Você já pode fazer login.");
    }).catch((error) => {
        console.error("Falha no cadastro Firebase:", error);
        mensagemErro.innerText = `Erro no cadastro (${error.code || "desconhecido"}): ${error.message}`;
        mensagemErro.classList.remove('hidden');
        window.loginBunker?.definirEstado('erro', 'Senha incorreta');
    });
};
// Este módulo é carregado pelo HTML antes dos demais scripts defer.
// A restauração de Auth já está em curso. Só revele o cadeado ou monte
// a sessão depois do relógio e das abas da ficha.
if (document.readyState !== 'complete' && !performance.getEntriesByType('navigation')[0]?.domContentLoadedEventStart) {
    await new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, { once: true }));
}

// Só a conta autenticada precisa montar fichas, controles e receptores.
// A sessão restaurada e os convites mantêm o caminho direto. O observador
// temporário não lê documentos e sai antes do observador normal da sessão.
if (!auth.currentUser && !(ehConvite() && fichaSolicitada())) {
    await auth.authStateReady();
    if (!auth.currentUser) {
        identificarDesempenho(null);
        mostrarLogin();
        await new Promise((resolve, reject) => {
            const parar = onAuthStateChanged(auth, conta => {
                if (!conta) return;
                parar();
                resolve();
            }, reject);
        });
    }
}

// Os módulos já são descobertos por modulepreload, mas só executam quando
// há uma sessão ou um convite. Não monte parte da ficha se o pacote falhar.
async function carregarModulosDaSessao() {
    try {
        // Carregue a biblioteca dos ícones da mesa em paralelo com a sessão.
        // O cadeado já contém os dois ícones que usa antes de entrar.
        const icones = new Promise(resolve => {
            const biblioteca = document.createElement('script');
            biblioteca.onload = biblioteca.onerror = resolve;
            biblioteca.src = 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/js/all.min.js';
            document.head.append(biblioteca);
        });
        const modulos = await import('./modulos-sessao.js?v=ajustar-perigo-1');
        await icones;
        return modulos;
    } catch (erro) {
        falhaAoCarregarSessao = true;
        window.__loginBunkerSegurando = false;
        telaLogin.hidden = true;
        telaTransicao.hidden = false;
        window.carregamentoRelogio?.encerrar(() => { telaTransicao.hidden = false; });
        document.getElementById('transicao-status').textContent = 'Não foi possível carregar o sistema.';
        document.querySelector('.transicao-sinal').hidden = true;
        document.getElementById('transicao-recarregar').hidden = false;
        throw erro;
    }
}
const {
    criarSobrevivencia, penalidades, penalidadeIniciativa,
    ALERTA, RESPOSTA, registroAlerta, novoAlerta, criarPainelAlertas, criarAlertaFicha,
    criarSoundPads, registroAmbiente, GRUPO_AMBIENTE, RECIBO,
    criarReferenciasDeImagem, aguardaImagem, confirmarImagens,
    configurarMunicoes,
    configurarArmaduras,
    confirmar,
    avisar, limparAvisos, somTeste,
    resumirVez, chaveDaVez, validarEtapa, avisoDaVez,
    instalarAjuda, prepararAjudas, instalarAjudaSaude, instalarAjudaFerimentos, instalarAjudaCondicao,
    criarDialogoTeste, criarAlertaRadio,
    iniciativa, iniciativaDoGrupo, detectarPerigo, criarCombateDeIniciativa, inscreverIniciativa, iniciarRodada, avancarVez, adiarVez, registrarDesempateDaVez, custoMovimentacao, reporMovimentacaoDaRodada, gravarOrdemDeIniciativa, lerOrdemDeIniciativa,
    FAMILIAS_ARSENAL, MODELOS_ARMA, ajusteTreinamentoAtaque, validarRecursosAtaque, especialArsenal, perfilJogadaArsenal, distribuirRajada, modeloArsenal, normalizarTipoMunicao, faltasTabelaArsenal, usosArmaTurno, planejarAtaqueArsenal, planejarRecargaArsenal, custoRecargaArsenal, planejarAjusteMunicao, reservaArsenal, interpretarDanoArsenal, adicionarCobertura, penalidadeCobertura,
    diferencasDaColecao, mesclarColecaoFicha,
    areaProtecao, efeitosDasProtecoes, pesoDasProtecoes, pontosMovimentoRestantes, calcularPPDepoisDoDano, resolverTesteDefesa, itemCorrespondeAProtecao, CAMPOS_INVENTARIO_PROTECAO, entradaProtecaoGerenciada, planejarPosicaoProtecao,
    configurarPainelProtecoes, obterImagemReferenciaProtecao,
    custoTalento, validarCompraTalento, removerRegistroTalento, efeitosPermanentesTalentos, saldoPontosTalento, migrarTalentosProtecao, TALENTO_DEFESA_APRIMORADA,
    iniciarCorrida, corridaAtiva, descontarDaCorrida, finalizarCorrida, recalcularCorrida, saldoParaAcao, estimarAtaque, gastoInspiracao, ajusteCorrendo, marcaDaVez, conferirVez, AVISO_VEZ_PASSOU, motivoAtaqueCorrendo, motivoIniciarCorrida, quadradosDaCorrida, PENALIDADE_ATAQUE_CORRENDO,
    configurarPainelTalentos, configurarTabelaTalentos, ocupacaoTabelaTalentos, configurarEditorTalentoManual,
    criarPainelMedicina, resolverTesteMedicina,
    ATRIBUTOS_BASE, SAUDE_ID_VENENO, SAUDE_ID_DOENTE, estadoPontosVida,
    configuracaoEstadoSaude, ajustarEstadoSaude, calcularSaudeFicha,
    bancoDeItens,
    instalarWalkie,
    instalarRadioCampanha,
    criarRadioMestre,
    configurarCentralTrilhasMestre, configurarTrilhaJogador, ehRegistroDaTrilha, grupoTrilha, grupoConfirmacaoTrilha,
    GRUPO_PLAYLIST, grupoTitulosPlaylist, ID_AUDIO, idLinkDeMidia, FORMATOS_AUDIO, MAX_ARQUIVO_PADRAO, TAMANHO_PARTE, formatoAudio, limiteArquivoTrilha,
    cartaoArquivoDrive, codificarArquivoDrive, lerArquivoDrive,
    descreverLoot, imagemParaLoot, posicaoLivreCofre,
    TEMAS_DADOS, TEMA_DADOS_PADRAO, normalizarTemaDados, TIPOS_DE_DADOS, normalizarPerfilDados, coresDaRolagem,
    gerarImagemApocalipse,
    consultarCotaImagem, criarPainelExtraImagem, tempoParaTentar,
    configurarRadioAoVivoMestre, ehSinalRadioAoVivo, GRUPO_RADIO_AO_VIVO, LIMITE_OUVINTES_RADIO, validarEstacaoRadio
} = await carregarModulosDaSessao();

const DEBOUNCE_AUTOSAVE_MS = 30 * 1000;

let usuarioAtual = null;
let fichaAtualId = null;
let fichaAtualTipo = "jogador";
let fichaAtualProprietarioUid = null;
let fichaAtualCriadoPor = null;
let modoAcesso = "nenhum";
let ehConvidado = false;
let autosaveTimer = null;
let autosaveHabilitado = false;
let salvandoEmProgresso = false;
// Atualização automática só recarrega fora de salvamento/combate.
window.__apocalipseOcupado = () => {
    try { return Boolean(salvandoEmProgresso || salvarNovamente || autosaveTimer || combateArsenalAtivo()); }
    catch { return Boolean(salvandoEmProgresso); }
};
let renovandoTurnoFicha = false;
let baseEdicaoFicha = null;
let fichaRemotaAoVivo = null;
let pararImagensFicha = null;
let sincronizacaoPendente = false;
let versaoFichaRemota = 0;
let fichaBloqueada = false;
let baseImagensFicha = {};
// O mesmo espaço pode receber outro item antes de o ouvinte de imagens responder.
// Uma nova arte recebe uma referência própria e nunca sobrescreve a anterior.
const imagensDosSlots = criarReferenciasDeImagem();
let salvarNovamente = false;
const camposSaudeAoVivo = ['pontosVidaAtual', 'pontosVidaMaximo', 'condicoesSaude'];
const camposSimplesFicha = {
    nome: 'nome', idade: 'idade', altura: 'altura', sexo: 'sexo', etnia: 'etnia', corPele: 'cor-pele',
    nivel: 'nivel', exp: 'exp', pontosVidaAtual: 'pv-atual', pontosVidaMaximo: 'pv-maximo',
    diario: 'diario', pesoPersonagem: 'peso-personagem'
};
const camposRetrato = ['fotoPersonagem', 'fotoPersonagemNome', 'fotoPersonagemDesc'];
const colecoesEditaveis = { itensEquipamento: 'posicao', itensMochila: 'posicao', armas: 'id' };
let listenersPreviaSaude = new Set();

function encerrarListenersPreviaSaude() {
    const anteriores = listenersPreviaSaude;
    listenersPreviaSaude = new Set();
    for (const encerrar of anteriores) encerrar();
}
const ordenarCampos = (_, valor) => valor && typeof valor === 'object' && !Array.isArray(valor)
    ? Object.fromEntries(Object.keys(valor).sort().map(chave => [chave, valor[chave]])) : valor;
const mesmaInformacao = (a, b) => JSON.stringify(a, ordenarCampos) === JSON.stringify(b, ordenarCampos);

let intervalMonitorRevogacao = null;
let tempoUltimoSomTecla = 0;

const emailMestre = "rpggrupoc5@gmail.com";

let armasFicha = [];
let armaEmEdicaoId = null;
let armaPendente = null;

function criarIdArma() {
    return globalThis.crypto?.randomUUID?.() || `arma-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function normalizarArmaFicha(arma = {}) {
    return {
        id: String(arma.id || criarIdArma()),
        nome: String(arma.nome || ''),
        tipo: arma.tipo === 'branca' ? 'branca' : 'fogo',
        categoria: String(arma.categoria || ''),
        familiaAtaque: Number(arma.familiaAtaque) || 0,
        atributoAtaque: arma.atributoAtaque === 'destreza' ? 'destreza' : 'forca',
        modelo: String(arma.modelo || ''),
        area: String(arma.area || ''),
        tipoMunicao: normalizarTipoMunicao(arma.tipoMunicao),
        turnoUso: String(arma.turnoUso || ''),
        usosTurno: Number(arma.usosTurno) || 0,
        ultimoAtaque: arma.ultimoAtaque || null,
        ultimaCobertura: arma.ultimaCobertura || null,
        municao: Math.max(0, Math.floor(Number(arma.municao) || 0)),
        capacidade: Math.max(0, Math.floor(Number(arma.capacidade) || 0)),
        usaMunicao: typeof arma.usaMunicao === 'boolean' ? arma.usaMunicao : (arma.tipo !== 'branca' || Number(arma.municao) > 0 || Number(arma.capacidade) > 0),
        movimentosGastos: String(arma.movimentosGastos || ''),
        movimentosAtaque: String(arma.movimentosAtaque ?? ''),
        dano: String(arma.dano || '')
    };
}

function mesclarEdicaoArmasArsenal(locais, remotas, base) {
    const anteriores = new Map(base.map(item => [item.id, item]));
    const servidor = new Map(remotas.filter(item => item?.id).map(item => [String(item.id), normalizarArmaFicha(item)]));
    return locais.map(local => {
        const anterior = anteriores.get(local.id);
        const remota = servidor.get(local.id);
        if (!anterior || !remota) return local;
        if (local.municao !== anterior.municao && remota.municao !== anterior.municao && remota.municao !== local.municao) {
            throw new Error('A munição foi atualizada em outro aparelho. Confira a arma antes de salvar.');
        }
        const alteracoes = Object.fromEntries(Object.entries(local).filter(([campo, valor]) =>
            !['ultimoAtaque', 'ultimaCobertura', 'turnoUso', 'usosTurno'].includes(campo) && !mesmaInformacao(valor, anterior[campo])));
        const atualizada = { ...remota, ...alteracoes };
        if (atualizada.capacidade > 0) atualizada.municao = Math.min(atualizada.capacidade, atualizada.municao);
        return atualizada;
    });
}

function carregarArmasDaFicha(lista) {
    armasFicha = Array.isArray(lista) ? lista.map(normalizarArmaFicha) : [];
    renderizarArmasFicha();
}

function renderizarArmasFicha() {
    const lista = document.getElementById('armas-lista');
    if (!lista) return;
    const fichaId = fichaAtualId || '';
    const detalhesAbertos = new Set();
    if (lista.dataset.fichaId === fichaId) {
        for (const cartao of lista.querySelectorAll('.arma-ficha-card')) {
            if (cartao.querySelector('.arma-ficha-detalhes[open]')) detalhesAbertos.add(cartao.dataset.armaId);
        }
    }
    lista.dataset.fichaId = fichaId;
    lista.replaceChildren();
    if (!armasFicha.length) {
        const vazio = document.createElement('p');
        vazio.className = 'rounded border border-dashed border-[#80613d] p-3 text-center arsenal-lista-vazia';
        vazio.textContent = 'Nenhuma arma cadastrada. Use “+ ARMA” para começar.';
        lista.appendChild(vazio);
        renderizarAtaqueCombate();
        return;
    }

    armasFicha.forEach(arma => {
        const card = document.createElement('article');
        card.className = 'arma-ficha-card';
        card.dataset.armaId = arma.id;

        const cabecalho = document.createElement('div');
        cabecalho.className = 'flex items-start justify-between gap-2';
        const resumo = document.createElement('div');
        resumo.className = 'arma-resumo';
        const titulo = document.createElement('div');
        titulo.className = 'arma-resumo-titulo';
        titulo.textContent = arma.nome || 'Arma sem nome';
        const detalhes = document.createElement('div');
        detalhes.className = 'arma-resumo-detalhes';
        detalhes.textContent = [arma.tipo === 'fogo' ? 'Arma de fogo' : 'Arma branca', arma.categoria].filter(Boolean).join(' · ');
        resumo.append(titulo, detalhes);

        const acoes = document.createElement('div');
        acoes.className = 'arma-ficha-acoes';
        const editar = document.createElement('button');
        editar.type = 'button';
        editar.className = 'btn-metal rounded px-2 py-1 text-xs font-bold';
        editar.textContent = 'EDITAR';
        editar.setAttribute('aria-label', `Editar ${arma.nome || 'arma'}`);
        editar.addEventListener('click', () => abrirModalArmaFicha(arma.id));
        const remover = document.createElement('button');
        remover.type = 'button';
        remover.className = 'btn-perigo rounded px-2 py-1 text-xs font-bold';
        remover.textContent = '×';
        remover.setAttribute('aria-label', `Remover ${arma.nome || 'arma'}`);
        remover.addEventListener('click', async () => {
            if (!await confirmar(`Remover ${arma.nome || 'esta arma'} do Arsenal?`)) return;
            armasFicha = armasFicha.filter(item => item.id !== arma.id);
            renderizarArmasFicha();
            agendarAutosave();
        });
        acoes.append(editar, remover);
        cabecalho.append(resumo, acoes);
        card.appendChild(cabecalho);

        if (arma.usaMunicao) {
            const faixaMunicao = document.createElement('div');
            faixaMunicao.className = 'arma-ficha-municao';
            const rotulo = document.createElement('span');
            rotulo.textContent = `MUNIÇÃO: ${arma.municao || 0}${arma.capacidade ? ` / ${arma.capacidade}` : ''}`;
            const controles = document.createElement('div');
            controles.className = 'arma-ficha-municao-controles';
            const menos = document.createElement('button');
            menos.type = 'button';
            menos.textContent = '−';
            menos.setAttribute('aria-label', `Diminuir munição de ${arma.nome || 'arma'}`);
            menos.disabled = Number(arma.municao) <= 0;
            menos.addEventListener('click', () => ajustarMunicaoArma(arma.id, -1));
            const mais = document.createElement('button');
            mais.type = 'button';
            mais.textContent = '+';
            mais.setAttribute('aria-label', `Adicionar munição a ${arma.nome || 'arma'}`);
            mais.disabled = Number(arma.capacidade) > 0 && Number(arma.municao) >= Number(arma.capacidade);
            mais.addEventListener('click', () => ajustarMunicaoArma(arma.id, 1));
            menos.className = 'btn-perigo';
            menos.dataset.ajusteMunicao = '-1';
            mais.className = 'btn-verde';
            mais.dataset.ajusteMunicao = '1';
            controles.append(menos, mais);
            faixaMunicao.append(rotulo, controles);
            card.appendChild(faixaMunicao);
            const reserva = document.createElement('small');
            reserva.className = 'municao-info';
            reserva.dataset.reservaArma = '';
            card.appendChild(reserva);
        } else {
            const destaqueDano = document.createElement('div');
            destaqueDano.className = 'arma-ficha-dano-destaque';
            destaqueDano.textContent = 'DANO: ' + (danoDaArma(arma) || 'a definir');
            card.appendChild(destaqueDano);
        }

        card.appendChild(criarAreaAtaqueArsenal(arma, detalhesAbertos.has(arma.id)));
        lista.appendChild(card);
    });
    atualizarBotoesAtaqueArsenal();
}

function abrirModalArmaFicha(id = null, configurarAtaque = false) {
    const modal = document.getElementById('modal-arma-ficha');
    if (!modal) return;
    const armaExistente = id ? armasFicha.find(item => item.id === id) : null;
    armaEmEdicaoId = armaExistente?.id || null;
    armaPendente = armaExistente
        ? { ...armaExistente }
        : normalizarArmaFicha({ tipo: 'fogo' });

    document.getElementById('arma-modal-titulo').textContent = armaEmEdicaoId ? 'EDITAR ARMA' : 'ADICIONAR ARMA';
    document.getElementById('arma-modal-nome').value = armaPendente.nome;
    document.getElementById('arma-modal-tipo').value = armaPendente.tipo;
    document.getElementById('arma-modal-categoria').value = armaPendente.categoria;
    document.getElementById('arma-modal-dano').value = armaPendente.dano;
    document.getElementById('arma-modal-movimentos-gastos').value = armaPendente.movimentosGastos;
    document.getElementById('arma-modal-movimentos-ataque').value = armaPendente.movimentosAtaque;
    document.getElementById('arma-modal-municao').value = armaPendente.municao;
    document.getElementById('arma-modal-capacidade').value = armaPendente.capacidade || '';
    document.getElementById('arma-modal-usa-municao').checked = armaPendente.usaMunicao;
    atualizarModalArmaTipo(armaPendente.familiaAtaque);
    atualizarModelosArsenal(modeloArsenal(armaPendente));
    document.getElementById('arma-modal-area').value = armaPendente.area || MODELOS_ARMA[modeloArsenal(armaPendente)]?.area || '';
    document.getElementById('arma-modal-atributo').value = armaPendente.atributoAtaque;
    municoes.abrirArma(armaPendente.tipoMunicao);
    atualizarModalArmaMunicao();
    modal.classList.remove('hidden');
    const cartao = modal.querySelector('.arma-modal-card');
    cartao.scrollTop = 0;
    const telaPortatil = window.matchMedia('(max-width: 1023px), (pointer: coarse)').matches;
    const foco = telaPortatil ? cartao : document.getElementById(configurarAtaque ? 'arma-modal-familia' : 'arma-modal-nome');
    foco.focus({ preventScroll: telaPortatil });
}

function fecharModalArmaFicha() {
    document.getElementById('modal-arma-ficha')?.classList.add('hidden');
    armaEmEdicaoId = null;
    armaPendente = null;
    queueMicrotask(sincronizarEdicaoFicha);
}

function atualizarModalArmaTipo(familiaPrevia) {
    const tipo = document.getElementById('arma-modal-tipo').value;
    const campo = document.getElementById('arma-modal-familia');
    const selecionada = typeof familiaPrevia === 'number' ? familiaPrevia : Number(campo.value);
    const familias = FAMILIAS_ARSENAL.filter(item => item.tipo === tipo);
    campo.replaceChildren(new Option('Escolha a família', ''),
        ...familias.map(item => new Option(item.nome, item.id)));
    if (familias.some(item => item.id === selecionada)) campo.value = String(selecionada);
    document.getElementById('arma-modal-atributo').parentElement.hidden = tipo === 'fogo';
    const areaMunicao = document.getElementById('arma-modal-municao-area');
    const usaMunicao = Boolean(document.getElementById('arma-modal-usa-municao')?.checked);
    areaMunicao?.classList.toggle('hidden', !usaMunicao);
}

function atualizarModalArmaMunicao() {
    const municao = document.getElementById('arma-modal-municao');
    const capacidade = Number(document.getElementById('arma-modal-capacidade')?.value || 0);
    const atual = Math.max(0, Math.floor(Number(municao?.value) || 0));
    const menos = document.getElementById('arma-modal-municao-menos');
    const mais = document.getElementById('arma-modal-municao-mais');
    const bloqueado = combateArsenalAtivo() && !commEhMestre();
    if (municao) municao.readOnly = bloqueado;
    if (menos) menos.disabled = bloqueado || atual <= 0;
    if (mais) mais.disabled = bloqueado || (capacidade > 0 && atual >= capacidade);
}

function atualizarModelosArsenal(selecao = '') {
    const familia = Number(document.getElementById('arma-modal-familia').value);
    const campo = document.getElementById('arma-modal-modelo');
    const disponiveis = Object.entries(MODELOS_ARMA)
        .filter(([, modelo]) => modelo.familia === familia || (familia === 13 && modelo.familia === 18));
    campo.replaceChildren(new Option('Escolha o modelo', ''), ...disponiveis.map(([id, modelo]) => new Option(modelo.nome, id)));
    if (disponiveis.some(([id]) => id === selecao)) campo.value = selecao;
    campo.dataset.modeloMantido = campo.value;
    document.getElementById('arma-modal-tabela').textContent = '';
}

async function sugerirModeloArsenal() {
    const campo = document.getElementById('arma-modal-modelo');
    const modelo = MODELOS_ARMA[campo.value];
    const escrever = (id, valor) => { document.getElementById('arma-modal-' + id).value = valor; };
    if (!modelo) return;
    if (armaEmEdicaoId && !await confirmar('Aplicar as sugestões da tabela aos campos desta arma?')) {
        campo.value = campo.dataset.modeloMantido;
        return;
    }
    campo.dataset.modeloMantido = campo.value;
    escrever('area', modelo.area || '');
    document.getElementById('arma-modal-tabela').textContent = [
        modelo.pente && 'Pente ' + (modelo.pente.length > 2 ? modelo.pente.join(', ') : modelo.pente.join(' a ')),
        modelo.limite && 'Limite ' + modelo.limite.join(' a '),
        modelo.usaMunicao ? 'Dano conforme a munição ou o arco/besta' : 'Dano ' + modelo.danos.join(' ou ')
    ].filter(Boolean).join(' · ');
    escrever('dano', modelo.danos[0]);
    escrever('movimentos-gastos', modelo.movimento);
    escrever('movimentos-ataque', modelo.limite?.[0] ?? '');
    if (modelo.pente) escrever('capacidade', modelo.pente[0]);
    document.getElementById('arma-modal-usa-municao').checked = modelo.usaMunicao;
    document.getElementById('arma-modal-municao-area').classList.toggle('hidden', !modelo.usaMunicao);
    const padrao = campo.value.startsWith('arco-') ? 'Flecha' : campo.value.startsWith('besta-') ? 'Virote'
        : campo.value === 'lanca-granadas' ? 'Granada de 40 mm' : campo.value.startsWith('lanca-misseis-') ? 'Míssil' : '';
    if (padrao && !document.getElementById('arma-modal-tipo-municao').value) municoes.abrirArma(padrao);
    municoes.atualizarDano();
    atualizarModalArmaMunicao();
}

function ajustarMunicaoNoModal(delta) {
    const campo = document.getElementById('arma-modal-municao');
    const capacidade = Math.max(0, Math.floor(Number(document.getElementById('arma-modal-capacidade')?.value) || 0));
    if (!campo) return;
    let atual = Math.max(0, Math.floor(Number(campo.value) || 0)) + delta;
    atual = Math.max(0, atual);
    if (capacidade > 0) atual = Math.min(atual, capacidade);
    campo.value = String(atual);
    atualizarModalArmaMunicao();
}
function limitarMunicaoModal() {
    const campo = document.getElementById('arma-modal-municao');
    const capacidade = Math.max(0, Math.floor(Number(document.getElementById('arma-modal-capacidade')?.value) || 0));
    if (!campo) return;
    let atual = Math.max(0, Math.floor(Number(campo.value) || 0));
    if (capacidade > 0) atual = Math.min(atual, capacidade);
    campo.value = String(atual);
    atualizarModalArmaMunicao();
}

async function salvarArmaDoModal() {
    if (!armaPendente || !fichaRegrasEditavel()) return;
    const status = document.getElementById('arma-modal-tabela');
    const nome = document.getElementById('arma-modal-nome').value.trim();
    if (!nome) {
        alert('Digite o nome da arma para salvar.');
        document.getElementById('arma-modal-nome').focus();
        return;
    }

    const tipo = document.getElementById('arma-modal-tipo').value === 'branca' ? 'branca' : 'fogo';
    const capacidade = Math.max(0, Math.floor(Number(document.getElementById('arma-modal-capacidade').value) || 0));
    let municao = Math.max(0, Math.floor(Number(document.getElementById('arma-modal-municao').value) || 0));
    if (capacidade > 0) municao = Math.min(municao, capacidade);
    const arma = normalizarArmaFicha({
        ...armaPendente,
        id: armaEmEdicaoId || criarIdArma(),
        nome,
        tipo,
        categoria: document.getElementById('arma-modal-categoria').value.trim(),
        familiaAtaque: Number(document.getElementById('arma-modal-familia').value),
        modelo: document.getElementById('arma-modal-modelo').value,
        area: document.getElementById('arma-modal-area').value.trim(),
        tipoMunicao: document.getElementById('arma-modal-tipo-municao').value,
        atributoAtaque: document.getElementById('arma-modal-atributo').value,
        dano: document.getElementById('arma-modal-dano').value.trim(),
        movimentosGastos: document.getElementById('arma-modal-movimentos-gastos').value,
        movimentosAtaque: document.getElementById('arma-modal-movimentos-ataque').value,
        municao,
        capacidade,
        usaMunicao: Boolean(document.getElementById('arma-modal-usa-municao').checked)
    });
    try { interpretarDanoArsenal(arma.dano, () => 1); }
    catch (erro) {
        status.textContent = erro.message;
        document.getElementById('arma-modal-dano').focus();
        return;
    }
    if (arma.usaMunicao && (!arma.tipoMunicao || arma.capacidade < 1)) {
        status.textContent = 'Defina a capacidade e o tipo de munição para usar a reserva da Mochila.';
        return;
    }
    if ([arma.movimentosGastos, arma.movimentosAtaque].some(valor =>
        valor !== '' && (!Number.isSafeInteger(Number(valor)) || Number(valor) < 0))) {
        status.textContent = 'Use números inteiros não negativos para Movimentação e limite por turno.';
        return;
    }
    const tipoEscolhido = municaoDaArma(arma);
    if (tipoEscolhido?.antiga && !commEhMestre() && armaPendente.tipoMunicao !== arma.tipoMunicao) {
        status.textContent = 'O Mestre precisa definir o dano desta munição antiga antes de usá-la em outra arma.';
        return;
    }
    const faltas = faltasTabelaArsenal(arma, tipoEscolhido);
    if (faltas.length) {
        status.textContent = 'Fora da tabela · ' + faltas.join(', ') + '. Somente o Mestre pode confirmar.';
        if (!commEhMestre() || !await confirmar(status.textContent + ' Confirmar esta exceção?')) return;
    }
    if (combateArsenalAtivo() && !commEhMestre() && arma.municao !== (armaEmEdicaoId ? armaPendente.municao : 0)) {
        status.textContent = 'Durante o combate, somente o Mestre ajusta a munição manualmente.';
        return;
    }

    const indice = armasFicha.findIndex(item => item.id === arma.id);
    if (indice >= 0) armasFicha[indice] = arma;
    else armasFicha.push(arma);
    fecharModalArmaFicha();
    renderizarArmasFicha();
    agendarAutosave();
}

function ajustarMunicaoArma(id, ajuste) {
    return alterarMunicaoArsenal(id, ajuste);
}

function adicionarArmaNaFicha() {
    abrirModalArmaFicha();
}

// =====================================================
// CENTRAL DE COMUNICAÇÃO / RÁDIO PORTÁTIL - DECLARAÇÕES
// =====================================================
let commUnsubscribers = [];
let commJogadores = [];
let commContatos = [];
let commDestinosGerais = [];
let commFichasPorConta = new Map();
let commLimiteHistorico = 100;
let commExclusaoEmCurso = false;
let commMensagens = new Map();
let commConversaSelecionadaUid = 'geral';
let commEnvioMestreEmCurso = false;
const commRascunhosMestre = new Map();
let commMensagemAlerta = null;
const commLidasJogador = new Set();
let radioMestre = null;
let trilhaMestre = null;

async function publicarAmbiente(fichas, cena) {
    if (!commEhMestre()) throw Error('Apenas o Mestre pode transmitir.');
    const mestre = usuarioAtual;
    const antigos = await getDocs(query(collection(db, 'comunicacoes'), where('grupoId', 'in', [GRUPO_AMBIENTE, RECIBO])));
    if (mestre !== usuarioAtual) throw Error('Sessão alterada.');
    const lote = writeBatch(db);
    const hora = Date.now();
    const alvos = new Set(fichas.map(f => f.id));
    // Um avulso substitui apenas o disparo anterior do mesmo som, nunca a cena.
    const manter = new Set();
    if (cena.avulso && alvos.size) {
        for (const d of antigos.docs) {
            const m = d.data();
            if (m.grupoId !== GRUPO_AMBIENTE || hora - m.criadoEmMs > 28800000) continue;
            let anterior;
            try { anterior = JSON.parse(m.texto); } catch { continue; }
            if (!alvos.has(anterior?.ficha) || anterior.pararSom || anterior.ajuste) continue;
            if (anterior.avulso) {
                const faixa = anterior.mix?.[0];
                if (!faixa || faixa[0] === cena.mix[0][0]) continue;
                if (faixa[2] === 0 && hora - m.criadoEmMs > 300000) continue;
            }
            manter.add(d.id);
        }
    }
    const remover = antigos.docs.filter(d => {
        const mensagem = d.data();
        if (!registroAmbiente(mensagem)) return false;
        if (!alvos.size || hora - mensagem.criadoEmMs > 28800000) return true;
        try {
            const dados = JSON.parse(mensagem.texto);
            return alvos.has(dados.ficha) && !manter.has(mensagem.grupoId === RECIBO || dados.pararSom || dados.ajuste ? dados.comando : d.id);
        }
        catch { return true; }
    });
    if (remover.length + fichas.length > 500) throw Error('Selecione menos fichas.');
    for (const item of remover) lote.delete(item.ref);
    const comandos = new Map();
    for (const ficha of fichas) {
        const comando = doc(collection(db, 'comunicacoes')).id;
        comandos.set(comando, ficha);
        await commEnviarPara(ficha.uid, '', JSON.stringify({ ficha: ficha.id, ...cena }), GRUPO_AMBIENTE, lote, hora, comando, false);
    }
    await lote.commit();
    return comandos;
}

// Os comandos são imutáveis. Vincular a parada ao envio original também
// evita que uma ficha reaberta volte a tocar uma faixa já interrompida.
async function pararSomAmbiente(som, envios) {
    if (!commEhMestre()) throw Error('Apenas o Mestre pode parar a transmissão.');
    const mestre = usuarioAtual;
    const lote = writeBatch(db);
    const hora = Date.now();
    for (const { comando, ficha, uid } of envios) {
        if (mestre !== usuarioAtual) throw Error('Sessão alterada.');
        const texto = JSON.stringify({ ficha, comando, pararSom: som });
        await commEnviarPara(uid, '', texto, GRUPO_AMBIENTE, lote, hora, null, false);
    }
    await lote.commit();
}

// A coleção permite criar e excluir, mas não alterar documentos. O lote
// substitui só o último ajuste de cada faixa, preservando a transmissão.
async function ajustarSomAmbiente(ajuste, envios) {
    if (!commEhMestre()) throw Error('Apenas o Mestre pode ajustar a transmissão.');
    const mestre = usuarioAtual;
    const mensagens = collection(db, 'comunicacoes');
    const lote = writeBatch(db), hora = Date.now(), ids = new Map();
    for (const { comando, ficha, uid, anterior } of envios) {
        if (mestre !== usuarioAtual) throw Error('Sessão alterada.');
        const id = doc(mensagens).id;
        if (anterior) lote.delete(doc(mensagens, anterior));
        ids.set(comando, id);
        await commEnviarPara(uid, '', JSON.stringify({ ficha, comando, ajuste }),
            GRUPO_AMBIENTE, lote, hora, id, false);
    }
    await lote.commit();
    return ids;
}

async function confirmarAmbiente(msg, ficha, estado) {
    const mestre = commEhMestre();
    await commEnviarPara(mestre ? usuarioAtual.uid : 'MESTRE', '',
        JSON.stringify({ ficha, comando: msg.id, estado }), RECIBO, null, Date.now(), null, false);
}

function destinosAmbiente(docs, mestre) {
    return docs.map(d => {
        const { nome, tipo, proprietarioUid } = d.data();
        const pdm = tipo === 'pdm';
        const uid = pdm ? mestre.uid : proprietarioUid || d.id;
        const teste = pdm || uid === mestre.uid;
        return { id: d.id, uid, nome: (nome || 'Sem nome') + (teste ? (pdm ? ' · Teste (PDM)' : ' · Teste (Mestre)') : '') };
    });
}

async function atualizarDestinosAmbiente() {
    const mestre = usuarioAtual;
    if (!commEhMestre()) return;
    const snap = await getDocsFromServer(collection(db, 'fichas'));
    if (usuarioAtual === mestre) ambiente.destinos(destinosAmbiente(snap.docs, mestre), mestre.uid);
}
let ambiente;
let trilhaJogador = null;
let radioAoVivoMestre = null;

// Sons característicos de transição na fila única (fila-sons-1): um só
// entra quando o anterior termina, sem cortar e sem segurar a tela.
// No LEVE continuam (são funcionais, não clique de interface).
const nomesSonsTransicao = new Map([
    [audioEntrarFicha, 'entrar-ficha'],
    [audioSairFicha, 'sair-ficha'],
    [audioEntrarPainel, 'entrar-painel'],
    [audioSairPainel, 'sair-painel']
]);
function tocarSomTransicao(audio) {
    if (!audio) return Promise.resolve();
    if (window.FilaSonsTransicao) {
        return window.FilaSonsTransicao.enfileirar(nomesSonsTransicao.get(audio) || null, audio);
    }
    tocarSom(audio);
    return Promise.resolve();
}

const seletorBotoesFicha = 'button, a[href], [role="button"], summary, input[type="button"], input[type="submit"], .slot-vazio, .foto-personagem';
const seletorPaineisFicha = '#area-ficha, #modal-item, #modal-foto, #visualizador-imagem-item, #comm-modal-jogador, #rolagem-modal-jogador, #rolagem-atributo-modal, #trilha-jogador';

function finalizarSomBotaoFicha(evento) {
    if (cliqueFichaEmCurso?.evento !== evento) return;
    const { somExistente } = cliqueFichaEmCurso;
    cliqueFichaEmCurso = null;
    if (!somExistente) tocarSom(audioBotaoFicha);
}

window.addEventListener('click', evento => {
    if (modoLeve()) return;
    if (!evento.isTrusted || !document.getElementById('area-ficha')?.matches(':not(.hidden)')) return;
    const botao = evento.target.closest?.(seletorBotoesFicha);
    if (!botao?.closest(seletorPaineisFicha) || botao.matches(':disabled, [aria-disabled="true"]')) return;
    if (botao.closest('#wt-portatil')) return; // O portátil tem volume e clique próprios.
    if (evento.target.closest?.('.pv-trilho, .pv-controle')) return; // Na barra de PV só toca o coração, sem clique.
    if (botao.matches('.slot-vazio, .foto-personagem') && !botao.onclick) return;
    if (botao.matches('[data-trilha-liberar], #comm-jogador-reconectar, [data-defesa-testar]')) return;

    // Os handlers da ficha têm prioridade para tocar um som próprio.
    cliqueFichaEmCurso = { evento, somExistente: false };
    // Cobre também controles que interrompem a propagação do clique.
    setTimeout(() => finalizarSomBotaoFicha(evento), 0);
}, { capture: true });

window.addEventListener('click', finalizarSomBotaoFicha);

function tocarSomTecla() {
    const agora = Date.now();
    if (agora - tempoUltimoSomTecla > 50) {
        tocarSom(audioTecla, true);
        tempoUltimoSomTecla = agora;
    }
}

// ==========================================
// LÓGICA DO GERADOR DE ITENS (LOOT)
// ==========================================
const seletorDestinoLoot = document.getElementById('loot-destino');
const formularioEnvioLoot = document.getElementById('loot-envio');
const botaoEnviarLoot = document.getElementById('loot-enviar');
const statusEnvioLoot = document.getElementById('loot-envio-status');
const promptLoot = document.getElementById('ai-loot-prompt');
const statusArteLoot = document.getElementById('loot-arte-status');
const imagemAnexadaLoot = document.getElementById('loot-imagem-anexada');
let itemLoot = null;
let enviandoLoot = false;
let pararListenerLoot = null;

function atualizarFormularioLoot() {
    const temDestinos = seletorDestinoLoot.options.length > 1;
    seletorDestinoLoot.disabled = !temDestinos || enviandoLoot;
    botaoEnviarLoot.disabled = !seletorDestinoLoot.value || !itemLoot || itemLoot.enviado || enviandoLoot;
    botaoEnviarLoot.textContent = enviandoLoot ? 'Enviando…' : 'Enviar para o cofre';
}

function preencherDestinosLoot(documentos) {
    const selecionado = seletorDestinoLoot.value;
    const jogadores = documentos.filter(documento => documento.data().tipo !== 'pdm');
    seletorDestinoLoot.replaceChildren(new Option(jogadores.length ? 'Selecione um personagem' : 'Nenhuma ficha de jogador cadastrada', ''));
    for (const documento of jogadores) {
        const ficha = documento.data();
        const nome = String(ficha.nome || '').trim() || 'Personagem sem nome';
        const jogador = ficha.proprietarioNome || ficha.proprietarioEmail;
        seletorDestinoLoot.add(new Option(jogador ? `${nome} (${jogador})` : nome, documento.id));
    }
    if (jogadores.some(documento => documento.id === selecionado)) seletorDestinoLoot.value = selecionado;
    atualizarFormularioLoot();
}

seletorDestinoLoot.addEventListener('change', atualizarFormularioLoot);
formularioEnvioLoot.addEventListener('submit', async evento => {
    evento.preventDefault();
    const fichaId = seletorDestinoLoot.value;
    if (!commEhMestre() || !fichaId || !itemLoot || itemLoot.enviado || enviandoLoot) return;

    const item = { ...itemLoot };
    enviandoLoot = true;
    statusEnvioLoot.textContent = 'Preparando o item e a imagem…';
    atualizarFormularioLoot();
    try {
        const { img, credito } = await imagemParaLoot(item, LIMITE_IMAGEM_FIRESTORE);
        const imagemId = item.imagemAnexada ? `loot_${item.id}` : '';
        const dados = { nome: item.nome, qtd: item.qtd, peso: item.peso, desc: credito, img: imagemId ? '' : img };
        const familiaLoot=identificarSV(item.nome);
        if(familiaLoot&&!item.tipoMunicao)dados.familia=familiaLoot;
        if (item.tipoMunicao) {
            dados.tipoMunicao = item.tipoMunicao;
            dados.desc = [item.desc, credito].filter(Boolean).join(' · ');
        }
        if (item.protecaoCatalogoId) {
            dados.protecaoCatalogoId = item.protecaoCatalogoId;
            dados.desc = [item.desc, credito].filter(Boolean).join(' · ');
        }
        const destinoRef = doc(db, 'fichas', fichaId);
        const entrega = await runTransaction(db, async tx => {
            const snapshot = await tx.get(destinoRef);
            if (!snapshot.exists() || snapshot.data().tipo === 'pdm') throw new Error('Escolha uma ficha de jogador cadastrada.');
            const ficha = snapshot.data();
            const itens = Array.isArray(ficha.itensEquipamento) ? ficha.itensEquipamento : [];
            const existente = itens.find(registro => registro?.entregaLootId === item.id);
            const posicao = existente?.posicao || posicaoLivreCofre(itens, dados);
            if (!existente) {
                if (imagemId) tx.set(doc(destinoRef, 'imagens', imagemId), { imagem: img });
                tx.update(destinoRef, { itensEquipamento: [...itens, { posicao, dados, entregaLootId: item.id,
                    ...(imagemId ? { imagemId } : {}) }] });
            }
            return { nome: String(ficha.nome || '').trim() || 'Personagem sem nome', espaco: Number(posicao.slice(6)) + 1 };
        });
        if (itemLoot?.id === item.id) itemLoot.enviado = true;
        statusEnvioLoot.textContent = `${item.nome} foi para o cofre de ${entrega.nome}, no espaço ${entrega.espaco}.`;
    } catch (erro) {
        console.error('Falha ao enviar o item gerado:', erro);
        statusEnvioLoot.textContent = erro.code ? 'Não foi possível enviar o item. Confira a conexão e tente novamente.' : erro.message;
    } finally {
        enviandoLoot = false;
        atualizarFormularioLoot();
    }
});

window.gerarLoot = function(categoria, municao) {
    if (enviandoLoot) return;
    tocarSomDado();

    const listasCategorias = {
        municao: municao && categoria === 'municao' ? [municao] : [],
        armadura: municao && categoria === 'armadura' ? [municao] : [],
        comida: bancoDeItens.comida,
        bebida: bancoDeItens.bebida,
        remedio: bancoDeItens.remedio,
        arma_branca: bancoDeItens.arma_branca,
        arma_de_fogo: bancoDeItens.arma_de_fogo
    };
    const nomesCategorias = {
        item_aleatorio: "ITEM ALEATÓRIO",
        municao: "MUNIÇÃO",
        armadura: "ARMADURA",
        comida: "COMIDA",
        bebida: "BEBIDA",
        remedio: "REMÉDIO",
        arma_branca: "ARMA BRANCA",
        arma_de_fogo: "ARMA DE FOGO"
    };

    const lista = categoria === 'item_aleatorio'
        ? bancoDeItens.item_aleatorio
        : listasCategorias[categoria];

    if (!Array.isArray(lista) || lista.length === 0) {
        alert("Esta categoria ainda não possui itens cadastrados.");
        return;
    }

    const itemSorteado = lista[Math.floor(Math.random() * lista.length)];
    const qtdMin = Number.isFinite(Number(itemSorteado.qtdMin)) ? Number(itemSorteado.qtdMin) : 1;
    const qtdMax = Number.isFinite(Number(itemSorteado.qtdMax)) ? Number(itemSorteado.qtdMax) : qtdMin;
    const qtdSorteada = Math.floor(Math.random() * (Math.max(qtdMin, qtdMax) - qtdMin + 1)) + qtdMin;
    const pesoUnitario = Number(itemSorteado.peso) || 0;
    const pesoTotal = (qtdSorteada * pesoUnitario).toFixed(categoria === 'municao' ? 3 : 2);

    let categoriaReal = categoria;
    if (categoria === 'item_aleatorio') {
        categoriaReal = Object.keys(listasCategorias).find(chave => listasCategorias[chave]?.includes(itemSorteado)) || 'item_aleatorio';
    }

    const estadosArmas = [
        "Bem conservada", "Desgastada", "Antiga", "Danificada", "Enferrujada",
        "Improvisada", "Reparada", "Com marcas de uso", "Rara", "Em ótimo estado"
    ];
    const estado = ['arma_branca', 'arma_de_fogo'].includes(categoriaReal)
        ? estadosArmas[Math.floor(Math.random() * estadosArmas.length)]
        : null;

    const painelLoot = document.getElementById('resultado-loot');
    const conteudoLoot = document.getElementById('loot-conteudo');
    if (!painelLoot || !conteudoLoot) return;

    const tituloCategoria = nomesCategorias[categoria] || nomesCategorias[categoriaReal] || categoria.replaceAll('_', ' ').toUpperCase();
    conteudoLoot.innerHTML = `
        <div class="text-2xl font-bold text-[#d8a45c] mb-2 border-b-2 border-[#5c3a21] pb-2 uppercase">${tituloCategoria}</div>
        <p class="mb-1 text-3xl font-bold"></p>
        ${estado ? `<p class="mb-2 text-base text-[#d8c3a5]">Estado: <span class="font-bold text-[#fbbf24]">${estado}</span></p>` : ''}
        <dl class="loot-resumo-medidas">
            <div><dt>Quantidade</dt><dd>${qtdSorteada}</dd></div>
            <div><dt>Peso unitário</dt><dd>${categoria === 'municao' ? pesoUnitario : pesoUnitario.toFixed(2)} kg</dd></div>
            <div><dt>Peso total</dt><dd>${pesoTotal} kg</dd></div>
        </dl>
    `;

    conteudoLoot.querySelector('p').textContent = itemSorteado.nome;
    const descricao = descreverLoot({
        nome: itemSorteado.nome, qtd: qtdSorteada, estado,
        detalhe: itemSorteado.desc || itemSorteado.descricao
    });
    itemLoot = {
        id: doc(collection(db, 'fichas')).id,
        nome: itemSorteado.nome, qtd: qtdSorteada, peso: categoria === 'municao' ? String(pesoUnitario) : pesoUnitario.toFixed(2),
        ...(categoria === 'municao' && municao ? {tipoMunicao:municao.tipoMunicao} : {}),
        ...(categoria === 'armadura' && municao ? {protecaoCatalogoId:municao.protecaoCatalogoId} : {}),
        desc: descricao,
        imagem: itemSorteado.imagem || itemSorteado.img, categoria: categoriaReal
    };
    statusEnvioLoot.textContent = '';
    statusArteLoot.textContent = '';
    imagemAnexadaLoot.hidden = true;
    imagemAnexadaLoot.removeAttribute('src');
    promptLoot.value = descricao;
    atualizarFormularioLoot();
    painelLoot.classList.remove('hidden');
    void controladorImagemLoot?.abrir();
};

// ==========================================
// COMPRESSÃO DE IMAGEM
// ==========================================
function arquivoEhGif(file) {
    return (file.type || '').toLowerCase() === 'image/gif' || /\.gif$/i.test(file.name || '');
}

function comprimirImagem(file, preservarResolucao = false) {
    return new Promise((resolve, reject) => {
        if (arquivoEhGif(file)) {
            const reader = new FileReader();
            reader.onload = (e) => resolve(e.target.result);
            reader.onerror = () => reject(new Error("Erro ao ler o GIF"));
            reader.readAsDataURL(file);
        } else {
            const reader = new FileReader();
            reader.onload = (event) => {
                const original = event.target.result;
                if (preservarResolucao && /^data:image\/(?:png|jpeg|webp|avif);base64,/i.test(original)
                    && original.length <= LIMITE_IMAGEM_FIRESTORE) {
                    resolve(original);
                    return;
                }

                const imagem = new Image();
                imagem.onload = () => {
                    const canvas = document.createElement('canvas');
                    const contexto = canvas.getContext('2d');
                    const converter = limite => {
                        const proporcao = Math.min(1, limite / Math.max(imagem.width, imagem.height));
                        canvas.width = Math.max(1, Math.round(imagem.width * proporcao));
                        canvas.height = Math.max(1, Math.round(imagem.height * proporcao));
                        contexto.drawImage(imagem, 0, 0, canvas.width, canvas.height);
                        return canvas.toDataURL('image/webp', 0.78);
                    };
                    if (preservarResolucao) {
                        const maior = converter(2048);
                        if (maior.length <= LIMITE_IMAGEM_FIRESTORE) {
                            resolve(maior);
                            return;
                        }
                    }
                    resolve(converter(1000));
                };
                imagem.onerror = () => reject(new Error("Não foi possível processar esta imagem."));
                imagem.src = event.target.result;
            };
            reader.readAsDataURL(file);
        }
    });
}

const LIMITE_IMAGEM_FIRESTORE = 900 * 1024;
const LIMITE_UPLOAD_IMAGEM = 1024 * 1024;
const AJUDA_UPLOAD_IA = 'Faça upload de uma imagem de até 1 MB ou peça mais créditos ao Mestre.';
const AJUDA_COTA_GLOBAL_IA = 'As tentativas do Mestre e dos jogadores usam o mesmo saldo de até 170 por dia. O saldo é renovado às 21h no horário da Bahia.';

function contextoImagemDaFicha(slot) {
    if (!slot || !fichaAtualId) return null;
    const local = slot.dataset.abrigoSlot ? 'equip-' + slot.dataset.abrigoSlot
        : slot.id === 'foto-personagem' ? 'retrato' : slot.id;
    return { fichaId: fichaAtualId, local };
}

const horarioCotaImagem = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Bahia', hour: '2-digit', minute: '2-digit'
});

let consultandoCotaMestre = false;
let totalCotaMestre = null;
let instanteCotaMestre = 0;
let ultimaConsultaCotaMestre = -Infinity;
const cotaMestre = document.getElementById('gm-cota-imagem');

function resumirCotaImagem(cota, agora, mostrarLocal) {
    const diaVenceu = cota.renovaDia <= agora;
    const prazoLocal = mostrarLocal && cota.renovaLocal > agora && !cota.local && !cota.extras ? cota.renovaLocal : 0;
    const prazoGlobal = !cota.global && !diaVenceu ? cota.renovaDia : 0;
    return {
        prazo: Math.max(prazoLocal, prazoGlobal),
        limiteDiario: Boolean(prazoGlobal && prazoGlobal >= prazoLocal),
        diaVenceu,
        restantesLocal: cota.renovaLocal && cota.renovaLocal <= agora ? 1 : cota.local
    };
}

function escreverTextoCota(elemento, texto) {
    if (elemento.textContent !== texto) elemento.textContent = texto;
}

function textoRenovacaoCota(cota, agora) {
    if (cota.renovaDia <= agora) return 'Atualizando o saldo diário…';
    return 'Renovação em ' + tempoParaTentar(cota.renovaDia, agora) +
        ' (às ' + horarioCotaImagem.format(cota.renovaDia) + ', horário da Bahia).';
}

function agoraDaCota(cota, instante) {
    return cota.agora + Math.max(0, performance.now() - instante);
}

function atualizarRelogioCotaMestre() {
    if (!cotaMestre || !totalCotaMestre) return;
    const agora = agoraDaCota(totalCotaMestre, instanteCotaMestre);
    escreverTextoCota(cotaMestre, 'Imagens restantes hoje: ' + totalCotaMestre.global +
        ' de 170. ' + textoRenovacaoCota(totalCotaMestre, agora));
}

function exibirCotaMestre(cota) {
    if (totalCotaMestre && cota.agora < totalCotaMestre.agora) return;
    totalCotaMestre = cota;
    instanteCotaMestre = performance.now();
    atualizarRelogioCotaMestre();
}

async function atualizarCotaMestre() {
    if (!commEhMestre() || consultandoCotaMestre) return;
    const conta = usuarioAtual;
    consultandoCotaMestre = true;
    ultimaConsultaCotaMestre = performance.now();
    try {
        const cota = await consultarCotaImagem(conta, { acao: 'consultar' });
        if (usuarioAtual === conta) exibirCotaMestre(cota);
    } catch (erro) {
        if (usuarioAtual === conta && !totalCotaMestre && cotaMestre) {
            escreverTextoCota(cotaMestre, erro.message);
        }
    } finally {
        consultandoCotaMestre = false;
    }
}
setInterval(() => {
    if (document.hidden || !cotaMestre?.getClientRects().length || !commEhMestre()) return;
    atualizarRelogioCotaMestre();
    const intervalo = totalCotaMestre && agoraDaCota(totalCotaMestre, instanteCotaMestre) >= totalCotaMestre.renovaDia
        ? 5000 : 30000;
    if (performance.now() - ultimaConsultaCotaMestre >= intervalo) void atualizarCotaMestre();
}, 1000);

function configurarGeradorImagemIA(prefixo, opcoes = {}) {
    const botao = document.getElementById(`ai-${prefixo}-generate`);
    const prompt = document.getElementById(`ai-${prefixo}-prompt`);
    const status = document.getElementById(`ai-${prefixo}-status`);
    const figura = document.getElementById(`ai-${prefixo}-preview`);
    const imagemPreview = document.getElementById(`ai-${prefixo}-preview-img`);
    const botaoUsar = document.getElementById(`ai-${prefixo}-use`);
    const botaoBaixar = document.getElementById(`ai-${prefixo}-download`);
    if (!botao || !prompt || !status || !figura || !imagemPreview || !botaoUsar || !botaoBaixar) return null;

    let arquivoGerado = null;
    let imagemComprimida = null;
    const nomeArquivo = opcoes.nomeArquivo || 'arte-apocalipse.png';
    let revisao = 0;
    let cotaAtual = null;
    let instanteConsulta = 0;
    let consultaEmAndamento = false;
    let consultaPeriodica = 0;
    let timer = null;
    let gerando = false;
    const contador = document.createElement('div');
    contador.className = 'ai-image-status ai-image-cota';
    const saldoCota = document.createElement('div');
    const renovacaoCota = document.createElement('div');
    renovacaoCota.className = 'ai-image-cota-prazo';
    const localCota = document.createElement('div');
    const bloqueioCota = document.createElement('div');
    const textoBloqueio = document.createTextNode('');
    const prazoCota = document.createElement('span');
    prazoCota.className = 'ai-image-cota-prazo';
    const alternativaCota = document.createElement('div');
    bloqueioCota.append(textoBloqueio, prazoCota, alternativaCota);
    contador.append(saldoCota, renovacaoCota, localCota, bloqueioCota);
    botao.before(contador);

    const ajuda = document.createElement('details');
    ajuda.className = 'ai-image-ajuda';
    ajuda.innerHTML = `
        <summary><span class="ai-image-ajuda-icone" aria-hidden="true">!</span>Como funcionam os créditos</summary>
        <p></p>`;
    const explicacao = ajuda.querySelector('p');
    ajuda.addEventListener('toggle', () => {
        if (!ajuda.open) return;
        explicacao.textContent = !opcoes.contexto || commEhMestre()
            ? 'O Mestre pode gerar imagens enquanto houver saldo diário. ' + AJUDA_COTA_GLOBAL_IA
            : opcoes.ajudaCotaLocal + ' A janela começa na primeira tentativa. Quando a tentativa acabar, o relógio informa quando você poderá gerar outra imagem. Você também pode pedir tentativas extras ao Mestre.';
    });
    botao.closest('.ai-image-generator').querySelector('h3, h4').after(ajuda);

    function exibirCota() {
        const mestre = commEhMestre();
        const mostrarLocal = Boolean(opcoes.contexto && !mestre);
        const mostrarGlobal = mestre && !opcoes.contexto;
        const cota = mestre ? totalCotaMestre : cotaAtual;
        contador.hidden = !mostrarGlobal && !mostrarLocal;
        saldoCota.hidden = !mostrarGlobal && Boolean(cota);
        localCota.hidden = !mostrarLocal || !cota;
        bloqueioCota.hidden = true;
        renovacaoCota.hidden = !mostrarGlobal || !cota;
        if (!cota) {
            contador.classList.remove('ai-image-cota-esgotada');
            botao.disabled = gerando;
            return;
        }

        const agora = agoraDaCota(cota, mestre ? instanteCotaMestre : instanteConsulta);
        const { prazo, limiteDiario, diaVenceu, restantesLocal } = resumirCotaImagem(cota, agora, mostrarLocal);
        if (mostrarGlobal) {
            escreverTextoCota(saldoCota, 'Imagens diárias restantes: ' + cota.global + ' de 170.');
            escreverTextoCota(renovacaoCota, textoRenovacaoCota(cota, agora));
        }
        if (mostrarLocal) {
            escreverTextoCota(localCota, 'Tentativas restantes neste espaço: ' + restantesLocal + ' de 1.');
        }
        contador.classList.toggle('ai-image-cota-esgotada', Boolean(prazo));
        if (prazo) {
            bloqueioCota.hidden = false;
            textoBloqueio.textContent = limiteDiario
                ? 'Os créditos diários da mesa acabaram, tente novamente em: '
                : 'Os créditos desse local acabaram, tente novamente em: ';
            escreverTextoCota(prazoCota, tempoParaTentar(prazo, agora) + ' (às ' + horarioCotaImagem.format(prazo) + ').');
            escreverTextoCota(alternativaCota, limiteDiario
                ? 'Enquanto isso, faça upload de uma imagem de até 1 MB.'
                : AJUDA_UPLOAD_IA);
        }
        botao.disabled = gerando || Boolean(prazo) || diaVenceu;
    }

    function receberCota(cota) {
        if (commEhMestre()) exibirCotaMestre(cota);
        cotaAtual = cota;
        instanteConsulta = performance.now();
        exibirCota();
    }

    async function abrir() {
        resetar();
        if (timer) { clearInterval(timer); timer = null; }
        const atual = ++revisao;
        gerando = false;
        cotaAtual = null;
        escreverTextoCota(saldoCota, 'Consultando tentativas…');
        ajuda.open = false;
        exibirCota();
        acompanharCota();
        if (commEhMestre()) {
            await atualizarCotaMestre();
            if (atual === revisao) {
                if (!totalCotaMestre) escreverTextoCota(saldoCota, 'Não foi possível consultar o saldo agora.');
                exibirCota();
            }
        } else if (opcoes.contexto) await consultarLocal(atual);
    }

    async function consultarLocal(atual) {
        const contexto = opcoes.contexto?.();
        if (!contexto) return;
        consultaEmAndamento = true;
        consultaPeriodica = performance.now();
        try {
            const cota = await consultarCotaImagem(usuarioAtual, { acao: 'consultar', ...contexto });
            if (atual === revisao && !gerando) receberCota(cota);
        } catch (erro) {
            if (atual === revisao && !cotaAtual) escreverTextoCota(saldoCota, erro.message);
        } finally {
            consultaEmAndamento = false;
        }
    }

    function acompanharCota() {
        if (timer || (!opcoes.contexto && !commEhMestre())) return;
        timer = setInterval(() => {
            if (!botao.getClientRects().length) { clearInterval(timer); timer = null; return; }
            exibirCota();
            if (document.hidden || gerando) return;
            if (commEhMestre()) {
                const diaVenceu = totalCotaMestre && agoraDaCota(totalCotaMestre, instanteCotaMestre) >= totalCotaMestre.renovaDia;
                if (performance.now() - ultimaConsultaCotaMestre >= (diaVenceu ? 5000 : 30000)) void atualizarCotaMestre();
            } else if (!consultaEmAndamento) {
                const diaVenceu = cotaAtual && agoraDaCota(cotaAtual, instanteConsulta) >= cotaAtual.renovaDia;
                if (performance.now() - consultaPeriodica >= (diaVenceu ? 5000 : 30000)) void consultarLocal(revisao);
            }
        }, 1000);
    }

    const resetar = (texto = '') => {
        arquivoGerado = null;
        imagemComprimida = null;
        imagemPreview.removeAttribute('src');
        figura.hidden = true;
        botaoUsar.disabled = true;
        botaoBaixar.disabled = true;
        status.textContent = texto;
    };

    botao.addEventListener('click', async () => {
        if (botao.disabled || gerando) return;
        const texto = (prompt.value || opcoes.descricaoPadrao?.() || '').trim();
        if (!texto) {
            status.textContent = 'Digite uma descrição para gerar a imagem.';
            prompt.focus();
            return;
        }
        const contexto = opcoes.contexto?.() || {};
        const atual = ++revisao;
        gerando = true;
        exibirCota();
        botao.disabled = true;
        botaoUsar.disabled = true;
        botaoBaixar.disabled = true;
        figura.hidden = true;
        status.textContent = 'Preparando a descrição…';
        try {
            const blob = await gerarImagemApocalipse(
                texto,
                mensagem => { if (atual === revisao) status.textContent = mensagem; },
                () => usuarioAtual?.getIdToken(),
                contexto,
                cota => {
                    if (atual !== revisao) {
                        if (commEhMestre()) exibirCotaMestre(cota);
                        return;
                    }
                    receberCota(cota);
                    acompanharCota();
                },
                opcoes.perfilImagem
            );
            if (atual !== revisao) return;
            const tipo = /^image\//i.test(blob.type) ? blob.type : 'image/png';
            const extensao = tipo.includes('jpeg') ? 'jpg' : tipo.split('/')[1]?.split(';')[0] || 'png';
            const arquivo = new File([blob], `arte-apocalipse.${extensao}`, { type: tipo });
            const comprimida = await comprimirImagem(arquivo, opcoes.preservarResolucao);
            if (new Blob([comprimida]).size > LIMITE_IMAGEM_FIRESTORE) {
                throw new Error('A imagem ficou grande demais para a ficha. Gere novamente ou use um arquivo menor.');
            }
            if (atual !== revisao) return;
            arquivoGerado = blob;
            imagemComprimida = comprimida;
            imagemPreview.src = comprimida;
            figura.hidden = false;
            botaoUsar.disabled = false;
            botaoBaixar.disabled = false;
            status.textContent = 'Imagem pronta. Escolha “Usar imagem” para anexá-la ao item ou personagem.';
        } catch (erro) {
            console.error('Falha ao gerar imagem por IA:', erro);
            if (atual === revisao) {
                status.textContent = (erro.message || 'Não foi possível gerar a imagem.')
                    + (opcoes.contexto ? ' ' + AJUDA_UPLOAD_IA : '');
            }
        } finally {
            if (atual === revisao) { gerando = false; exibirCota(); }
        }
    });

    botaoUsar.addEventListener('click', () => {
        if (!imagemComprimida) return;
        opcoes.aoUsar?.(imagemComprimida, arquivoGerado);
        status.textContent = 'Imagem adicionada. Salve o item ou personagem para manter a alteração.';
    });

    botaoBaixar.addEventListener('click', async () => {
        if (!arquivoGerado) return;
        botaoBaixar.disabled = true;
        status.textContent = 'Preparando o download PNG…';
        try {
            const bitmap = await createImageBitmap(arquivoGerado);
            const canvas = document.createElement('canvas');
            canvas.width = bitmap.width;
            canvas.height = bitmap.height;
            canvas.getContext('2d').drawImage(bitmap, 0, 0);
            bitmap.close?.();
            const png = await new Promise((resolve, reject) => canvas.toBlob(arquivo => arquivo ? resolve(arquivo) : reject(new Error('Não foi possível preparar o PNG.')), 'image/png'));
            const url = URL.createObjectURL(png);
            const link = document.createElement('a');
            link.href = url;
            link.download = nomeArquivo;
            link.hidden = true;
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 30000);
            status.textContent = 'Download da imagem iniciado.';
        } catch (erro) {
            console.error('Falha ao baixar imagem:', erro);
            status.textContent = erro.message || 'Não foi possível baixar o PNG.';
        } finally {
            botaoBaixar.disabled = false;
        }
    });

    function fechar() {
        revisao++;
        if (timer) { clearInterval(timer); timer = null; }
        gerando = false;
        resetar();
    }

    return { resetar, abrir, fechar, temRascunho: () => gerando || Boolean(arquivoGerado && !figura.hidden),
        obterOriginal: () => arquivoGerado };
}

window.abrirSeletor = function(callback, limiteArquivo = null, preservarResolucao = false) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*,.gif,image/gif';
    input.onchange = async (e) => {
        const file = e.target.files[0]; if (!file) return;
        if (limiteArquivo && file.size > limiteArquivo) {
            alert('Escolha uma imagem de até 1 MB.');
            return;
        }
        const ehGif = arquivoEhGif(file);
        if (!((file.type || '').toLowerCase().startsWith('image/') || ehGif)) {
            alert("Selecione um arquivo de imagem válido."); return;
        }
        try {
            const imagemComprimida = await comprimirImagem(file, preservarResolucao);
            const tamanhoFinalBytes = new Blob([imagemComprimida]).size;

            if (tamanhoFinalBytes > LIMITE_IMAGEM_FIRESTORE) {
                alert(ehGif
                    ? "Este GIF é grande demais para a ficha. Como a animação precisa ser preservada, escolha um GIF menor (até aproximadamente 650 KB) e tente novamente."
                    : "Arquivo muito grande para salvar na ficha! Escolha uma imagem menor e tente novamente.");
                return;
            }

            callback(imagemComprimida, file);
        } catch (erro) {
            console.error(erro);
            alert("Não foi possível preparar a imagem.");
        }
    };
    input.click();
};

// ==========================================
// LÓGICA DE LOGIN E SEGURANÇA
// ==========================================

const forca = document.getElementById('forca');
const destreza = document.getElementById('destreza');
const indicadorTalentoEsquiva = document.getElementById('talento-esquiva');
const forcaAcao = document.getElementById('forca-acao');
const destrezaAcao = document.getElementById('destreza-acao');

const SAUDE_ATRIBUTOS = [
    ['forca', 'Força'],
    ['destreza', 'Destreza'],
    ['forca-acao', 'Força (AÇÃO%)'],
    ['destreza-acao', 'Destreza (AÇÃO%)'],
    ['constituicao', 'Constituição'],
    ['inteligencia', 'Inteligência'],
    ['percepcao', 'Percepção'],
    ['vontade', 'Vontade'],
    ['carisma', 'Carisma'],
    ['esquiva', 'Esquiva (%)'],
    ['movimentacao', 'Movimento']
];
const SAUDE_ATRIBUTOS_IDS = SAUDE_ATRIBUTOS.map(([id]) => id);
const SAUDE_BASE_IDS = ATRIBUTOS_BASE;
const ESTADOS_SAUDE = [
    { id: SAUDE_ID_VENENO, nome: 'Envenenado', campo: 'pv-envenenado' },
    { id: SAUDE_ID_DOENTE, nome: 'Doente', campo: 'pv-doente' }
];
const TALENTO_ID_ESQUIVA = '__talento_esquiva__';
const atributosTalentos = SAUDE_ATRIBUTOS.filter(([id]) => SAUDE_BASE_IDS.includes(id) && id !== 'movimentacao');
let talentosAnteriores = [];
let baseTalentosManuais = [];
let medicinaFicha;
let talentosAdquiridos = [];
let talentosCatalogo = [];
let protecoesCatalogo = [];
let protecoesOficiais = [];
let protecoesEquipadas = {};
let movimentoGasto = 0;
let turnoArsenal = '';
let combateArsenal = null;
let coberturasArsenal = new Map();
let pararCombateArsenal;
let pararCoberturasArsenal;
let encerrarHistoricoMovimento = null;
let erroCatalogoRegras = false;

function possuiEsquivaAprimorada(anteriores, adquiridos) {
    return anteriores.includes(TALENTO_ID_ESQUIVA) || adquiridos.some(talento => talento.talentoId === 16);
}
let condicoesSaude = [];
let valoresBaseSaude = Object.create(null);
let atributoSaudeEmEdicao = null;
let ajustesSaudeAtuais = {};
let calculosSaudeAtuais = {};

function estadoSaudeAtivo(condicoes, id) {
    return condicoes.some(condicao => condicao?.id === id && condicao.ativo !== false);
}

function calcularEstadoPontosVida(atual, maximo, condicoes = []) {
    const envenenado = estadoSaudeAtivo(condicoes, SAUDE_ID_VENENO);
    const doente = estadoSaudeAtivo(condicoes, SAUDE_ID_DOENTE);
    const estado = { ...estadoPontosVida(atual, maximo), envenenado, doente };
    // Só a apresentação muda. Percentual e ferimentos continuam vindo dos PV.
    if (envenenado && doente) return { ...estado, classe: 'pv-status-misto', rotulo: 'Envenenado e doente' };
    if (envenenado) return { ...estado, classe: 'pv-status-envenenado', rotulo: 'Envenenado' };
    if (doente) return { ...estado, classe: 'pv-status-doente', rotulo: 'Doente' };
    return estado;
}

function criarSeletorIntensidade(estado, aoAlterar) {
    const rotulo = document.createElement('label');
    rotulo.className = 'saude-intensidade';
    const nome = document.createElement('span');
    nome.textContent = estado.nome;
    const seletor = document.createElement('select');
    seletor.setAttribute('aria-label', 'Intensidade de ' + estado.nome);
    seletor.append(new Option('Leve', 'leve'));
    if (estado.id === SAUDE_ID_VENENO) {
        seletor.append(new Option('Grave', 'grave'));
    } else {
        seletor.append(new Option('Grave · Inteligência −1', 'inteligencia'),
            new Option('Grave · Vontade −1', 'vontade'));
    }
    seletor.onchange = () => aoAlterar(seletor.value);
    rotulo.append(nome, seletor);
    return { rotulo, seletor };
}

function formatoAjusteSaude(valor) {
    const numero = Math.abs(valor).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
    return (valor < 0 ? '−' : valor > 0 ? '+' : '') + numero;
}

function descreverAjusteSaude(id, efeito) {
    const alvo = id.endsWith('-acao') ? 'Na AÇÃO%'
        : id === 'esquiva' ? 'Na Esquiva'
        : id === 'movimentacao' ? 'No Movimento' : 'No Valor';
    return formatoAjusteSaude(efeito.valor) + ' ' + alvo + ' Por ' + efeito.origem;
}

function atualizarResumoFerimentos(elemento, ferimentos) {
    elemento.hidden = !ferimentos;
    elemento.textContent = ferimentos
        ? ferimentos.nome + ' · ' + formatoAjusteSaude(ferimentos.movimento) + ' Movimento · ' +
            formatoAjusteSaude(ferimentos.atributos) + ' em cada atributo'
        : '';
}

const atualizarAjudaPV = instalarAjudaFerimentos(
    document.querySelector('.abrigo-vida .pv-card > div'), document.getElementById('pv-status'),
    document.getElementById('pv-atual'), document.getElementById('pv-maximo')
);

let faixaFerimentoPV;
function atualizarIndicadorPontosVida() {
    atualizarAjudaPV();
    sincronizarBarraPV();
    const painel = document.getElementById('pv-status');
    const estado = calcularEstadoPontosVida(
        document.getElementById('pv-atual').value, document.getElementById('pv-maximo').value, condicoesSaude
    );
    document.querySelector('.pv-card pv-coracao')?.mostrar(fichaAtualId, document.getElementById('pv-atual').value, document.getElementById('pv-maximo').value, sobrevivencia.ativa && sobrevivencia.dados);
    painel.classList.remove('pv-status-bem', 'pv-status-atencao', 'pv-status-cuidado', 'pv-status-perigo', 'pv-status-envenenado', 'pv-status-doente', 'pv-status-misto', 'pv-status-sem-dados');
    painel.classList.add(estado.classe);
    document.getElementById('pv-status-nome').textContent = estado.rotulo;
    document.getElementById('estado-combate').textContent = estado.rotulo;
    document.getElementById('vida-combate').textContent = (document.getElementById('pv-atual').value || '—') +
        ' / ' + (document.getElementById('pv-maximo').value || '—');
    document.getElementById('pv-status-percentual').textContent = estado.detalhe;
    atualizarResumoFerimentos(document.getElementById('pv-ferimentos'), estado.ferimentos);
    return estado;
}

const sincronizarBarraPV = instalarBarraPV(
    document.getElementById('pv-atual'), document.getElementById('pv-maximo'), fichaRegrasEditavel, tocarCoracaoPV
);
editarPV(document.getElementById('pv-atual'), document.getElementById('pv-maximo'));
for (const id of ['pv-atual', 'pv-maximo']) {
    const campo = document.getElementById(id);
    campo.addEventListener('input', () => {
        // Em uma edição só de PV, os modificadores dependem da faixa de ferimentos.
        const estado = atualizarIndicadorPontosVida();
        if (faixaFerimentoPV !== estado.ferimentos?.nome) aplicarModificadoresSaude(estado);
    });
    campo.addEventListener('change', salvarSaudeEmBreve);
}
const seletoresIntensidadeFicha = ESTADOS_SAUDE.map(estado => {
    const campo = document.getElementById(estado.campo);
    const controle = criarSeletorIntensidade(estado, configuracao => {
        lerCondicoesSaudeDaTela();
        condicoesSaude = ajustarEstadoSaude(condicoesSaude, estado, { configuracao });
        aplicarModificadoresSaude();
        salvarSaudeEmBreve();
    });
    document.getElementById('pv-intensidades').append(controle.rotulo);
    controle.seletor.dataset.saudeIntensidade = estado.id;
    campo.addEventListener('change', atualizarCondicoesSaudeDaTela);
    const atualizarAjuda = instalarAjudaSaude(campo, controle.seletor, estado.nome, estado.id === SAUDE_ID_VENENO);
    return { estado, campo, atualizarAjuda, ...controle };
});

function renderizarIntensidadesFicha() {
    for (const { estado, campo, rotulo, seletor, atualizarAjuda } of seletoresIntensidadeFicha) {
        rotulo.hidden = !campo.checked;
        seletor.value = configuracaoEstadoSaude(condicoesSaude.find(condicao => condicao.id === estado.id));
        seletor.disabled = campo.disabled;
        seletor.inert = fichaBloqueada;
        atualizarAjuda();
    }
}

function obterValorBaseSaude(id) {
    return valoresBaseSaude[id] ?? document.getElementById(id)?.value ?? '';
}

function configurarBasesSaude() {
    atributoSaudeEmEdicao = null;
    for (const id of SAUDE_BASE_IDS) valoresBaseSaude[id] = document.getElementById(id).value;
}

function obterValorEfetivoSaude(id) {
    return String(calculosSaudeAtuais[id]?.final ?? '');
}

const avisosSaudeAtributos = document.querySelectorAll('[data-ajustes-saude]');
function renderizarAjustesSaude() {
    for (const aviso of avisosSaudeAtributos) {
        const partes = aviso.dataset.ajustesSaude.split(' ').flatMap(id => {
            const calculo = calculosSaudeAtuais[id];
            const efeitos = calculo.efeitos.map(efeito => {
                const chip = document.createElement('span');
                chip.className = efeito.valor < 0 ? 'ajuste-saude-negativo' : 'ajuste-saude-positivo';
                chip.textContent = descreverAjusteSaude(id, efeito);
                return chip;
            });
            if (!efeitos.length || calculo.base === null) return efeitos;
            const resumo = document.createElement('span');
            resumo.className = 'ajuste-saude-resumo';
            resumo.textContent = SAUDE_ATRIBUTOS.find(([chave]) => chave === id)[1] +
                ': ' + formatarCalculoSaude(calculo, atributoSaudePercentual(id));
            return [resumo, ...efeitos];
        });
        aviso.querySelector('.ajustes-saude-conteudo').replaceChildren(...partes);
        aviso.hidden = partes.length === 0;
        if (aviso.hidden) aviso.open = false;
    }
}

function atributoSaudePercentual(id) {
    return id === 'esquiva' || id.endsWith('-acao');
}

function formatarCalculoSaude({ base, ajuste, final }, percentual = false) {
    const formato = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
    const unidade = percentual ? '%' : '';
    return 'Base ' + formato.format(base) + unidade + ' · Ajustes ' + formatoAjusteSaude(ajuste) +
        ' · Final ' + formato.format(final) + unidade;
}

function textoEfeitoRolagem(efeito, percentual) {
    const singular = Math.abs(efeito.valor) === 1;
    const unidade = percentual ? (singular ? 'ponto percentual' : 'pontos percentuais')
        : (singular ? 'ponto' : 'pontos');
    return formatoAjusteSaude(efeito.valor) + ' ' + unidade + ' por ' + efeito.origem + '.';
}

function renderizarOrigensRolagem(id, linhas) {
    const lista = document.getElementById(id);
    lista.replaceChildren(...linhas.map(texto => {
        const item = document.createElement('li');
        item.textContent = texto;
        return item;
    }));
    lista.hidden = !linhas.length;
}

function auditarCalculoSaude(antes, depois, campos) {
    if (!campos.some(campo => camposSaudeAoVivo.includes(campo) ||
        SAUDE_BASE_IDS.includes(campo) || campo === 'talentos' || campo === 'talentosAdquiridos' || campo === 'protecoesEquipadas')) return [];
    const calcularDados = dados => calcularSaudeFicha({
        bases: dados, pvAtual: dados.pontosVidaAtual, pvMaximo: dados.pontosVidaMaximo,
        condicoes: filtrarSaude(dados.condicoesSaude,dados.perigos,sobrevivencia.perigosAtivos),
        esquivaAprimorada: possuiEsquivaAprimorada(dados.talentos || [], dados.talentosAdquiridos || []),
        efeitosTalentos: [...efeitosPermanentesTalentos(dados.talentosAdquiridos || []), ...penalidades(dados.sobrevivencia, sobrevivencia.ativa), ...efeitosPerigos(dados.perigos,sobrevivencia.perigosAtivos)],
        efeitosEquipados: efeitosDasProtecoes(dados.protecoesEquipadas || {}, protecoesCatalogo, dados.talentosAdquiridos || [])
    });
    const anterior = calcularDados(antes);
    const atual = calcularDados(depois);
    const mudancas = anterior.estado.rotulo === atual.estado.rotulo ? []
        : ['Saúde: ' + anterior.estado.rotulo + ' → ' + atual.estado.rotulo];
    for (const [id, nome] of SAUDE_ATRIBUTOS) {
        const calculo = atual.atributos[id];
        if (calculo.base !== null && !mesmaInformacao(calculo, anterior.atributos[id])) {
            mudancas.push(nome + ': ' + formatarCalculoSaude(calculo, atributoSaudePercentual(id)));
        }
    }
    return mudancas;
}

function aplicarModificadoresSaude(estadoPV = atualizarIndicadorPontosVida()) {
    faixaFerimentoPV = estadoPV.ferimentos?.nome;
    calculosSaudeAtuais = calcularSaudeFicha({
        bases: Object.fromEntries(SAUDE_BASE_IDS.map(id => [id, obterValorBaseSaude(id)])),
        pvAtual: document.getElementById('pv-atual').value,
        pvMaximo: document.getElementById('pv-maximo').value,
        condicoes: filtrarSaude(condicoesSaude,sobrevivencia.perigos,sobrevivencia.perigosAtivos),
        esquivaAprimorada: possuiEsquivaAprimorada(talentosAnteriores, talentosAdquiridos),
        defesaAprimorada: talentosAdquiridos.some(item => item.talentoId === TALENTO_DEFESA_APRIMORADA),
        efeitosTalentos: [...efeitosPermanentesTalentos(talentosAdquiridos), ...penalidades(sobrevivencia.dados, sobrevivencia.ativa), ...efeitosPerigos(sobrevivencia.perigos,sobrevivencia.perigosAtivos)],
        efeitosEquipados: efeitosDasProtecoes(protecoesEquipadas, protecoesCatalogo, talentosAdquiridos)
    }).atributos;
    ajustesSaudeAtuais = Object.fromEntries(Object.entries(calculosSaudeAtuais)
        .map(([id, calculo]) => [id, calculo.efeitos]));
    document.getElementById('movimento-zero').hidden = calculosSaudeAtuais.movimentacao.final !== 0;
    renderizarIntensidadesFicha();
    indicadorTalentoEsquiva.hidden = !possuiEsquivaAprimorada(talentosAnteriores, talentosAdquiridos);
    for (const id of SAUDE_ATRIBUTOS_IDS) {
        if (id !== atributoSaudeEmEdicao) document.getElementById(id).value = obterValorEfetivoSaude(id);
    }
    renderizarAjustesSaude();
    renderizarMovimentoFicha();
    atualizarBotoesAtaqueArsenal();
    medicinaFicha?.renderizar(talentosAdquiridos, fichaRegrasEditavel());
    atualizarInstrucaoRolagemAtributo();
}

function iniciarEdicaoAtributoComCondicao(id, campo) {
    atributoSaudeEmEdicao = id;
    campo.value = obterValorBaseSaude(id);
}

function registrarEdicaoAtributoComCondicao(id, campo) {
    valoresBaseSaude[id] = campo.value.trim();
    aplicarModificadoresSaude();
    agendarAutosave();
}

function finalizarEdicaoAtributoComCondicao(id, campo) {
    atributoSaudeEmEdicao = null;
    registrarEdicaoAtributoComCondicao(id, campo);
}

function criarLinhaEfeitoSaude(efeito = {}) {
    const linha = document.createElement('div');
    linha.className = 'grid grid-cols-[minmax(0,1fr)_64px_36px] gap-2 items-center';
    linha.innerHTML = `
        <select class="efeito-saude-atributo min-w-0 rounded border border-[#80613b] bg-[#ead8b8] p-2 text-xs md:text-sm text-[#1a110a]" aria-label="Atributo afetado">
            <option value="">Escolha o atributo</option>
            ${SAUDE_ATRIBUTOS.map(([id, nome]) => `<option value="${id}">${nome}</option>`).join('')}
        </select>
        <input type="number" step="1" class="efeito-saude-valor rounded border border-[#80613b] bg-[#ead8b8] p-2 text-center text-sm text-[#1a110a]" placeholder="+/-" aria-label="Bônus ou penalidade">
        <button type="button" class="remover-efeito-saude btn-perigo rounded px-2 py-2 text-xs" aria-label="Remover modificador">×</button>`;
    linha.querySelector('.efeito-saude-atributo').value = efeito.atributo || '';
    linha.querySelector('.efeito-saude-valor').value = Number.isFinite(Number(efeito.valor)) && efeito.valor !== undefined ? efeito.valor : '';
    linha.querySelector('.efeito-saude-atributo').addEventListener('change', atualizarCondicoesSaudeDaTela);
    linha.querySelector('.efeito-saude-valor').addEventListener('input', atualizarCondicoesSaudeDaTela);
    linha.querySelector('.remover-efeito-saude').addEventListener('click', async () => {
        if (!await confirmar('Deseja realmente remover este modificador de saúde?')) return;
        linha.remove();
        atualizarCondicoesSaudeDaTela();
    });
    return linha;
}

function renderizarCondicoesSaude() {
    const lista = document.getElementById('condicoes-saude-lista');
    if (!lista) return;
    lista.innerHTML = '';
    condicoesSaude.forEach(condicao => {
        if (ESTADOS_SAUDE.some(estado => estado.id === condicao.id)) return;
        const cartao = document.createElement('div');
        cartao.className = 'cartao-condicao-saude rounded border border-[#80613b] bg-[#ead8b8]/80 p-3';
        cartao.dataset.condicaoId = condicao.id;
        cartao.innerHTML = `
            <div class="flex items-center gap-2">
                <input type="text" class="nome-condicao-saude input-campo min-w-0 flex-1" maxlength="80" placeholder="Ex.: Gripado, torção no pé, energético" aria-label="Nome da condição de saúde">
                <button type="button" class="remover-condicao-saude btn-perigo rounded px-3 py-2 text-sm" aria-label="Remover condição">×</button>
            </div>
            <div class="efeitos-condicao-saude mt-3 space-y-2"></div>
            <button type="button" class="adicionar-efeito-saude btn-verde mt-3 rounded px-3 py-2 text-xs">+ EFEITO EM ATRIBUTO</button>`;
        const nome = cartao.querySelector('.nome-condicao-saude');
        const removerCondicao = cartao.querySelector('.remover-condicao-saude');
        nome.value = condicao.nome || '';
        nome.addEventListener('input', atualizarCondicoesSaudeDaTela);
        removerCondicao.addEventListener('click', async () => {
            if (!await confirmar('Deseja realmente excluir esta condição de saúde?')) return;
            lerCondicoesSaudeDaTela();
            condicoesSaude = condicoesSaude.filter(item => item.id !== condicao.id);
            renderizarCondicoesSaude();
            aplicarModificadoresSaude();
            agendarAutosave();
        });
        const efeitos = cartao.querySelector('.efeitos-condicao-saude');
        (condicao.efeitos?.length ? condicao.efeitos : [{}]).forEach(efeito => efeitos.appendChild(criarLinhaEfeitoSaude(efeito)));
        cartao.querySelector('.adicionar-efeito-saude').addEventListener('click', () => {
            lerCondicoesSaudeDaTela();
            efeitos.appendChild(criarLinhaEfeitoSaude());
            atualizarCondicoesSaudeDaTela();
        });
        lista.appendChild(cartao);
    });
}

function lerCondicoesSaudeDaTela() {
    const lista = document.getElementById('condicoes-saude-lista');
    if (!lista) return condicoesSaude;
    const anteriores = new Map(condicoesSaude.map(condicao => [condicao.id, condicao]));
    const personalizadas = [...lista.querySelectorAll('.cartao-condicao-saude')].map(cartao => ({
        ...anteriores.get(cartao.dataset.condicaoId),
        id: cartao.dataset.condicaoId,
        nome: cartao.querySelector('.nome-condicao-saude')?.value.trim() || '',
        efeitos: [...cartao.querySelectorAll('.efeitos-condicao-saude > div')].map(linha => ({
            atributo: linha.querySelector('.efeito-saude-atributo')?.value || '',
            valor: Number(linha.querySelector('.efeito-saude-valor')?.value || 0)
        })).filter(efeito => SAUDE_ATRIBUTOS_IDS.includes(efeito.atributo) && Number.isFinite(efeito.valor) && efeito.valor !== 0)
    }));
    const porId = new Map(personalizadas.map(condicao => [condicao.id, condicao]));
    condicoesSaude = condicoesSaude.map(condicao => porId.get(condicao.id) || condicao);
    for (const { estado, campo } of seletoresIntensidadeFicha) {
        const anterior = anteriores.get(estado.id);
        if (campo.checked !== estadoSaudeAtivo(condicoesSaude, estado.id) || anterior?.intensidade) {
            condicoesSaude = ajustarEstadoSaude(condicoesSaude, estado, { ativo: campo.checked });
        }
    }
    return condicoesSaude;
}

function atualizarCondicoesSaudeDaTela() {
    lerCondicoesSaudeDaTela();
    aplicarModificadoresSaude();
    salvarSaudeEmBreve();
}

function carregarCondicoesSaude(condicoes = []) {
    const dados = Array.isArray(condicoes) ? condicoes.filter(Boolean) : [];
    for (const estado of ESTADOS_SAUDE) {
        document.getElementById(estado.campo).checked = estadoSaudeAtivo(dados, estado.id);
    }
    condicoesSaude = dados.map((condicao, indice) => ({
        ...condicao,
        id: String(condicao.id || 'condicao-' + indice + '-' + Date.now()),
        nome: String(condicao.nome || ''),
        ...(condicao.ativo === false ? { ativo: false } : {}),
        efeitos: Array.isArray(condicao.efeitos) ? condicao.efeitos
            .filter(efeito => efeito && SAUDE_ATRIBUTOS_IDS.includes(efeito.atributo))
            .map(efeito => ({ atributo: efeito.atributo, valor: Number(efeito.valor) || 0 })) : []
    }));
    renderizarCondicoesSaude();
}

instalarAjudaCondicao(document.querySelector('#condicoes-saude-painel h4'), document.getElementById('condicoes-saude-lista'));

document.getElementById('adicionar-condicao-saude')?.addEventListener('click', () => {
    lerCondicoesSaudeDaTela();
    condicoesSaude.push({ id: `condicao-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, nome: '', efeitos: [] });
    renderizarCondicoesSaude();
    aplicarModificadoresSaude();
    document.querySelector('.cartao-condicao-saude:last-child .nome-condicao-saude')?.focus();
    agendarAutosave();
});

function calcular() {
    aplicarModificadoresSaude();
}
SAUDE_BASE_IDS.forEach(id => {
    const campo = document.getElementById(id);
    if (campo) {
        campo.addEventListener('focus', () => iniciarEdicaoAtributoComCondicao(id, campo));
        campo.addEventListener('input', () => registrarEdicaoAtributoComCondicao(id, campo));
        campo.addEventListener('blur', () => finalizarEdicaoAtributoComCondicao(id, campo));
    }
});

document.getElementById('btn-enviar-verificacao')?.addEventListener('click', async () => {
    const user = auth.currentUser;
    const status = document.getElementById('verificacao-mestre-status');
    const botao = document.getElementById('btn-enviar-verificacao');
    if (!user || !status || !botao) return;

    botao.disabled = true;
    try {
        await sendEmailVerification(user);
        status.textContent = `Enviamos um link para ${user.email}. Abra o e-mail e clique nele; depois volte e escolha “JÁ CONFIRMEI”.`;
    } catch (erro) {
        console.error('Não foi possível enviar o e-mail de verificação:', erro);
        status.textContent = erro.code === 'auth/too-many-requests'
            ? 'Muitas tentativas. Aguarde um pouco e tente novamente.'
            : `Não foi possível enviar o e-mail (${erro.code || 'erro'}). Confira a configuração de e-mail no Firebase.`;
    } finally {
        botao.disabled = false;
    }
});

document.getElementById('btn-verificar-email')?.addEventListener('click', async () => {
    const user = auth.currentUser;
    const status = document.getElementById('verificacao-mestre-status');
    const botao = document.getElementById('btn-verificar-email');
    if (!user || !status || !botao) return;

    botao.disabled = true;
    try {
        await user.reload();
        if (user.emailVerified) {
            await user.getIdToken(true);
            window.location.reload();
            return;
        }
        status.textContent = 'Ainda não encontramos a confirmação. Abra o link recebido por e-mail e tente novamente.';
    } catch (erro) {
        console.error('Não foi possível verificar o estado do e-mail:', erro);
        status.textContent = 'Não foi possível consultar a confirmação. Tente novamente.';
    } finally {
        botao.disabled = false;
    }
});

// Identifica a origem enquanto o painel ainda está aberto. Links diretos e
// convites devem continuar no cadeado, mesmo se tiverem ?ficha.
function fichaAbertaPeloPainel() {
    if (!fichaSolicitada() || ehConvite()) return false;
    try {
        const origem = window.opener;
        return !!origem && origem.location.origin === window.location.origin
            && origem.location.pathname === window.location.pathname
            && !new URLSearchParams(origem.location.search).has('ficha');
    } catch {
        return false; // Aba de origem inacessível ou de outro domínio.
    }
}
const fecharAbaDaFicha = fichaAbertaPeloPainel();

async function encerrarSessaoParaLogin(audio, fecharAba = false) {
    if (saindoParaLogin) return;
    saindoParaLogin = true;
    // Som de sair na fila; a abertura do relógio desta tela fica sem som
    // (o som dela começa depois do recarregamento), p/ não embolar.
    window.__saindoParaLoginSemSomAbertura = true;
    const somSair = audio ? tocarSomTransicao(audio) : Promise.resolve();
    // Sequência de saída sem flash: primeiro o carregamento do relógio
    // direto (escondendo sistema e cadeado), só depois encerrar a sessão
    // e recarregar — na volta, relógio e então o login estável.
    window.__loginBunkerSegurando = false;
    transicaoSeguradaLogin = null;
    sitePrincipal.classList.add('hidden');
    telaLogin.hidden = true;
    mostrarTransicaoAcesso('Saindo…');
    try { await signOut(auth); } catch (erro) { console.error('Não foi possível encerrar a sessão:', erro); }
    // Não corta o som de sair no recarregamento, com teto p/ não travar
    // a saída em aparelho lento (a tela do relógio já está visível).
    await Promise.race([somSair, new Promise(resolve => setTimeout(resolve, 4500))]);
    if (fecharAba) {
        window.close();
        // Se o navegador impedir o fechamento, não deixe a tela em “Saindo”.
        await new Promise(resolve => setTimeout(resolve, 200));
        if (window.closed) return;
    }
    // URL limpa: sem ?ficha/convite, para não reabrir ficha nem entrar como convidado.
    window.location.replace(window.location.pathname);
}
document.getElementById('btn-sair-verificacao')?.addEventListener('click', () => encerrarSessaoParaLogin());

document.getElementById('btn-sair').onclick = async () => {
    // SAIR encerra a sessão antes de fechar a aba da ficha.
    if (sessaoEditorItem && !await solicitarFechamentoEditorItem()) return;
    await encerrarSessaoParaLogin(audioSairFicha, fecharAbaDaFicha);
};

function parametros() {
    return new URLSearchParams(window.location.search);
}
function ehConvite() {
    return parametros().get('convite') === '1';
}
function fichaSolicitada() {
    return parametros().get('ficha');
}

let pararTemaMesa;
const sonsSobrevivencia=['comer-fome.mp3','beber-sede.mp3','descansar-cansaco.mp3'].map(arquivo=>{
    const som=new Audio();
    som.preload='none';
    som.src=arquivo;
    return som;
});
const somCoracaoPV = new Audio();
somCoracaoPV.preload = 'none';
somCoracaoPV.src = audioCelular ? 'pv-batida-limpa.wav' : 'Coracao_CORACAO_PONTOS_DE_VIDAok.mp3';
somCoracaoPV.volume = 1;
let ganhoCoracaoPV;
function tocarCoracaoPV() {
    if (!somCoracaoPV.paused || somCoracaoPV.muted || !somCoracaoPV.volume) return;
    // No celular a batida já tem margem de pico. Evita amplificar e comprimir de novo.
    if (audioCelular) {
        tocarSom(somCoracaoPV);
        return;
    }
    try {
        if (!ganhoCoracaoPV) {
            const contexto = new (window.AudioContext || window.webkitAudioContext)();
            const fonte = contexto.createMediaElementSource(somCoracaoPV);
            ganhoCoracaoPV = contexto.createGain();
            ganhoCoracaoPV.gain.value = 1.35;
            const limitador = contexto.createDynamicsCompressor();
            limitador.threshold.value = -8;
            limitador.knee.value = 6;
            limitador.ratio.value = 12;
            limitador.attack.value = 0.002;
            limitador.release.value = 0.12;
            fonte.connect(ganhoCoracaoPV).connect(limitador).connect(contexto.destination);
            ganhoCoracaoPV.contexto = contexto;
        }
        ganhoCoracaoPV.contexto.resume();
    } catch {}
    tocarSom(somCoracaoPV);
}
const recibosOuvidos=new Set();
function tocarSobrevivencia(id,i) {
    const audio=sonsSobrevivencia[i];
    if (!id || !audio || recibosOuvidos.has(id)) return;
    recibosOuvidos.add(id);
    if (audio.muted || !audio.volume) return;
    window.FilaSonsTransicao.enfileirar('sobrevivencia-'+id,audio);
}
const sobrevivencia = criarSobrevivencia({
    tocarSobrevivencia,
    db, calcular, confirmar,
    registrar(tx, ref, ficha, mudanca) {
        ajustarCorridaNaFicha(tx, ref, ficha, mudanca);
        monitorarPreviaEntrada(tx, ref.id, ficha, mudanca);
    }
});
function baseIniciativa(ficha) {
    const des = calcularRegrasDaFicha(ficha).destreza.final;
    if (!Number.isFinite(des)) throw Error('Informe a Destreza para calcular a iniciativa.');
    return des - penalidadeIniciativa(ficha.sobrevivencia, sobrevivencia.ativa);
}

onAuthStateChanged(auth, async (user) => {
    sobrevivencia.sair();
    identificarDesempenho(user?.uid);
    pararMunicoes?.();
    municoes.limpar();
    armaduras.limpar();
    pararTemaMesa?.();
    pararTemaMesa = null;
    pararCombateArsenal?.();
    pararCoberturasArsenal?.();
    pararIniciativaMesa?.();
    pararPedidosIniciativa?.();
    pararPainelIniciativa?.();
    combateArsenal = null;
    dialogoTeste.atualizar();
    estacao.hidden = true;
    limparAvisos();
    combateCarregado = false;
    encerramentoPendente = null;
    erroCombate.textContent = '';
    coberturasArsenal.clear();
    encerrarListenersPreviaSaude();
    encerrarControleEntrada();
    document.getElementById('painel-entrada-ficha').hidden = true;
    const email = user?.email?.trim() || '';
    const emailEhDoMestre = email.toLowerCase() === emailMestre.toLowerCase();
    const contaPainel = document.getElementById('painel-email-conta');
    if (contaPainel) {
        const emailJogador = emailEhDoMestre ? '' : email;
        contaPainel.querySelector('span').textContent = emailJogador;
        contaPainel.hidden = !emailJogador;
    }

    if (user) {
        if (emailEhDoMestre && user.emailVerified !== true) {
            contaRadio.entrar(null);
            usuarioAtual = null;
            document.getElementById('campos-login')?.classList.add('hidden');
            document.getElementById('aviso-verificacao-mestre')?.classList.remove('hidden');
            document.getElementById('mensagem-erro')?.classList.add('hidden');
            mostrarLogin();
            return;
        }

        usuarioAtual = user;
        contaRadio.entrar(user, { db, collection, doc, onSnapshot, runTransaction, mestre: emailEhDoMestre });
        // Inicialize uma vez após autenticar, antes de instalar os receptores.
        ambiente ??= criarSoundPads(publicarAmbiente, confirmarAmbiente, atualizarDestinosAmbiente, pararSomAmbiente, ajustarSomAmbiente);
        for (const som of sonsDaSessao) som.preload = 'auto';
        pararMunicoes = onSnapshot(collection(db,'municoesMesa'), { includeMetadataChanges:true }, snapshot => {
            if (usuarioAtual === user && !snapshot.metadata.hasPendingWrites) {
                const docs = snapshot.docs.map(d => d.data());
                municoes.receber(docs);
                armaduras.receber(docs);
            }
        }, () => { municoes.falha(); armaduras.falha(); });
        pararTemaMesa = acompanharTemaMesa(emailEhDoMestre);
        iniciarCombateArsenal(user);
        aplicarVolumeSistema(emailEhDoMestre);
        const fichaId = fichaSolicitada();
        sobrevivencia.iniciar(user, emailEhDoMestre, emailEhDoMestre && !fichaId);
        mostrarTransicaoAcesso(fichaId ? 'Abrindo ficha do personagem…'
            : emailEhDoMestre ? 'Abrindo a Central do Mestre…'
            : 'Abrindo o painel do jogador…');
        rolagemIniciarListener();

        if (user.email) {
            registrarContaJogador(user).catch(erroPerfil => {
                console.error('Não foi possível registrar o perfil da conta:', erroPerfil);
            });
        }

        if (usuarioAtual !== user) return;
        sitePrincipal.classList.remove('hidden');
        await iniciarControleEntrada(user, emailEhDoMestre, fichaId);
        if (usuarioAtual !== user) return;

        if (fichaId) {
            try {
                await abrirRotaFicha(fichaId, ehConvite());
            } catch (erro) {
                console.error('Erro ao abrir a ficha:', erro);
                if (usuarioAtual !== user) return;
                encerrarTransicaoAcesso();
                alert(`Não foi possível carregar a ficha (${erro.code || 'erro'}). Você voltará ao painel.`);
                window.location.href = window.location.pathname;
            } finally {
                if (usuarioAtual === user && (!telaTransicao.hidden || window.__loginBunkerSegurando)) encerrarTransicaoAcesso();
            }
            return;
        }

        try {
            document.getElementById('dashboard-mestre').classList.toggle('hidden', !emailEhDoMestre);
            document.getElementById('dashboard-jogador').classList.toggle('hidden', emailEhDoMestre);
            document.getElementById('area-ficha').classList.add('hidden');
            if (emailEhDoMestre) {
                // Compartilhe apenas as leituras desta abertura. Nenhum cache entre sessões.
                const abertura = {
                    fichas: getDocs(collection(db, 'fichas')),
                    contas: getDocs(collection(db, 'usuarios'))
                };
                iniciarComunicacaoMestre(abertura);
                restaurarPainelCentralMestre?.();
                await carregarDashboardMestre(abertura);
            } else {
                await carregarDashboardJogador();
            }
        } finally {
            if (usuarioAtual === user) {
                encerrarTransicaoAcesso();
                // Na fila: só entra quando a abertura do relógio fecha.
                tocarSomTransicao(audioEntrarPainel);
            }
        }
    } else {
        document.getElementById('campos-login')?.classList.remove('hidden');
        document.getElementById('aviso-verificacao-mestre')?.classList.add('hidden');
        rolagemPararListener();
        commLimparListeners();
        commPararAlerta();
        commMensagemAlerta = null;
        document.getElementById('walkie-led').removeAttribute('data-mensagem-pendente');
        commLidasJogador.clear();
        radioMestre?.reiniciar();
        radioCampanha.reiniciar();
        pararListenerSolicitacoesMestre();
        pararListenerTransferenciasMestre?.();
        pararListenerTransferenciasMestre = null;
        trilhaMestre?.reiniciar();
        cancelarAmbiente?.();
        ambiente?.limpar();
        painelAlertas.limpar();
        alertaFicha.parar();
        radioAoVivoMestre?.reiniciar();
        ultimoArquivoGrandeTrilha = null;
        trilhaJogador?.atualizar(null);
        pararListenerLoot?.();
        pararListenerLoot = null;
        pararImagensFicha?.();
        pararImagensFicha = null;
        fichaRemotaAoVivo = null;
        baseEdicaoFicha = null;
        encerrarHistoricoMovimento?.();
        encerrarHistoricoMovimento = null;

        contaRadio.entrar(null);
        usuarioAtual = null;
        aplicarVolumeSistema(false);
        if (ehConvite() && fichaSolicitada()) {
            mostrarTransicaoAcesso('Conectando como convidado…');
            try {
                await signInAnonymously(auth);
            } catch (e) {
                console.error("Falha no login anônimo:", e);
                mostrarLogin();
                alert(`Não foi possível entrar como convidado (${e.code || 'erro'}): ${e.message}. Verifique se a autenticação anônima está habilitada no Firebase.`);
            }
            return;
        }
        mostrarLogin();
    }
});

const CAMPOS_PREVIA_ENTRADA = {
    proprietarioUid: null, nome: '', tipo: 'jogador', nivel: '', exp: '',
    fotoPersonagem: '', pontosVidaAtual: '', pontosVidaMaximo: '', condicoesSaude: []
};
const HORAS_ENTRADA_SESSAO = 8;
let politicaEntradaFicha = null;
let pararPoliticaEntrada, pararPermissaoEntrada, pararPedidoEntrada, fimEntradaSessao;

function previaEntradaFicha(dados) {
    return Object.fromEntries(Object.entries(CAMPOS_PREVIA_ENTRADA).map(([campo, padrao]) =>
        [campo, Object.hasOwn(dados, campo) ? dados[campo] : padrao]));
}

function gravarPreviaEntrada(transacao, fichaId, dados) {
    transacao.set(doc(db, 'previasFichas', fichaId), previaEntradaFicha(dados));
}

function monitorarPreviaEntrada(transacao, fichaId, atual, alteracoes) {
    if (politicaEntradaFicha === null) return;
    if (!Object.keys(alteracoes).some(campo => Object.hasOwn(CAMPOS_PREVIA_ENTRADA, campo))) return;
    gravarPreviaEntrada(transacao, fichaId, { ...atual, ...alteracoes });
}

function referenciaEntrada(fichaId, uid) {
    return doc(db, 'fichas', fichaId, 'entradas', uid);
}

function referenciaPedidoEntrada(fichaId, uid) {
    return doc(db, 'fichas', fichaId, 'pedidosEntrada', uid);
}

function fimDaSessaoDeEntrada(dados) {
    const inicio = dados?.liberadoEm?.toMillis?.();
    return typeof inicio === 'number' ? inicio + HORAS_ENTRADA_SESSAO * 3600_000 : 0;
}

function entradaFichaValida(dados, agora = Date.now()) {
    return dados?.modo === 'sempre'
        || (dados?.modo === 'sessao' && fimDaSessaoDeEntrada(dados) > agora);
}

function encerrarControleEntrada() {
    pararPoliticaEntrada?.();
    pararPermissaoEntrada?.();
    pararPedidoEntrada?.();
    clearTimeout(fimEntradaSessao);
    pararPoliticaEntrada = pararPermissaoEntrada = pararPedidoEntrada = fimEntradaSessao = null;
    politicaEntradaFicha = null;
}

function revalidarEntradaFicha() {
    desativarAutosave();
    salvarNovamente = false;
    document.getElementById('area-ficha').classList.add('hidden');
    window.location.reload();
}

async function iniciarControleEntrada(user, ehMestre, fichaId) {
    const ref = doc(db, 'configuracoes', 'acessoFichas');
    const retrato = await getDoc(ref).catch(erro => {
        if (erro.code !== 'permission-denied') console.warn('Política de acesso indisponível:', erro);
        return null;
    });
    if (usuarioAtual !== user) return;
    politicaEntradaFicha = retrato ? retrato.data() || {} : null;
    atualizarControlesEntradaMestre();
    if (!retrato) return;
    pararPoliticaEntrada = onSnapshot(ref, snap => {
        if (usuarioAtual !== user) return;
        const exigia = politicaEntradaFicha?.exigirAprovacao === true;
        politicaEntradaFicha = snap.data() || {};
        atualizarControlesEntradaMestre();
        if (ehMestre || exigia === (politicaEntradaFicha.exigirAprovacao === true)) return;
        if (fichaId) revalidarEntradaFicha();
        else void carregarDashboardJogador();
    }, erro => console.warn('Não foi possível acompanhar a política de entrada:', erro));
}

async function consultarPreviaEntrada(fichaId, uid) {
    const consulta = await getDocFromServer(doc(db, 'previasFichas', fichaId)).catch(erro => {
        if (erro.code !== 'permission-denied') throw erro;
        return null;
    });
    if (consulta?.exists()) return consulta;
    if (fichaId !== uid) return null;
    const resultado = await getDocsFromServer(query(collection(db, 'previasFichas'),
        where('proprietarioUid', '==', uid), limit(1)));
    return resultado.docs[0] || null;
}

function mostrarPedidoEntradaFicha(fichaId, nome, user) {
    const painel = document.getElementById('painel-entrada-ficha');
    const mensagem = painel.querySelector('[data-entrada-mensagem]');
    const solicitar = painel.querySelector('[data-entrada-solicitar]');
    const voltar = painel.querySelector('[data-entrada-voltar]');
    const permissao = referenciaEntrada(fichaId, user.uid);
    const pedido = referenciaPedidoEntrada(fichaId, user.uid);
    let liberado = false;
    let carregando = true;
    let aguardando = false;

    painel.hidden = false;
    painel.querySelector('[data-entrada-nome]').textContent = nome || 'O Mestre precisa liberar este acesso.';
    function renderizar() {
        mensagem.textContent = liberado ? 'Acesso liberado pelo Mestre.'
            : aguardando ? 'Pedido enviado. Aguarde a aprovação do Mestre.'
            : 'Peça ao Mestre permissão para abrir a ficha.';
        solicitar.disabled = carregando || (aguardando && !liberado);
        solicitar.textContent = liberado ? 'Abrir ficha' : 'Solicitar acesso';
    }
    renderizar();
    voltar.onclick = () => { window.location.href = window.location.pathname; };
    solicitar.onclick = async () => {
        if (liberado) {
            revalidarEntradaFicha();
            return;
        }
        solicitar.disabled = true;
        try {
            await setDoc(pedido, { status: 'pendente', criadoEm: serverTimestamp() });
            aguardando = true;
            renderizar();
        } catch (erro) {
            console.warn('Falha ao solicitar a abertura:', erro);
            mensagem.textContent = 'Não foi possível enviar o pedido. Tente novamente.';
            solicitar.disabled = false;
        }
    };
    pararPermissaoEntrada = onSnapshot(permissao, snap => {
        liberado = entradaFichaValida(snap.data());
        renderizar();
    }, () => { mensagem.textContent = 'Não foi possível verificar a permissão.'; });
    pararPedidoEntrada = onSnapshot(pedido, snap => {
        carregando = false;
        aguardando = snap.data()?.status === 'pendente';
        renderizar();
    }, () => { mensagem.textContent = 'Não foi possível consultar o pedido.'; });
}

function vigiarEntradaFicha(fichaId, user) {
    pararPermissaoEntrada = onSnapshot(referenciaEntrada(fichaId, user.uid), { includeMetadataChanges: true }, snap => {
        if (usuarioAtual !== user || snap.metadata.fromCache) return;
        clearTimeout(fimEntradaSessao);
        const dados = snap.data();
        if (!entradaFichaValida(dados)) {
            revalidarEntradaFicha();
            return;
        }
        if (dados.modo === 'sessao') {
            fimEntradaSessao = setTimeout(revalidarEntradaFicha, Math.max(0, fimDaSessaoDeEntrada(dados) - Date.now()));
        }
    }, erro => {
        if (erro.code === 'permission-denied' && usuarioAtual === user) revalidarEntradaFicha();
    });
}

function atualizarControlesEntradaMestre() {
    const controles = document.getElementById('gm-controles-entrada');
    if (!controles) return;
    controles.hidden = !commEhMestre() || politicaEntradaFicha === null;
    controles.querySelector('[data-entrada-exigir]').checked = politicaEntradaFicha?.exigirAprovacao === true;
}

async function alterarPoliticaEntradaFicha(exigir) {
    if (!commEhMestre() || usuarioAtual.emailVerified !== true || politicaEntradaFicha === null) return;
    const mestre = usuarioAtual;
    const opcao = document.querySelector('[data-entrada-exigir]');
    const status = document.querySelector('[data-entrada-status]');
    if (exigir && !await confirmar('Exigir aprovação do Mestre antes de abrir qualquer ficha de jogador?')) {
        atualizarControlesEntradaMestre();
        return;
    }
    opcao.disabled = true;
    status.textContent = exigir ? 'Preparando as prévias…' : 'Atualizando o acesso…';
    try {
        if (exigir) {
            const fichas = await getDocsFromServer(collection(db, 'fichas'));
            for (let inicio = 0; inicio < fichas.docs.length; inicio += 10) {
                if (usuarioAtual !== mestre) return;
                const parte = fichas.docs.slice(inicio, inicio + 10);
                await runTransaction(db, async tx => {
                    const atuais = await Promise.all(parte.map(ficha => tx.get(ficha.ref)));
                    for (const atual of atuais) if (atual.exists()) gravarPreviaEntrada(tx, atual.id, atual.data());
                });
            }
        }
        if (usuarioAtual !== mestre) return;
        await setDoc(doc(db, 'configuracoes', 'acessoFichas'), { exigirAprovacao: exigir });
        status.textContent = exigir ? 'Aprovação obrigatória.' : 'Aprovação de entrada desativada.';
    } catch (erro) {
        console.error('Falha ao atualizar a política de entrada:', erro);
        status.textContent = 'Não foi possível atualizar o acesso das fichas.';
        atualizarControlesEntradaMestre();
    } finally {
        opcao.disabled = false;
    }
}

function dadosPermissaoEntrada(modo) {
    return { modo, liberadoEm: modo === 'sessao' ? serverTimestamp() : null };
}

async function definirEntradaFicha(fichaId, uid, modo) {
    if (!commEhMestre() || usuarioAtual.emailVerified !== true) return;
    const lote = writeBatch(db);
    if (modo !== 'recusado') lote.set(referenciaEntrada(fichaId, uid), dadosPermissaoEntrada(modo));
    lote.set(referenciaPedidoEntrada(fichaId, uid),
        { status: modo === 'recusado' ? 'recusado' : modo === 'bloqueado' ? 'revogado' : 'aprovado' }, { merge: true });
    await lote.commit();
}

async function alterarFichaComPrevia(ref, alteracoes) {
    if (politicaEntradaFicha === null) return updateDoc(ref, alteracoes);
    await runTransaction(db, async tx => {
        const atual = await tx.get(ref);
        if (!atual.exists()) throw new Error('Ficha indisponível');
        tx.update(ref, alteracoes);
        monitorarPreviaEntrada(tx, ref.id, atual.data(), alteracoes);
    });
}

function criarControlesEntradaFicha(idFicha, uid) {
    const controles = document.createElement('div');
    controles.className = 'gm-ficha-controle-corpo';
    controles.innerHTML = `<strong>Abertura da ficha</strong>
        <div class="flex flex-wrap gap-2">
            <button type="button" class="btn-verde px-2 py-1" data-modo-entrada="sessao">Liberar por 8 horas</button>
            <button type="button" class="btn-verde px-2 py-1" data-modo-entrada="sempre">Liberar sempre</button>
            <button type="button" class="btn-perigo px-2 py-1" data-modo-entrada="bloqueado">Revogar entrada</button>
        </div><p role="status"></p>`;
    controles.addEventListener('click', async evento => {
        const botao = evento.target.closest('[data-modo-entrada]');
        if (!botao) return;
        const retorno = controles.querySelector('[role="status"]');
        const botoes = [...controles.querySelectorAll('button')];
        botoes.forEach(item => { item.disabled = true; });
        try {
            await definirEntradaFicha(idFicha, uid, botao.dataset.modoEntrada);
            retorno.textContent = botao.dataset.modoEntrada === 'bloqueado' ? 'Entrada revogada.' : 'Permissão atualizada.';
        } catch (erro) {
            console.error('Falha na permissão de entrada:', erro);
            retorno.textContent = 'Não foi possível atualizar a permissão.';
        } finally {
            botoes.forEach(item => { item.disabled = false; });
        }
    });
    return controles;
}

async function abrirRotaFicha(fichaId, veioDeConvite) {
    tocarSomTransicao(audioEntrarFicha);
    fichaAtualId = fichaId;
    const mestreLogado = (usuarioAtual.email || '').trim().toLowerCase() === emailMestre.toLowerCase();
    const user = usuarioAtual;
    const uid = user.uid;
    const entradaProtegida = !mestreLogado && politicaEntradaFicha?.exigirAprovacao === true;
    if (entradaProtegida) {
        const previa = await consultarPreviaEntrada(fichaId, uid);
        const acessoConvidado = !previa && await getDocFromServer(doc(db, 'fichas', fichaId, 'acessos', uid));
        if (previa || acessoConvidado?.exists()) {
            fichaId = previa?.id || fichaId;
            const permissao = await getDocFromServer(referenciaEntrada(fichaId, uid));
            if (usuarioAtual !== user) return;
            if (!entradaFichaValida(permissao.data())) {
                mostrarPedidoEntradaFicha(fichaId, previa?.data()?.nome, user);
                return;
            }
        }
    }
    let ficha;
    let negada = false;
    try {
        const ler = entradaProtegida ? getDocFromServer : getDoc;
        ficha = await ler(doc(db, 'fichas', fichaId));
    } catch (erro) {
        if (erro.code !== 'permission-denied' || mestreLogado) throw erro;
        negada = true;
    }

    if (!ficha?.exists() && !mestreLogado && !entradaProtegida && fichaId === uid) {
        const vinculadas = await getDocs(query(collection(db, 'fichas'), where('proprietarioUid', '==', uid), limit(1)));
        ficha = vinculadas.docs[0];
    }

    let permissao;
    if (ficha?.exists()) {
        if (mestreLogado) {
            modoAcesso = 'mestre';
        } else if (ficha.id === uid || ficha.data().proprietarioUid === uid) {
            modoAcesso = 'dono';
        } else {
            const acesso = await getDoc(doc(db, 'fichas', ficha.id, 'acessos', uid));
            if (acesso.exists()) permissao = acesso.data().permissao === 'editar' ? 'editar' : 'visualizar';
            modoAcesso = permissao ? 'convidado-' + permissao : 'nenhum';
        }
        if (modoAcesso !== 'nenhum') {
            fichaAtualId = ficha.id;
            ehConvidado = Boolean(permissao);
            mostrarAreaFicha();
            if (mestreLogado) document.getElementById('walkie-screen-main').textContent = 'CENTRAL DO MESTRE';
            // A recepção não depende do carregamento das imagens ou do histórico do rádio.
            iniciarRecepcaoAmbiente(ficha, user);
            await carregarFicha(ficha.data());
            aplicarPermissoesNaTela();
            if (modoAcesso !== 'convidado-visualizar') configurarAutosave();
            if (permissao) {
                mostrarBannerConvidado(`Acesso como <b>${permissao === 'editar' ? 'EDITOR' : 'VISUALIZADOR'}</b>.<br><span class="text-sm">Seu UID: ${uid}</span>`);
                monitorarRevogacao(ficha.id);
            }
            if (!mestreLogado && entradaProtegida) vigiarEntradaFicha(ficha.id, user);
            try { iniciarComunicacaoJogador(); }
            catch (erro) { console.error('Não foi possível ativar o rádio da ficha:', erro); }
            return;
        }
    }

    if (veioDeConvite && !mestreLogado) {
        modoAcesso = 'convidado-pendente';
        ehConvidado = true;
        mostrarAreaFicha();
        await verificarSolicitacaoExistente(fichaId);
        return;
    }
    modoAcesso = 'nenhum';
    alert(negada ? 'Você não tem permissão para abrir esta ficha.' : 'Nenhuma ficha disponível para este acesso.');
    window.location.href = window.location.pathname;
}

function monitorarRevogacao(fichaId) {
    if (intervalMonitorRevogacao) clearInterval(intervalMonitorRevogacao);
    intervalMonitorRevogacao = setInterval(async () => {
        try {
            const snap = await getDoc(doc(db, 'fichas', fichaId, 'acessos', usuarioAtual.uid));

            if (!snap.exists()) {
                clearInterval(intervalMonitorRevogacao);
                desativarAutosave();
                document.querySelectorAll('#area-ficha input, #area-ficha textarea').forEach(el => el.disabled = true);
                document.getElementById('btn-salvar-ficha').classList.add('hidden');
                const banner = document.getElementById('banner-convidado');
                if (banner) banner.innerHTML = '<div class="painel-papel p-3 text-[#a81c1c] font-bold text-center rounded">ACESSO REVOGADO — solicite novamente ao mestre.</div>';
                alert('Seu acesso a esta ficha foi revogado pelo mestre.');
                return;
            }

            const novaPermissao = snap.data().permissao || "visualizar";
            const permissaoAtualMapeada = modoAcesso === "convidado-editar" ? "editar" : "visualizar";

            if (novaPermissao !== permissaoAtualMapeada) {
                clearInterval(intervalMonitorRevogacao);
                alert(`O mestre alterou sua permissão para ${novaPermissao.toUpperCase()}. A página será recarregada.`);
                window.location.reload();
            }

        } catch (e) {}
    }, 5000);
}

async function verificarSolicitacaoExistente(fichaId) {
    try {
        const solSnap = await getDoc(doc(db, 'fichas', fichaId, 'solicitacoes', usuarioAtual.uid));
        if (solSnap.exists()) {
            const status = solSnap.data().status;
            if (status === 'recusado' || status === 'revogado') {
                modoAcesso = `convidado-${status}`;
                mostrarTelaSolicitacao(status);
            } else {
                mostrarTelaSolicitacao('pendente');
            }
        } else {
            mostrarTelaSolicitacao('sem-solicitacao');
        }
    } catch (e) {
        console.warn("Não foi possível verificar solicitação:", e);
        mostrarTelaSolicitacao('sem-solicitacao');
    }
}

function mostrarTelaSolicitacao(estado) {
    const area = document.getElementById('area-ficha');
    let painel = document.getElementById('painel-solicitacao');

    if (!painel) {
        painel = document.createElement('div');
        painel.id = 'painel-solicitacao';
        painel.className = 'fixed inset-0 bg-black/90 z-40 flex justify-center items-center p-4';
        area.appendChild(painel);
    }
    painel.classList.remove('hidden');

    if (estado === 'sem-solicitacao') {
        painel.innerHTML = `
            <div class="painel-papel p-6 rounded-lg w-[420px] max-w-full flex flex-col gap-4">
                <h2 class="fonte-titulo text-3xl text-[#111] text-center">ACESSO À FICHA</h2>
                <p class="text-[#111] text-center font-bold">Você está abrindo esta ficha como <b>convidado</b>. É necessário solicitar autorização ao mestre.</p>
                <p class="text-[#111] text-center font-bold">Seu UID: ${usuarioAtual.uid}</p>
                <button id="btn-solicitar-acesso" class="w-full btn-perigo p-3 rounded font-bold">SOLICITAR ACESSO</button>
                <button id="btn-voltar-login" class="w-full btn-metal p-3 rounded font-bold">VOLTAR</button>
            </div>
        `;
        document.getElementById('btn-solicitar-acesso').onclick = () => { tocarSom(audioClique); solicitarAcesso(); };
        document.getElementById('btn-voltar-login').onclick = () => { tocarSomTransicao(audioSairFicha); window.location.href = window.location.pathname; };
    } else if (estado === 'pendente') {
        painel.innerHTML = `
            <div class="painel-papel p-6 rounded-lg w-[420px] max-w-full flex flex-col gap-4">
                <h2 class="fonte-titulo text-3xl text-[#111] text-center">AGUARDANDO APROVAÇÃO</h2>
                <p class="text-[#111] text-center font-bold">Sua solicitação foi enviada ao mestre. Aguarde a aprovação para acessar a ficha.</p>
                <p class="text-[#111] text-center font-bold">Seu UID: ${usuarioAtual.uid}</p>
                <button id="btn-verificar" class="w-full btn-perigo p-3 rounded font-bold">VERIFICAR NOVAMENTE</button>
                <button id="btn-voltar-login" class="w-full btn-metal p-3 rounded font-bold">SAIR</button>
            </div>
        `;
        document.getElementById('btn-verificar').onclick = () => { tocarSom(audioClique); window.location.reload(); };
        document.getElementById('btn-voltar-login').onclick = () => { encerrarSessaoParaLogin(audioSairFicha); };
    } else if (estado === 'recusado') {
        painel.innerHTML = `
            <div class="painel-papel p-6 rounded-lg w-[420px] max-w-full flex flex-col gap-4">
                <h2 class="fonte-titulo text-3xl text-[#111] text-center">ACESSO RECUSADO</h2>
                <p class="text-[#111] text-center font-bold">O mestre recusou sua solicitação de acesso a esta ficha.</p>
                <button id="btn-solicitar-acesso" class="w-full btn-perigo p-3 rounded font-bold">SOLICITAR NOVAMENTE</button>
                <button id="btn-voltar-login" class="w-full btn-metal p-3 rounded font-bold">SAIR</button>
            </div>
        `;
        document.getElementById('btn-solicitar-acesso').onclick = () => { tocarSom(audioClique); solicitarAcesso(); };
        document.getElementById('btn-voltar-login').onclick = () => { encerrarSessaoParaLogin(audioSairFicha); };
    } else if (estado === 'revogado') {
        painel.innerHTML = `
            <div class="painel-papel p-6 rounded-lg w-[420px] max-w-full flex flex-col gap-4">
                <h2 class="fonte-titulo text-3xl text-[#111] text-center">ACESSO REVOGADO</h2>
                <p class="text-[#111] text-center font-bold">O mestre revogou seu acesso. Você pode enviar uma nova solicitação.</p>
                <button id="btn-solicitar-acesso" class="w-full btn-perigo p-3 rounded font-bold">SOLICITAR NOVAMENTE</button>
                <button id="btn-voltar-login" class="w-full btn-metal p-3 rounded font-bold">SAIR</button>
            </div>
        `;
        document.getElementById('btn-solicitar-acesso').onclick = () => { tocarSom(audioClique); solicitarAcesso(); };
        document.getElementById('btn-voltar-login').onclick = () => { encerrarSessaoParaLogin(audioSairFicha); };
    }
}

async function solicitarAcesso() {
    if (!usuarioAtual || !fichaAtualId) return;
    const btn = document.getElementById('btn-solicitar-acesso');
    if (btn) { btn.disabled = true; btn.innerText = "ENVIANDO..."; }
    try {
        await setDoc(doc(db, 'fichas', fichaAtualId, 'solicitacoes', usuarioAtual.uid), {
            uidConvidado: usuarioAtual.uid,
            fichaId: fichaAtualId,
            status: 'pendente',
            criadoEm: new Date().toISOString()
        });
        mostrarTelaSolicitacao('pendente');
    } catch (e) {
        console.error("Erro ao solicitar acesso:", e);
        alert(`Não foi possível enviar a solicitação (${e.code || 'erro'}): ${e.message}`);
        if (btn) { btn.disabled = false; btn.innerText = "SOLICITAR ACESSO"; }
    }
}

function aplicarPermissoesNaTela() {
    const btnSalvar = document.getElementById('btn-salvar-ficha');
    const inputsEditaveis = document.querySelectorAll('#area-ficha input, #area-ficha textarea, [data-saude-intensidade], #condicoes-saude-painel select, #armas-lista select');
    const slots = document.querySelectorAll('#area-ficha .slot-vazio, #area-ficha .foto-personagem');

    if (modoAcesso === "convidado-visualizar") {
        if (btnSalvar) btnSalvar.classList.add('hidden');
        inputsEditaveis.forEach(el => {
            el.disabled = true;
            el.classList.add('opacity-80', 'cursor-not-allowed');
        });
        document.querySelectorAll('#condicoes-saude-painel button:not(.triangulo-saude)').forEach(el => { el.disabled = true; });
        document.querySelectorAll('#armas-lista button, #adicionar-arma-ficha').forEach(el => { el.disabled = true; });
        document.querySelectorAll('#modal-arma-ficha input, #modal-arma-ficha select, #modal-arma-ficha button').forEach(el => { el.disabled = true; });
        slots.forEach(el => { el.onclick = null; el.style.pointerEvents = 'none'; });
        document.getElementById('btn-voltar-painel').classList.add('hidden');
    } else if (modoAcesso === "convidado-editar") {
        document.getElementById('btn-voltar-painel').classList.add('hidden');
        if (btnSalvar) btnSalvar.classList.remove('hidden');
    } else if (modoAcesso === "mestre" || modoAcesso === "dono") {
        document.getElementById('btn-voltar-painel').classList.remove('hidden');
        if (btnSalvar) btnSalvar.classList.remove('hidden');
    }
}

function mostrarBannerConvidado(html) {
    let banner = document.getElementById('banner-convidado');
    if (!banner) {
        banner = document.createElement('div');
        banner.id = 'banner-convidado';
        banner.className = 'max-w-[1500px] mx-auto mt-4 px-3';
        const area = document.getElementById('area-ficha');
        area.insertBefore(banner, area.firstChild);
    }
    banner.innerHTML = `<div class="painel-papel p-3 text-[#111] font-bold text-center rounded">${html}</div>`;
}

function mostrarAreaFicha() {
    encerrarListenersPreviaSaude();
    const conta = document.getElementById('ficha-email-conta');
    if (conta) {
        const email = usuarioAtual?.email?.trim() || '';
        conta.textContent = email;
        conta.hidden = !email;
    }

    document.getElementById('dashboard-jogador').classList.add('hidden');
    document.getElementById('dashboard-mestre').classList.add('hidden');
    document.dispatchEvent(new Event('preparar-radio-ficha'));
    document.getElementById('area-ficha').classList.remove('hidden');
    renderizarIniciativa();
}

let ouvintesAutosave;
function configurarAutosave() {
    if (modoAcesso === "convidado-visualizar") return;
    autosaveHabilitado = true;
    ouvintesAutosave?.abort();
    ouvintesAutosave = new AbortController();
    const opcoes = { signal: ouvintesAutosave.signal };

    let indicador = document.getElementById('indicador-autosave');
    if (!indicador) {
        indicador = document.createElement('div');
        indicador.id = 'indicador-autosave';
        indicador.className = 'fixed bottom-4 right-4 z-50 px-4 py-2 rounded font-bold shadow-lg text-white transition-opacity';
        indicador.style.opacity = '0';
        document.body.appendChild(indicador);
    }

    document.querySelectorAll('#area-ficha input, #area-ficha textarea, #modal-item input, #modal-item textarea, #modal-foto input, #modal-foto textarea').forEach(el => {
        el.addEventListener('input', evento => {
            if (el.closest('#modal-arma-ficha')) return;
            if (evento.detail !== 'barra-pv') tocarSomTecla();
            agendarAutosave();
        }, opcoes);
        el.addEventListener('change', evento => {
            if (evento.detail === 'barra-pv') return;
            // O listener de saúde já agendou o recálculo em 350 ms.
            if ((el.id === 'pv-atual' || el.id === 'pv-maximo') && corridaLocal()) return;
            if (!el.closest('#modal-arma-ficha')) agendarAutosave();
        }, opcoes);
    });

    document.querySelectorAll('#area-ficha .slot-vazio, #area-ficha .foto-personagem').forEach(el => {
        el.addEventListener('click', agendarAutosave, opcoes);
    });
    window.addEventListener('beforeunload', () => {
        if (autosaveHabilitado) salvarFicha({ silencioso: true, semAlerta: true });
    }, opcoes);
}

function desativarAutosave() {
    ouvintesAutosave?.abort();
    autosaveHabilitado = false;
    if (autosaveTimer) { clearTimeout(autosaveTimer); autosaveTimer = null; }
}

function agendarAutosave(espera = DEBOUNCE_AUTOSAVE_MS) {
    if (!autosaveHabilitado) return;
    if (autosaveTimer) clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => salvarFicha({ silencioso: true }), typeof espera === 'number' ? espera : DEBOUNCE_AUTOSAVE_MS);
}

function salvarSaudeEmBreve() {
    if (salvandoEmProgresso) salvarNovamente = true;
    else agendarAutosave(350);
}

let ocultarIndicador;
function mostrarIndicador(texto, cor) {
    clearTimeout(ocultarIndicador);
    const ind = document.getElementById('indicador-autosave');
    if (!ind) return;
    ind.textContent = texto;
    ind.className = `fixed bottom-4 right-4 z-50 px-4 py-2 rounded font-bold shadow-lg text-white transition-opacity ${cor}`;
    ind.style.opacity = '1';
    if (texto.startsWith('Salvo') || texto.startsWith('Erro')) {
        ocultarIndicador = setTimeout(() => { ind.style.opacity = '0'; }, 3000);
    }
}

window.uploadFoto = function(elemento) {
    if (modoAcesso === "convidado-visualizar") return;
    abrirModalFoto(elemento);
};

function abrirModalFoto(elemento) {
    tocarSom(audioClique);
    const imgAtual = elemento.querySelector('img');
    const dadosAtuais = imgAtual ? { img: imgAtual.getAttribute('src') } : {};
    quadradoFotoAtual = elemento;
    inputFotoNome.value = elemento.getAttribute('data-nome-foto') || '';
    inputFotoDesc.value = elemento.getAttribute('data-desc-foto') || '';
    imagemFotoBase64 = dadosAtuais.img || null;
    atualizarPreviewFoto();
    modalFoto.classList.remove('hidden');
    controladorImagemFoto?.abrir();
}

function atualizarPreviewFoto() {
    if (imagemFotoBase64) {
        previewFoto.innerHTML = `<img src="${imagemFotoBase64}" style="width:100%;height:100%;object-fit:cover;object-position:top center;">
            <button id="btn-remover-img-foto" class="absolute top-1 right-1 bg-red-800 text-white rounded-full w-5 h-5 flex items-center justify-center cursor-pointer z-20 text-[10px] font-bold">X</button>`;
        previewFoto.classList.remove('border-dashed');
        previewFoto.classList.add('border-solid');
        document.getElementById('btn-remover-img-foto').onclick = async (e) => {
            e.preventDefault();
            if (!await confirmar('Deseja realmente remover esta foto da edição?')) return;
            imagemFotoBase64 = null;
            atualizarPreviewFoto();
        };
    } else {
        previewFoto.innerHTML = `<i class="fa-solid fa-camera text-2xl mb-1"></i><span class="text-[9px] font-bold text-center leading-tight">SEM IMAGEM</span>`;
        previewFoto.classList.add('border-dashed');
        previewFoto.classList.remove('border-solid');
    }
}

const gridInv = document.getElementById('inventario');
const espacosEl = document.getElementById('espacos');
const pesoEl = document.getElementById('peso-total');
const pesoPersonagemEl = document.getElementById('peso-total-personagem');
const pesoTotalGeralEl = document.getElementById('peso-total-geral');
const pesoCofreEl = document.getElementById('peso-cofre');
const espacosCofreEl = document.getElementById('espacos-cofre');
const pesoPersonagemInput = document.getElementById('peso-personagem');

function calcularPesoCofre(slotIgnorado = null) {
    let total = 0;
    document.querySelectorAll('#cofre-grid .item-adicionado').forEach(item => {
        if (item === slotIgnorado) return;
        const qtd = parseFloat(item.dataset.qtd) || 1;
        const peso = parseFloat((item.dataset.peso || '0').toString().replace(',', '.')) || 0;
        total += qtd * peso;
    });
    return total;
}

let quadradoAtual = null;
let imagemAtualBase64 = null;
let quadradoFotoAtual = null;
let imagemFotoBase64 = null;

let mochilaCapacidade = 0;
let mochilaStatus = false;

function recalcularPesoGeral() {
    let pesoItens = 0;
    document.querySelectorAll('#inventario .item-adicionado').forEach(item => {
        if (item.classList.contains('slot-bloqueado')) return;
        const qtd = parseFloat(item.dataset.qtd) || 1;
        const pesoStr = (item.dataset.peso || "0").toString().replace(',', '.');
        pesoItens += qtd * (parseFloat(pesoStr) || 0);
    });
    if (pesoEl) pesoEl.innerText = pesoItens.toFixed(2);

    const pesoCofre = calcularPesoCofre();
    if (pesoCofreEl) pesoCofreEl.innerText = pesoCofre.toFixed(2);
    if (espacosCofreEl) espacosCofreEl.innerText = document.querySelectorAll('#cofre-grid .item-adicionado').length;

    const registradas = new Set([...document.querySelectorAll('.slot-vazio.item-adicionado[data-item-data]')]
        .map(slot => JSON.parse(slot.dataset.itemData))
        .filter(dados => dados.protecaoInventario)
        .map(dados => dados.protecaoCatalogoId));
    const protecoesSemEspaco = Object.fromEntries(Object.entries(protecoesEquipadas)
        .filter(([, protecao]) => !registradas.has(protecao.itemId)));
    let pesoEquip = pesoDasProtecoes(protecoesSemEspaco, protecoesCatalogo);
    document.querySelectorAll('.slot-vazio.item-adicionado').forEach(item => {
        if (item.id === 'foto-personagem') return;
        if (item.closest('#cofre-grid')) return;
        if (item.id.startsWith('inv-')) return;
        if (item.classList.contains('slot-bloqueado')) return;

        const qtd = parseFloat(item.dataset.qtd) || 1;
        const pesoStr = (item.dataset.peso || "0").toString().replace(',', '.');
        pesoEquip += qtd * (parseFloat(pesoStr) || 0);
    });

    const pesoPers = parseFloat((pesoPersonagemInput?.value || '0').toString().replace(',', '.')) || 0;

    if (pesoPersonagemEl) pesoPersonagemEl.innerText = (pesoPers + pesoEquip).toFixed(2);
    if (pesoTotalGeralEl) pesoTotalGeralEl.innerText = (pesoPers + pesoEquip + pesoItens).toFixed(2);

    if (espacosEl) espacosEl.innerText = document.querySelectorAll('#inventario .item-adicionado').length;
}

if (pesoPersonagemInput) pesoPersonagemInput.addEventListener('input', recalcularPesoGeral);

const modalHTML = `
    <div id="modal-item" class="fixed inset-0 bg-black/80 z-50 flex justify-center items-center p-3 sm:p-4 hidden">
        <div class="painel-papel item-editor p-4 sm:p-6 rounded-lg w-full max-w-[780px] relative overflow-y-auto overscroll-contain" role="dialog" aria-modal="true" aria-labelledby="item-editor-titulo" style="max-height:calc(100vh - 1.5rem);max-height:calc(100dvh - 1.5rem);">
            <h3 id="item-editor-titulo" class="fonte-titulo text-2xl text-[#21170f] border-b border-black/30 pb-2">DADOS DO ITEM</h3>

            <div class="item-editor-corpo">
                <section class="item-editor-secao" aria-label="Dados do item">
                    <label>Nome do item<input type="text" id="modal-nome" class="input-campo"></label>
                    <label>Tipo de munição (opcional)<select id="modal-tipo-municao" class="input-campo"></select></label>
                    <div class="item-editor-medidas">
                        <label>Quantidade<input type="number" id="modal-qtd" value="1" class="input-campo"></label>
                        <label>Peso unitário (kg)<input type="text" id="modal-peso" class="input-campo" inputmode="decimal" placeholder="Ex.: 0,5"></label>
                    </div>
                    <p class="item-editor-peso">Peso total: <span id="modal-peso-total">0.00</span> kg</p>
                    <div id="campos-mochila" class="hidden flex-col gap-2 border-t border-b border-[#3a2517] py-2">
                    <label class="flex flex-col text-sm font-bold text-[#111]">Capacidade (Slots):
                        <select id="modal-mochila-capacidade" class="input-campo p-2">
                            <option value="4">4 Slots</option>
                            <option value="8">8 Slots</option>
                            <option value="12">12 Slots</option>
                            <option value="16">16 Slots</option>
                        </select>
                    </label>
                    <label class="flex items-center gap-2 text-sm font-bold text-[#111] cursor-pointer">
                        <input type="checkbox" id="modal-mochila-ativa" class="w-5 h-5 accent-[#a81c1c]">
                        Mochila Ativa (Habilitar inventário)
                    </label>
                </div>
                    <label>Descrição<textarea id="modal-desc" class="input-campo" rows="3"></textarea></label>
                </section>

                <section class="item-editor-secao" aria-labelledby="item-editor-imagem">
                    <h4 id="item-editor-imagem" class="fonte-titulo text-lg">Imagem do item</h4>
                    <div class="item-editor-arte">
                        <div id="modal-preview" class="w-24 h-24 shrink-0 rounded flex flex-col justify-center items-center relative overflow-hidden text-black/30 border-2 border-dashed border-[#3a2e27] bg-black/10">
                        <i class="fa-solid fa-camera text-2xl mb-1"></i>
                        <span class="text-[9px] font-bold text-center leading-tight">SEM IMAGEM</span>
                    </div>
                        <div class="item-editor-imagem-acoes">
                        <button id="btn-upload" type="button" class="btn-metal p-2 rounded font-bold"><i class="fa-solid fa-camera" aria-hidden="true"></i> Fazer upload</button>
                            <button id="btn-ampliar-imagem-item" type="button" class="btn-metal p-2 rounded font-bold" hidden><i class="fa-solid fa-magnifying-glass-plus" aria-hidden="true"></i> Ver imagem grande</button>
                        </div>
                    </div>
                    <section class="ai-image-generator ai-modal-generator" aria-labelledby="ai-item-title">
                            <h4 id="ai-item-title"><i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i> Ou gerar por IA</h4>
                            <label for="ai-item-prompt">Descrição da imagem <small>(opcional)</small></label>
                            <textarea id="ai-item-prompt" rows="2" maxlength="500" placeholder="Se deixar em branco, usaremos nome e descrição do item."></textarea>
                            <button id="ai-item-generate" type="button" class="ai-image-generate"><i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i> Gerar imagem</button>
                            <p id="ai-item-status" class="ai-image-status" role="status" aria-live="polite"></p>
                            <figure id="ai-item-preview" class="ai-image-preview" hidden>
                                <img id="ai-item-preview-img" alt="Prévia da imagem gerada">
                            </figure>
                            <button id="ai-item-ampliar" type="button" class="btn-metal p-2 rounded font-bold">Ver imagem gerada em tamanho grande</button>
                            <div class="ai-image-actions"><button id="ai-item-use" type="button" disabled>Usar imagem gerada</button><button id="ai-item-download" type="button" disabled>Baixar PNG</button></div>
                        </section>
                </section>
            </div>

            <section id="linha-transferencia-cofre" class="item-editor-secao hidden" aria-label="Mover item dentro da ficha">
                <label for="item-destino-interno">Mover item para</label>
                <div class="item-editor-mover">
                    <select id="item-destino-interno" class="input-campo" aria-describedby="item-destino-status"></select>
                    <button id="btn-transferir-cofre" type="button" class="btn-verde p-2 rounded font-bold" disabled>Mover item</button>
                </div>
                <p id="item-destino-status" class="text-sm leading-snug"></p>
            </section>

            <div id="transferencia-jogador-campos" class="hidden rounded border-2 border-amber-800 bg-amber-50/90 p-3">
                    <label class="flex flex-col gap-1 text-sm font-bold text-[#211b17]">Escolha o personagem que vai receber:
                        <select id="transferencia-jogador-destino" class="input-campo p-2">
                            <option value="">Carregando personagens...</option>
                        </select>
                    </label>
                    <p id="transferencia-item-ajuda" class="mt-1 text-sm leading-snug text-[#3a2517]">O item só será movido depois que o Mestre aprovar. Salve as alterações do item antes de enviar o pedido.</p>
                    <button id="btn-solicitar-transferencia" type="button" class="mt-2 w-full rounded border border-amber-900 bg-amber-800 p-2 font-bold text-white hover:bg-amber-900">SOLICITAR TRANSFERÊNCIA AO MESTRE</button>
                </div>

            <div class="item-editor-acoes">
                <button id="btn-excluir" type="button" class="btn-perigo p-2 rounded font-bold hidden">Excluir</button>
                <button id="btn-cancelar" type="button" class="btn-perigo p-2 rounded font-bold">Cancelar</button>
                <button id="btn-salvar-item" type="button" class="btn-verde p-2 rounded font-bold">SALVAR</button>
            </div>
        </div>
    </div>

    <dialog id="visualizador-imagem-item" aria-labelledby="visualizador-imagem-item-titulo">
        <div class="item-imagem-ampliada">
            <header>
                <h2 id="visualizador-imagem-item-titulo" class="fonte-titulo">Imagem do item</h2>
                <button type="button" class="btn-perigo rounded p-2" data-fechar-imagem autofocus>Fechar <span aria-hidden="true">×</span></button>
            </header>
            <div class="item-imagem-ampliada-area"><img alt=""></div>
            <button type="button" class="btn-metal rounded p-2" data-tamanho-imagem aria-pressed="false">Ver em tamanho original</button>
        </div>
    </dialog>

    <div id="modal-foto" class="fixed inset-0 bg-black/80 z-50 flex justify-center items-center overflow-y-auto p-3 hidden">
        <div class="painel-papel p-4 sm:p-6 rounded-lg w-full max-w-[400px] max-h-[calc(100vh-1.5rem)] overflow-y-auto flex flex-col gap-3 relative overscroll-contain" style="max-height:calc(100vh - 1.5rem);max-height:calc(100dvh - 1.5rem);">
            <h3 class="fonte-titulo text-2xl text-[#111] border-b border-black/30 pb-2 mb-2">FOTO DO PERSONAGEM</h3>
            <div class="flex gap-4">
                <div id="modal-preview-foto" class="w-24 h-32 rounded flex flex-col justify-center items-center relative overflow-hidden text-black/30 border-2 border-dashed border-[#3a2e27] bg-black/10">
                    <i class="fa-solid fa-camera text-2xl mb-1"></i>
                    <span class="text-[9px] font-bold text-center leading-tight">SEM IMAGEM</span>
                </div>
                <div class="flex-1 flex flex-col gap-2">
                    <label class="flex flex-col text-sm font-bold text-[#111]">Nome (opcional):<input type="text" id="modal-foto-nome" class="input-campo p-2" placeholder="Nome do personagem"></label>
                    <button id="btn-upload-foto" type="button" class="btn-metal p-2 rounded font-bold transition text-sm"><i class="fa-solid fa-camera"></i> Fazer upload</button>
                    <section class="ai-image-generator ai-modal-generator" aria-labelledby="ai-foto-title">
                        <h4 id="ai-foto-title"><i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i> Ou gerar por IA</h4>
                        <label for="ai-foto-prompt">Descrição da imagem <small>(opcional)</small></label>
                        <textarea id="ai-foto-prompt" rows="2" maxlength="500" placeholder="Se deixar em branco, usaremos nome e descrição do personagem."></textarea>
                        <button id="ai-foto-generate" type="button" class="ai-image-generate"><i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i> Gerar imagem</button>
                        <p id="ai-foto-status" class="ai-image-status" role="status" aria-live="polite"></p>
                        <figure id="ai-foto-preview" class="ai-image-preview" hidden><img id="ai-foto-preview-img" alt="Prévia da imagem gerada para o personagem"></figure>
                        <div class="ai-image-actions"><button id="ai-foto-use" type="button" disabled>Usar imagem gerada</button><button id="ai-foto-download" type="button" disabled>Baixar PNG</button></div>
                    </section>
                </div>
            </div>
            <label class="flex flex-col text-sm font-bold text-[#111]">Descrição:<textarea id="modal-foto-desc" class="input-campo p-2 resize-none h-16"></textarea></label>
            <div class="flex justify-between mt-2 gap-2">
                <button id="btn-excluir-foto" class="btn-perigo p-2 rounded font-bold flex-1 hidden">Excluir</button>
                <button id="btn-cancelar-foto" class="btn-perigo p-2 rounded font-bold flex-1">Cancelar</button>
                <button id="btn-salvar-foto" class="btn-verde p-2 rounded font-bold flex-1">Salvar</button>
            </div>
        </div>
    </div>
`;
document.body.insertAdjacentHTML('beforeend', modalHTML);

const modal = document.getElementById('modal-item');
new MutationObserver(() => {
    if (modal.classList.contains('hidden')) sincronizarEdicaoFicha();
}).observe(modal, { attributes: true, attributeFilter: ['class'] });
const modalPreview = document.getElementById('modal-preview');
const inputNome = document.getElementById('modal-nome');
const inputTipoMunicao = document.getElementById('modal-tipo-municao');
let pararMunicoes;
const municoes = configurarMunicoes({
    mestre: commEhMestre,
    gerar: entrada => window.gerarLoot('municao', entrada),
    atualizarArsenal() {
        if (armasFicha.length) atualizarBotoesAtaqueArsenal();
    },
    async gravar(chave, dados, anterior) {
        const ref = doc(db, 'municoesMesa', 'tipo-' + encodeURIComponent(chave));
        await runTransaction(db, async tx => {
            const registrado = (await tx.get(ref)).data();
            if (registrado?.dano !== anterior?.dano) throw new Error('O cadastro mudou. Selecione a munição novamente.');
            tx.set(ref, dados);
        });
    }
});
const armaduras = configurarArmaduras({
    mestre: commEhMestre,
    gerar: entrada => window.gerarLoot('armadura', entrada),
    obterOficiais: () => protecoesOficiais,
    atualizarCatalogo: atualizarCatalogoProtecoes,
    async gravar(chave, dados, anteriorDano) {
        const ref = doc(db, 'municoesMesa', 'armadura-' + encodeURIComponent(chave));
        await runTransaction(db, async tx => {
            const registrado = (await tx.get(ref)).data();
            if (registrado?.dano !== anteriorDano) throw new Error('O cadastro mudou. Selecione a armadura novamente.');
            tx.set(ref, dados);
        });
    }
});
function atualizarCatalogoProtecoes() {
    protecoesCatalogo = [...protecoesOficiais, ...armaduras.lista()];
    if (!fichaAtualId || document.getElementById('area-ficha').classList.contains('hidden')) return;
    renderizarProtecoes();
    calcular();
    recalcularPesoGeral();
}
function municaoDaArma(arma) {
    return arma.usaMunicao ? municoes.tipo(arma.tipoMunicao) : null;
}
const danoDaArma = arma => {
    const tipo = municaoDaArma(arma);
    if (tipo && !tipo.personalizada && !tipo.dano) return MODELOS_ARMA[arma.modelo]?.danos[0] || arma.dano;
    return tipo?.dano || arma.dano;
};
const inputQtd = document.getElementById('modal-qtd');
const inputPeso = document.getElementById('modal-peso');
const inputDesc = document.getElementById('modal-desc');
const btnExcluir = document.getElementById('btn-excluir');
const btnCancelar = document.getElementById('btn-cancelar');
const btnSalvarItem = document.getElementById('btn-salvar-item');
const btnTransferirCofre = document.getElementById('btn-transferir-cofre');
const linhaTransferenciaCofre = document.getElementById('linha-transferencia-cofre');
const linhaTransferenciaJogador = document.getElementById('transferencia-jogador-campos');
const inputTransferenciaDestino = document.getElementById('transferencia-jogador-destino');
const btnSolicitarTransferencia = document.getElementById('btn-solicitar-transferencia');
const btnUpload = document.getElementById('btn-upload');
const modalPesoTotalEl = document.getElementById('modal-peso-total');
const promptImagemItem = document.getElementById('ai-item-prompt');
const seletorCapacidadeItem = document.getElementById('modal-mochila-capacidade');
const marcadorMochilaAtiva = document.getElementById('modal-mochila-ativa');
const btnAmpliarImagemItem = document.getElementById('btn-ampliar-imagem-item');
const visualizadorImagemItem = document.getElementById('visualizador-imagem-item');
const imagemAmpliadaItem = visualizadorImagemItem.querySelector('img');
const btnTamanhoImagemItem = visualizadorImagemItem.querySelector('[data-tamanho-imagem]');
let sessaoEditorItem = null;
let voltandoDoEditorItem = false;
let arquivoOriginalItem = null;
let urlImagemAmpliadaItem = null;

function abrirImagemAmpliadaItem(fonte, legenda) {
    if (!fonte || visualizadorImagemItem.open) return;
    urlImagemAmpliadaItem = fonte instanceof Blob ? URL.createObjectURL(fonte) : null;
    imagemAmpliadaItem.src = urlImagemAmpliadaItem || fonte;
    imagemAmpliadaItem.alt = legenda || 'Imagem do item';
    btnTamanhoImagemItem.setAttribute('aria-pressed', 'false');
    btnTamanhoImagemItem.textContent = 'Ver em tamanho original';
    visualizadorImagemItem.showModal();
}

visualizadorImagemItem.querySelector('[data-fechar-imagem]').onclick = () => visualizadorImagemItem.close();
btnTamanhoImagemItem.onclick = () => {
    const original = btnTamanhoImagemItem.getAttribute('aria-pressed') !== 'true';
    btnTamanhoImagemItem.setAttribute('aria-pressed', String(original));
    btnTamanhoImagemItem.textContent = original ? 'Ajustar à tela' : 'Ver em tamanho original';
    visualizadorImagemItem.classList.toggle('item-imagem-tamanho-original', original);
};
visualizadorImagemItem.addEventListener('close', () => {
    imagemAmpliadaItem.removeAttribute('src');
    if (urlImagemAmpliadaItem) URL.revokeObjectURL(urlImagemAmpliadaItem);
    urlImagemAmpliadaItem = null;
    visualizadorImagemItem.classList.remove('item-imagem-tamanho-original');
});
btnAmpliarImagemItem.onclick = () => abrirImagemAmpliadaItem(arquivoOriginalItem || imagemAtualBase64, inputNome.value);
document.getElementById('ai-item-ampliar').onclick = () => {
    abrirImagemAmpliadaItem(controladorImagemItem?.obterOriginal(), inputNome.value || 'Imagem gerada para o item');
};

function dadosEditorItem() {
    return [inputNome.value, inputQtd.value, inputPeso.value, inputDesc.value, inputTipoMunicao.value, seletorCapacidadeItem.value,
        marcadorMochilaAtiva.checked, imagemAtualBase64, promptImagemItem.value];
}

function editorItemTemAlteracoes() {
    return sessaoEditorItem && (controladorImagemItem?.temRascunho()
        || dadosEditorItem().some((valor, indice) => valor !== sessaoEditorItem.inicial[indice]));
}

function editorItemDeveAvisarAoSair() {
    return Boolean(sessaoEditorItem && (window.matchMedia('(max-width: 1023px), (pointer: coarse)').matches
        || editorItemTemAlteracoes()));
}

function protegerSaidaEditorItem(evento) {
    if (!editorItemDeveAvisarAoSair()) return;
    evento.preventDefault();
    evento.returnValue = true;
}

function adicionarEstadoEditorItem() {
    history.pushState({ ...history.state, editorItemAberto: true }, '');
}

function fecharEditorItem() {
    sessaoEditorItem = null;
    arquivoOriginalItem = null;
    controladorImagemItem?.fechar();
    if (visualizadorImagemItem.open) visualizadorImagemItem.close();
    modal.classList.add('hidden');
    window.removeEventListener('beforeunload', protegerSaidaEditorItem);
    if (history.state?.editorItemAberto) {
        voltandoDoEditorItem = true;
        history.back();
    }
    queueMicrotask(sincronizarEdicaoFicha);
}

async function solicitarFechamentoEditorItem() {
    if (editorItemDeveAvisarAoSair() && !await confirmar('Se você sair sem salvar, perderá as configurações!')) return false;
    tocarSom(audioCancelarItem);
    fecharEditorItem();
    return true;
}

window.addEventListener('popstate', async () => {
    voltandoDoEditorItem = false;
    if (!sessaoEditorItem) {
        if (history.state?.editorItemAberto) {
            const { editorItemAberto, ...estado } = history.state;
            history.replaceState(estado, '');
        }
        return;
    }
    if (history.state?.editorItemAberto) return;
    if (visualizadorImagemItem.open) {
        visualizadorImagemItem.close();
        adicionarEstadoEditorItem();
        return;
    }
    if (!await solicitarFechamentoEditorItem()) adicionarEstadoEditorItem();
});
document.addEventListener('keydown', evento => {
    if (evento.key !== 'Escape' || !sessaoEditorItem || visualizadorImagemItem.open) return;
    evento.preventDefault();
    solicitarFechamentoEditorItem();
});

const modalFoto = document.getElementById('modal-foto');
const previewFoto = document.getElementById('modal-preview-foto');
const inputFotoNome = document.getElementById('modal-foto-nome');
const inputFotoDesc = document.getElementById('modal-foto-desc');
const btnExcluirFoto = document.getElementById('btn-excluir-foto');
const btnCancelarFoto = document.getElementById('btn-cancelar-foto');
const btnSalvarFoto = document.getElementById('btn-salvar-foto');
const btnUploadFoto = document.getElementById('btn-upload-foto');

const fotoContainer = document.getElementById('foto-personagem');
if (fotoContainer) {
    fotoContainer.onclick = null;
    fotoContainer.addEventListener('click', (e) => {
        if (e.target.closest('#btn-remover-img-modal')) return;
        window.uploadFoto(fotoContainer);
    });
}

btnCancelarFoto.onclick = () => { tocarSom(audioCancelarItem); modalFoto.classList.add('hidden'); };
btnUploadFoto.onclick = () => {
    window.abrirSeletor((img) => { imagemFotoBase64 = img; atualizarPreviewFoto(); }, LIMITE_UPLOAD_IMAGEM);
};

const controladorImagemItem = configurarGeradorImagemIA('item', {
    contexto: () => contextoImagemDaFicha(quadradoAtual),
    ajudaCotaLocal: 'Cada espaço da Mochila, do Equipamento e do Cofre tem seu próprio limite de 1 tentativa a cada 12 horas.',
    nomeArquivo: 'imagem-item-apocalipse.png',
    descricaoPadrao: () => [inputNome.value, inputDesc.value].filter(Boolean).join('. '),
    preservarResolucao: true,
    aoUsar: (imagem, original) => {
        imagemAtualBase64 = imagem;
        arquivoOriginalItem = original;
        atualizarPreviewModal();
    }
});
const controladorImagemFoto = configurarGeradorImagemIA('foto', {
    perfilImagem: 'retrato',
    contexto: () => ({ fichaId: fichaAtualId, local: 'retrato' }),
    ajudaCotaLocal: 'O retrato tem 1 tentativa a cada 12 horas e usa um saldo separado dos espaços de itens.',
    nomeArquivo: 'retrato-apocalipse.png',
    descricaoPadrao: () => [inputFotoNome.value, inputFotoDesc.value].filter(Boolean).join('. '),
    aoUsar: imagem => { imagemFotoBase64 = imagem; atualizarPreviewFoto(); }
});
function anexarImagemLoot(item, imagem) {
    item.imagem = imagem;
    item.imagemAnexada = true;
    imagemAnexadaLoot.src = imagem;
    imagemAnexadaLoot.hidden = false;
    statusArteLoot.textContent = 'Imagem anexada ao item.';
}

document.getElementById('loot-copiar-descricao').addEventListener('click', async () => {
    const texto = promptLoot.value.trim() || itemLoot?.desc;
    if (!texto) return;
    try {
        await navigator.clipboard.writeText(texto);
        statusArteLoot.textContent = 'Descrição copiada.';
    } catch {
        promptLoot.value = texto;
        promptLoot.focus();
        promptLoot.select();
        statusArteLoot.textContent = 'Descrição selecionada. Use o comando Copiar do seu aparelho.';
    }
});
document.getElementById('loot-anexar-imagem').addEventListener('click', () => {
    const item = itemLoot;
    if (!item || item.enviado || enviandoLoot) return;
    window.abrirSeletor(imagem => {
        if (itemLoot === item && !item.enviado && !enviandoLoot) anexarImagemLoot(item, imagem);
    }, LIMITE_UPLOAD_IMAGEM, true);
});

const controladorImagemLoot = configurarGeradorImagemIA('loot', {
    nomeArquivo: 'imagem-item-apocalipse.png',
    preservarResolucao: true,
    descricaoPadrao: () => itemLoot?.desc || '',
    aoUsar: imagem => {
        if (itemLoot && !itemLoot.enviado && !enviandoLoot) anexarImagemLoot(itemLoot, imagem);
    }
});
btnExcluirFoto.onclick = async () => {
    if (!quadradoFotoAtual || !await confirmar('Deseja realmente excluir a foto do personagem?')) return;
    tocarSom(audioSairPainel);
    quadradoFotoAtual.innerHTML = '<i class="fa-solid fa-camera text-4xl text-black/20 mb-2"></i><span>FOTO DO<br>PERSONAGEM</span><div class="texto-proporcao">PROPORÇÃO IDEAL: 9x16</div>';
    quadradoFotoAtual.removeAttribute('data-nome-foto');
    quadradoFotoAtual.removeAttribute('data-desc-foto');
    modalFoto.classList.add('hidden');
    agendarAutosave();
};
btnSalvarFoto.onclick = () => {
    if (!quadradoFotoAtual) return;
    if (!imagemFotoBase64) return alert("Escolha uma imagem.");
    tocarSom(audioClique);
    quadradoFotoAtual.innerHTML = `<img src="${imagemFotoBase64}" style="width:100%;height:100%;object-fit:cover;object-position:top center;position:absolute;top:0;left:0;z-index:1;pointer-events:none;">`;
    quadradoFotoAtual.setAttribute('data-nome-foto', inputFotoNome.value || '');
    quadradoFotoAtual.setAttribute('data-desc-foto', inputFotoDesc.value || '');
    modalFoto.classList.add('hidden');
    agendarAutosave();
};

function atualizarPreviewModal() {
    btnAmpliarImagemItem.hidden = !imagemAtualBase64;
    if (imagemAtualBase64) {
        modalPreview.innerHTML = `
            <img src="${escaparTextoItem(imagemAtualBase64)}" alt="" style="width:100%;height:100%;object-fit:contain;padding:4px;">
            <button id="btn-remover-img-modal" class="absolute top-1 right-1 bg-red-800 text-white rounded-full w-5 h-5 flex items-center justify-center cursor-pointer z-20 text-[10px] font-bold">X</button>
        `;
        modalPreview.classList.remove('border-dashed');
        modalPreview.classList.add('border-solid');
        document.getElementById('btn-remover-img-modal').onclick = async (e) => {
            e.preventDefault();
            if (!await confirmar('Deseja realmente remover esta imagem da edição?')) return;
            imagemAtualBase64 = null;
            arquivoOriginalItem = null;
            atualizarPreviewModal();
        };
    } else {
        modalPreview.innerHTML = `<i class="fa-solid fa-camera text-2xl mb-1"></i><span class="text-[9px] font-bold text-center leading-tight">SEM IMAGEM</span>`;
        modalPreview.classList.add('border-dashed');
        modalPreview.classList.remove('border-solid');
    }
}

function atualizarPesoTotalModal() {
    const qtd = parseFloat(inputQtd.value) || 0;
    const pesoStr = inputPeso.value.replace(',', '.');
    const pesoUnit = parseFloat(pesoStr) || 0;
    const total = qtd * pesoUnit;
    if (modalPesoTotalEl) {
        modalPesoTotalEl.innerText = total.toFixed(2);
    }
}
if (inputQtd) inputQtd.addEventListener('input', atualizarPesoTotalModal);
if (inputPeso) inputPeso.addEventListener('input', atualizarPesoTotalModal);

function abrirModal(q, dados = null) {
    if (modoAcesso === "convidado-visualizar" || fichaBloqueada || sessaoEditorItem || voltandoDoEditorItem) return;
    tocarSom(audioClique);
    if (dados?.protecaoInventario) {
        document.querySelector('[data-abrigo-tab="equipamento"]').click();
        const painel = document.getElementById('painel-protecoes');
        painel.open = true;
        const cartao = painel.querySelector('[data-protecao-item="' + Number(dados.protecaoCatalogoId) + '"]');
        (cartao || painel).scrollIntoView({ block: 'nearest' });
        cartao?.querySelector('select, button')?.focus({ preventScroll: true });
        return;
    }
    quadradoAtual = q;

    const isCofreItem = Boolean(q.closest('#cofre-grid'));
    const ehSlotDeItem = Boolean(q.closest('#inventario') || isCofreItem || q.hasAttribute('data-original'));
    const podeTransferir = Boolean(dados && ehSlotDeItem);
    linhaTransferenciaCofre.classList.toggle('hidden', !podeTransferir);
    preencherDestinosInternos(q, dados);
    const podeSolicitarTransferencia = podeTransferir && modoAcesso === 'dono' && fichaAtualTipo === 'jogador';
    linhaTransferenciaJogador?.classList.toggle('hidden', !podeSolicitarTransferencia);
    if (inputTransferenciaDestino) inputTransferenciaDestino.value = '';
    atualizarAcaoTransferenciaDestino();
    if (podeSolicitarTransferencia) carregarPersonagensDestinoTransferencia();
    const isMochilaSlot = q.classList.contains('slot-mochila') || ehItemMochila(dados);
    document.getElementById('modal-mochila-capacidade').value = String(dados?.mochilaCapacidade || 16);
    document.getElementById('modal-mochila-ativa').checked = dados?.mochilaAtiva ?? true;
    const camposMochila = document.getElementById('campos-mochila');

    if (isMochilaSlot) {
        camposMochila.classList.remove('hidden');
        camposMochila.classList.add('flex');
    } else {
        camposMochila.classList.add('hidden');
        camposMochila.classList.remove('flex');
    }

    let familia=document.getElementById('item-familia-sv');
    if(!familia){
        familia=document.createElement('select');
        familia.id='item-familia-sv';
        familia.className=inputNome.className;
        familia.setAttribute('aria-label','Família de sobrevivência');
        familia.add(new Option('Sem classificação',''));
        for(const [k,[nome]] of Object.entries(familiasSV))familia.add(new Option(nome,k));
        inputNome.after(familia);
        inputNome.addEventListener('input',()=>{
            if(!familia.dataset.fixa)familia.value=identificarSV(inputNome.value);
        });
    }
    familia.hidden=isMochilaSlot||!sobrevivencia.ativa;
    familia.value=dados?.sv?.familia||identificarSV(dados?.nome)||dados?.familia||'';
    familia.dataset.fixa=dados?.sv||dados?.familia?'1':'';
    familia.disabled=!!familia.dataset.fixa;
    if (dados && dados.nome) {
        inputNome.value = dados.nome;
        municoes.abrirItem(dados.tipoMunicao || '');
        inputQtd.value = dados.qtd;
        inputPeso.value = dados.peso;
        inputDesc.value = dados.desc || "";
        imagemAtualBase64 = dados.img || null;

        btnExcluir.classList.remove('hidden');
        document.querySelector('#modal-item h3').innerText = "EDITAR ITEM" + (isCofreItem ? " · COFRE" : q.closest("#inventario") ? " · MOCHILA" : "");
    } else {
        inputNome.value = ""; inputQtd.value = 1; inputPeso.value = ""; inputDesc.value = ""; municoes.abrirItem('');
        imagemAtualBase64 = null;

        btnExcluir.classList.add('hidden');
        document.querySelector('#modal-item h3').innerText = isMochilaSlot ? "EQUIPAR MOCHILA" : "NOVO ITEM";
    }
    arquivoOriginalItem = null;
    promptImagemItem.value = '';
    sessaoEditorItem = { inicial: dadosEditorItem() };
    adicionarEstadoEditorItem();
    window.addEventListener('beforeunload', protegerSaidaEditorItem);
    atualizarPesoTotalModal();
    atualizarPreviewModal();
    modal.classList.remove('hidden');
    controladorImagemItem?.abrir();
}

btnCancelar.onclick = solicitarFechamentoEditorItem;
btnUpload.onclick = () => {
    const sessao = sessaoEditorItem;
    window.abrirSeletor((img, original) => {
        if (sessao !== sessaoEditorItem) return;
        imagemAtualBase64 = img;
        arquivoOriginalItem = original;
        atualizarPreviewModal();
    }, LIMITE_UPLOAD_IMAGEM, true);
};

btnExcluir.onclick = async () => {
    if (!quadradoAtual) return;
    if (quadradoAtual.dataset.itemData) {
        const dadosItem = JSON.parse(quadradoAtual.dataset.itemData);
        if (dadosItem.tipo === 'mochila' || dadosItem.mochilaCapacidade) {
            const itensNaMochila = Array.from(document.querySelectorAll('#inventario .item-adicionado')).length;
            if (itensNaMochila > 0) {
                alert("Você não pode remover a mochila enquanto houver itens dentro dela! Esvazie a mochila primeiro.");
                return;
            }
        }
    }

    if (!await confirmar('Deseja realmente excluir este item da ficha?')) return;
    tocarSom(audioSairPainel);
    esvaziarSlotItem(quadradoAtual);

    atualizarEstadoMochila();
    recalcularPesoGeral();
    fecharEditorItem();
    agendarAutosave(0);
};

const seletorDestinoInterno = document.getElementById('item-destino-interno');
const statusDestinoInterno = document.getElementById('item-destino-status');

function ehItemMochila(dados) {
    return Boolean(dados?.tipo === 'mochila' || dados?.mochilaCapacidade);
}

function destinosInternos(origem, dados) {
    if (!dados) return [];
    const espacoLivre = slot => !slot.classList.contains('item-adicionado') && !slot.classList.contains('slot-bloqueado');
    const mochilaEquipada = Boolean(origem && origem === encontrarMochilaEquipada());
    const mochilaComItens = mochilaEquipada && Boolean(gridInv?.querySelector('.item-adicionado'));
    const destinos = [];

    if (!origem?.closest('#cofre-grid')) {
        const slot = [...document.querySelectorAll('#cofre-grid .slot-vazio')].find(espacoLivre);
        destinos.push({ id: 'cofre', nome: 'Cofre', slot, motivo: mochilaComItens
            ? 'esvazie a mochila antes de movê-la'
            : slot ? '' : 'sem espaços livres' });
    }
    if (!origem?.closest('#inventario') && !ehItemMochila(dados) && !mochilaEquipada) {
        const slot = [...document.querySelectorAll('#inventario .slot-vazio')].find(espacoLivre);
        destinos.push({ id: 'mochila', nome: 'Minha Mochila', slot, motivo: slot
            ? '' : mochilaStatus ? 'sem espaços livres' : 'equipe e ative uma mochila' });
    }
    if (!mochilaEquipada) {
        for (const slot of document.querySelectorAll('.equip-grid > .slot-vazio[data-abrigo-slot]')) {
            if (slot === origem || slot.classList.contains('slot-mochila') !== ehItemMochila(dados)) continue;
            destinos.push({
                id: 'equipar:' + slot.dataset.abrigoSlot,
                nome: 'Equipamento · ' + slot.dataset.abrigoSlot,
                slot,
                motivo: espacoLivre(slot) ? '' : 'espaço ocupado'
            });
        }
    }
    return destinos;
}

function preencherDestinosInternos(origem, dados, selecionado = '') {
    const destinos = destinosInternos(origem, dados);
    seletorDestinoInterno.replaceChildren(new Option('Selecione um destino', ''));
    for (const destino of destinos) {
        const opcao = new Option(destino.motivo ? destino.nome + ' (' + destino.motivo + ')' : destino.nome, destino.id);
        opcao.disabled = Boolean(destino.motivo);
        seletorDestinoInterno.add(opcao);
    }
    seletorDestinoInterno.value = destinos.some(destino => destino.id === selecionado && !destino.motivo) ? selecionado : '';
    seletorDestinoInterno.disabled = !destinos.some(destino => !destino.motivo);
    btnTransferirCofre.disabled = !seletorDestinoInterno.value;
    statusDestinoInterno.textContent = seletorDestinoInterno.disabled && dados
        ? 'Não há um destino disponível para este item.'
        : 'O item leva a quantidade e o peso indicados acima.';
}

function esvaziarSlotItem(slot) {
    imagensDosSlots.liberar(slot);
    slot.classList.remove('item-adicionado');
    delete slot.dataset.itemData;
    delete slot.dataset.peso;
    delete slot.dataset.qtd;
    if (slot.closest('#inventario, #cofre-grid')) {
        const cor = slot.closest('#inventario') ? 'text-black/20 group-hover:text-red-800' : 'text-white/30 group-hover:text-amber-200';
        slot.innerHTML = '<span class="text-2xl transition-colors ' + cor + '">+</span>';
    } else {
        slot.innerHTML = (slot.dataset.original || '') + '<span class="text-lg text-black/30"><i class="fa-solid fa-upload"></i></span>';
    }
}

function moverItemInternamente(destinoId) {
    if (!quadradoAtual?.dataset.itemData || fichaBloqueada || modoAcesso === 'convidado-visualizar') return;
    const origem = quadradoAtual;
    const dadosAntigos = JSON.parse(origem.dataset.itemData);
    const destino = destinosInternos(origem, dadosAntigos).find(item => item.id === destinoId);
    if (!destino?.slot || destino.motivo) {
        preencherDestinosInternos(origem, dadosAntigos, destinoId);
        statusDestinoInterno.textContent = destino?.motivo
            ? destino.nome + ': ' + destino.motivo + '.' : 'Escolha um destino disponível.';
        return;
    }

    const nome = inputNome.value.trim();
    const qtd = Number(inputQtd.value);
    const pesoUnitario = Number(inputPeso.value.trim().replace(',', '.'));
    if (!nome || !Number.isInteger(qtd) || qtd <= 0 || !inputPeso.value.trim() || !Number.isFinite(pesoUnitario) || pesoUnitario < 0) {
        statusDestinoInterno.textContent = 'Confira o nome, a quantidade e o peso antes de mover o item.';
        return;
    }
    if (destino.id === 'cofre' && calcularPesoCofre() + qtd * pesoUnitario > 100) {
        statusDestinoInterno.textContent = 'O cofre comporta no máximo 100 kg.';
        return;
    }
    if(dadosAntigos.sv && (qtd!==Number(dadosAntigos.qtd??1) ||
        pesoUnitario!==Number(String(dadosAntigos.peso??0).replace(',','.')))){
        statusDestinoInterno.textContent='Mantenha a quantidade e o peso do item ao mover entre espaços.';
        return;
    }
    const dados = { ...dadosAntigos, img: imagemAtualBase64 || '', nome, qtd, peso: String(pesoUnitario), desc: inputDesc.value,
        tipoMunicao: normalizarTipoMunicao(inputTipoMunicao.value) };
    if (ehItemMochila(dados)) {
        dados.tipo = 'mochila';
        dados.mochilaCapacidade = Number(document.getElementById('modal-mochila-capacidade').value);
        dados.mochilaAtiva = document.getElementById('modal-mochila-ativa').checked;
    }
    if (origem.closest('#cofre-grid') && dados.entregaLootId) {

        delete dados.entregaLootId;
    }

    tocarSom(audioEntrarPainel);
    renderizarItem(destino.slot, dados);
    esvaziarSlotItem(origem);
    atualizarEstadoMochila();
    recalcularPesoGeral();
    fecharEditorItem();
    agendarAutosave(0);
}

seletorDestinoInterno.addEventListener('change', () => {
    btnTransferirCofre.disabled = !seletorDestinoInterno.value;
    statusDestinoInterno.textContent = 'O item leva a quantidade e o peso indicados acima.';
});
btnTransferirCofre.onclick = () => moverItemInternamente(seletorDestinoInterno.value);

function transferenciaPosicaoAtual(slot) {
    return slot.closest('#inventario')
        ? { campo: 'itensMochila', posicao: slot.id }
        : { campo: 'itensEquipamento', posicao: slot.getAttribute('data-original') || '' };
}



function atualizarAcaoTransferenciaDestino() {
    const propriaMochila = inputTransferenciaDestino?.value === '__minha_mochila__';
    const ajuda = document.getElementById('transferencia-item-ajuda');
    if (btnSolicitarTransferencia) {
        btnSolicitarTransferencia.textContent = propriaMochila
            ? 'ENVIAR PARA MINHA MOCHILA'
            : 'SOLICITAR TRANSFERÊNCIA AO MESTRE';
    }
    if (ajuda) {
        ajuda.textContent = propriaMochila
            ? 'O item será movido diretamente para sua mochila. Confira a quantidade e o peso antes de continuar.'
            : 'O item só será movido depois que o Mestre aprovar. Salve as alterações do item antes de enviar o pedido.';
    }
}

async function carregarPersonagensDestinoTransferencia() {
    const seletor = inputTransferenciaDestino;
    if (!seletor) return;
    seletor.replaceChildren();
    const opcaoInicial = document.createElement('option');
    opcaoInicial.value = '';
    opcaoInicial.textContent = 'Carregando personagens...';
    seletor.appendChild(opcaoInicial);
    seletor.disabled = true;
    try {
        const snapshot = await getDocs(collection(db, 'personagensPublicos'));
        const personagens = snapshot.docs
            .map(documento => ({ id: documento.id, nome: String(documento.data().nome || '').trim() }))
            .filter(personagem => personagem.nome && personagem.id !== fichaAtualId)
            .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
        seletor.replaceChildren();
        const dadosItemAtual = JSON.parse(quadradoAtual?.dataset.itemData || '{}');
        const podeEnviarParaMochila = Boolean(quadradoAtual?.closest('#cofre-grid'))
            && dadosItemAtual.tipo !== 'mochila' && !dadosItemAtual.mochilaCapacidade;
        const escolha = document.createElement('option');
        escolha.value = podeEnviarParaMochila ? '__minha_mochila__' : '';
        escolha.textContent = podeEnviarParaMochila
            ? 'Enviar para minha Mochila'
            : (personagens.length ? 'Selecione um personagem' : 'Nenhum outro personagem cadastrado');
        seletor.appendChild(escolha);
        personagens.forEach(personagem => {
            const opcao = document.createElement('option');
            opcao.value = personagem.id;
            opcao.dataset.nome = personagem.nome;
            opcao.textContent = personagem.nome;
            seletor.appendChild(opcao);
        });
        atualizarAcaoTransferenciaDestino();
    } catch (erro) {
        console.error('Erro ao carregar personagens destinatários:', erro);
        seletor.replaceChildren();
        const dadosItemAtual = JSON.parse(quadradoAtual?.dataset.itemData || '{}');
        if (quadradoAtual?.closest('#cofre-grid') && dadosItemAtual.tipo !== 'mochila' && !dadosItemAtual.mochilaCapacidade) {
            const opcaoMochila = document.createElement('option');
            opcaoMochila.value = '__minha_mochila__';
            opcaoMochila.textContent = 'Enviar para minha Mochila';
            seletor.appendChild(opcaoMochila);
        }
        const opcaoErro = document.createElement('option');
        opcaoErro.value = '';
        opcaoErro.textContent = 'Não foi possível carregar a lista';
        seletor.appendChild(opcaoErro);
    } finally {
        seletor.disabled = false;
        atualizarAcaoTransferenciaDestino();
    }
}

async function solicitarTransferenciaItemAoMestre() {
    if (modoAcesso !== 'dono' || fichaAtualTipo !== 'jogador' || !usuarioAtual || !fichaAtualId || !quadradoAtual?.dataset.itemData) return;
    if (inputTransferenciaDestino?.value === '__minha_mochila__') {
        if (!quadradoAtual.closest('#cofre-grid')) return;
        moverItemInternamente("mochila");
        return;
    }
    const destinoFichaId = inputTransferenciaDestino?.value || '';
    const opcaoDestino = inputTransferenciaDestino?.selectedOptions?.[0];
    const destinoNome = (opcaoDestino?.dataset.nome || opcaoDestino?.textContent || '').trim();
    if (!destinoFichaId || destinoNome.length < 2) {
        alert('Escolha um personagem da lista para receber o item.');
        inputTransferenciaDestino?.focus();
        return;
    }
    if (destinoFichaId === fichaAtualId) {
        alert('Escolha outro personagem como destinatário.');
        return;
    }
    const { campo, posicao } = transferenciaPosicaoAtual(quadradoAtual);
    if (!posicao) { alert('Não foi possível identificar a posição do item.'); return; }
    const itemNaTela = JSON.parse(quadradoAtual.dataset.itemData);
    if (editorItemTemAlteracoes()) {
        alert('Salve primeiro as alterações do item. Depois, abra-o novamente para pedir a transferência.'); return;
    }
    if ((itemNaTela.tipo === 'mochila' || itemNaTela.mochilaCapacidade) && itemNaTela.mochilaAtiva
        && document.querySelectorAll('#inventario .item-adicionado').length > 0) {
        alert('Esvazie a mochila antes de solicitar a transferência da mochila equipada.'); return;
    }

    const botao = btnSolicitarTransferencia;
    if (botao) { botao.disabled = true; botao.textContent = 'ENVIANDO PEDIDO...'; }
    try {
        const {transferenciaDadosItemEquivalentes}=await import('./repasse-item.js');
        const fichaSnap = await getDoc(doc(db, 'fichas', fichaAtualId));
        if (!fichaSnap.exists()) throw new Error('A ficha de origem não foi encontrada.');
        const ficha = fichaSnap.data();
        const registro = (Array.isArray(ficha[campo]) ? ficha[campo] : []).find(item => item?.posicao === posicao);
        if (!registro?.dados || !transferenciaDadosItemEquivalentes(registro.dados, itemNaTela)) {
            throw new Error('O item salvo mudou. Atualize a ficha e tente novamente.');
        }
        const itemPedido = {};
        ['nome', 'qtd', 'peso', 'desc', 'tipo', 'mochilaCapacidade', 'mochilaAtiva', 'tipoMunicao','goles','familia','reciboItem'].forEach(chave => {
            if (registro.dados[chave] !== undefined) itemPedido[chave] = registro.dados[chave];
        });
        itemPedido.nome = String(itemPedido.nome || '').slice(0, 120);
        itemPedido.qtd = Math.max(1, Math.floor(Number(itemPedido.qtd) || 1));
        itemPedido.peso = String(itemPedido.peso ?? '0');
        itemPedido.desc = String(itemPedido.desc || '').slice(0, 300);

        await addDoc(collection(db, 'transferenciasItens'), {
            remetenteUid: usuarioAtual.uid,
            remetenteNome: String(usuarioAtual.displayName || usuarioAtual.email?.split('@')[0] || 'Jogador').slice(0, 80),
            fichaOrigemId: fichaAtualId,
            fichaOrigemNome: String(ficha.nome || document.getElementById('nome').value || 'Sem nome').slice(0, 100),
            origemCampo: campo,
            origemPosicao: posicao,
            item: itemPedido,
            imagemId: String(registro.imagemId || ''),
            destinatarioNome: destinoNome.slice(0, 100),
            destinatarioFichaId: destinoFichaId,
            status: 'pendente',
            criadoEm: serverTimestamp()
        });
        fecharEditorItem();
        alert('Pedido enviado ao Mestre. O item continuará na sua ficha até a aprovação.');
    } catch (erro) {
        console.error('Erro ao solicitar transferência:', erro);
        alert('Não foi possível enviar o pedido: ' + (erro.message || erro));
    } finally {
        if (botao) botao.disabled = false;
        atualizarAcaoTransferenciaDestino();
    }
}

btnSalvarItem.onclick = () => {
    const nome = inputNome.value;
    const pesoString = inputPeso.value.replace(',', '.');
    const qtd = parseInt(inputQtd.value) || 0;

    const camposMochilaVisiveis = !document.getElementById('campos-mochila').classList.contains('hidden');
    const mochilaCap = camposMochilaVisiveis ? document.getElementById('modal-mochila-capacidade').value : null;
    const mochilaAtiva = camposMochilaVisiveis ? document.getElementById('modal-mochila-ativa').checked : null;

    if (!imagemAtualBase64) return alert("Escolha uma imagem.");
    if (!nome.trim()) return alert("Digite o nome.");
    if (qtd <= 0) return alert("Quantidade > 0.");
    if (inputPeso.value.trim() === "") return alert("Digite o peso.");
    const pesoUnitario = parseFloat(pesoString);
    if (!Number.isFinite(pesoUnitario) || pesoUnitario < 0) return alert("Digite um peso válido.");
    if (quadradoAtual && quadradoAtual.closest('#cofre-grid')) {
        const pesoNovoCofre = calcularPesoCofre(quadradoAtual) + qtd * pesoUnitario;
        if (pesoNovoCofre > 100) return alert("O cofre comporta no máximo 100 kg. O peso atual é " + pesoNovoCofre.toFixed(2) + " kg.");
    }

    tocarSom(audioEntrarPainel);
    const dados = { img: imagemAtualBase64, nome, qtd, peso: pesoString, desc: inputDesc.value };
    const tipoMunicao = normalizarTipoMunicao(inputTipoMunicao.value);
    if (tipoMunicao) dados.tipoMunicao = tipoMunicao;
    const anterior = JSON.parse(quadradoAtual?.dataset.itemData || '{}');
    Object.assign(dados,metadadosSV(anterior));
    const familiaSV=document.getElementById('item-familia-sv');
    if(anterior.sv){
        if(nome!==anterior.nome)return alert('Preserve o nome do item registrado. Cadastre outro item em um espaço livre.');
        if(Number(qtd)!==Number(anterior.qtd??1))return alert('Separe novas unidades em outro espaço para preservar o conteúdo.');
        dados.peso=anterior.peso;
    }else if(familiaSV&&!familiaSV.hidden&&!tipoMunicao){
        const k=identificarSV(nome)||familiaSV.value;
        if(k)dados.familia=k;
    }
    if (anterior.goles != null) dados.goles = anterior.goles;
    if (anterior.entregaLootId) dados.entregaLootId = anterior.entregaLootId;
    const candidata = protecoesCatalogo.find(item =>
        item.id === anterior.protecaoCatalogoId || (protecoesEquipadas[item.id]?.equipada && itemCorrespondeAProtecao(dados, item)));
    if (candidata) dados.protecaoCatalogoId = candidata.id;

    if (camposMochilaVisiveis) {
        dados.tipo = 'mochila';
        dados.mochilaCapacidade = parseInt(mochilaCap);
        dados.mochilaAtiva = mochilaAtiva;
    }

    renderizarItem(quadradoAtual, dados);
    atualizarEstadoMochila();
    recalcularPesoGeral();
    fecharEditorItem();
    agendarAutosave(0);
};

function escaparTextoItem(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, caractere =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[caractere]);
}

function renderizarItem(q, dados, imagemId) {
    if (imagemId !== undefined) imagensDosSlots.carregar(q, imagemId, dados.img);
    const isEquipamento = q.parentElement?.classList.contains('equip-grid');

    const qtd = parseFloat(dados.qtd) || 1;
    const pesoStr = (dados.peso || "0").toString().replace(',', '.');
    const pesoUnit = parseFloat(pesoStr) || 0;
    const pesoTotal = (qtd * pesoUnit).toFixed(2);

    const imagem = dados.img ? `<img src="${escaparTextoItem(dados.img)}" alt="" style="width:100%;height:100%;object-fit:contain;position:absolute;top:0;left:0;padding:4px;z-index:1;">` : '';
    const protecao = dados.protecaoInventario ? protecoesEquipadas[dados.protecaoCatalogoId] : null;
    const referencia = protecoesCatalogo.find(item => item.id === dados.protecaoCatalogoId);
    const pp = dados.protecaoInventario ? `<span data-item-pp="${Number(dados.protecaoCatalogoId)}">${protecao && referencia
        ? protecao.pp + '/' + referencia.pp_max + ' PP' : ''}</span>` : '';

    q.innerHTML = `
        ${isEquipamento ? `<div class="equipamento-imagem">${imagem}</div>` : imagem}
        ${isEquipamento
            ? `<div class="equipamento-legenda">
                <span class="equipamento-legenda-nome" title="${escaparTextoItem(dados.nome)}">${escaparTextoItem(dados.nome)}</span>
                <span class="equipamento-legenda-detalhes"><span>Qtd: ${escaparTextoItem(dados.qtd)}</span><span>${pesoTotal} kg</span>${pp}</span>
            </div>`
            : `<div class="item-legenda opacity-100">
                <span class="item-legenda-nome">${escaparTextoItem(dados.nome)}</span>
                <span class="item-legenda-detalhes">
                    <span>Qtd: ${escaparTextoItem(dados.qtd)}</span>
                    <span aria-hidden="true">•</span>
                    <span>${pesoTotal} kg</span>${pp}
                </span>
            </div>`}
        ${isEquipamento ? '' : `<div class="absolute inset-0 bg-black/80 text-white text-[10px] p-1 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-center items-center pointer-events-none z-20">
            <span class="font-bold mb-1">${dados.protecaoInventario ? 'VER PROTEÇÃO' : 'EDITAR'}</span>
            ${dados.desc ? `<span class="italic text-gray-300 truncate w-full text-center">"${escaparTextoItem(dados.desc)}"</span>` : ''}
        </div>`}
    `;
    q.classList.add('item-adicionado');
    q.dataset.itemData = JSON.stringify(dados);
    q.dataset.peso = dados.peso;
    q.dataset.qtd = dados.qtd;
}

function encontrarMochilaEquipada() {
    const slots = [...document.querySelectorAll('.equip-grid > .slot-vazio.item-adicionado')];
    return slots.find(slot => slot.classList.contains('slot-mochila'))
        || slots.find(slot => ehItemMochila(JSON.parse(slot.dataset.itemData)));
}

function atualizarEstadoMochila() {
    mochilaCapacidade = 0;
    mochilaStatus = false;

    const mochilaEl = encontrarMochilaEquipada();

    if (mochilaEl) {
        const dadosMochila = JSON.parse(mochilaEl.dataset.itemData);
        mochilaCapacidade = parseInt(dadosMochila.mochilaCapacidade) || 0;
        mochilaStatus = dadosMochila.mochilaAtiva;
    }

    const slotsInv = document.querySelectorAll('#inventario .slot-vazio');
    slotsInv.forEach((slot, index) => {
        if (mochilaStatus && index < mochilaCapacidade) {
            slot.classList.remove('slot-bloqueado');
            slot.onclick = () => {
                if (slot.classList.contains('item-adicionado')) abrirModal(slot, JSON.parse(slot.dataset.itemData));
                else abrirModal(slot);
            };
        } else {
            slot.classList.add('slot-bloqueado');
            slot.onclick = null;
        }
    });
}

if (gridInv) {
    for (let i = 0; i < 16; i++) {
        const q = document.createElement('div');
        q.id = `inv-${i}`;
        q.className = 'slot-vazio rounded aspect-square flex flex-col justify-center items-center relative text-center p-1 overflow-hidden group';
        q.innerHTML = '<span class="text-2xl text-black/20 group-hover:text-red-800 transition-colors">+</span>';
        q.onclick = () => {
            if (q.classList.contains('item-adicionado')) abrirModal(q, JSON.parse(q.dataset.itemData));
            else abrirModal(q);
        };
        gridInv.appendChild(q);
    }
}

const slotsEquipamento = document.querySelectorAll('.slot-vazio:not(#inventario .slot-vazio)');
slotsEquipamento.forEach(slot => {
    if (!slot.classList.contains('foto-personagem')) {
        if (!slot.hasAttribute('data-original')) slot.setAttribute('data-original', slot.innerHTML.split('<span')[0]);
        slot.removeAttribute('onclick');
        slot.onclick = () => {
            if (slot.classList.contains('item-adicionado')) abrirModal(slot, JSON.parse(slot.dataset.itemData));
            else abrirModal(slot);
        };
    }
});

async function atualizarTalentoFicha({ id, escolha, manual, removerId }) {
    if (modoAcesso === 'convidado-visualizar' || fichaBloqueada) throw new Error('A ficha está em modo de consulta.');
    const autorUid = usuarioAtual?.uid;
    if (!autorUid || !fichaAtualId) throw new Error('Abra a ficha para editar os talentos.');
    const ref = doc(db, 'fichas', fichaAtualId);
    const historico = doc(collection(ref, 'historicoEdicoes'));
    const compraId = crypto.randomUUID();
    const registrosNaTela = talentosAdquiridos;
    await salvarFicha({ silencioso: true, semAlerta: true });
    if (fichaAtualId !== ref.id || usuarioAtual?.uid !== autorUid) throw new Error('A ficha ativa mudou. Abra a ficha novamente.');
    const { mensagem, atualizados, talentosRestantes } = await runTransaction(db, async tx => {
        const ficha = (await tx.get(ref)).data();
        if (!ficha) throw new Error('Ficha indisponível.');
        if (ficha.edicaoBloqueada && modoAcesso !== 'mestre') throw new Error('A edição desta ficha está bloqueada.');
        const registros = migrarTalentosProtecao(ficha.talentosAdquiridos);
        const idade = Number(ficha.idade);
        const nivel = Number(ficha.nivel);
        let atualizados, mensagem, talentosRestantes;
        if (removerId) {
            const registro = registros.find(item => item.id === removerId);
            if (!registro) throw new Error('Este talento já foi removido.');
            atualizados = removerRegistroTalento(registro, registros);
            const devolvidos = registros.reduce((total, item) => total + item.custo, 0)
                - atualizados.reduce((total, item) => total + item.custo, 0);
            mensagem = (registro.nome || talentosCatalogo.find(item => item.id === registro.talentoId)?.nome || 'Talento') + ' removido. Pontos devolvidos: ' + devolvidos + '.';
        } else if (manual) {
            const nome = manual.nome.trim();
            const custo = Number(manual.custo);
            if (!nome || nome.length > 100 || !Number.isSafeInteger(custo) || custo < 1) throw new Error('Informe um nome e um custo inteiro de pelo menos 1 ponto.');
            const efeitos = manual.efeitos;
            if (efeitos.some(({ atributo, valor }) => !SAUDE_ATRIBUTOS_IDS.includes(atributo) || !Number.isSafeInteger(valor) || valor === 0)) {
                throw new Error('Escolha um atributo e informe um modificador inteiro diferente de zero.');
            }
            const anterior = manual.id ? registros.find(item => item.id === manual.id && item.talentoId === 0) : null;
            if (manual.id && !anterior) throw new Error('O talento manual não está mais disponível.');
            const saldo = saldoPontosTalento(idade, nivel, registros);
            if (saldo === null) throw new Error('Preencha idade e nível da ficha para calcular os pontos.');
            if (saldo + (anterior?.custo || 0) < custo) throw new Error('Pontos de Talento insuficientes.');
            const novo = { id: anterior?.id || compraId, talentoId: 0, nome, custo, nivel: anterior?.nivel ?? nivel, efeitos, outros: manual.outros.trim() };
            if (anterior) {
                atualizados = registros.map(item => item.id === anterior.id ? novo : item);
                mensagem = nome + ' atualizado. Custo total: ' + custo + ' pontos.';
            } else {
                talentosRestantes = talentosManuaisDaFicha(ficha.talentos || []);
                if ((talentosRestantes[manual.indice] || '') !== manual.rascunho) throw new Error('A linha mudou. Reabra o talento para continuar.');
                const { total, ocupados } = ocupacaoTabelaTalentos(talentosRestantes, registros.length);
                if (!manual.rascunho && ocupados >= total) throw new Error('A tabela está cheia. Clique em +Adicionar tabela para abrir espaço.');
                if (manual.indice < talentosRestantes.length) talentosRestantes[manual.indice] = '';
                if (ficha.talentos?.includes(TALENTO_ID_ESQUIVA)) talentosRestantes.push(TALENTO_ID_ESQUIVA);
                atualizados = [...registros, novo];
                mensagem = nome + ' adquirido. Pontos usados: ' + custo + '.';
            }
        } else {
            const talento = talentosCatalogo.find(item => item.id === id);
            const erro = validarCompraTalento({
                talento, catalogo: talentosCatalogo, registros, idade, nivel, escolha,
                atributos: atributosTalentos.map(([id]) => id), protecoes: protecoesCatalogo
            });
            if (erro) throw new Error(erro);
            const { total, ocupados } = ocupacaoTabelaTalentos(talentosManuaisDaFicha(ficha.talentos || []), registros.length);
            if (ocupados >= total) throw new Error('A tabela está cheia. Clique em +Adicionar tabela para abrir espaço.');
            const custo = custoTalento(talento, registros);
            atualizados = [...registros, { id: compraId, talentoId: id, nivel, custo, escolha: escolha ?? '' }];
            mensagem = talento.nome + ' adquirido. Pontos usados: ' + custo + '.';
        }
        // Preserve os registros originais, inclusive os anteriores à separação de Defesa e EPIs.
        const originais = new Map(registros.map((item, i) => [item, ficha.talentosAdquiridos[i]]));
        const alteracoes = { talentosAdquiridos: atualizados.map(item => originais.get(item) ?? item) };
        if (talentosRestantes) alteracoes.talentos = talentosRestantes;
        const campos = [mensagem, ...auditarCalculoSaude(ficha, { ...ficha, ...alteracoes }, Object.keys(alteracoes))];
        tx.update(ref, alteracoes);
        tx.set(historico, { campos, imagens: [], autorUid, quando: serverTimestamp() });
        return { mensagem, atualizados, talentosRestantes };
    });
    if (fichaAtualId === ref.id && usuarioAtual?.uid === autorUid && talentosAdquiridos === registrosNaTela) {
        talentosAdquiridos = atualizados;
        aplicarModificadoresSaude();
    }
    if (talentosRestantes && fichaAtualId === ref.id && usuarioAtual?.uid === autorUid) {
        const locais = editorTalentosManuais.ler();
        if (locais[manual.indice] === manual.rascunho) {
            locais[manual.indice] = '';
            editorTalentosManuais.carregar(talentosManuaisDaFicha(locais));
        }
        baseTalentosManuais = talentosManuaisDaFicha(talentosRestantes);
    }
    if (manual && fichaAtualId === ref.id && usuarioAtual?.uid === autorUid) renderizarTalentosCatalogo();
    return mensagem;
}

const abrirEditorTalentoManual = configurarEditorTalentoManual(
    document.getElementById('editor-talento-manual'), SAUDE_ATRIBUTOS,
    manual => atualizarTalentoFicha({ manual })
);
const editorTalentosManuais = configurarTabelaTalentos(
    document.getElementById('talentos'), document.getElementById('adicionar-talento'), () => agendarAutosave(), abrirEditorTalentoManual
);
editorTalentosManuais.carregar([]);

function talentosManuaisDaFicha(registros) {
    const manuais = registros.filter(nome => typeof nome === 'string' && nome !== TALENTO_ID_ESQUIVA);
    if (manuais.length <= 20) {
        while (manuais.length && manuais.at(-1) === '') manuais.pop();
    }
    return manuais;
}

function carregarTalentosManuais(registros, aoAbrir = false) {
    const editaveis = talentosManuaisDaFicha(registros);
    if (aoAbrir || !mesmaInformacao(editorTalentosManuais.ler(), editaveis)) editorTalentosManuais.carregar(editaveis);
    baseTalentosManuais = editaveis;
    editorTalentosManuais.permitir(fichaRegrasEditavel());
}

const renderizarTalentosCatalogo = configurarPainelTalentos(document.getElementById('talentos-catalogo'), {
    obterDados: () => ({
        catalogo: talentosCatalogo, protecoes: protecoesCatalogo, atributos: atributosTalentos,
        registros: talentosAdquiridos, idade: Number(document.getElementById('idade').value),
        nivel: Number(document.getElementById('nivel').value), erroCatalogo: erroCatalogoRegras,
        editavel: !!fichaAtualId && modoAcesso !== 'convidado-visualizar' && !fichaBloqueada
    }),
    comprar: (id, escolha) => atualizarTalentoFicha({ id, escolha }),
    remover: removerId => atualizarTalentoFicha({ removerId }),
    exibirAdquiridos: editorTalentosManuais.exibirAdquiridos
});
for (const id of ['idade', 'nivel']) document.getElementById(id).addEventListener('input', renderizarTalentosCatalogo);

async function lerCatalogoRegras(arquivo) {
    const resposta = await fetch(arquivo);
    if (!resposta.ok) throw new Error('Catálogo indisponível');
    return resposta.json();
}
const catalogosDaFicha = Promise.all([lerCatalogoRegras('./catalogo-talentos-central.json?v=historia-vidro-1'), lerCatalogoRegras('./catalogo-armaduras-central.json')])
    .then(([talentos, catalogoArmaduras]) => {
        talentosCatalogo = talentos.talentos;
        protecoesOficiais = catalogoArmaduras.itens;
        atualizarCatalogoProtecoes();
        armaduras.preencher();
    }).catch(erro => {
        erroCatalogoRegras = true;
        console.error('Catálogos da ficha:', erro);
    }).finally(() => {
        renderizarTalentosCatalogo();
        if (!fichaAtualId || document.getElementById('area-ficha').classList.contains('hidden')) return;
        calcular();
        recalcularPesoGeral();
    });

function calcularRegrasDaFicha(ficha) {
    const registros = migrarTalentosProtecao(ficha.talentosAdquiridos);
    return calcularSaudeFicha({
        bases: ficha, pvAtual: ficha.pontosVidaAtual, pvMaximo: ficha.pontosVidaMaximo,
        condicoes: filtrarSaude(ficha.condicoesSaude,ficha.perigos,sobrevivencia.perigosAtivos), efeitosTalentos: [...efeitosPermanentesTalentos(registros), ...penalidades(ficha.sobrevivencia, sobrevivencia.ativa), ...efeitosPerigos(ficha.perigos,sobrevivencia.perigosAtivos)],
        efeitosEquipados: efeitosDasProtecoes(ficha.protecoesEquipadas || {}, protecoesCatalogo, registros),
        esquivaAprimorada: possuiEsquivaAprimorada(ficha.talentos || [], registros),
        defesaAprimorada: registros.some(item => item.talentoId === TALENTO_DEFESA_APRIMORADA)
    }).atributos;
}

// Somente a Central pode mudar o total. A ficha continua debitando reações
// em transação, mesmo enquanto outro participante está na vez.
function ajustarCorridaNaFicha(tx, ref, ficha, alteracoes) {
    if (!commEhMestre()) return;
    const corrida = alteracoes.corrida ?? ficha.corrida;
    if (!corrida?.ativa || !combateArsenalAtivo() || corrida.combateId !== combateArsenal.id ||
        !protecoesCatalogo.length || erroCatalogoRegras) return;
    const atual = calcularRegrasDaFicha({ ...ficha, ...alteracoes }).movimentacao.final;
    if (!Number.isFinite(atual)) return;
    const nova = recalcularCorrida(corrida, ficha, atual);
    if (nova.total === corrida.total) return;
    alteracoes.corrida = nova;
    // Movimento convertido em quadrados não pode ficar disponível também fora da corrida.
    if (Math.floor(atual) > ficha.movimentoGasto) {
        alteracoes.movimentoGasto = Math.floor(atual);
        auditarRegraNaTransacao(tx, ref, ['Movimentação adicional convertida em quadrados da corrida.'],
            usuarioAtual.uid, { antes: ficha.movimentoGasto, depois: alteracoes.movimentoGasto });
    }
}

function fichaRegrasEditavel() {
    return !!fichaAtualId && modoAcesso !== 'convidado-visualizar' && !fichaBloqueada;
}

function fichaPermiteAjusteEmJogo(ficha) {
    if (!ficha) throw new Error('Ficha indisponível.');
    if (ficha.edicaoBloqueada && !commEhMestre()) throw new Error('A edição desta ficha está bloqueada.');
}

function debitoQuadrados(ficha, antes, depois) {
    if (!antes || !depois || antes.restantes <= depois.restantes || commEhMestre()) return undefined;
    const maximo = calcularRegrasDaFicha(ficha).movimentacao.final;
    if (recalcularCorrida(antes, ficha, maximo).total !== antes.total) {
        throw new Error('Aguarde a atualização dos quadrados pelo Mestre e tente novamente.');
    }
    return { antes: antes.restantes, depois: depois.restantes };
}

function auditarRegraNaTransacao(tx, ref, campos, autorUid = usuarioAtual.uid, movimento, quadrados) {
    const auditoria = doc(collection(ref, 'historicoEdicoes'));
    const gasto = movimento && movimento.depois > movimento.antes;
    if (gasto) tx.update(ref, { movimentoAuditoriaId: auditoria.id });
    if (quadrados) tx.update(ref, { corridaAuditoriaId: auditoria.id });
    tx.set(auditoria, {
        campos, imagens: [], autorUid, quando: serverTimestamp(),
        ...(gasto ? { movimento } : {}), ...(quadrados ? { quadrados } : {})
    });
}

async function rolarMedicina(ref, tabela, indice, autor, comoMestre = false, salvarAntes = false) {
    if (!autor || autor !== usuarioAtual) throw new Error('Abra a ficha novamente antes de rolar.');
    const refRolagem = doc(collection(db, 'rolagens'));
    const dado = Math.floor(Math.random() * 20) + 1;
    const animacao = rolagemIniciarLocal(refRolagem, {
        remetenteUid: autor.uid, remetenteNome: comoMestre ? 'Mestre' : autor.displayName || 'Jogador',
        expressao: '1d20', dados: [dado], teste: true
    }, ref.id);
    const registrar = async () => {
        if (salvarAntes) await salvarFicha({ silencioso: true, semAlerta: true });
        if (usuarioAtual !== autor || (salvarAntes && fichaAtualId !== ref.id)) throw new Error('A ficha ativa mudou.');
        return runTransaction(db, async tx => {
            const ficha = (await tx.get(ref)).data();
            fichaPermiteAjusteEmJogo(ficha);
            const inteligencia = calcularRegrasDaFicha(ficha).inteligencia.final;
            const teste = resolverTesteMedicina(tabela, indice, ficha.talentosAdquiridos || [], inteligencia, dado);
            const resultado = teste.sucesso ? 'SUCESSO' : 'FALHA';
            const mensagem = `Medicina · ${teste.procedimento} · ${teste.coluna} · INT ${teste.inteligencia} + d20 ${dado} = ${teste.total} · Dificuldade ${teste.dificuldade} · ${resultado}`;
            const temaDados = normalizarPerfilDados(ficha.temaDados);
            const registros = [autor.uid];
            if (comoMestre && ficha.proprietarioUid && ficha.proprietarioUid !== autor.uid) registros.push(ficha.proprietarioUid);
            const registro = {
                remetenteUid: autor.uid,
                remetenteNome: (comoMestre ? 'Mestre' : autor.displayName || autor.email?.split('@')[0] || 'Jogador').slice(0, 80),
                visibilidade: 'privada', allowedUids: registros, dados: [dado],
                expressao: `Medicina: 1d20${teste.inteligencia < 0 ? '' : '+'}${teste.inteligencia} ${resultado}`,
                detalheCalculo: mensagem, total: teste.total, criadoEm: serverTimestamp(),
                fechada: false, fechadaEm: null, fechadaPor: null,
                ...(temaDados === TEMA_DADOS_PADRAO ? {} : { fichaId: ref.id, temaDados })
            };
            tx.set(refRolagem, registro);
            auditarRegraNaTransacao(tx, ref, [mensagem], autor.uid);
            return { registro, mensagem };
        });
    };
    const { mensagem } = await rolagemConfirmarNoServidor(animacao, registrar, resultado => resultado.registro);
    return mensagem;
}

medicinaFicha = criarPainelMedicina(async (tabela, indice) => {
    if (!fichaRegrasEditavel()) throw new Error('A ficha está em modo de consulta.');
    const autor = usuarioAtual;
    const id = fichaAtualId;
    return rolarMedicina(doc(db, 'fichas', id), tabela, indice, autor, commEhMestre(), true);
});
document.getElementById('medicina-ficha').append(medicinaFicha.painel);

async function reporMovimentoFicha(ref) {
    if (!usuarioAtual || erroCatalogoRegras || !protecoesCatalogo.length) throw new Error('Aguarde o catálogo de proteção.');
    const movimentoRef = doc(collection(db, 'movimentosMesa'));
    return runTransaction(db, async tx => {
        const config = (await tx.get(refCombateArsenal())).data();
        if (config?.ativo) throw new Error('Durante o combate, a Movimentação é reposta no início da rodada.');
        const ficha = (await tx.get(ref)).data();
        fichaPermiteAjusteEmJogo(ficha);
        const capacidade = calcularRegrasDaFicha(ficha).movimentacao;
        if (capacidade.final === null) throw new Error('Preencha o Movimento da ficha.');
        const anterior = pontosMovimentoRestantes(capacidade.final, ficha.movimentoGasto);
        tx.update(ref, { movimentoGasto: 0, movimentoReposicaoId: movimentoRef.id, corrida: null });
        tx.set(movimentoRef, {
            fichaId: ref.id, personagem: String(ficha.nome || 'Personagem').slice(0, 120),
            fonte: commEhMestre() ? 'Mestre' : 'Jogador',
            autorUid: usuarioAtual.uid, anterior, restaurado: capacidade.final, quando: serverTimestamp()
        });
        auditarRegraNaTransacao(tx, ref, ['Novo turno · Movimentação ' + anterior + ' → ' + capacidade.final,
            formatarCalculoSaude(capacidade)]);
        return capacidade.final;
    });
}

function iniciarHistoricoMovimento() {
    encerrarHistoricoMovimento?.();
    const usuario = usuarioAtual;
    if (!usuario) return;
    if (commEhMestre()) {
        encerrarHistoricoMovimento = acompanharHistoricoMovimento();
        return;
    }
    let pararHistorico;
    const pararMembro = onSnapshot(doc(db, 'participantesMesa', usuario.uid), retrato => {
        pararHistorico?.();
        pararHistorico = retrato.exists() ? acompanharHistoricoMovimento() : null;
        if (!pararHistorico) limparHistoricoMovimento();
    }, limparHistoricoMovimento);
    encerrarHistoricoMovimento = () => { pararMembro(); pararHistorico?.(); };
}

const painelHistoricoMestre = document.getElementById('reposicoes-mestre');
const botaoLimparReposicoes = document.getElementById('reposicoes-limpar');
const confirmarLimpezaReposicoes = document.getElementById('reposicoes-confirmacao');
const botaoConfirmarReposicoes = document.getElementById('reposicoes-confirmar');
const retornoLimpezaReposicoes = document.getElementById('reposicoes-retorno');
const corteHistoricoMovimento = () => doc(db, 'configuracoes', 'historicoMovimento');
const formatoReposicao = new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
});

function mostrarConfirmacaoReposicoes(mostrar) {
    confirmarLimpezaReposicoes.hidden = !mostrar;
    botaoLimparReposicoes.setAttribute('aria-expanded', String(mostrar));
}

botaoLimparReposicoes.addEventListener('click', () => {
    retornoLimpezaReposicoes.textContent = '';
    mostrarConfirmacaoReposicoes(true);
    document.getElementById('reposicoes-cancelar').focus();
});

document.getElementById('reposicoes-cancelar').addEventListener('click', () => {
    mostrarConfirmacaoReposicoes(false);
    botaoLimparReposicoes.focus();
});

botaoConfirmarReposicoes.addEventListener('click', async () => {
    if (!usuarioAtual || !commEhMestre()) return;
    botaoConfirmarReposicoes.disabled = true;
    try {
        await setDoc(corteHistoricoMovimento(), { limpoEm: serverTimestamp() });
        mostrarConfirmacaoReposicoes(false);
        painelHistoricoMestre.querySelector('summary').focus();
        retornoLimpezaReposicoes.textContent = 'Histórico limpo para toda a mesa.';
    } catch (erro) {
        console.warn('Limpeza das reposições:', erro);
        retornoLimpezaReposicoes.textContent = 'Não foi possível limpar o histórico. Tente novamente.';
    } finally {
        botaoConfirmarReposicoes.disabled = false;
    }
});

function limparHistoricoMovimento() {
    document.querySelectorAll('.reposicoes-mesa:has([data-movimentos-mesa])').forEach(painel => {
        painel.hidden = true;
        painel.open = false;
        painel.querySelector('[data-movimentos-mesa]').replaceChildren();
        painel.querySelector('[data-reposicoes-estado]').textContent = '';
    });
    botaoLimparReposicoes.disabled = true;
    mostrarConfirmacaoReposicoes(false);
    retornoLimpezaReposicoes.textContent = '';
}

function criarLinhaReposicao(dados) {
    const linha = document.createElement('li');
    const personagem = document.createElement('strong');
    personagem.className = 'reposicoes-personagem';
    personagem.textContent = dados.personagem;
    const meta = document.createElement('span');
    meta.className = 'reposicoes-meta';
    const quando = dados.quando?.toDate();
    meta.textContent = dados.fonte + ' · ' + (quando ? formatoReposicao.format(quando) : 'Agora');
    const valores = document.createElement('strong');
    valores.className = 'reposicoes-valores';
    valores.textContent = dados.anterior + ' → ' + dados.restaurado;
    valores.setAttribute('aria-label', 'Movimentação de ' + dados.anterior + ' para ' + dados.restaurado);
    linha.append(personagem, meta, valores);
    return linha;
}

function acompanharHistoricoMovimento() {
    const mestre = commEhMestre();
    const paineis = [...document.querySelectorAll('.reposicoes-mesa:has([data-movimentos-mesa])')].filter(painel =>
        painel !== painelHistoricoMestre || mestre
    );
    function exibir(registros, estado) {
        for (const painel of paineis) {
            painel.hidden = false;
            painel.querySelector('[data-reposicoes-estado]').textContent = estado;
            painel.querySelector('[data-movimentos-mesa]').replaceChildren(...registros.map(criarLinhaReposicao));
        }
        botaoLimparReposicoes.disabled = !mestre || registros.length === 0;
    }
    function indisponivel(erro) {
        console.warn('Histórico de movimentação:', erro);
        exibir([], 'Histórico de reposições indisponível.');
    }
    exibir([], 'Carregando reposições…');
    let pararRegistros;
    const pararCorte = onSnapshot(corteHistoricoMovimento(), corte => {
        if (corte.metadata.hasPendingWrites) return;
        pararRegistros?.();
        const limpoEm = corte.data()?.limpoEm;
        const filtros = limpoEm ? [where('quando', '>', limpoEm)] : [];
        pararRegistros = onSnapshot(
            query(collection(db, 'movimentosMesa'), ...filtros, orderBy('quando', 'desc'), limit(12)),
            retrato => exibir(retrato.docs.map(registro => registro.data()), retrato.empty ? 'Nenhuma reposição registrada.' : ''),
            indisponivel
        );
    }, erro => {
        pararRegistros?.();
        indisponivel(erro);
    });
    return () => { pararCorte(); pararRegistros?.(); limparHistoricoMovimento(); };
}

const TIPOS_INSPIRACAO = new Map([
    ['tecnica', { id: 90, nome: 'Inspiração Técnica', custo: 2 }],
    ['tatica', { id: 91, nome: 'Inspiração Tática', custo: 3 }]
]);

const painelInspiracao = document.getElementById('inspiracao-ficha');
const tiposInspiracao = document.getElementById('inspiracao-tipo');
const alvoInspiracao = document.getElementById('inspiracao-alvo');
const statusInspiracao = document.getElementById('inspiracao-status');
painelInspiracao.addEventListener('toggle', async () => {
    if (!painelInspiracao.open || !usuarioAtual || !fichaAtualId) return;
    try {
        const personagens = await getDocs(collection(db, 'personagensPublicos'));
        const aliados = personagens.docs.filter(personagem => personagem.id !== fichaAtualId)
            .sort((a, b) => a.data().nome.localeCompare(b.data().nome, 'pt-BR'));
        alvoInspiracao.replaceChildren(new Option('Escolha um aliado', ''), ...aliados.map(aliado => new Option(aliado.data().nome, aliado.id)));
    } catch (erro) {
        statusInspiracao.textContent = 'Não foi possível listar os aliados.';
    }
});

document.getElementById('inspiracao-enviar').addEventListener('click', async evento => {
    if (!fichaRegrasEditavel() || !usuarioAtual || !tiposInspiracao.value || !alvoInspiracao.value) return;
    const botao = evento.currentTarget;
    const tipo = tiposInspiracao.value;
    const regra = TIPOS_INSPIRACAO.get(tipo);
    const nomeAlvo = alvoInspiracao.selectedOptions[0].text;
    const origem = doc(db, 'fichas', fichaAtualId);
    const destino = doc(db, 'fichas', alvoInspiracao.value, 'inspiracoes', tipo);
    const vezInspiracao = corridaLocal() ? marcaDaVez(iniciativaMesa, origem.id) : '';
    botao.disabled = true;
    try {
        if (corridaLocal()) await salvarFicha({ silencioso: true, semAlerta: true, exigirGravacao: true });
        if (fichaAtualId !== origem.id) throw new Error('A ficha ativa mudou.');
        await runTransaction(db, async tx => {
            const ficha = (await tx.get(origem)).data();
            const pendente = await tx.get(destino);
            fichaPermiteAjusteEmJogo(ficha);
            if (pendente.exists()) throw new Error('Este aliado já tem uma inspiração desse tipo para usar.');
            if (!(ficha.talentosAdquiridos || []).some(item => item.talentoId === regra.id)) throw new Error('Adquira ' + regra.nome + ' primeiro.');
            const calculo = calcularRegrasDaFicha(ficha);
            const combate = (await tx.get(refCombateArsenal())).data();
            const fase = combate?.ativo ? lerOrdemDeIniciativa((await tx.get(refElencoArsenal(combate.id))).data()?.iniciativa) : null;
            conferirVez(fase, origem.id, vezInspiracao);
            const corrida = combate?.ativo ? corridaAtiva(ficha, combate.id, fase?.rodada) : null;
            const disponivel = saldoParaAcao(corrida, pontosMovimentoRestantes(calculo.movimentacao.final, ficha.movimentoGasto));
            const gasto = gastoInspiracao(corrida, disponivel, ficha.movimentoGasto || 0, regra.custo);
            const mensagem = regra.nome + ' para ' + nomeAlvo + (corrida ? ' · Quadrados ' : ' · Movimento ') + disponivel + ' → ' + (disponivel - regra.custo);
            tx.update(origem, gasto);
            tx.set(destino, { origem: origem.id, autorUid: usuarioAtual.uid, criadoEm: serverTimestamp() });
            auditarRegraNaTransacao(tx, origem, [mensagem], usuarioAtual.uid,
                corrida ? undefined : { antes: ficha.movimentoGasto || 0, depois: gasto.movimentoGasto },
                debitoQuadrados(ficha, corrida, gasto.corrida));
        });
        statusInspiracao.textContent = regra.nome + ' enviada para ' + nomeAlvo + '.';
    } catch (erro) {
        statusInspiracao.textContent = erro.message;
    } finally {
        botao.disabled = false;
    }
});

async function alterarProtecaoFicha(acao, id, dano) {
    if (!fichaRegrasEditavel() || !usuarioAtual || !protecoesCatalogo.length) throw new Error('Proteções indisponíveis para edição.');
    const ref = doc(db, 'fichas', fichaAtualId);
    const item = protecoesCatalogo.find(item => item.id === id);
    if (!item) throw new Error('Escolha uma proteção.');
    const autor = usuarioAtual;
    const mestre = modoAcesso === 'mestre';
    const dado = acao === 'defesa' ? 1 + Math.floor(Math.random() * 100) : null;
    const rolagemRef = dado === null ? null : doc(collection(db, 'rolagens'));
    const animacao = rolagemRef && rolagemIniciarLocal(rolagemRef, {
        remetenteUid: autor.uid, remetenteNome: mestre ? 'Mestre' : autor.displayName || 'Jogador',
        expressao: '1d100', dados: [dado], teste: true
    }, ref.id);
    const registrar = async () => {
        await salvarFicha({ silencioso: true, semAlerta: true });
        if (fichaAtualId !== ref.id || usuarioAtual !== autor) throw new Error('A ficha ativa mudou. Abra a ficha novamente.');
        return runTransaction(db, async tx => {
            const ficha = (await tx.get(ref)).data();
            fichaPermiteAjusteEmJogo(ficha);
            const protecoes = { ...ficha.protecoesEquipadas };
            const existente = protecoes[id];
            const alteracoes = { protecoesEquipadas: protecoes };
            let mensagem;
            let rolagem = null;
            if (acao === 'equipar') {
                const area = areaProtecao(item);
                if (existente?.equipada) throw new Error('Esta proteção já está equipada.');
                const outra = Object.values(protecoes).find(atual => atual.equipada && areaProtecao(protecoesCatalogo.find(opcao => opcao.id === atual.itemId) || atual.itemId) === area);
                if (outra) throw new Error('Desequipe a proteção da área “' + area + '” primeiro.');
                protecoes[id] = { itemId: id, pp: existente?.pp ?? item.pp_max, equipada: true };
                mensagem = item.nome + ' equipado. PP ' + protecoes[id].pp + '/' + item.pp_max + '.';
            } else if (acao === 'desequipar') {
                if (!existente?.equipada) throw new Error('A proteção já está fora de uso.');
                protecoes[id] = { ...existente, equipada: false };
                for (const campo of ['itensEquipamento', 'itensMochila']) {
                    if (Array.isArray(ficha[campo])) {
                        alteracoes[campo] = ficha[campo].filter(entrada => !itemCorrespondeAProtecao(entrada?.dados, item));
                    }
                }
                mensagem = item.nome + ' removido. Escolha-o no catálogo para equipar novamente.';
            } else if (acao === 'reparar') {
                if (!existente?.equipada) throw new Error('Equipe a proteção para restaurar seus PP.');
                protecoes[id] = { ...existente, pp: item.pp_max };
                mensagem = item.nome + ' reparado. PP ' + existente.pp + ' → ' + item.pp_max + '.';
            } else if (acao === 'dano-pp') {
                if (!existente?.equipada) throw new Error('Escolha uma proteção equipada.');
                const ppFinal = calcularPPDepoisDoDano(existente.pp, dano);
                protecoes[id] = { ...existente, pp: ppFinal };
                mensagem = item.nome + ' · Dano direto aos PP: ' + (existente.pp - ppFinal) +
                    ' · PP ' + existente.pp + ' → ' + ppFinal + '.' +
                    (ppFinal === 0 ? ' Proteção inutilizável.' : '');
            } else {
                if (!existente?.equipada) throw new Error('Escolha uma proteção equipada.');
                const calculo = calcularRegrasDaFicha(ficha);
                const combate = (await tx.get(refCombateArsenal())).data();
                const fase = combate?.ativo ? (await tx.get(refElencoArsenal(combate.id))).data()?.iniciativa : null;
                if (fase && (!fase.rodada || !fichaEmEntrada(fase, ref.id))) throw new Error('Aguarde a entrada da ficha na rodada.');
                const naSurpresa = fase?.rodada === 1 && fichaEmEntrada(fase, ref.id)?.surpreendido;
                const defesaNaSurpresa = ficha.combateMovimentoId === combate?.id ? ficha.defesaNaSurpresa || 0 : 0;
                const corrida = !naSurpresa && combate?.ativo ? corridaAtiva(ficha, combate.id, fase?.rodada) : null;
                const disponivel = corrida ? corrida.restantes
                    : pontosMovimentoRestantes(calculo.movimentacao.final, naSurpresa ? defesaNaSurpresa : ficha.movimentoGasto);
                const gasto = corrida ? null : custoMovimentacao({ maximo: calculo.movimentacao.final, gastos: ficha.movimentoGasto || 0,
                    custo: 2, rodada: fase?.rodada, surpreendido: naSurpresa, acao: 'defesa', defesaNaSurpresa });
                const corridaDepois = corrida ? descontarDaCorrida(corrida, 2, 'Teste de Defesa') : null;
                const pv = String(ficha.pontosVidaAtual ?? '').trim() ? Number(ficha.pontosVidaAtual) : null;
                const resultado = resolverTesteDefesa({
                    chance: calculo.defesa.final, dado, dano, pp: existente.pp, pv, movimento: disponivel
                });
                if (dano > 0) {
                    protecoes[id] = { ...existente, pp: resultado.ppFinal };
                    alteracoes.pontosVidaAtual = String(resultado.pvFinal);
                } else {
                    delete alteracoes.protecoesEquipadas;
                }
                if (naSurpresa) {
                    alteracoes.defesaNaSurpresa = gasto.defesaNaSurpresa;
                    alteracoes.combateMovimentoId = combate.id;
                    alteracoes.defesaNaSurpresaRolagemId = rolagemRef.id;
                } else if (corrida) {
                    alteracoes.corrida = corridaDepois;
                } else {
                    alteracoes.movimentoGasto = gasto.gastos;
                }
                const impacto = dano > 0 ? 'Dano ' + dano + ' · PP ' + existente.pp + ' → ' + resultado.ppFinal +
                    ' · PV ' + pv + ' → ' + resultado.pvFinal : 'Sem aplicação de dano';
                mensagem = 'Teste de Defesa · ' + item.nome + ' · ' + (resultado.sucesso ? 'Sucesso' : 'Falha') +
                    ' · D100 ' + dado + ' contra ' + calculo.defesa.final.toLocaleString('pt-BR') + '% · ' +
                    impacto + (naSurpresa ? ' · Desconto na próxima rodada: ' + gasto.defesaNaSurpresa :
                        corrida ? ' · Correndo · Quadrados ' + disponivel + ' → ' + (disponivel - 2)
                        : ' · Movimento ' + disponivel + ' → ' + (disponivel - 2)) + '.';
                const chance = Math.min(100, Math.max(0, Math.floor(calculo.defesa.final)));
                const temaDados = normalizarPerfilDados(ficha.temaDados);
                rolagem = {
                    remetenteUid: autor.uid,
                    remetenteNome: (mestre ? 'Mestre' : autor.displayName || autor.email?.split('@')[0] || 'Jogador').slice(0, 80),
                    visibilidade: 'privada',
                    allowedUids: [autor.uid],
                    dados: [dado],
                    expressao: `DEF ${chance}%=${chance} ${resultado.sucesso ? 'SUCESSO' : 'FALHA'} 1d100`,
                    detalheCalculo: mensagem,
                    total: dado,
                    criadoEm: serverTimestamp(),
                    fechada: false,
                    fechadaEm: null,
                    fechadaPor: null,
                    ...(temaDados === TEMA_DADOS_PADRAO ? {} : { fichaId: ref.id, temaDados })
                };
                tx.set(rolagemRef, rolagem);
            }
            ajustarCorridaNaFicha(tx, ref, ficha, alteracoes);
            const calculos = auditarCalculoSaude(ficha, { ...ficha, ...alteracoes }, Object.keys(alteracoes));
            tx.update(ref, alteracoes);
            if ('pontosVidaAtual' in alteracoes) monitorarPreviaEntrada(tx, ref.id, ficha, alteracoes);
            auditarRegraNaTransacao(tx, ref, [mensagem, ...calculos], autor.uid, !alteracoes.corrida && 'movimentoGasto' in alteracoes
                ? { antes: ficha.movimentoGasto || 0, depois: alteracoes.movimentoGasto } : undefined,
                debitoQuadrados(ficha, ficha.corrida, alteracoes.corrida));
            return { mensagem, rolagem, protecao: protecoes[id] };
        });
    };
    const { mensagem, protecao } = await (animacao
        ? rolagemConfirmarNoServidor(animacao, registrar, resultado => resultado.rolagem) : registrar());
    if (fichaAtualId === ref.id && usuarioAtual?.uid === autor.uid) {
        protecoesEquipadas = { ...protecoesEquipadas, [id]: protecao };
        if (acao === 'desequipar') removerRepresentacoesProtecao(item);
        aplicarModificadoresSaude();
        recalcularPesoGeral();
    }
    return mensagem;
}

const renderizarProtecoes = configurarPainelProtecoes(
    document.getElementById('painel-protecoes'), document.getElementById('teste-defesa-ficha'), {
    obterDados: () => ({
        catalogo: protecoesCatalogo, protecoes: protecoesEquipadas,
        editavel: fichaRegrasEditavel(), mestre: modoAcesso === 'mestre',
        motivoRodada: motivoAguardarRodada(iniciativaMesa, fichaAtualId),
        movimento: saldoParaAcao(corridaLocal(), pontosMovimentoRestantes(calculosSaudeAtuais.movimentacao?.final, movimentoGasto)),
        correndo: Boolean(corridaLocal()),
        chance: calculosSaudeAtuais.defesa?.final ?? null,
        naSurpresa: combateArsenalAtivo() && iniciativaMesa?.rodada === 1 &&
            Boolean(fichaEmEntrada(iniciativaMesa, fichaAtualId)?.surpreendido),
        defesaNaSurpresa: fichaRemotaAoVivo?.combateMovimentoId === combateArsenal?.id
            ? fichaRemotaAoVivo?.defesaNaSurpresa || 0 : 0,
        maximoMovimento: calculosSaudeAtuais.movimentacao?.final
    }),
    equipar: id => alterarProtecaoFicha('equipar', id),
    desequipar: id => alterarProtecaoFicha('desequipar', id),
    reparar: id => alterarProtecaoFicha('reparar', id),
    localDaProtecao, destinosDaProtecao, mover: moverProtecaoFicha,
    descontar: (id, dano) => alterarProtecaoFicha('dano-pp', id, dano),
    defender: (id, dano) => alterarProtecaoFicha('defesa', id, dano)
});

const ESPACOS_DE_PROTECAO = {
    cabeça: ['CABEÇA'], face: ['FACE'], colete: ['COLETE'], roupa: ['ROUPA'], pernas: ['ROUPA'],
    articulações: ['ROUPA'], pés: ['BOTAS'], mãos: ['MÃO PRINCIPAL', 'MÃO SECUNDÁRIA'],
    escudo: ['MÃO PRINCIPAL', 'MÃO SECUNDÁRIA']
};

function slotsDoInventario() {
    return [...document.querySelectorAll('.equip-grid > .slot-vazio, #inventario > .slot-vazio, #cofre-grid > .slot-vazio')];
}

function chaveDoSlot(slot) {
    if (slot.closest('#inventario')) return { campo: 'itensMochila', posicao: slot.id };
    return { campo: 'itensEquipamento', posicao: slot.dataset.original };
}

function localDaProtecao(item) {
    const encontrados = slotsDoInventario().filter(slot => slot.dataset.itemData &&
        itemCorrespondeAProtecao(JSON.parse(slot.dataset.itemData), item));
    const slot = encontrados.find(entrada => JSON.parse(entrada.dataset.itemData).protecaoInventario) || encontrados[0];
    if (!slot) return { slot: null, nome: 'Sem destino no inventário' };
    if (slot.closest('#cofre-grid')) return { slot, nome: 'Cofre' };
    if (slot.closest('#inventario')) return { slot, nome: 'Mochila' };
    return { slot, nome: 'Equipamento · ' + slot.dataset.abrigoSlot };
}

function destinosDaProtecao(item) {
    const { slot, nome } = localDaProtecao(item);
    const espacos = ESPACOS_DE_PROTECAO[areaProtecao(item)] || [];
    const destinos = destinosInternos(slot, item).filter(destino =>
        !destino.id.startsWith('equipar:') || espacos.includes(destino.id.slice('equipar:'.length)));
    if (slot && !JSON.parse(slot.dataset.itemData).protecaoInventario && !slot.classList.contains('slot-bloqueado')) {
        const equipamento = slot.dataset.abrigoSlot;
        if (!equipamento || espacos.includes(equipamento)) {
            destinos.unshift({ id: 'vincular', nome: nome + ' · Vincular item existente', slot });
        }
    }
    return destinos;
}

function sincronizarProtecoesNoInventario(ficha) {
    const remotas = new Map();
    for (const campo of CAMPOS_INVENTARIO_PROTECAO) {
        for (const entrada of ficha[campo] || []) {
            if (entradaProtecaoGerenciada(entrada)) remotas.set(campo + ':' + entrada.posicao, entrada.dados);
        }
    }
    let mudou = false;
    for (const slot of slotsDoInventario()) {
        const { campo, posicao } = chaveDoSlot(slot);
        const remota = remotas.get(campo + ':' + posicao);
        const local = JSON.parse(slot.dataset.itemData || 'null');
        if (remota && !mesmaInformacao(local, remota)) {
            if (slot === quadradoAtual && sessaoEditorItem) fecharEditorItem();

            renderizarItem(slot, remota);
            mudou = true;
        } else if (!remota && local?.protecaoInventario) {
            esvaziarSlotItem(slot);
            mudou = true;
        } else if (!remota && local) {
            const adotada = [...remotas.values()].some(dados => {
                const item = protecoesCatalogo.find(opcao => opcao.id === dados.protecaoCatalogoId);
                return itemCorrespondeAProtecao(local, item) &&
                    !(ficha[campo] || []).some(entrada => entrada.posicao === posicao);
            });
            if (adotada) {
                esvaziarSlotItem(slot);
                mudou = true;
            }
        }
    }
    return mudou;
}

async function moverProtecaoFicha(id, destinoId) {
    if (!fichaRegrasEditavel() || !usuarioAtual) throw new Error('A ficha está em modo de consulta.');
    const fichaId = fichaAtualId;
    const autor = usuarioAtual;
    const item = protecoesCatalogo.find(opcao => opcao.id === id);
    if (!item) throw new Error('Escolha uma proteção do catálogo.');
    const destino = destinosDaProtecao(item).find(opcao => opcao.id === destinoId);
    if (!destino?.slot || destino.motivo) throw new Error(destino?.motivo || 'Escolha um espaço livre.');
    const chave = chaveDoSlot(destino.slot);
    const imagem = await obterImagemReferenciaProtecao(id);
    if (fichaId !== fichaAtualId || usuarioAtual !== autor) throw new Error('A ficha ativa mudou. Abra a ficha novamente.');
    await salvarFicha({ silencioso: true, semAlerta: true });
    if (fichaId !== fichaAtualId || usuarioAtual !== autor) throw new Error('A ficha ativa mudou. Abra a ficha novamente.');

    const ref = doc(db, 'fichas', fichaId);
    const mensagem = item.nome + ' colocado em ' + destino.nome + '.';
    const inventario = await runTransaction(db, async tx => {
        const ficha = (await tx.get(ref)).data();
        fichaPermiteAjusteEmJogo(ficha);
        if (!ficha.protecoesEquipadas?.[id]?.equipada) throw new Error('Equipe a proteção antes de escolher o destino.');
        const alteracoes = planejarPosicaoProtecao(ficha, item, chave, imagem);
        tx.update(ref, alteracoes);
        auditarRegraNaTransacao(tx, ref, [mensagem]);
        return alteracoes;
    });
    if (fichaId === fichaAtualId && usuarioAtual === autor) {
        sincronizarProtecoesNoInventario(inventario);
        recalcularPesoGeral();
    }
    return mensagem;
}

function removerRepresentacoesProtecao(item) {
    for (const slot of document.querySelectorAll('.slot-vazio.item-adicionado[data-item-data]')) {
        if (itemCorrespondeAProtecao(JSON.parse(slot.dataset.itemData), item)) esvaziarSlotItem(slot);
    }
}

function renderizarMovimentoFicha() {
    const capacidade = calculosSaudeAtuais.movimentacao?.final;
    const atual = pontosMovimentoRestantes(capacidade, movimentoGasto);
    document.getElementById('resumo-combate').hidden = !combateArsenalAtivo() || !fichaAtualId;
    document.getElementById('saldo-combate').textContent = capacidade == null ? '—' : atual + ' / ' + capacidade;
    const naSurpresa = combateArsenalAtivo() && iniciativaMesa?.rodada === 1 &&
        fichaEmEntrada(iniciativaMesa, fichaAtualId)?.surpreendido;
    const corridaEsquiva = corridaLocal();
    const motivoEsquiva = motivoAguardarRodada(iniciativaMesa, fichaAtualId) || (naSurpresa ? 'O personagem surpreendido não pode esquivar na primeira rodada.'
        : corridaEsquiva ? (corridaEsquiva.restantes < 2 ? 'A Esquiva correndo custa 2 quadrados da corrida.' : '')
        : atual < 2 ? 'São necessários 2 Pontos de Movimentação para esquivar.' : '');
    const botaoEsquiva = document.querySelector('[data-rolagem-atributo][data-valor-id="esquiva"]');
    botaoEsquiva.disabled = Boolean(motivoEsquiva);
    botaoEsquiva.title = motivoEsquiva;
    document.getElementById('esquiva-motivo-rodada').textContent = motivoEsquiva;
    document.getElementById('pontos-movimento-restantes').textContent = capacidade == null ? '—' : atual + ' de ' + capacidade;
    atualizarBotaoNovoTurno(document.getElementById('btn-novo-turno-ficha'));
    renderizarProtecoes();
    for (const legenda of document.querySelectorAll('[data-item-pp]')) {
        const id = Number(legenda.dataset.itemPp);
        const item = protecoesCatalogo.find(opcao => opcao.id === id);
        const protecao = protecoesEquipadas[id];
        legenda.textContent = protecao && item ? protecao.pp + '/' + item.pp_max + ' PP' : '';
    }
    const selecionado = tiposInspiracao.value;
    const disponiveis = [...TIPOS_INSPIRACAO.entries()].filter(([, regra]) => talentosAdquiridos.some(item => item.talentoId === regra.id));
    if (fichaAtualId && fichaRemotaAoVivo && combateArsenalAtivo() && iniciativaMesa) {
        publicarMovimentoIniciativa(combateArsenal.id, fichaAtualId, fichaRemotaAoVivo);
    }
    renderizarIniciativa();
    painelInspiracao.hidden = !fichaRegrasEditavel() || !disponiveis.length;
    tiposInspiracao.replaceChildren(...disponiveis.map(([id, regra]) => new Option(regra.nome + ' · ' + regra.custo + (corridaLocal() ? ' quadrados' : ' Movimentação'), id)));
    if (disponiveis.some(([id]) => id === selecionado)) tiposInspiracao.value = selecionado;
}

function podeRenovarTurnoFicha() {
    return !renovandoTurnoFicha && !combateArsenalAtivo() && fichaRegrasEditavel() && protecoesCatalogo.length > 0;
}

function atualizarBotaoNovoTurno(botao) {
    botao.disabled = !podeRenovarTurnoFicha();
    botao.textContent = renovandoTurnoFicha ? 'Renovando…' : 'Novo turno';
    botao.title = combateArsenalAtivo() ? 'A rodada repõe a Movimentação e os ataques.' : 'Renovar o turno';
    if (botao.id === 'btn-novo-turno-ficha') {
        const motivo = document.getElementById('novo-turno-ficha-status');
        if (combateArsenalAtivo()) motivo.textContent = botao.title;
        else if (motivo.textContent.startsWith('A rodada repõe')) motivo.textContent = '';
    }
}

async function renovarTurnoFicha(status) {
    if (!podeRenovarTurnoFicha()) return;
    const autor = usuarioAtual;
    const id = fichaAtualId;
    renovandoTurnoFicha = true;
    status.textContent = '';
    atualizarBotaoNovoTurno(document.getElementById('btn-novo-turno-ficha'));
    atualizarBotoesAtaqueArsenal();
    try {
        await salvarFicha({ silencioso: true, semAlerta: true });
        if (usuarioAtual !== autor || fichaAtualId !== id) return;
        const disponivel = await reporMovimentoFicha(doc(db, 'fichas', id));
        if (usuarioAtual === autor && fichaAtualId === id) {
            status.textContent = 'Novo turno registrado. Movimentação disponível: ' + disponivel + '.';
        }
    } catch (erro) {
        if (usuarioAtual === autor && fichaAtualId === id) status.textContent = erro.message;
    } finally {
        renovandoTurnoFicha = false;
        atualizarBotaoNovoTurno(document.getElementById('btn-novo-turno-ficha'));
        atualizarBotoesAtaqueArsenal();
    }
}

document.getElementById('btn-novo-turno-ficha').addEventListener('click', () =>
    renovarTurnoFicha(document.getElementById('novo-turno-ficha-status')));

async function salvarImagemSeparada(idImagem, dadosImagem) {
    if (!dadosImagem) return;
    await setDoc(doc(db, "fichas", fichaAtualId, "imagens", idImagem), { imagem: dadosImagem });
}

async function carregarImagensSeparadas() {
    const snapshot = await getDocs(collection(db, "fichas", fichaAtualId, "imagens"));
    const imagens = {};
    snapshot.forEach(documento => { imagens[documento.id] = documento.data().imagem || ""; });
    return imagens;
}

function capturarEdicaoFicha() {
    const dadosFicha = {
        ...Object.fromEntries(Object.entries(camposSimplesFicha).map(([campo, id]) => [campo, document.getElementById(id).value])),
        forca: obterValorBaseSaude('forca'),
        destreza: obterValorBaseSaude('destreza'),
        forcaAcao: obterValorBaseSaude('forca') === '' ? '' : String(Math.min(30, Number(obterValorBaseSaude('forca'))) * 3),
        destrezaAcao: obterValorBaseSaude('destreza') === '' ? '' : String(Math.min(30, Number(obterValorBaseSaude('destreza'))) * 3),
        constituicao: obterValorBaseSaude('constituicao'),
        inteligencia: obterValorBaseSaude('inteligencia'),
        percepcao: obterValorBaseSaude('percepcao'),
        vontade: obterValorBaseSaude('vontade'),
        carisma: obterValorBaseSaude('carisma'),
        esquiva: obterValorBaseSaude('destreza') === '' ? '' : String(possuiEsquivaAprimorada(talentosAnteriores, talentosAdquiridos)
            ? Math.min(30, Number(obterValorBaseSaude('destreza'))) * 1.5 : Number(obterValorBaseSaude('destreza'))),
        movimentacao: obterValorBaseSaude('movimentacao'),
        condicoesSaude: lerCondicoesSaudeDaTela(),
        armas: armasFicha.map(arma => ({ ...arma })),
        talentos: editorTalentosManuais.ler(),
        fotoPersonagem: "",
        fotoPersonagemNome: "",
        fotoPersonagemDesc: "",
        itensMochila: [],
        itensEquipamento: []
    };

    const imagensAtivas = {};

    const fotoContainer = document.getElementById('foto-personagem');
    const imagemRetrato = fotoContainer.querySelector('img');
    if (imagemRetrato) {
        const foto = imagemRetrato.getAttribute('src');
        imagensAtivas.personagem = foto;
        dadosFicha.fotoPersonagem = fotoContainer.innerHTML.replace(foto, "__IMAGEM_PERSONAGEM__");
        dadosFicha.fotoPersonagemNome = fotoContainer.getAttribute('data-nome-foto') || '';
        dadosFicha.fotoPersonagemDesc = fotoContainer.getAttribute('data-desc-foto') || '';
    } else {
        dadosFicha.fotoPersonagem = "";
    }

    const itensMochila = document.querySelectorAll('#inventario .item-adicionado');
    for (const el of itensMochila) {
        const dados = JSON.parse(el.dataset.itemData);
        const imagemId = imagensDosSlots.obter(el, dados.img || '');
        if (dados.protecaoInventario) continue;
        if (imagemId && dados.img) imagensAtivas[imagemId] = dados.img;
        dadosFicha.itensMochila.push({
            ...(dados.reciboItem ? {versaoEstoque:dados.reciboItem} : {}),
            dados: { nome: dados.nome, qtd: dados.qtd, peso: dados.peso, desc: dados.desc || "", img: imagemId ? "" : dados.img || "",
                ...metadadosSV(dados), ...(dados.goles != null ? { goles: dados.goles } : {}),
                ...(dados.tipoMunicao ? { tipoMunicao: dados.tipoMunicao } : {}),
                ...(dados.protecaoCatalogoId ? { protecaoCatalogoId: dados.protecaoCatalogoId } : {}) },
            imagemId, posicao: el.id
        });
    }

    const itensEquipamento = Array.from(
        document.querySelectorAll('.slot-vazio.item-adicionado')
    ).filter(el => !el.closest('#inventario'));

    for (const el of itensEquipamento) {
        if (el.id === 'foto-personagem') continue;
        const dados = JSON.parse(el.dataset.itemData);
        if (dados.protecaoInventario) continue;
        const entregaLootId = el.closest('#cofre-grid') ? dados.entregaLootId : '';
        const imagemId = imagensDosSlots.obter(el, dados.img || '');
        const imagemEmbutida = !imagemId && Boolean(dados.img);
        if (imagemId && dados.img) imagensAtivas[imagemId] = dados.img;

        const dadosSalvar = { nome: dados.nome, qtd: dados.qtd, peso: dados.peso, desc: dados.desc || "", img: imagemEmbutida ? dados.img : "" };
        Object.assign(dadosSalvar,metadadosSV(dados));
        if (dados.goles != null) dadosSalvar.goles = dados.goles;
        if (dados.tipoMunicao) dadosSalvar.tipoMunicao = dados.tipoMunicao;
        if (dados.protecaoCatalogoId) dadosSalvar.protecaoCatalogoId = dados.protecaoCatalogoId;
        if (dados.tipo === 'mochila') {
            dadosSalvar.tipo = 'mochila';
            dadosSalvar.mochilaCapacidade = dados.mochilaCapacidade;
            dadosSalvar.mochilaAtiva = dados.mochilaAtiva;
        }

        dadosFicha.itensEquipamento.push({
            dados: dadosSalvar,
            ...(dados.reciboItem ? {versaoEstoque:dados.reciboItem} : {}),
            imagemId, posicao: el.getAttribute('data-original'), ...(entregaLootId ? { entregaLootId } : {})
        });
    }

    if (modoAcesso === "mestre") {
        dadosFicha.tipo = fichaAtualTipo;
        dadosFicha.proprietarioUid = fichaAtualProprietarioUid;
        dadosFicha.criadoPor = fichaAtualCriadoPor || usuarioAtual.uid;
    }

    return { dadosFicha, imagensAtivas };
}

async function salvarFicha(opcoes = {}) {
    if (!usuarioAtual || !fichaAtualId) return;
    if (modoAcesso === "convidado-visualizar" || fichaBloqueada) return;
    if (salvandoEmProgresso) {
        if (opcoes.exigirGravacao) throw new Error('Aguarde a ficha terminar de salvar.');
        salvarNovamente = true;
        return;
    }

    const { dadosFicha, imagensAtivas } = capturarEdicaoFicha();
    const base = baseEdicaoFicha;
    if (!base) return;
    const manuais = dadosFicha.talentos;
    const alterouManuais = !mesmaInformacao(manuais, baseTalentosManuais);
    const fichaEmEdicao = fichaAtualId;
    const autor = usuarioAtual;
    const colecoesAlteradas = Object.fromEntries(Object.entries(colecoesEditaveis).map(([campo, chave]) =>
        [campo, diferencasDaColecao(dadosFicha[campo], base.dadosFicha[campo], chave, mesmaInformacao)]));
    const camposAlterados = Object.keys(dadosFicha).filter(campo =>
        campo !== 'talentos' && !Object.hasOwn(colecoesEditaveis, campo) &&
        !mesmaInformacao(dadosFicha[campo], base.dadosFicha[campo]));
    const imagensAlteradas = Object.entries(imagensAtivas).filter(([id, imagem]) => base.imagensAtivas[id] !== imagem);
    if (!camposAlterados.length && !alterouManuais && !imagensAlteradas.length &&
        !Object.values(colecoesAlteradas).some(conjunto => conjunto.size)) return;

    salvandoEmProgresso = true;
    if (!opcoes.silencioso) {
        const btn = document.getElementById('btn-salvar-ficha');
        if (btn) { btn.disabled = true; btn.innerText = "SALVANDO..."; }
        tocarSom(audioSalvarManual);
    } else {
        mostrarIndicador('Salvando...', 'bg-yellow-700');
    }

    let fichaGravada = false;
    const dadosDeEvolucao = [];
    try {
        const fichaRef = doc(db, 'fichas', fichaAtualId);
        let dadosAuditoria = null;
        let erroAuditoria = null;
        const { maximoEvolucao, nomeAlterado, gravadas } = await runTransaction(db, async tx => {
            const snapshot = await tx.get(fichaRef);
            const remoto = snapshot.data() || {};
            const modoCombate = colecoesAlteradas.armas.size ? (await tx.get(refCombateArsenal())).data()?.ativo : false;
            const ajustesArsenal = [];
            const alteracoes = Object.fromEntries(camposAlterados.map(campo => [campo, dadosFicha[campo]]));
            for (const [campo, chave] of Object.entries(colecoesEditaveis)) {
                if (!colecoesAlteradas[campo].size) continue;
                const anteriores = remoto[campo] || [];
                const alterados = new Set(colecoesAlteradas[campo]);
                if (campo !== 'armas') {
                    // Uma confirmação pode chegar com o editor aberto. Não ressuscitar
                    // um item removido nem sobrescrever uma nova porção com a cópia local.
                    for(const posicao of alterados){
                        const antes=base.dadosFicha[campo].find(x=>x.posicao===posicao)?.dados;
                        const agora=anteriores.find(x=>x.posicao===posicao)?.dados;
                        if(antes?.reciboItem!==agora?.reciboItem ||
                            (antes&&!agora&&(antes.sv||antes.familia||identificarSV(antes.nome))))
                            throw Error('O estoque mudou. Confira o inventário antes de salvar.');
                    }
                    for (const entrada of anteriores) {
                        if (entradaProtecaoGerenciada(entrada)) alterados.delete(entrada.posicao);
                        if (entrada.imagemId && alterados.has(entrada.posicao)) {
                            const original = base.dadosFicha[campo].find(item => item.posicao === entrada.posicao);
                            const edicao = dadosFicha[campo].find(item => item.posicao === entrada.posicao);
                            if (original?.imagemId !== entrada.imagemId && edicao?.imagemId !== entrada.imagemId) {
                                throw new Error('O item recebeu outra imagem. Confira a ficha antes de salvar novamente.');
                            }
                        }
                        if (entrada.entregaLootId && alterados.has(entrada.posicao) &&
                            !base.dadosFicha[campo].some(item => item.entregaLootId === entrada.entregaLootId)) {
                            throw new Error('Chegou um item em um espaço do Cofre que também foi editado. Confira o item antes de salvar novamente.');
                        }
                    }
                }
                const locais = campo === 'armas'
                    ? mesclarEdicaoArmasArsenal(dadosFicha.armas.filter(item => alterados.has(item.id)), anteriores, base.dadosFicha.armas)
                    : dadosFicha[campo];
                if (campo === 'armas') {
                    for (const arma of locais) {
                        const previa = anteriores.find(anterior => String(anterior?.id) === arma.id);
                        const antes = Number(previa?.municao) || 0;
                        if (modoAcesso !== 'mestre' && faltasTabelaArsenal(arma, municaoDaArma(arma)).length) {
                            throw new Error('Somente o Mestre pode salvar um modelo fora da tabela.');
                        }
                        if (arma.municao !== antes) {
                            if (modoCombate && modoAcesso !== 'mestre') throw new Error('Somente o Mestre ajusta munição durante o combate.');
                            ajustesArsenal.push('Ajuste manual · ' + arma.nome + ' · Munição ' + antes + ' → ' + arma.municao);
                        }
                    }
                }
                if (campo === 'itensMochila') {
                    // Compare com o registro lido, pois o editor preenche campos ausentes
                    // e separa imagens que fichas antigas ainda guardam no item.
                    const baseMochila = base.mochilaRemota;
                    const verificar = posicao => {
                        const salvo = anteriores.find(item => item.posicao === posicao);
                        const inicial = baseMochila.find(item => item.posicao === posicao);
                        if ((salvo?.dados?.tipoMunicao || inicial?.dados?.tipoMunicao) && !mesmaInformacao(salvo, inicial) &&
                            !(imagensAlteradas.some(([id]) => id === salvo?.imagemId) && mesmaInformacao(salvo, locais.find(item => item.posicao === posicao)))) {
                            throw new Error('A reserva de munição mudou em outro aparelho. Confira a Mochila antes de salvar.');
                        }
                    };
                    alterados.forEach(verificar);
                }
                alteracoes[campo] = mesclarColecaoFicha(locais, anteriores, chave, alterados);
            }
            if (alteracoes.itensEquipamento && [...colecoesAlteradas.itensEquipamento].some(posicao => posicao.startsWith('COFRE:'))) {
                const cofre = alteracoes.itensEquipamento.filter(item => item.posicao?.startsWith('COFRE:'));
                const pesoCofre = cofre.reduce((total, { dados }) => total + (Number(dados.qtd) || 1) *
                    (Number(String(dados.peso || 0).replace(',', '.')) || 0), 0);
                if (pesoCofre > 100 + 1e-9) throw new Error('O Cofre comporta no máximo 100 kg.');
            }
            if (alterouManuais) {
                alteracoes.talentos = [...manuais,
                    ...(remoto.talentos?.includes(TALENTO_ID_ESQUIVA) ? [TALENTO_ID_ESQUIVA] : [])];
            } else {
                delete alteracoes.talentos;
            }
            const removidasDuranteEdicao = protecoesCatalogo.filter(item =>
                protecoesEquipadas[item.id]?.equipada && remoto.protecoesEquipadas?.[item.id]?.equipada === false
            );
            if (removidasDuranteEdicao.length) {
                for (const campo of CAMPOS_INVENTARIO_PROTECAO) {
                    if (!alteracoes[campo]) continue;
                    alteracoes[campo] = alteracoes[campo].filter(entrada =>
                        !removidasDuranteEdicao.some(item => itemCorrespondeAProtecao(entrada.dados, item)));
                }
            }
            let evolucaoPV = '';
            const nivelAnterior = Number(remoto.nivel);
            const novoNivel = Number(alteracoes.nivel ?? remoto.nivel);
            const comprasPV = (remoto.talentosAdquiridos || []).filter(talento => talento.talentoId === 101);
            if (comprasPV.length && Number.isSafeInteger(nivelAnterior) && nivelAnterior >= 1 &&
                Number.isSafeInteger(novoNivel) && novoNivel > nivelAnterior) {
                const totalDados = comprasPV.reduce((total, compra) => total + Math.max(0, novoNivel - Math.max(nivelAnterior, compra.nivel)), 0);
                if (totalDados > 100) throw new Error('Atualize o nível em etapas para registrar os dados de PV Extra.');
                if (totalDados) {
                    const maximoSemBonus = Number(alteracoes.pontosVidaMaximo ?? remoto.pontosVidaMaximo);
                    if (!Number.isFinite(maximoSemBonus) || maximoSemBonus <= 0) {
                        throw new Error('Preencha o PV máximo antes de subir de nível.');
                    }
                    while (dadosDeEvolucao.length < totalDados) dadosDeEvolucao.push(Math.floor(Math.random() * 6) + 1);
                    const valores = dadosDeEvolucao.slice(0, totalDados);
                    const bonusPV = valores.reduce((total, valor) => total + valor, 0);
                    alteracoes.pontosVidaMaximo = String(maximoSemBonus + bonusPV);
                    evolucaoPV = 'Pontos de Vida Extra · nível ' + nivelAnterior + ' → ' + novoNivel + ' · ' +
                        totalDados + 'd6 (' + valores.join(', ') + ') = +' + bonusPV + ' · PV máximo ' +
                        maximoSemBonus + ' → ' + alteracoes.pontosVidaMaximo;
                }
            }
            dadosAuditoria = null;
            if (snapshot.exists()) {
                if (modoAcesso !== 'mestre' && remoto.edicaoBloqueada) throw new Error('O Mestre bloqueou a edição desta ficha.');
                ajustarCorridaNaFicha(tx, fichaRef, remoto, alteracoes);
                const campos = Object.keys(alteracoes).filter(campo => !mesmaInformacao(remoto[campo], alteracoes[campo]));
                const calculos = auditarCalculoSaude(remoto, { ...remoto, ...alteracoes }, campos);
                if (ajustesArsenal.length) auditarRegraNaTransacao(tx, fichaRef, ajustesArsenal);
                if (modoAcesso === 'mestre' ? calculos.length || evolucaoPV : campos.length || imagensAlteradas.length) {
                    dadosAuditoria = { campos: [...campos, ...calculos, ...(evolucaoPV ? [evolucaoPV] : [])],
                        imagens: imagensAlteradas.map(([id]) => id), autorUid: usuarioAtual.uid };
                }
            }
            if (Object.keys(alteracoes).length) tx.set(fichaRef, alteracoes, { merge: true });
            monitorarPreviaEntrada(tx, fichaRef.id, remoto, alteracoes);
            const fichaSalva = { ...remoto, ...alteracoes };
            const referencias = new Set(CAMPOS_INVENTARIO_PROTECAO.flatMap(campo =>
                (fichaSalva[campo] || []).map(item => item.imagemId).filter(Boolean)));
            if (fichaSalva.fotoPersonagem) referencias.add('personagem');
            const gravadas = imagensAlteradas.filter(([id]) => referencias.has(id));
            if (gravadas.length !== imagensAlteradas.length) {
                throw new Error('A referência da imagem mudou. Confira o item antes de salvar.');
            }
            for (const [id, imagem] of gravadas) {
                tx.set(doc(fichaRef, 'imagens', id), { imagem });
            }
            return { gravadas, maximoEvolucao: evolucaoPV ? alteracoes.pontosVidaMaximo : null, nomeAlterado: 'nome' in alteracoes };
        });
        fichaGravada = true;
        // Só avance a base após conferir os bytes no servidor, inclusive no autosave.
        await confirmarImagens(gravadas, id => getDocFromServer(doc(fichaRef, 'imagens', id)));
        if (fichaAtualId === fichaEmEdicao && usuarioAtual === autor) {
            for (const [id, imagem] of gravadas) baseImagensFicha[id] = imagem;
            if (alterouManuais) baseTalentosManuais = manuais;
            if (maximoEvolucao !== null) {
                const campoPV = document.getElementById('pv-maximo');
                if (campoPV.value === dadosFicha.pontosVidaMaximo) campoPV.value = maximoEvolucao;
                dadosFicha.pontosVidaMaximo = maximoEvolucao;
                calcular();
            }
            baseEdicaoFicha = { dadosFicha, imagensAtivas, armasRemotas: base.armasRemotas,
                mochilaRemota: mesclarColecaoFicha(dadosFicha.itensMochila, base.mochilaRemota,
                    'posicao', colecoesAlteradas.itensMochila) };
        }
        if (dadosAuditoria) {
            try {
                const registro = await addDoc(collection(fichaRef, 'historicoEdicoes'), {
                    ...dadosAuditoria,
                    quando: serverTimestamp()
                });
                try { await updateDoc(fichaRef, { ultimaAuditoria: registro.id }); }
                catch (erroReferencia) { console.warn('Histórico registrado; referência da ficha não atualizada:', erroReferencia); }
            } catch (erro) {
                erroAuditoria = erro;
                console.warn('Ficha salva, mas o histórico de edição não foi registrado:', erro);
            }
        }
        if (nomeAlterado && fichaAtualId === fichaEmEdicao && usuarioAtual === autor) {
            try {
                await atualizarDiretorioPersonagem(fichaEmEdicao, dadosFicha.nome);
            } catch (erroDiretorio) {
                console.error('Ficha salva, mas não foi possível atualizar a lista de personagens:', erroDiretorio);
            }
        }
        if (gravadas.length && !opcoes.silencioso) mostrarIndicador('Salvo ✓', 'bg-green-700');
        if (!opcoes.silencioso && !opcoes.semAlerta) alert(erroAuditoria
            ? 'Ficha salva, mas não foi possível registrar o histórico de edição. Avise o Mestre para conferir as regras do Firebase.'
            : 'Ficha salva com sucesso!');
        if (opcoes.silencioso) {
            mostrarIndicador('Salvo ✓', 'bg-green-700');
        }
    } catch (e) {
        console.error(fichaGravada ? "Ficha salva com falha em uma etapa complementar:" : "Falha ao salvar ficha:", e);
        const codigoErro = e.code || 'desconhecido';
        if (imagensAlteradas.length && baseEdicaoFicha === base) {
            const aviso = (fichaGravada ? 'Não foi possível confirmar a imagem.' : 'Falha ao salvar a ficha com imagem.') +
                ' Mantenha a ficha aberta e toque em Salvar ficha para tentar novamente.';
            mostrarIndicador(aviso, 'bg-red-800');
            if (!opcoes.silencioso && !opcoes.semAlerta) alert(aviso + ' ' + e.message);
        } else if (fichaGravada) {
            if (opcoes.silencioso) mostrarIndicador('Ficha salva; confira a imagem', 'bg-yellow-700');
            else alert(`A ficha foi salva, mas uma etapa complementar falhou (${codigoErro}): ${e.message}`);
        } else if (opcoes.silencioso) mostrarIndicador('Erro ao salvar', 'bg-red-800');
        else alert(`Erro ao salvar ficha (${codigoErro}): ${e.message}`);
        if (!fichaGravada && opcoes.exigirGravacao) throw new Error('Confira as alterações da ficha antes de usar a arma. ' + e.message);
    } finally {
        salvandoEmProgresso = false;
        if (salvarNovamente) {
            salvarNovamente = false;
            agendarAutosave(350);
        }
        if (fichaAtualId === fichaEmEdicao && usuarioAtual === autor && sincronizacaoPendente) {
            sincronizacaoPendente = false;
            const versao = versaoFichaRemota;
            getDocFromServer(doc(db, 'fichas', fichaEmEdicao)).then(snapshot => {
                if (fichaAtualId !== fichaEmEdicao || usuarioAtual !== autor || versao !== versaoFichaRemota) return;
                if (snapshot.exists()) {
                    fichaRemotaAoVivo = dadosDaFicha(snapshot.data());
                    sobrevivencia.receber(fichaEmEdicao, fichaRemotaAoVivo);
                }
                sincronizarEdicaoFicha();
            }).catch(erro => console.warn('Não foi possível conferir as alterações da ficha:', erro));
        }
        if (!opcoes.silencioso) {
            const btn = document.getElementById('btn-salvar-ficha');
            if (btn) { btn.disabled = false; btn.innerText = "SALVAR FICHA"; }
        }
    }
}

document.getElementById('btn-salvar-ficha').onclick = () => salvarFicha({ silencioso: false });

function aplicarRetratoDaFicha(dados, imagem) {
    const retrato = document.getElementById('foto-personagem');
    if (dados.fotoPersonagem?.includes('img')) {
        retrato.innerHTML = imagem
            ? dados.fotoPersonagem.replace('__IMAGEM_PERSONAGEM__', () => escaparTextoItem(imagem))
            : dados.fotoPersonagem;
        retrato.setAttribute('data-nome-foto', dados.fotoPersonagemNome || '');
        retrato.setAttribute('data-desc-foto', dados.fotoPersonagemDesc || '');
    } else {
        retrato.innerHTML = '<span class="text-lg text-black/30"><i class="fa-solid fa-upload"></i></span>';
        retrato.removeAttribute('data-nome-foto');
        retrato.removeAttribute('data-desc-foto');
    }
}

function sincronizarEdicaoFicha() {
    if (!fichaRemotaAoVivo || !baseEdicaoFicha || !usuarioAtual) return;
    if (salvandoEmProgresso) {
        sincronizacaoPendente = true;
        return;
    }
    const remota = fichaRemotaAoVivo;
    const base = baseEdicaoFicha;
    const local = capturarEdicaoFicha();
    const aceitar = campo => mesmaInformacao(local.dadosFicha[campo], base.dadosFicha[campo]);
    const camposAceitos = new Set();
    const imagensAceitas = new Set();

    for (const [campo, id] of Object.entries(camposSimplesFicha)) {
        if (!aceitar(campo)) continue;
        const elemento = document.getElementById(id);
        const valor = String(remota[campo] ?? '');
        if (elemento.value !== valor) elemento.value = valor;
        camposAceitos.add(campo);
    }
    for (const campo of SAUDE_BASE_IDS) {
        if (aceitar(campo)) {
            valoresBaseSaude[campo] = String(remota[campo] ?? (campo === 'movimentacao' ? 6 : ''));
            if (atributoSaudeEmEdicao === campo) document.getElementById(campo).value = valoresBaseSaude[campo];
            camposAceitos.add(campo);
        }
    }
    if (aceitar('condicoesSaude')) {
        if (!mesmaInformacao(local.dadosFicha.condicoesSaude, remota.condicoesSaude || [])) carregarCondicoesSaude(remota.condicoesSaude || []);
        camposAceitos.add('condicoesSaude');
    }

    const armasEmEdicao = !document.getElementById('modal-arma-ficha').classList.contains('hidden');
    if (!armasEmEdicao && aceitar('armas')) {
        const remotas = remota.armas || [];
        if (!mesmaInformacao(base.armasRemotas, remotas)) {
            carregarArmasDaFicha(remotas);
            base.armasRemotas = remotas;
        }
        camposAceitos.add('armas');
    }
    if (modalFoto.classList.contains('hidden') && camposRetrato.every(aceitar) &&
        local.imagensAtivas.personagem === base.imagensAtivas.personagem) {
        const imagem = baseImagensFicha.personagem;
        const temImagem = remota.fotoPersonagem?.includes('__IMAGEM_PERSONAGEM__');
        if (!temImagem || imagem) {
            if (camposRetrato.some(campo => local.dadosFicha[campo] !== (remota[campo] || '')) ||
                (temImagem && imagem !== local.imagensAtivas.personagem)) aplicarRetratoDaFicha(remota, imagem);
            camposRetrato.forEach(campo => camposAceitos.add(campo));
            imagensAceitas.add('personagem');
        }
    }

    const posicoesAceitas = Object.fromEntries(CAMPOS_INVENTARIO_PROTECAO.map(campo => [campo, new Set()]));
    for (const slot of slotsDoInventario()) {
        const { campo, posicao } = chaveDoSlot(slot);
        if (!posicao || (sessaoEditorItem && slot === quadradoAtual)) continue;
        const atual = local.dadosFicha[campo].find(item => item.posicao === posicao);
        const anterior = base.dadosFicha[campo].find(item => item.posicao === posicao);
        const entrada = remota[campo]?.find(item => item?.posicao === posicao);
        if (!mesmaInformacao(atual, anterior) || entradaProtecaoGerenciada(entrada)) continue;
        const imgAtual = local.imagensAtivas[atual?.imagemId];
        if (imgAtual !== base.imagensAtivas[anterior?.imagemId]) continue;
        // A ficha e a subcoleção chegam em snapshots independentes.
        if (aguardaImagem(entrada, baseImagensFicha)) continue;
        const dadosRemotos = entrada ? { ...entrada.dados, img: baseImagensFicha[entrada.imagemId] || entrada.dados?.img || '' } : null;
        if (dadosRemotos && entrada.entregaLootId) dadosRemotos.entregaLootId = entrada.entregaLootId;
        if (!mesmaInformacao(JSON.parse(slot.dataset.itemData || 'null'), dadosRemotos)) {
            if (dadosRemotos) renderizarItem(slot, dadosRemotos, entrada.imagemId || '');
            else esvaziarSlotItem(slot);
        }
        if (entrada) imagensDosSlots.carregar(slot, entrada.imagemId || '', dadosRemotos.img);
        posicoesAceitas[campo].add(posicao);
        if (anterior?.imagemId) imagensAceitas.add(anterior.imagemId);
        if (entrada?.imagemId) imagensAceitas.add(entrada.imagemId);
    }

    atualizarEstadoMochila();
    recalcularPesoGeral();
    calcular();
    renderizarTalentosCatalogo();
    const atualizada = capturarEdicaoFicha();
    if (camposAceitos.has('forca')) camposAceitos.add('forcaAcao');
    if (camposAceitos.has('destreza')) {
        camposAceitos.add('destrezaAcao');
        camposAceitos.add('esquiva');
    }
    for (const campo of camposAceitos) base.dadosFicha[campo] = atualizada.dadosFicha[campo];
    for (const campo of CAMPOS_INVENTARIO_PROTECAO) {
        base.dadosFicha[campo] = mesclarColecaoFicha(atualizada.dadosFicha[campo], base.dadosFicha[campo], 'posicao', posicoesAceitas[campo]);
    }
    base.mochilaRemota = mesclarColecaoFicha(remota.itensMochila || [], base.mochilaRemota,
        'posicao', posicoesAceitas.itensMochila);
    const emUso = new Set(CAMPOS_INVENTARIO_PROTECAO.flatMap(campo =>
        [...base.dadosFicha[campo], ...(remota[campo] || [])].map(item => item.imagemId)));
    for (const id of imagensAceitas) {
        if (atualizada.imagensAtivas[id]) base.imagensAtivas[id] = atualizada.imagensAtivas[id];
        else if (!emUso.has(id)) delete base.imagensAtivas[id];
    }
}

// Na cópia de leitura, ignore posições vazias antes dos avisos e dos cartões.
function dadosDaFicha(dados) {
    if (!Array.isArray(dados?.itensEquipamento) || !dados.itensEquipamento.includes(null)) return dados;
    return {...dados, itensEquipamento:dados.itensEquipamento.filter(item=>item != null)};
}

async function carregarFicha(d) {
    d = dadosDaFicha(d);
    if (!usuarioAtual || !fichaAtualId) return;
    sobrevivencia.receber(fichaAtualId, d);
    pararListenerLoot?.();
    pararListenerLoot = null;
    pararImagensFicha?.();
    pararImagensFicha = null;
    baseEdicaoFicha = null;
    fichaRemotaAoVivo = null;
    sincronizacaoPendente = false;
    const fichaId = fichaAtualId;
    const autor = usuarioAtual;
    fichaAtualTipo = d.tipo || "jogador";
    fichaAtualProprietarioUid = d.proprietarioUid || (fichaAtualTipo === "jogador" ? fichaAtualId : null);
    fichaAtualCriadoPor = d.criadoPor || fichaAtualProprietarioUid || usuarioAtual.uid;

    const imagensSeparadas = await carregarImagensSeparadas();
    if (fichaAtualId !== fichaId || usuarioAtual !== autor) return;
    baseImagensFicha = imagensSeparadas;

    document.getElementById('nome').value = d.nome || '';
    document.getElementById('idade').value = d.idade || '';
    document.getElementById('altura').value = d.altura || '';
    document.getElementById('sexo').value = d.sexo || '';
    document.getElementById('etnia').value = d.etnia || '';
    document.getElementById('cor-pele').value = d.corPele || '';
    document.getElementById('nivel').value = d.nivel || '';
    document.getElementById('exp').value = d.exp || '';
    forca.value = d.forca ?? '';
    destreza.value = d.destreza ?? '';
    document.getElementById('constituicao').value = d.constituicao ?? '';
    document.getElementById('inteligencia').value = d.inteligencia ?? '';
    document.getElementById('percepcao').value = d.percepcao ?? '';
    document.getElementById('vontade').value = d.vontade ?? '';
    document.getElementById('carisma').value = d.carisma ?? '';
    document.getElementById('movimentacao').value = d.movimentacao ?? 6;
    document.getElementById('pv-atual').value = d.pontosVidaAtual ?? '';
    document.getElementById('pv-maximo').value = d.pontosVidaMaximo ?? '';
    document.getElementById('diario').value = d.diario || '';
    carregarArmasDaFicha(d.armas || []);
    talentosAnteriores = Array.isArray(d.talentos) ? d.talentos : [];
    carregarTalentosManuais(talentosAnteriores, true);
    talentosAdquiridos = migrarTalentosProtecao(d.talentosAdquiridos);
    protecoesEquipadas = d.protecoesEquipadas || {};
    movimentoGasto = d.movimentoGasto || 0;
    turnoArsenal = d.movimentoReposicaoId || '';
    iniciarHistoricoMovimento();
    configurarBasesSaude();
    carregarCondicoesSaude(d.condicoesSaude || []);
    calcular();
    if (pesoPersonagemInput) pesoPersonagemInput.value = d.pesoPersonagem || '';

    renderizarTalentosCatalogo();

    aplicarRetratoDaFicha(d, imagensSeparadas.personagem);

    document.querySelectorAll('.slot-vazio, .foto-personagem').forEach(el => {
        el.classList.remove('item-adicionado');
        delete el.dataset.itemData;
        el.removeAttribute('data-itemdata');
        el.removeAttribute('data-peso');
        el.removeAttribute('data-qtd');

        if (el.classList.contains('slot-vazio')) esvaziarSlotItem(el);
    });

    if (d.itensMochila) {
        d.itensMochila.forEach(item => {
            if (item.imagemId?.startsWith('item_') && aguardaImagem(item, imagensSeparadas)) return;
            const el = document.getElementById(item.posicao);
            if (el) {
                const dados = { ...item.dados };
                if (item.imagemId && imagensSeparadas[item.imagemId]) dados.img = imagensSeparadas[item.imagemId];
                if (!dados.img && item.dados.img) dados.img = item.dados.img;
                renderizarItem(el, dados, item.imagemId || '');
            }
        });
    }

    if (d.itensEquipamento) {
        const posicoesEquipamentoCarregadas = new Set();

        d.itensEquipamento.forEach(item => {
            if (!item || typeof item.posicao !== 'string' || !item.posicao.trim()) return;
            if (posicoesEquipamentoCarregadas.has(item.posicao)) return;
            if (item.imagemId?.startsWith('item_') && aguardaImagem(item, imagensSeparadas)) return;

            const el = Array.from(
                document.querySelectorAll('.slot-vazio')
            ).find(e => !e.closest('#inventario') && e.getAttribute('data-original') === item.posicao);

            if (el) {
                posicoesEquipamentoCarregadas.add(item.posicao);
                const dados = { ...item.dados };
                if (item.imagemId && imagensSeparadas[item.imagemId]) dados.img = imagensSeparadas[item.imagemId];
                if (!dados.img && item.dados && item.dados.img) dados.img = item.dados.img;
                if (item.entregaLootId) {
                    dados.entregaLootId = item.entregaLootId;

                }
                renderizarItem(el, dados, item.imagemId || '');
            }
        });
    }

    atualizarEstadoMochila();
    recalcularPesoGeral();
    baseEdicaoFicha = { ...capturarEdicaoFicha(), armasRemotas: d.armas || [], mochilaRemota: d.itensMochila || [] };
    municoes.fichas([d]);
    const fichaRef = doc(db, 'fichas', fichaId);
    pararImagensFicha = onSnapshot(collection(fichaRef, 'imagens'), { includeMetadataChanges: true }, snapshot => {
        if (fichaAtualId !== fichaId || usuarioAtual !== autor) return;
        if (snapshot.metadata.hasPendingWrites) return;
        for (const documento of snapshot.docs) {
            const imagem = documento.data().imagem;
            if (imagem) baseImagensFicha[documento.id] = imagem;
        }
        sincronizarEdicaoFicha();
    }, erro => console.warn('Falha ao acompanhar as imagens da ficha:', erro));
    const cofre = ficha => Array.isArray(ficha.itensEquipamento)
        ? ficha.itensEquipamento.filter(item => item?.posicao?.startsWith?.('COFRE:')) : [];
    let anteriores = cofre(d);
    const pararFicha = onSnapshot(fichaRef, snapshot => {
        if (fichaAtualId !== fichaId || usuarioAtual !== autor) return;
        const dados = dadosDaFicha(snapshot.data());
        if (!dados) return;
        // O estado da ficha não depende dos avisos de entrega no cofre.
        fichaRemotaAoVivo = dados;
        versaoFichaRemota++;
        sobrevivencia.receber(fichaId, dados);
        const itens = cofre(dados);
        if (!snapshot.metadata.hasPendingWrites && !commEhMestre()) {
            const novos = itens.filter(item => !anteriores.some(antigo => item.entregaLootId
                ? antigo.entregaLootId === item.entregaLootId : antigo.posicao === item.posicao));
            if (novos.length) avisar('equipamento', 'cofre', novos);
        }
        anteriores = itens;
        fichaBloqueada = modoAcesso !== 'mestre' && dados.edicaoBloqueada === true;
        const area = document.getElementById('area-ficha');
        area.classList.toggle('ficha-edicao-bloqueada', fichaBloqueada);
        const avisoBloqueio = document.getElementById('ficha-bloqueio-aviso');
        if (avisoBloqueio) avisoBloqueio.hidden = !fichaBloqueada;
        talentosAdquiridos = migrarTalentosProtecao(dados.talentosAdquiridos);
        const protecoesRemotas = dados.protecoesEquipadas || {};
        sincronizarProtecoesNoInventario(dados);
        const mudouProtecao = !mesmaInformacao(protecoesEquipadas, protecoesRemotas);
        if (mudouProtecao) {
            for (const item of protecoesCatalogo) {
                if (protecoesEquipadas[item.id]?.equipada && protecoesRemotas[item.id]?.equipada === false) {
                    removerRepresentacoesProtecao(item);
                }
            }
        }
        protecoesEquipadas = protecoesRemotas;
        talentosAnteriores = Array.isArray(dados.talentos) ? dados.talentos : [];
        if (mesmaInformacao(editorTalentosManuais.ler(), baseTalentosManuais)) carregarTalentosManuais(talentosAnteriores);
        else editorTalentosManuais.permitir(fichaRegrasEditavel());
        movimentoGasto = dados.movimentoGasto || 0;
        turnoArsenal = dados.movimentoReposicaoId || '';
        sincronizarEdicaoFicha();
        area.querySelectorAll('input, textarea, #btn-salvar-ficha, .slot-vazio, .foto-personagem, #condicoes-saude-painel button:not(.triangulo-saude), [data-saude-intensidade], #condicoes-saude-painel select, #adicionar-arma-ficha, #armas-lista button').forEach(elemento => {
            elemento.inert = fichaBloqueada;
        });
    }, erro => {
        if (erro.code === 'permission-denied' && modoAcesso !== 'mestre' && politicaEntradaFicha?.exigirAprovacao) {
            revalidarEntradaFicha();
        } else console.error('Falha ao acompanhar a ficha:', erro);
    });
    // Uma conferência na retomada, sem polling. Um snapshot mais novo sempre vence.
    let retomada, revisaoRetomada = 0;
    const retomarPerigos = () => {
        const revisao = ++revisaoRetomada;
        clearTimeout(retomada);
        if (document.hidden || !sobrevivencia.perigosAtivos) return;
        retomada = setTimeout(async () => {
            const versao = versaoFichaRemota;
            try {
                const snap = await getDocFromServer(fichaRef);
                if (revisao !== revisaoRetomada || pararListenerLoot !== encerrar || versao !== versaoFichaRemota ||
                    fichaAtualId !== fichaId || usuarioAtual !== autor || !snap.exists()) return;
                const dados = dadosDaFicha(snap.data());
                if (!mesmaInformacao(sobrevivencia.perigos, dados.perigos))
                    sobrevivencia.receber(fichaId, dados);
            } catch (erro) {
                console.warn('Aguardando a sincronização dos perigos.', erro.code);
            }
        }, 150);
    };
    const encerrar = () => {
        pararFicha();
        clearTimeout(retomada);
        window.removeEventListener('online', retomarPerigos);
        window.removeEventListener('pageshow', retomarPerigos);
        document.removeEventListener('visibilitychange', retomarPerigos);
    };
    pararListenerLoot = encerrar;
    window.addEventListener('online', retomarPerigos);
    window.addEventListener('pageshow', retomarPerigos);
    document.addEventListener('visibilitychange', retomarPerigos);
}

async function registrarContaJogador(user) {
    if (!user || !user.uid || !user.email) return;
    const email = (user.email || '').trim();
    if (email.toLowerCase() === emailMestre.toLowerCase()) return;
    const nome = (user.displayName || (email ? email.split('@')[0] : 'Jogador')).trim().slice(0, 80);
    await setDoc(doc(db, 'usuarios', user.uid), {
        uid: user.uid, email, nome, atualizadoEm: new Date().toISOString()
    }, { merge: true });
}

async function copiarTexto(valor) {
    try { await navigator.clipboard.writeText(String(valor)); alert('UID copiado!'); }
    catch (erro) { window.prompt('Copie o UID abaixo:', String(valor)); }
}

async function carregarContasJogadores(abertura) {
    const lista = document.getElementById('lista-contas-jogadores');
    const contador = document.getElementById('contador-contas');
    if (!lista) return;
    lista.innerHTML = '<p class="text-[#111] text-lg">Buscando contas registradas...</p>';
    try {
        const snapshot = await (abertura?.contas ?? getDocs(collection(db, 'usuarios')));
        const contas = snapshot.docs
            .map(d => ({ id: d.id, ...d.data() }))
            .filter(conta => (conta.email || '').toLowerCase() !== emailMestre.toLowerCase())
            .sort((a, b) => (a.nome || a.email || '').localeCompare(b.nome || b.email || '', 'pt-BR'));
        if (contador) contador.textContent = `Contas: ${contas.length}`;
        lista.innerHTML = '';
        if (!contas.length) {
            lista.innerHTML = '<p class="text-[#111] text-lg font-bold">Nenhuma conta registrada ainda.</p>';
            return;
        }
        contas.forEach(conta => {
            const linha = document.createElement('div');
            linha.className = 'flex flex-col md:flex-row md:items-center justify-between gap-3 rounded border border-[#7a4e32] bg-white/70 p-3';
            const dados = document.createElement('div');
            dados.className = 'min-w-0';
            const nome = document.createElement('p'); nome.className = 'font-bold text-[#211b17] text-lg'; nome.textContent = conta.nome || 'Jogador';
            const email = document.createElement('p'); email.className = 'text-sm text-[#3a2e27] break-all'; email.textContent = conta.email || 'E-mail não informado';
            const uid = document.createElement('p'); uid.className = 'uid-conta break-all mt-2'; uid.textContent = `UID: ${conta.uid || conta.id}`;
            dados.append(nome, email, uid);
            const acoes = document.createElement('div');
            acoes.className = 'flex gap-2';
            acoes.append(criarBotaoPainel('COPIAR UID', 'btn-azul', () => { tocarSom(audioClique); copiarTexto(conta.uid || conta.id); }));
            acoes.append(criarBotaoPainel('BANIR', 'btn-perigo', () => { tocarSom(audioClique); banirConta(conta.uid || conta.id); }));

            linha.append(dados, acoes);
            lista.appendChild(linha);
        });
    } catch (erro) {
        console.error('Erro ao carregar contas de jogadores:', erro);
        lista.innerHTML = `<p class="text-red-800 font-bold text-lg">Não foi possível carregar as contas (${erro.code || 'erro'}): ${erro.message}.</p>`;
        if (contador) contador.textContent = 'Contas: erro';
    }
}

async function banirConta(uid) {
    if (!await confirmar("Tem certeza que deseja BANIR esta conta? O jogador perderá o acesso e o perfil será deletado do banco de dados.")) return;
    try {
        await deleteDoc(doc(db, 'usuarios', uid));
        alert('Conta banida e removida do banco de dados.');
        carregarContasJogadores();
    } catch (e) {
        console.error("Erro ao banir conta:", e);
        alert(`Erro ao banir: ${e.message}`);
    }
}

const btnAtualizarContas = document.getElementById('btn-atualizar-contas');
if (btnAtualizarContas) btnAtualizarContas.addEventListener('click', () => { tocarSom(audioClique); carregarContasJogadores(); });

function abrirFichaEmNovaAba(idFicha) {
    tocarSom(audioClique);
    const url = new URL(window.location.href);
    url.searchParams.set('ficha', idFicha);
    window.open(url.toString(), '_blank', 'noopener');
}

function criarBotaoPainel(texto, classe, acao) {
    const botao = document.createElement('button');
    botao.type = 'button'; botao.textContent = texto;
    botao.className = `px-4 py-3 rounded text-sm md:text-base font-bold text-white tracking-wide shadow-md hover:brightness-110 active:scale-[.98] transition ${classe}`;
    botao.addEventListener('click', acao);
    return botao;
}

async function obterImagemRetrato(idFicha, ficha) {
    if (!ficha.fotoPersonagem) return '';
    try {
        const imagem = await getDoc(doc(db, 'fichas', idFicha, 'imagens', 'personagem'));
        if (imagem.exists() && imagem.data().imagem) return imagem.data().imagem;
    } catch (e) { console.warn('Não foi possível carregar o retrato:', idFicha, e); }
    const html = ficha.fotoPersonagem || '';
    const match = html.match(/<img[^>]+src=["']([^"']+)["']/i);
    return match ? match[1] : '';
}

const encerrarCartoesSaude = new Set();

let sequenciaIndicadorPontosVidaCard = 0;

function criarIndicadorPontosVidaCard() {
    const prefixo = `gm-pv-${++sequenciaIndicadorPontosVidaCard}`;
    return `<div class="gm-pv-status pv-status-sem-dados" data-pv-status>
        <div class="gm-pv-status-cabecalho"><strong data-pv-status-nome>PV NÃO DEFINIDO</strong><span data-pv-status-percentual>Informe o PV máximo</span></div>
        <div class="gm-pv-status-ecg" aria-hidden="true"><svg class="gm-pv-status-linha" viewBox="0 0 300 60" preserveAspectRatio="none">
            <defs>
                <path id="${prefixo}-wave-bem" d="M0 30 H34 C43 30 47 27 53 26 C59 26 62 29 68 30 H91 L100 30 L108 7 L120 53 L132 22 L140 30 H150"></path>
                <path id="${prefixo}-wave-atencao" d="M0 30 H11 L18 30 L24 19 L30 36 L36 30 H49 L56 30 L63 8 L72 51 L80 22 L87 30 H97 L104 30 L110 18 L117 38 L124 30 H136 L142 30 L148 23 L150 30"></path>
                <path id="${prefixo}-wave-cuidado" d="M0 30 H6 L12 30 L17 14 L23 43 L29 27 L34 30 H42 L48 30 L54 5 L62 54 L70 21 L76 30 H84 L90 30 L96 16 L102 40 L108 30 H116 L122 30 L128 9 L136 50 L144 23 L150 30"></path>
                <path id="${prefixo}-wave-perigo" d="M0 30 H5 L10 27 L14 32 L19 11 L24 46 L29 21 L33 30 H38 L42 28 L47 35 L52 4 L58 54 L64 18 L70 30 H76 L81 26 L85 34 L90 8 L96 48 L102 24 L108 30 H114 L119 29 L123 32 L128 2 L135 57 L141 20 L146 30 H150"></path>
                <path id="${prefixo}-wave-envenenado" d="M0 30 H9 L16 29 L22 7 L29 52 L36 21 L43 30 H53 L61 30 L67 18 L73 38 L80 30 H89 L96 28 L102 4 L109 55 L116 20 L124 30 H134 L141 30 L147 13 L150 30"></path>
                <path id="${prefixo}-wave-doente" d="M0 30 H9 L18 30 L24 23 L30 37 L36 27 L42 30 H51 L59 13 L66 46 L73 24 L80 30 H90 L96 20 L103 39 L110 30 H121 L129 15 L136 44 L144 26 L150 30"></path>
                <linearGradient id="${prefixo}-wave-misto-grad" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="300" y2="0"><stop offset="0" stop-color="#c04cff"></stop><stop offset=".5" stop-color="#c04cff"></stop><stop offset=".5" stop-color="#c48a44"></stop><stop offset="1" stop-color="#c48a44"></stop></linearGradient>
            </defs>
            <use class="gm-pv-wave-bem" href="#${prefixo}-wave-bem"></use><use class="gm-pv-wave-bem" href="#${prefixo}-wave-bem" x="150"></use>
            <use class="gm-pv-wave-atencao" href="#${prefixo}-wave-atencao"></use><use class="gm-pv-wave-atencao" href="#${prefixo}-wave-atencao" x="150"></use>
            <use class="gm-pv-wave-cuidado" href="#${prefixo}-wave-cuidado"></use><use class="gm-pv-wave-cuidado" href="#${prefixo}-wave-cuidado" x="150"></use>
            <use class="gm-pv-wave-perigo" href="#${prefixo}-wave-perigo"></use><use class="gm-pv-wave-perigo" href="#${prefixo}-wave-perigo" x="150"></use>
            <use class="gm-pv-wave-envenenado" href="#${prefixo}-wave-envenenado"></use><use class="gm-pv-wave-envenenado" href="#${prefixo}-wave-envenenado" x="150"></use>
            <use class="gm-pv-wave-doente" href="#${prefixo}-wave-doente"></use><use class="gm-pv-wave-doente" href="#${prefixo}-wave-doente" x="150"></use>
            <use class="gm-pv-wave-misto" href="#${prefixo}-wave-envenenado"></use><use class="gm-pv-wave-misto" href="#${prefixo}-wave-envenenado" x="150"></use>
        </svg></div>
        <p class="pv-ferimentos" data-pv-ferimentos hidden></p>
    </div>`;
}

function atualizarIndicadorPontosVidaCard(painel, dados) {
    const status = painel.querySelector('[data-pv-status]');
    if (!status) return;
    const condicoes = Array.isArray(dados.condicoesSaude) ? dados.condicoesSaude.filter(Boolean) : [];
    const estado = calcularEstadoPontosVida(dados.pontosVidaAtual, dados.pontosVidaMaximo, condicoes);
    painel.querySelector('pv-coracao')?.mostrar(painel, dados.pontosVidaAtual, dados.pontosVidaMaximo, sobrevivencia.ativa && dados.sobrevivencia);
    status.classList.remove('pv-status-bem', 'pv-status-atencao', 'pv-status-cuidado', 'pv-status-perigo', 'pv-status-envenenado', 'pv-status-doente', 'pv-status-misto', 'pv-status-sem-dados');
    status.classList.add(estado.classe);
    status.querySelector('[data-pv-status-nome]').textContent = estado.rotulo;
    status.querySelector('[data-pv-status-percentual]').textContent = estado.detalhe;
    atualizarResumoFerimentos(status.querySelector('[data-pv-ferimentos]'), estado.ferimentos);
    return estado;
}

function criarPreviaSaudeFicha(ficha) {
    const painel = document.createElement('section');
    painel.className = 'previa-saude-ficha';
    painel.setAttribute('aria-label', 'Pontos de vida');
    painel.innerHTML = `
        <h4><pv-coracao aria-hidden="true"></pv-coracao> Pontos de vida</h4>
        <dl class="previa-saude-pv">
            <div><dt>Atual</dt><dd data-previa-pv-atual></dd></div>
            <div><dt>Máximo</dt><dd data-previa-pv-maximo></dd></div>
        </dl>
        ${criarIndicadorPontosVidaCard()}
        <ul class="previa-saude-estados">
            <li class="previa-saude-veneno" data-previa-veneno><i class="fa-solid fa-skull-crossbones" aria-hidden="true"></i> <span>Envenenado<span class="sr-only" data-previa-estado></span></span></li>
            <li class="previa-saude-doente" data-previa-doente><i class="fa-solid fa-virus" aria-hidden="true"></i> <span>Doente<span class="sr-only" data-previa-estado></span></span></li>
        </ul>`;
    atualizarPreviaSaudeFicha(painel, ficha);
    return painel;
}

function atualizarPreviaSaudeFicha(painel, ficha) {
    const valorPV = valor => String(valor ?? '').trim() || '—';
    painel.querySelector('[data-previa-pv-atual]').textContent = valorPV(ficha.pontosVidaAtual);
    painel.querySelector('[data-previa-pv-maximo]').textContent = valorPV(ficha.pontosVidaMaximo);

    const estado = atualizarIndicadorPontosVidaCard(painel, ficha);
    for (const [seletor, ativo] of [['[data-previa-veneno]', estado.envenenado], ['[data-previa-doente]', estado.doente]]) {
        const item = painel.querySelector(seletor);
        item.toggleAttribute('data-ativo', ativo);
        item.querySelector('[data-previa-estado]').textContent = ativo ? ' ativo' : ' inativo';
    }
}

function criarEditorSaudeMestre(idFicha) {
    const ref = doc(db, 'fichas', idFicha);
    const historicoRef = collection(ref, 'historicoEdicoes');
    const painel = document.createElement('section');
    painel.className = 'gm-saude-ficha';
    painel.innerHTML = `
        <h4><pv-coracao aria-hidden="true"></pv-coracao> Pontos de vida</h4>
        <div class="gm-saude-pv">
            <label>Atual<input type="number" min="0" step="1" data-pv="pontosVidaAtual"></label>
            <label>Máximo<input type="number" min="0" step="1" data-pv="pontosVidaMaximo"></label>
        </div>
        ${criarIndicadorPontosVidaCard()}
        <div class="gm-saude-estados" aria-label="Estados de saúde">
            <label class="gm-estado-veneno"><input type="checkbox" data-veneno> <span>Envenenado</span></label>
            <label class="gm-estado-doente"><input type="checkbox" data-doente> <span>Doente</span></label>
        </div>
        <div class="gm-saude-detalhes">
            <details class="gm-ficha-controle">
                <summary><i class="fa-solid fa-heart-pulse" aria-hidden="true"></i><span>Condições de saúde</span></summary>
                <div class="gm-ficha-controle-corpo"><div data-condicoes></div><button type="button" data-adicionar-condicao>+ Adicionar condição</button></div>
            </details>
            <details class="gm-ficha-controle" data-historico>
                <summary><i class="fa-solid fa-clock-rotate-left" aria-hidden="true"></i><span>Histórico de edições</span></summary>
                <div class="gm-ficha-controle-corpo"><ol></ol><button type="button" data-apagar-historico>Excluir histórico</button></div>
            </details>
            <button class="gm-ficha-permissao" type="button" data-novo-turno><i class="fa-solid fa-shoe-prints" aria-hidden="true"></i><span>Novo turno</span></button>
            <button class="gm-ficha-permissao" type="button" data-bloquear disabled><i class="fa-solid fa-lock" aria-hidden="true"></i><span>Carregando permissão…</span></button>
            <p class="gm-ficha-controle-status" data-retorno role="status"></p>
        </div>`;
    const selecionar = seletor => painel.querySelector(seletor);
    const atualizarAjudaCardPV = instalarAjudaFerimentos(
        selecionar('h4'), selecionar('[data-pv-status]'),
        selecionar('[data-pv="pontosVidaAtual"]'), selecionar('[data-pv="pontosVidaMaximo"]')
    );
    const retorno = selecionar('[data-retorno]');
    const intensidades = document.createElement('div');
    intensidades.className = 'saude-intensidades';
    selecionar('.gm-saude-estados').after(intensidades);
    const controles = ESTADOS_SAUDE.map((estado, indice) => {
        const campo = selecionar(indice === 0 ? '[data-veneno]' : '[data-doente]');
        const controle = criarSeletorIntensidade(estado, configuracao => {
            void alterarCondicoes(lista => ajustarEstadoSaude(lista, estado, { configuracao }));
        });
        intensidades.append(controle.rotulo);
        const atualizarAjuda = instalarAjudaSaude(campo, controle.seletor, estado.nome, estado.id === SAUDE_ID_VENENO);
        return { estado, campo, atualizarAjuda, ...controle };
    });
    const bloquear = selecionar('[data-bloquear]');
    const condicoes = selecionar('[data-condicoes]');
    instalarAjudaCondicao(condicoes.closest('details').querySelector('summary span'), condicoes);
    const historico = selecionar('[data-historico]');
    let dados = {};
    const medicinaMestre = criarPainelMedicina((tabela, indice) => rolarMedicina(ref, tabela, indice, usuarioAtual, true));
    historico.before(medicinaMestre.painel);
    let pararHistorico;
    let anteriores;

    async function executar(acao, mensagemSucesso = '') {
        try {
            await acao();
            retorno.textContent = mensagemSucesso;
        } catch (erro) {
            console.error('Controle da ficha:', erro);
            retorno.textContent = erro.message === 'Alteração salva, mas o histórico falhou.'
                ? erro.message : 'Não foi possível concluir. Confira a conexão e tente novamente.';
        }
    }

    function alterarSaude(obterAlteracoes, mensagemSucesso) {
        return executar(async () => {
            const campos = await runTransaction(db, async tx => {
                const atual = (await tx.get(ref)).data();
                if (!atual) throw new Error('Ficha indisponível');
                const alteracoes = obterAlteracoes(atual);
                ajustarCorridaNaFicha(tx, ref, atual, alteracoes);
                tx.update(ref, alteracoes);
                monitorarPreviaEntrada(tx, idFicha, atual, alteracoes);
                const chaves = Object.keys(alteracoes).filter(chave => !mesmaInformacao(atual[chave], alteracoes[chave]));
                return [...chaves, ...auditarCalculoSaude(atual, { ...atual, ...alteracoes }, chaves)];
            });
            if (!campos.length) return;
            try {
                await addDoc(historicoRef, { campos, imagens: [], autorUid: usuarioAtual.uid, quando: serverTimestamp() });
            } catch (erro) {
                console.error('Histórico de saúde:', erro);
                throw new Error('Alteração salva, mas o histórico falhou.');
            }
        }, mensagemSucesso);
    }

    function alterarCondicoes(alterar, mensagemSucesso) {
        return alterarSaude(atual => ({ condicoesSaude: alterar(atual.condicoesSaude || []) }), mensagemSucesso);
    }

    function editarCondicao(id, alterar, mensagemSucesso) {
        return alterarCondicoes(
            lista => lista.map(condicao => condicao.id === id ? alterar(condicao) : condicao),
            mensagemSucesso
        );
    }

    const sincronizarBarraMestre = instalarBarraPV(selecionar('[data-pv="pontosVidaAtual"]'), selecionar('[data-pv="pontosVidaMaximo"]'), undefined, tocarCoracaoPV);
    editarPV(selecionar('[data-pv="pontosVidaAtual"]'), selecionar('[data-pv="pontosVidaMaximo"]'));
    for (const campo of painel.querySelectorAll('[data-pv]')) {
        campo.addEventListener('change', () => {
            if (!campo.reportValidity()) return;
            const valor = campo.value;
            void alterarSaude(() => ({ [campo.dataset.pv]: valor }));
        });
    }
    for (const { campo, estado } of controles) {
        campo.addEventListener('change', () => {
            const marcado = campo.checked;
            void alterarCondicoes(lista => ajustarEstadoSaude(lista, estado, { ativo: marcado }));
        });
    }
    selecionar('[data-novo-turno]').disabled = combateArsenalAtivo();
    selecionar('[data-novo-turno]').onclick = evento => {
        if (combateArsenalAtivo()) return;
        const botao = evento.currentTarget;
        botao.disabled = true;
        botao.dataset.repondo = 'true';
        void executar(() => reporMovimentoFicha(ref), 'Novo turno registrado.').finally(() => {
            delete botao.dataset.repondo;
            botao.disabled = combateArsenalAtivo();
        });
    };
    selecionar('[data-adicionar-condicao]').onclick = () => {
        const id = crypto.randomUUID();
        void alterarCondicoes(lista => [...lista, { id, nome: 'Nova condição', efeitos: [] }]);
    };
    bloquear.onclick = async () => {
        const bloqueada = !dados.edicaoBloqueada;
        if (bloqueada && !await confirmar('Bloquear a edição desta ficha para os jogadores?')) return;
        void executar(() => updateDoc(ref, { edicaoBloqueada: bloqueada }));
    };

    function botao(texto, acao) {
        const elemento = document.createElement('button');
        elemento.type = 'button';
        elemento.textContent = texto;
        elemento.onclick = acao;
        return elemento;
    }

    function renderizarCondicoes(lista) {
        if (mesmaInformacao(anteriores, lista)) return;
        anteriores = lista;
        condicoes.replaceChildren();
        for (const condicao of lista.filter(Boolean)) {
            if (ESTADOS_SAUDE.some(estado => estado.id === condicao.id)) continue;
            const caixa = document.createElement('div');
            const nome = document.createElement('input');
            nome.value = condicao.nome || '';
            nome.maxLength = 80;
            nome.setAttribute('aria-label', 'Nome da condição');
            nome.onchange = () => {
                const valor = nome.value.trim();
                void editarCondicao(condicao.id, item => ({ ...item, nome: valor }));
            };
            caixa.append(nome);
            for (const [indice, efeito] of (condicao.efeitos || []).entries()) {
                const linha = document.createElement('div');
                linha.className = 'gm-saude-efeito';
                const atributo = document.createElement('select');
                atributo.setAttribute('aria-label', 'Atributo afetado');
                atributo.append(new Option('Escolha o atributo', ''), ...SAUDE_ATRIBUTOS.map(([id, nomeAtributo]) => new Option(nomeAtributo, id)));
                atributo.value = efeito.atributo || '';
                const valor = document.createElement('input');
                valor.type = 'number';
                valor.step = '1';
                valor.value = efeito.valor ?? 0;
                valor.setAttribute('aria-label', 'Modificador');
                atributo.required = true;
                valor.required = true;

                const confirmar = botao('✓', async () => {
                    if (!atributo.reportValidity() || !valor.reportValidity()) return;
                    const alteracoes = { atributo: atributo.value, valor: Number(valor.value) };
                    confirmar.disabled = true;
                    try {
                        await editarCondicao(condicao.id, item => ({
                            ...item,
                            efeitos: item.efeitos.map((atual, posicao) =>
                                posicao === indice ? { ...atual, ...alteracoes } : atual
                            )
                        }), 'Efeito salvo.');
                    } finally {
                        confirmar.disabled = false;
                    }
                });
                confirmar.className = 'gm-saude-confirmar-efeito';
                confirmar.title = 'Salvar efeito';
                confirmar.setAttribute('aria-label', confirmar.title);
                valor.addEventListener('keydown', evento => {
                    if (evento.key !== 'Enter') return;
                    evento.preventDefault();
                    confirmar.click();
                });
                const remover = botao('✕', async () => {
                    if (await confirmar('Remover este efeito?')) void editarCondicao(condicao.id, item => ({
                        ...item, efeitos: item.efeitos.filter((_, posicao) => posicao !== indice)
                    }));
                });
                remover.setAttribute('aria-label', 'Remover efeito');
                remover.title = 'Remover efeito';
                linha.append(atributo, valor, confirmar, remover);
                caixa.append(linha);
            }
            caixa.append(botao('+ Efeito', () => void editarCondicao(condicao.id, item => ({
                ...item, efeitos: [...(item.efeitos || []), { atributo: '', valor: 0 }]
            }))));
            caixa.append(botao('Excluir condição', async () => {
                if (await confirmar('Excluir esta condição?')) void alterarCondicoes(itens => itens.filter(item => item.id !== condicao.id));
            }));
            condicoes.append(caixa);
        }
    }

    historico.ontoggle = () => {
        pararHistorico?.();
        if (!historico.open) return;
        pararHistorico = onSnapshot(query(historicoRef, orderBy('quando', 'desc'), limit(100)), retrato => {
            const lista = historico.querySelector('ol');
            lista.replaceChildren();
            if (retrato.empty) lista.textContent = 'Nenhuma edição registrada.';
            retrato.forEach(registro => {
                const { quando, campos, imagens, autorUid } = registro.data();
                const item = document.createElement('li');
                const alterados = [...(campos || []), ...(imagens?.length ? ['Imagens'] : [])];
                item.textContent = `${quando?.toDate().toLocaleString('pt-BR') || 'Agora'} · ${autorUid} · ${alterados.join(', ') || 'Salvamento sem alteração de campos'}`;
                lista.append(item);
            });
        }, () => { retorno.textContent = 'Não foi possível consultar o histórico.'; });
    };
    selecionar('[data-apagar-historico]').onclick = async () => {
        if (!await confirmar('Excluir todo o histórico de edições desta ficha?')) return;
        void executar(async () => {
            const registros = (await getDocs(historicoRef)).docs;
            for (let indice = 0; indice < registros.length; indice += 400) {
                const lote = writeBatch(db);
                registros.slice(indice, indice + 400).forEach(registro => lote.delete(registro.ref));
                await lote.commit();
            }
        });
    };
    const pararFicha = onSnapshot(ref, retrato => {
        if (!retrato.exists()) return;
        dados = retrato.data();
        for (const campo of painel.querySelectorAll('[data-pv]')) {
            if (document.activeElement !== campo) campo.value = dados[campo.dataset.pv] ?? '';
        }
        sincronizarBarraMestre();
        atualizarIndicadorPontosVidaCard(painel, dados);
        atualizarAjudaCardPV();
        medicinaMestre.renderizar(dados.talentosAdquiridos || [], commEhMestre());
        const lista = dados.condicoesSaude || [];
        for (const { estado, campo, rotulo, seletor, atualizarAjuda } of controles) {
            campo.checked = estadoSaudeAtivo(lista, estado.id);
            rotulo.hidden = !campo.checked;
            seletor.value = configuracaoEstadoSaude(lista.find(condicao => condicao?.id === estado.id));
            atualizarAjuda();
        }
        bloquear.disabled = false;
        bloquear.querySelector('span').textContent = dados.edicaoBloqueada ? 'Desbloquear edição' : 'Bloquear edição';
        renderizarCondicoes(lista);
    }, () => { retorno.textContent = 'Não foi possível acompanhar os dados da ficha.'; });
    encerrarCartoesSaude.add(() => { pararFicha(); pararHistorico?.(); });
    return painel;
}

async function criarCardFicha(idFicha, ficha, modoMestre = false) {
    const card = document.createElement('article');
    card.className = 'bg-[#211b17] text-[#e6d5b8] rounded-lg overflow-hidden border-2 border-[#7a4e32] shadow-xl flex flex-col';
    const nome = document.createElement('h3');
    nome.className = 'fonte-titulo px-4 py-3 break-words ' + (modoMestre ? 'text-3xl' : 'text-2xl');
    nome.textContent = ficha.nome || 'Personagem sem nome';
    const retrato = document.createElement('div');
    retrato.className = 'h-56 bg-black/50 flex items-center justify-center overflow-hidden';
    retrato.innerHTML = '<div class="text-center text-white/40"><div class="text-5xl">☣</div><div class="text-xs mt-2">SEM RETRATO</div></div>';
    obterImagemRetrato(idFicha, ficha).then(src => {
        if (src) { const img = document.createElement('img'); img.src = src; img.alt = ficha.nome || 'Personagem'; img.className = 'w-full h-full object-cover object-top'; retrato.replaceChildren(img); }
    });
    const conteudo = document.createElement('div');
    conteudo.className = 'p-4 flex flex-col gap-2 flex-1';

    if (modoMestre) {
        const infoBox = document.createElement('div');
        infoBox.className = 'bg-black text-white p-3 rounded-md shadow-inner texto-card-mestre flex flex-col gap-1';

        const nivelExp = document.createElement('p');
        nivelExp.className = 'text-base font-bold text-[#d2b48c]';
        nivelExp.textContent = `NÍVEL: ${ficha.nivel || '1'} | EXP: ${ficha.exp || '0'}`;

        const jogador = document.createElement('p');
        jogador.className = 'text-base font-bold text-white mt-2';
        const nomeDono = ficha.proprietarioNome || 'NÃO VINCULADO';
        jogador.textContent = `Jogador (Dono): ${nomeDono}`;

        const emailDono = document.createElement('p');
        emailDono.className = 'text-base font-bold text-white';
        emailDono.textContent = `Email do Dono: ${ficha.proprietarioEmail || (ficha.tipo === 'pdm' ? 'N/A' : 'Nenhum')}`;

        const uid = document.createElement('p');
        uid.className = 'text-base font-bold text-white break-all';
        uid.textContent = `UID do Dono: ${ficha.proprietarioUid || 'N/A'}`;

        infoBox.append(nivelExp, jogador, emailDono, uid);
        conteudo.append(infoBox);

        try {
            const acessosSnap = await getDocs(collection(db, 'fichas', idFicha, 'acessos'));
            if (!acessosSnap.empty) {
                const tituloAcesso = document.createElement('p');
                tituloAcesso.className = 'text-sm font-bold text-[#f3dfc1] mt-4 mb-2 border-b border-[#7a4e32] pb-1';
                tituloAcesso.textContent = 'CONVIDADOS COM ACESSO:';
                conteudo.append(tituloAcesso);

                for (const a of acessosSnap.docs) {
                    const d = a.data();
                    const linha = document.createElement('div');
                    linha.className = 'flex flex-col md:flex-row md:items-center justify-between gap-2 bg-black/30 p-2 rounded mb-1';

                    const txtConvidado = document.createElement('span');
                    txtConvidado.className = 'text-sm font-bold text-[#e6d5b8] break-all texto-card-mestre';
                    txtConvidado.textContent = `UID: ${a.id} | Permissão: ${d.permissao.toUpperCase()}`;

                    const acoesConv = document.createElement('div');
                    acoesConv.className = 'flex gap-1 mt-2 md:mt-0';

                    const btnMudar = document.createElement('button');
                    btnMudar.className = 'btn-azul px-2 py-1 rounded text-xs font-bold w-full md:w-auto';
                    btnMudar.textContent = d.permissao === 'editar' ? 'MUDAR P/ VER' : 'MUDAR P/ EDITAR';
                    btnMudar.onclick = () => { tocarSom(audioClique); mudarPermissao(idFicha, a.id, d.permissao); };

                    const btnRevogar = document.createElement('button');
                    btnRevogar.className = 'btn-perigo px-2 py-1 rounded text-xs font-bold w-full md:w-auto';
                    btnRevogar.textContent = 'REVOGAR';
                    btnRevogar.onclick = () => { tocarSom(audioClique); revogarAcesso(idFicha, a.id); };

                    acoesConv.append(btnMudar, btnRevogar);
                    linha.append(txtConvidado, acoesConv);
                    conteudo.append(linha);
                }
            }
        } catch (e) {}
    } else {
        const tipo = ficha.tipo === 'pdm' ? 'PDM' : 'PERSONAGEM';
        const detalhes = document.createElement('p'); detalhes.className = 'text-sm text-[#d2b48c]';
        detalhes.textContent = `${tipo} • Nível ${ficha.nivel || '1'} • EXP ${ficha.exp || '0'}`;
        conteudo.append(detalhes, criarPreviaSaudeFicha(ficha));
    }

    const acoes = document.createElement('div'); acoes.className = 'mt-auto pt-3 flex flex-wrap gap-2';

    const linkFicha = document.createElement('a');
    linkFicha.href = `${window.location.pathname}?ficha=${idFicha}`;
    linkFicha.target = '_blank';
    linkFicha.rel = 'opener';
    linkFicha.textContent = modoMestre ? 'ABRIR / EDITAR' : 'ABRIR FICHA';
    linkFicha.className = 'px-4 py-3 rounded text-sm md:text-base font-bold text-white tracking-wide shadow-md hover:brightness-110 active:scale-[.98] transition inline-block text-center cursor-pointer';
    linkFicha.classList.add(modoMestre ? 'btn-perigo' : 'btn-verde');
    linkFicha.onclick = () => tocarSom(audioClique);
    acoes.append(linkFicha);

    if (modoMestre) {
        acoes.append(criarBotaoPainel(ficha.edicaoBloqueada ? 'DESBLOQUEAR EDIÇÃO' : 'BLOQUEAR EDIÇÃO', ficha.edicaoBloqueada ? 'btn-verde' : 'btn-cinza', async () => {
            if (!ficha.edicaoBloqueada && !await confirmar('Bloquear a edição desta ficha para o jogador?')) return;
            try {
                await updateDoc(doc(db, 'fichas', idFicha), { edicaoBloqueada: !ficha.edicaoBloqueada });
                await carregarDashboardMestre();
            } catch (erro) {
                alert(`Não foi possível alterar o bloqueio (${erro.code || 'erro'}).`);
            }
        }));
        acoes.append(criarBotaoPainel('CONVIDAR POR LINK', 'btn-roxo', () => { tocarSom(audioClique); gerarLinkConvite(idFicha); }));
        if (ficha.proprietarioUid) acoes.append(criarBotaoPainel('COPIAR UID', 'btn-azul', () => { tocarSom(audioClique); copiarTexto(ficha.proprietarioUid); }));
        acoes.append(criarBotaoPainel('DUPLICAR', 'btn-azul', () => { tocarSom(audioClique); duplicarFicha(idFicha, ficha); }));
        acoes.append(criarBotaoPainel('VINCULAR JOGADOR', 'btn-verde', () => { tocarSom(audioClique); vincularJogador(idFicha, ficha); }));
        if (ficha.proprietarioUid) acoes.append(criarBotaoPainel('DESVINCULAR', 'btn-cinza', () => { tocarSom(audioClique); desvincularJogador(idFicha, ficha); }));
        acoes.append(criarBotaoPainel('EXCLUIR', 'btn-perigo', () => { tocarSom(audioClique); excluirFicha(idFicha, ficha); }));
    }

    conteudo.append(acoes);
    card.append(nome);
    if (modoMestre) {
        const editorSaude = criarEditorSaudeMestre(idFicha);
        const detalhesSaude = editorSaude.querySelector('.gm-saude-detalhes');
        detalhesSaude?.remove();
        card.append(editorSaude, sobrevivencia.card(idFicha));

        const expansivel = document.createElement('details');
        expansivel.className = 'gm-ficha-expansivel';
        const resumo = document.createElement('summary');
        resumo.innerHTML = '<i class="fa-solid fa-sliders" aria-hidden="true"></i><span>Abrir ficha e controles</span>';
        const rotuloResumo = resumo.querySelector('span');
        const corpo = document.createElement('div');
        corpo.className = 'gm-ficha-expansivel-corpo';
        if (detalhesSaude) {
            if (ficha.tipo !== 'pdm') {
                const creditos = criarPainelExtraImagem(idFicha, () => usuarioAtual);
                detalhesSaude.insertBefore(creditos, detalhesSaude.querySelector('[data-bloquear]'));
            }
            if (politicaEntradaFicha && ficha.tipo !== 'pdm') {
                detalhesSaude.append(criarControlesEntradaFicha(idFicha, ficha.proprietarioUid || idFicha));
            }
            corpo.append(detalhesSaude);
        }
        corpo.append(retrato, conteudo);
        expansivel.append(resumo, corpo);
        expansivel.addEventListener('toggle', () => {
            rotuloResumo.textContent = expansivel.open ? 'Recolher ficha' : 'Abrir ficha e controles';
            if (!expansivel.open) expansivel.querySelectorAll('details[open]').forEach(item => { item.open = false; });
        });
        card.append(expansivel);
    } else {
        card.append(retrato, conteudo);
    }
    return card;
}

async function carregarDashboardJogador() {
    encerrarListenersPreviaSaude();
    const listeners = listenersPreviaSaude;
    const lista = document.getElementById('cards-jogador');
    lista.innerHTML = '<p class="text-[#111] text-lg">Carregando seus personagens...</p>';
    try {
        const encontrados = new Map();
        const uid = usuarioAtual.uid;
        const colecaoPainel = politicaEntradaFicha?.exigirAprovacao ? 'previasFichas' : 'fichas';
        const [propria, vinculadas] = await Promise.allSettled([
            getDoc(doc(db, colecaoPainel, uid)),
            getDocs(query(collection(db, colecaoPainel), where('proprietarioUid', '==', uid)))
        ]);
        if (listeners !== listenersPreviaSaude) return;
        const falhas = [propria, vinculadas].filter(resultado => resultado.status === 'rejected');
        if (propria.status === 'fulfilled' && propria.value.exists()) {
            encontrados.set(propria.value.id, propria.value.data());
        }
        if (vinculadas.status === 'fulfilled') vinculadas.value.forEach(d => encontrados.set(d.id, d.data()));
        if (!encontrados.size && falhas.length) throw falhas[0].reason;
        for (const falha of falhas) console.warn('Parte das fichas não carregou:', falha.reason);
        lista.innerHTML = '';
        if (!encontrados.size) {
            lista.innerHTML = `<p class="text-[#111] text-xl font-bold col-span-full text-center py-10">Nenhum personagem encontrado nesta conta.<br>
            <span class="text-2xl font-bold mt-4 block text-[#8a1313] bg-[#e6d5b8]/80 p-4 rounded-lg border-2 border-[#8a1313] shadow-md">
                ⚠️ SUA CONTA FOI CRIADA COM SUCESSO!<br>
                <span class="text-lg font-normal mt-2 block text-[#1a110a]">Peça ao Mestre para vincular uma ficha ao seu UID:</span>
                <span class="font-mono bg-black/20 px-2 py-2 rounded select-all mt-2 block w-full max-w-full box-border text-white text-sm break-all whitespace-normal overflow-hidden shadow-inner">${usuarioAtual.uid}</span>
            </span></p>`;
            return;
        }
        for (const [id, ficha] of [...encontrados.entries()].sort((a,b) => (a[1].nome || '').localeCompare(b[1].nome || '', 'pt-BR'))) {
            const card = await criarCardFicha(id, ficha);
            if (listeners !== listenersPreviaSaude) return;
            lista.appendChild(card);

            const painelSaude = card.querySelector('.previa-saude-ficha');
            let saudeAnterior = ficha;
            function saudeIndisponivel() {
                atualizarPreviaSaudeFicha(painelSaude, {});
                painelSaude.querySelector('[data-pv-status-percentual]').textContent = 'Saúde indisponível';
            }
            const encerrar = onSnapshot(doc(db, colecaoPainel, id), retrato => {
                if (listeners !== listenersPreviaSaude) return;
                if (!retrato.exists()) {
                    saudeIndisponivel();
                    saudeAnterior = null;
                    return;
                }
                const dados = retrato.data();
                if (saudeAnterior && camposSaudeAoVivo.every(campo =>
                    mesmaInformacao(dados[campo], saudeAnterior[campo]))) return;
                atualizarPreviaSaudeFicha(painelSaude, dados);
                saudeAnterior = dados;
            }, erro => {
                if (listeners !== listenersPreviaSaude) return;
                saudeIndisponivel();
                console.warn('Não foi possível acompanhar a saúde na prévia:', erro);
            });
            listeners.add(encerrar);
        }
    } catch (e) {
        if (listeners !== listenersPreviaSaude) return;
        encerrarListenersPreviaSaude();
        console.error('Erro ao carregar painel do jogador:', e);
        const erro = document.createElement('p');
        erro.className = 'text-red-800 col-span-full font-bold text-lg';
        erro.textContent = `Não foi possível listar seus personagens (${e.code || 'erro'}). Use Recarregar para tentar novamente.`;
        lista.replaceChildren(erro);
    }
}

async function atualizarDiretorioPersonagem(fichaId, nome) {
    if (!fichaId || fichaAtualTipo === 'pdm' || !['dono', 'mestre'].includes(modoAcesso)) return;
    const nomeSeguro = String(nome || '').trim().slice(0, 100);
    if (!nomeSeguro) return;
    await setDoc(doc(db, 'personagensPublicos', fichaId), {
        nome: nomeSeguro,
        atualizadoEm: serverTimestamp()
    }, { merge: true });
}

async function sincronizarDiretorioPersonagens(documentosFichas) {
    const permitidas = documentosFichas
        .map(documento => ({ id: documento.id, dados: documento.data() }))
        .filter(({ dados }) => dados.tipo !== 'pdm' && String(dados.nome || '').trim())
        .map(({ id, dados }) => ({ id, nome: String(dados.nome).trim().slice(0, 100) }));
    const nomesAtuais = new Map(permitidas.map(personagem => [personagem.id, personagem.nome]));
    const snapshot = await getDocs(collection(db, 'personagensPublicos'));
    const existentes = new Map(snapshot.docs.map(documento => [documento.id, documento.data().nome]));
    const operacoes = [];
    for (const personagem of permitidas) {
        if (existentes.get(personagem.id) !== personagem.nome) {
            operacoes.push(setDoc(doc(db, 'personagensPublicos', personagem.id), {
                nome: personagem.nome,
                atualizadoEm: serverTimestamp()
            }, { merge: true }));
        }
    }
    for (const documento of snapshot.docs) {
        if (!nomesAtuais.has(documento.id)) operacoes.push(deleteDoc(documento.ref));
    }
    if (operacoes.length) await Promise.all(operacoes);
}

function acompanharTemaMesa(ehMestre) {
    const ref = doc(db, 'configuracoes', 'temaMesa');
    const painel = document.getElementById('tema-mesa');
    const form = painel.querySelector('form');
    const campo = form.querySelector('fieldset');
    const opcoes = Array.from(form.querySelectorAll('input[name="tema"]'));
    const botao = form.querySelector('button');
    const atual = painel.querySelector('#tema-mesa-atual');
    const aviso = form.querySelector('[role="status"]');
    const sessao = new AbortController();
    const { signal } = sessao;
    let ativo = null;
    let salvando = false;
    let conectado = false;
    let mensagem = '';

    // O banco só indica a opção. Os caminhos dos GIFs vêm da própria página.
    const fundo = opcao => 'url("' + opcao.dataset.gif + '")';
    function atualizarControles() {
        campo.disabled = !ehMestre || !conectado || salvando;
        botao.disabled = campo.disabled || form.elements.tema.value === ativo?.value;
        aviso.textContent = !conectado ? 'Aguardando conexão…' : salvando ? 'Aplicando à mesa…' : mensagem;
    }
    atual.textContent = 'Carregando…';
    atualizarControles();
    if (ehMestre) {
        for (const opcao of opcoes) opcao.parentElement.style.setProperty('--previa', fundo(opcao));
        form.addEventListener('change', () => {
            mensagem = '';
            atualizarControles();
        }, { signal });
        form.addEventListener('submit', async evento => {
            evento.preventDefault();
            if (botao.disabled) return;
            const tema = form.elements.tema.value;
            salvando = true;
            atualizarControles();
            try {
                await setDoc(ref, { tema });
                mensagem = 'Fundo salvo para toda a mesa.';
            } catch (erro) {
                mensagem = 'Não foi possível salvar o fundo. Tente novamente.';
                console.error('Falha ao salvar o fundo da mesa.', erro);
            } finally {
                salvando = false;
                if (!signal.aborted) atualizarControles();
            }
        }, { signal });
    }

    const parar = onSnapshot(ref, { includeMetadataChanges: true }, snapshot => {
        if (signal.aborted || snapshot.metadata.hasPendingWrites) return;
        conectado = !snapshot.metadata.fromCache;
        const tema = snapshot.data()?.tema;
        const opcao = opcoes.find(item => item.value === tema) || opcoes[0];
        if (opcao !== ativo) {
            if (opcao.value !== form.elements.tema.value) mensagem = '';
            ativo = opcao;
            ativo.checked = true;
            document.body.style.setProperty('--fundo-mesa', fundo(ativo));
            atual.textContent = 'Em uso · ' + ativo.nextElementSibling.textContent;
        }
        atualizarControles();
    }, erro => {
        if (signal.aborted) return;
        conectado = false;
        atualizarControles();
        atual.textContent = 'Sem sincronização';
        aviso.textContent = 'Não foi possível consultar o fundo da mesa. Recarregue a página.';
        console.error('Fundo da mesa indisponível.', erro);
    });
    return () => {
        sessao.abort();
        parar();
        painel.open = false;
        document.body.style.removeProperty('--fundo-mesa');
    };
}

const fichasParaPersonalizar = new Map();
const ID_DADOS_MESTRE = '@mestre';
const dadosMestreRef = doc(db, 'configuracoes', 'dadosMestre');

function aplicarTemaDados(elemento, id) {
    const tema = TEMAS_DADOS[normalizarTemaDados(id)];
    elemento.style.setProperty('--cor-dado', tema.corpo[0]);
    elemento.style.setProperty('--cor-faceta-dado', tema.corpo[1] || tema.corpo[0]);
    elemento.style.setProperty('--cor-terceira-dado', tema.corpo[2] || tema.corpo[0]);
    elemento.style.setProperty('--cor-numeros-dado', tema.numeros);
}

function preencherFichasDaPersonalizacao(documentos, perfilMestre) {
    const seletor = document.getElementById('personalizar-personagem');
    const selecionada = seletor.value;
    fichasParaPersonalizar.clear();
    fichasParaPersonalizar.set(ID_DADOS_MESTRE, normalizarPerfilDados(perfilMestre));
    seletor.replaceChildren(new Option('Mestre', ID_DADOS_MESTRE));
    for (const documento of documentos) {
        const ficha = documento.data();
        fichasParaPersonalizar.set(documento.id, normalizarPerfilDados(ficha.temaDados));
        const nome = String(ficha.nome || '').trim() || 'Personagem sem nome';
        const vinculo = ficha.tipo === 'pdm' ? 'PDM' : ficha.proprietarioNome || ficha.proprietarioEmail;
        seletor.add(new Option(vinculo ? `${nome} (${vinculo})` : nome, documento.id));
    }
    seletor.value = fichasParaPersonalizar.has(selecionada) ? selecionada : ID_DADOS_MESTRE;
    seletor.dispatchEvent(new Event('change'));
}

function configurarPersonalizacaoDados() {
    const formulario = document.getElementById('personalizar-dados-form');
    if (!formulario) return;

    const seletor = document.getElementById('personalizar-personagem');
    const opcoes = document.getElementById('personalizar-cores');
    const campoCores = document.getElementById('personalizar-cores-campo');
    const salvar = document.getElementById('personalizar-dados-salvar');
    const retorno = document.getElementById('personalizar-dados-retorno');
    const modo = document.getElementById('personalizar-modo');
    const porTipo = document.getElementById('personalizar-por-tipo');
    const avisoAleatorio = document.getElementById('personalizar-aleatorio');
    let salvando = false;

    const seletores = TIPOS_DE_DADOS.map(lados => {
        const rotulo = document.createElement('label');
        rotulo.textContent = `D${lados}`;
        const campo = document.createElement('select');
        campo.setAttribute('aria-label', `Cor do D${lados}`);
        const amostra = document.createElement('span');
        amostra.className = 'personalizar-amostra';
        amostra.textContent = String(lados);
        amostra.setAttribute('aria-hidden', 'true');
        campo.replaceChildren(...Object.entries(TEMAS_DADOS).map(([id, tema]) => new Option(tema.nome, id)));
        campo.addEventListener('change', () => aplicarTemaDados(amostra, campo.value));
        rotulo.append(campo, amostra);
        porTipo.appendChild(rotulo);
        return campo;
    });
    const perfilSelecionado = () => {
        if (modo.value === 'aleatorio') return 'aleatorio';
        if (modo.value === 'tipos') return 'tipos:' + seletores.map(campo => campo.value).join(',');
        return normalizarTemaDados(formulario.querySelector('input[name="tema-dados"]:checked')?.value);
    };

    for (const [id, tema] of Object.entries(TEMAS_DADOS)) {
        const opcao = document.createElement('label');
        opcao.className = 'personalizar-cor';
        const controle = document.createElement('input');
        controle.type = 'radio';
        controle.name = 'tema-dados';
        controle.value = id;
        const miniatura = document.createElement('span');
        miniatura.className = 'personalizar-amostra';
        miniatura.textContent = '20';
        miniatura.setAttribute('aria-hidden', 'true');
        aplicarTemaDados(miniatura, id);
        if (tema.translucido) miniatura.classList.add('personalizar-acrilico');
        const legenda = document.createElement('span');
        legenda.textContent = tema.nome;
        opcao.append(controle, miniatura, legenda);
        opcoes.appendChild(opcao);
    }

    const sincronizar = () => {
        const existe = fichasParaPersonalizar.has(seletor.value);
        seletor.disabled = salvando || !fichasParaPersonalizar.size;
        campoCores.disabled = salvando || !existe;
        opcoes.hidden = modo.value !== 'unica';
        porTipo.hidden = modo.value !== 'tipos';
        avisoAleatorio.hidden = modo.value !== 'aleatorio';
        salvar.disabled = salvando || !existe || perfilSelecionado() === fichasParaPersonalizar.get(seletor.value);
    };

    seletor.addEventListener('change', () => {
        const tema = fichasParaPersonalizar.get(seletor.value) || TEMA_DADOS_PADRAO;
        modo.value = tema.startsWith('tipos:') ? 'tipos' : tema === 'aleatorio' ? 'aleatorio' : 'unica';
        const cores = tema.startsWith('tipos:') ? tema.slice(6).split(',') : [];
        const padrao = normalizarTemaDados(tema);
        for (const controle of opcoes.querySelectorAll('input')) controle.checked = controle.value === padrao;
        seletores.forEach((campo, i) => {
            campo.value = cores[i] || padrao;
            aplicarTemaDados(campo.closest('label').querySelector('.personalizar-amostra'), campo.value);
        });
        retorno.textContent = '';
        sincronizar();
    });

    campoCores.addEventListener('change', () => {
        retorno.textContent = '';
        sincronizar();
    });

    formulario.addEventListener('submit', async evento => {
        evento.preventDefault();
        if (!commEhMestre() || salvando || salvar.disabled) return;
        const id = seletor.value;
        const temaDados = perfilSelecionado();
        salvando = true;
        retorno.textContent = 'Salvando a cor…';
        sincronizar();
        try {
            if (id === ID_DADOS_MESTRE) await setDoc(dadosMestreRef, { temaDados });
            else await updateDoc(doc(db, 'fichas', id), { temaDados });
            fichasParaPersonalizar.set(id, temaDados);
            retorno.textContent = 'Cor salva.';
        } catch (erro) {
            console.error('Falha ao personalizar os dados:', erro);
            retorno.textContent = 'Não foi possível salvar a cor. Tente novamente.';
        } finally {
            salvando = false;
            sincronizar();
        }
    });

    sincronizar();
}

configurarPersonalizacaoDados();

function configurarAparenciaCentral() {
    const central = document.getElementById('dashboard-mestre');
    const botoes = document.getElementById('personalizar-cor-botoes');
    const letras = document.getElementById('personalizar-cor-letras');
    const fonte = document.getElementById('personalizar-fonte');
    const peso = document.getElementById('personalizar-peso-fonte');
    const restaurar = document.getElementById('personalizar-aparencia-restaurar');
    const status = document.getElementById('personalizar-aparencia-status');
    if (!central || !botoes || !letras || !fonte || !peso || !restaurar || !status) return;

    const chave = 'central-mestre-aparencia';
    const campos = { botoes, letras, fonte, peso };
    const modos = central.querySelectorAll('.modo-opcoes [data-modo]');
    for (const botao of modos) {
        botao.addEventListener('click', () => escolherDesempenho(botao.dataset.modo));
    }
    acompanharDesempenho(leve => {
        for (const botao of modos) {
            botao.setAttribute('aria-pressed', String((botao.dataset.modo === 'leve') === leve));
        }
    });
    const folhaFonte = document.createElement('link');
    folhaFonte.rel = 'stylesheet';
    function aplicar() {
        central.dataset.gmBotoes = botoes.value;
        central.dataset.gmLetras = letras.value;
        central.toggleAttribute('data-gm-fonte', Boolean(fonte.value));
        central.toggleAttribute('data-gm-peso', Boolean(peso.value));
        if (peso.value) central.style.setProperty('--gm-peso-escolhido', peso.value);
        else central.style.removeProperty('--gm-peso-escolhido');
        if (fonte.value) {
            const familiaGenerica = fonte.selectedOptions[0].parentElement.dataset.familia || 'sans-serif';
            central.style.setProperty('--gm-fonte-escolhida', JSON.stringify(fonte.value) + ', ' + familiaGenerica);
            const url = new URL('https://fonts.googleapis.com/css2');
            url.searchParams.set('family', fonte.value + ':wght@400;700');
            url.searchParams.set('display', 'swap');
            if (folhaFonte.href !== url.href) folhaFonte.href = url.href;
            if (!folhaFonte.isConnected) document.head.append(folhaFonte);
        } else {
            folhaFonte.remove();
            central.style.removeProperty('--gm-fonte-escolhida');
        }
    }

    function salvar() {
        aplicar();
        try {
            const preferencias = Object.fromEntries(Object.entries(campos).map(([id, campo]) => [id, campo.value]));
            localStorage.setItem(chave, JSON.stringify(preferencias));
            status.textContent = 'Aparência salva neste navegador.';
        } catch (erro) {
            status.textContent = 'Aparência aplicada nesta página. O navegador não permitiu salvar.';
        }
    }

    try {
        const preferencias = JSON.parse(localStorage.getItem(chave));
        for (const [id, campo] of Object.entries(campos)) {
            if ([...campo.options].some(opcao => opcao.value === preferencias?.[id])) campo.value = preferencias[id];
        }
    } catch (erro) {
        // A Central continua disponível mesmo com o armazenamento local indisponível.
    }

    aplicar();
    for (const campo of Object.values(campos)) campo.addEventListener('change', salvar);
    restaurar.addEventListener('click', () => {
        escolherDesempenho('completo');
        botoes.value = 'padrao';
        letras.value = 'padrao';
        fonte.value = peso.value = '';
        salvar();
    });
}

configurarAparenciaCentral();

// O seletor nativo continua recebendo os toques e o foco. A legenda pode ocupar várias linhas.
function prepararLegendasAparencia() {
    const painel = document.getElementById('personalizar-aparencia');
    const campos = painel.querySelectorAll('select');
    function atualizar() {
        for (const campo of campos) {
            campo.previousElementSibling.textContent = campo.selectedOptions[0]?.textContent || '';
        }
    }
    for (const campo of campos) {
        const caixa = document.createElement('span');
        caixa.className = 'aparencia-selecao';
        const legenda = document.createElement('span');
        legenda.setAttribute('aria-hidden', 'true');
        campo.before(caixa);
        caixa.append(legenda, campo);
        campo.addEventListener('change', atualizar);
    }
    document.getElementById('personalizar-aparencia-restaurar').addEventListener('click', atualizar);
    atualizar();
}
prepararLegendasAparencia();

async function carregarDashboardMestre(abertura) {
    iniciarHistoricoMovimento();
    for (const encerrar of encerrarCartoesSaude) encerrar();
    encerrarCartoesSaude.clear();
    const lista = document.getElementById('cards-mestre');
    lista.innerHTML = '<p class="text-[#111] text-lg">Carregando todas as fichas...</p>';
    try {
        // O tema independe do diretório. Inicie a mesma leitura sem esperar pelos cartões.
        const temaMestre = getDoc(dadosMestreRef).catch(erro => console.error('Cor do Mestre indisponível:', erro));
        const snapshot = await (abertura?.fichas ?? getDocs(collection(db, 'fichas')));
        await sincronizarDiretorioPersonagens(snapshot.docs).catch(erro =>
            console.error('Erro ao sincronizar a lista de personagens:', erro)
        );
        await carregarContasJogadores(abertura);
        iniciarListenerTransferenciasMestre();
        lista.innerHTML = '';
        const docs = [...snapshot.docs].sort((a,b) => (a.data().nome || '').localeCompare(b.data().nome || '', 'pt-BR'));
        void carregarSolicitacoesPendentes(docs);
        preencherDestinosLoot(docs);
        municoes.fichas(docs.map(d => d.data()));
        const dadosMestre = await temaMestre;
        preencherFichasDaPersonalizacao(docs, dadosMestre?.data()?.temaDados);
        const pdms = docs.filter(d => d.data().tipo === 'pdm').length;
        document.getElementById('contador-fichas').textContent = `Fichas: ${docs.length}`;
        document.getElementById('contador-pdms').textContent = `PDMs: ${pdms}`;
        if (!docs.length) { lista.innerHTML = '<p class="text-[#111] col-span-full text-center py-10 font-bold text-lg">Nenhuma ficha cadastrada.</p>'; return; }
        for (const d of docs) {
            lista.appendChild(await criarCardFicha(d.id, d.data(), true));
        }
    } catch (e) {
        console.error('Erro ao carregar painel do mestre:', e);
        lista.innerHTML = `<p class="text-red-800 col-span-full font-bold text-lg">Erro ao carregar fichas (${e.code || 'erro'}): ${e.message}</p>`;
    }
}

document.getElementById('btn-gm-novo-turno').addEventListener('click', async evento => {
    if (!commEhMestre() || combateArsenalAtivo() || !await confirmar('Repor a Movimentação de todas as fichas, incluindo PDMs?')) return;
    const botao = evento.currentTarget;
    const status = document.getElementById('gm-novo-turno-status');
    botao.disabled = true;
    botao.dataset.repondo = 'true';
    try {
        const fichas = await getDocsFromServer(collection(db, 'fichas'));
        let concluidas = 0;
        for (let i = 0; i < fichas.docs.length; i += 10) {
            const resultados = await Promise.allSettled(fichas.docs.slice(i, i + 10).map(ficha => reporMovimentoFicha(ficha.ref)));
            concluidas += resultados.filter(resultado => resultado.status === 'fulfilled').length;
        }
        status.textContent = 'Movimentação reposta em ' + concluidas + ' de ' + fichas.size + ' fichas.';
    } catch (erro) {
        status.textContent = 'Falha ao repor: ' + erro.message;
    } finally {
        delete botao.dataset.repondo;
        botao.disabled = combateArsenalAtivo();
    }
});

async function atualizarPainelMestre() { return carregarDashboardMestre(); }

async function voltarAoPainel() {
    if (sessaoEditorItem && !await solicitarFechamentoEditorItem()) return;
    const somSair = tocarSomTransicao(audioSairFicha);
    if (autosaveHabilitado) {
        salvarFicha({ silencioso: true, semAlerta: true }).finally(async () => {
            window.close();
            // Espera o som de sair terminar (teto 4,5s) p/ não cortar
            // nem embolar com a abertura depois do recarregamento.
            await Promise.race([somSair, new Promise(resolve => setTimeout(resolve, 4500))]);
            const url = new URL(window.location.href); url.searchParams.delete('ficha'); url.searchParams.delete('convite');
            window.location.href = url.toString();
        });
        return;
    }
    window.close();
    await Promise.race([somSair, new Promise(resolve => setTimeout(resolve, 4500))]);
    const url = new URL(window.location.href); url.searchParams.delete('ficha'); url.searchParams.delete('convite');
    window.location.href = url.toString();
}

async function alterarEdicaoDasFichasEmLote(bloqueada) {
    if (!commEhMestre() || usuarioAtual.emailVerified !== true) return;
    const mestre = usuarioAtual;
    const bloquear = document.getElementById('btn-bloquear-fichas');
    const desbloquear = document.getElementById('btn-desbloquear-fichas');
    const status = document.getElementById('edicao-fichas-lote-status');
    if (bloquear.disabled || desbloquear.disabled) return;
    if (!await confirmar(bloqueada ? 'Bloquear a edição de todas as fichas dos jogadores?'
        : 'Desbloquear a edição de todas as fichas dos jogadores?')) return;
    bloquear.disabled = desbloquear.disabled = true;
    status.textContent = 'Atualizando fichas…';
    let atualizadas = 0;
    try {
        const fichas = await getDocsFromServer(collection(db, 'fichas'));
        const alteraveis = fichas.docs.filter(ficha => {
            const dados = ficha.data();
            return dados.tipo !== 'pdm' && (dados.edicaoBloqueada === true) !== bloqueada;
        });
        for (let inicio = 0; inicio < alteraveis.length; inicio += 450) {
            if (usuarioAtual !== mestre) throw new Error('A sessão do Mestre mudou.');
            const parte = alteraveis.slice(inicio, inicio + 450);
            const lote = writeBatch(db);
            for (const ficha of parte) lote.update(ficha.ref, { edicaoBloqueada: bloqueada });
            await lote.commit();
            atualizadas += parte.length;
        }
        status.textContent = atualizadas ? 'Fichas atualizadas: ' + atualizadas + '.'
            : 'As fichas dos jogadores já estão nesse estado.';
        if (atualizadas && usuarioAtual === mestre) void atualizarPainelMestre();
    } catch (erro) {
        console.error('Falha ao atualizar a edição das fichas:', erro);
        status.textContent = atualizadas
            ? 'Fichas atualizadas: ' + atualizadas + '. Repita a ação para concluir.'
            : 'Não foi possível atualizar as fichas. Tente novamente.';
    } finally {
        bloquear.disabled = desbloquear.disabled = false;
    }
}

document.querySelector('[data-entrada-exigir]')?.addEventListener('change', evento =>
    void alterarPoliticaEntradaFicha(evento.target.checked));

document.getElementById('btn-bloquear-fichas')?.addEventListener('click', () => void alterarEdicaoDasFichasEmLote(true));
document.getElementById('btn-desbloquear-fichas')?.addEventListener('click', () => void alterarEdicaoDasFichasEmLote(false));

document.getElementById('btn-voltar-painel').onclick = voltarAoPainel;
document.getElementById('btn-sair-jogador').onclick = () => encerrarSessaoParaLogin(audioSairPainel);
document.getElementById('btn-sair-mestre').onclick = () => encerrarSessaoParaLogin(audioSairPainel);
document.getElementById('btn-criar-pdm-dashboard').onclick = () => { tocarSom(audioClique); criarPDM(); };
document.getElementById('btn-recarregar-jogador').onclick = () => window.location.reload();

function gerarLinkConvite(idFicha) {
    const url = new URL(window.location.href);
    url.searchParams.set('ficha', idFicha);
    url.searchParams.set('convite', '1');
    const link = url.toString();
    if (navigator.clipboard) {
        navigator.clipboard.writeText(link).then(() => alert(`Link de convite copiado:\n\n${link}`)).catch(() => window.prompt('Copie o link:', link));
    } else {
        window.prompt('Copie o link:', link);
    }
}

const listenersSolicitacoesMestre = [];
let revisaoSolicitacoesMestre = 0;

function pararListenerSolicitacoesMestre() {
    revisaoSolicitacoesMestre++;
    for (const parar of listenersSolicitacoesMestre.splice(0)) parar();
}

async function carregarSolicitacoesPendentes(fichas) {
    const container = document.getElementById('solicitacoes-mestre');
    if (!container || !commEhMestre()) return;

    pararListenerSolicitacoesMestre();
    const revisao = revisaoSolicitacoesMestre;
    container.innerHTML = '<p class="text-[#111] text-lg">Buscando solicitações...</p>';
    try {
        const listaFichas = fichas || (await getDocs(collection(db, 'fichas'))).docs;
        if (revisao !== revisaoSolicitacoesMestre || !commEhMestre()) return;
        const fontesPorFicha = politicaEntradaFicha ? ['solicitacoes', 'pedidosEntrada'] : ['solicitacoes'];
        const pendentesPorFonte = new Map();
        const falhas = new Set();

        const renderizar = () => {
            if (revisao !== revisaoSolicitacoesMestre || pendentesPorFonte.size !== listaFichas.length * fontesPorFicha.length) return;
            const todas = [...pendentesPorFonte.values()].flat();
            renderizarSolicitacoesMestre(container, todas);
            if (falhas.size) {
                const aviso = document.createElement('p');
                aviso.className = 'text-[#a6211e] text-lg font-bold';
                aviso.textContent = 'Alguns pedidos de acesso não carregaram. Atualize a lista para tentar novamente.';
                if (todas.length) container.prepend(aviso);
                else container.replaceChildren(aviso);
            }
        };

        for (const ficha of listaFichas) {
            for (const fonte of fontesPorFicha) {
                const chave = ficha.id + '/' + fonte;
                const consulta = query(collection(db, 'fichas', ficha.id, fonte), where('status', '==', 'pendente'));
                const parar = onSnapshot(consulta, retrato => {
                    pendentesPorFonte.set(chave, retrato.docs.map(pedido => ({
                        fichaId: ficha.id,
                        fichaNome: ficha.data().nome || 'Sem nome',
                        uidConvidado: pedido.id,
                        entrada: fonte === 'pedidosEntrada'
                    })));
                    renderizar();
                }, erro => {
                    console.warn('Erro ao acompanhar pedidos da ficha ' + ficha.id, erro);
                    falhas.add(chave);
                    pendentesPorFonte.set(chave, []);
                    renderizar();
                });
                listenersSolicitacoesMestre.push(parar);
            }
        }
        if (!listaFichas.length) renderizar();
    } catch (erro) {
        if (revisao !== revisaoSolicitacoesMestre) return;
        console.error('Erro ao carregar solicitações:', erro);
        container.textContent = 'Não foi possível acompanhar os pedidos de acesso. Atualize a lista para tentar novamente.';
    }
}

function renderizarSolicitacoesMestre(container, todas) {
    container.replaceChildren();
    atualizarContagemPedidosCentral('acessos', todas.length);
    if (!todas.length) {
        container.innerHTML = '<p class="text-[#111] text-lg font-bold">Nenhuma solicitação pendente no momento.</p>';
        return;
    }
    todas.forEach(sol => {
        const linha = document.createElement('div');
        linha.className = 'flex flex-col md:flex-row md:items-center justify-between gap-3 rounded border-2 border-[#7a4e32] bg-white/90 p-4';

        const dados = document.createElement('div');
        dados.className = 'min-w-0';

        const nome = document.createElement('p');
        nome.className = 'font-bold text-[#211b17] text-lg';
        nome.textContent = (sol.entrada ? 'Abertura da ficha: ' : 'Ficha: ') + sol.fichaNome;

        const uid = document.createElement('p');
        uid.className = 'text-[#211b17] font-bold mt-1 break-all text-base';
        uid.textContent = (sol.entrada ? 'UID do jogador: ' : 'UID do convidado: ') + sol.uidConvidado;

        dados.append(nome, uid);

        const acoes = document.createElement('div');
        acoes.className = 'flex flex-wrap gap-2 mt-2 md:mt-0';

        if (sol.entrada) {
            for (const [rotulo, classe, modo] of [
                ['Liberar por 8 horas', 'btn-verde', 'sessao'],
                ['Liberar sempre', 'btn-verde', 'sempre'],
                ['Recusar', 'btn-perigo', 'recusado']
            ]) {
                const botao = criarBotaoPainel(rotulo, classe, async () => {
                    acoes.querySelectorAll('button').forEach(item => { item.disabled = true; });
                    try { await definirEntradaFicha(sol.fichaId, sol.uidConvidado, modo); }
                    catch (erro) {
                        console.error('Falha no pedido de abertura:', erro);
                        alert('Não foi possível responder esse pedido. Tente novamente.');
                        acoes.querySelectorAll('button').forEach(item => { item.disabled = false; });
                    }
                });
                acoes.append(botao);
            }
        } else {
            acoes.append(criarBotaoPainel('APROVAR (EDITAR)', 'btn-verde text-base', () => { tocarSom(audioClique); aprovarSolicitacao(sol.fichaId, sol.uidConvidado, 'editar'); }));
            acoes.append(criarBotaoPainel('APROVAR (VER)', 'btn-azul text-base', () => { tocarSom(audioClique); aprovarSolicitacao(sol.fichaId, sol.uidConvidado, 'visualizar'); }));
            acoes.append(criarBotaoPainel('RECUSAR', 'btn-perigo text-base', () => { tocarSom(audioSairPainel); recusarSolicitacao(sol.fichaId, sol.uidConvidado); }));
        }

        linha.append(dados, acoes);
        container.appendChild(linha);
    });
}

async function aprovarSolicitacao(fichaId, uidConvidado, permissao) {
    try {
        const lote = writeBatch(db);
        lote.set(doc(db, 'fichas', fichaId, 'acessos', uidConvidado), {
            permissao: permissao,
            aprovadoEm: new Date().toISOString(),
            aprovadoPor: usuarioAtual.uid
        });
        lote.set(doc(db, 'fichas', fichaId, 'solicitacoes', uidConvidado), {
            status: 'aprovado',
            permissao: permissao,
            respondidoEm: new Date().toISOString()
        }, { merge: true });
        if (politicaEntradaFicha?.exigirAprovacao) {
            lote.set(referenciaEntrada(fichaId, uidConvidado), dadosPermissaoEntrada('sessao'));
        }
        await lote.commit();
        alert(`Acesso aprovado como ${permissao}.`);
        carregarDashboardMestre();
    } catch (e) {
        console.error("Erro ao aprovar:", e);
        alert(`Erro ao aprovar (${e.code || 'erro'}): ${e.message}`);
    }
}

async function mudarPermissao(fichaId, uidConvidado, permissaoAtual) {
    const novaPermissao = permissaoAtual === 'editar' ? 'visualizar' : 'editar';
    try {
        await setDoc(doc(db, 'fichas', fichaId, 'acessos', uidConvidado), {
            permissao: novaPermissao,
            atualizadoEm: new Date().toISOString()
        }, { merge: true });
        alert(`Permissão alterada para ${novaPermissao.toUpperCase()}.`);
        carregarDashboardMestre();
    } catch (e) {
        console.error("Erro ao mudar permissão:", e);
        alert(`Erro ao mudar permissão: ${e.message}`);
    }
}

async function revogarAcesso(fichaId, uidConvidado) {
    if (!await confirmar("Tem certeza que deseja revogar o acesso deste convidado? A ficha fechará para ele.")) return;
    try {
        await deleteDoc(doc(db, 'fichas', fichaId, 'acessos', uidConvidado));
        if (politicaEntradaFicha) await definirEntradaFicha(fichaId, uidConvidado, 'bloqueado');
        await setDoc(doc(db, 'fichas', fichaId, 'solicitacoes', uidConvidado), {
            status: 'revogado',
            respondidoEm: new Date().toISOString()
        }, { merge: true });
        alert('Acesso revogado com sucesso.');
        carregarDashboardMestre();
    } catch (e) {
        console.error("Erro ao revogar:", e);
        alert(`Erro ao revogar (${e.code || 'erro'}): ${e.message}`);
    }
}

async function recusarSolicitacao(fichaId, uidConvidado) {
    try {
        await setDoc(doc(db, 'fichas', fichaId, 'solicitacoes', uidConvidado), {
            status: 'recusado',
            respondidoEm: new Date().toISOString()
        }, { merge: true });
        alert('Solicitação recusada.');
    } catch (e) {
        console.error("Erro ao recusar:", e);
        alert(`Erro ao recusar (${e.code || 'erro'}): ${e.message}`);
    }
}

let pararListenerTransferenciasMestre = null;
let transferenciasMasterPrimeiraLeitura = true;

function iniciarListenerTransferenciasMestre() {
    pararListenerTransferenciasMestre?.();
    pararListenerTransferenciasMestre = null;
    if (!commEhMestre()) return;
    transferenciasMasterPrimeiraLeitura = true;
    const consulta = query(collection(db, 'transferenciasItens'), where('status', '==', 'pendente'));
    pararListenerTransferenciasMestre = onSnapshot(consulta, snapshot => {
        if (!transferenciasMasterPrimeiraLeitura && snapshot.docChanges().some(mudanca => mudanca.type === 'added')) {
            const painel = document.getElementById('transferencias-itens-panel');
            painel?.classList.add('ring-4', 'ring-amber-400');
            setTimeout(() => painel?.classList.remove('ring-4', 'ring-amber-400'), 2500);
        }
        transferenciasMasterPrimeiraLeitura = false;
        renderizarTransferenciasItensMestre(snapshot.docs).catch(erro => {
            console.error('Erro ao montar a fila de transferências:', erro);
            const lista = document.getElementById('transferencias-itens-lista');
            if (lista) lista.textContent = 'Não foi possível carregar as solicitações. Atualize o painel.';
        });
    }, erro => {
        console.error('Erro ao receber transferências:', erro);
        const lista = document.getElementById('transferencias-itens-lista');
        if (lista) lista.textContent = 'Erro ao receber transferências: ' + (erro.code || erro.message);
    });
}

async function carregarTransferenciasItensMestre() {
    if (!commEhMestre()) return;
    const lista = document.getElementById('transferencias-itens-lista');
    if (lista) lista.textContent = 'Buscando transferências pendentes...';
    const snapshot = await getDocs(query(collection(db, 'transferenciasItens'), where('status', '==', 'pendente')));
    await renderizarTransferenciasItensMestre(snapshot.docs);
}

async function renderizarTransferenciasItensMestre(documentos) {
    const lista = document.getElementById('transferencias-itens-lista');
    if (!lista) return;
    const fichasSnap = await getDocs(collection(db, 'fichas'));
    const fichas = fichasSnap.docs.map(docFicha => ({ id: docFicha.id, ...docFicha.data() }));
    const pendentes = documentos.map(documento => ({ id: documento.id, ...documento.data() }))
        .filter(pedido => pedido.status === 'pendente')
        .sort((a, b) => (a.criadoEm?.toMillis?.() || 0) - (b.criadoEm?.toMillis?.() || 0));
    atualizarContagemPedidosCentral('transferencias', pendentes.length);
    lista.replaceChildren();
    if (!pendentes.length) {
        const vazio = document.createElement('p');
        vazio.className = 'text-[#1a110a] text-lg fonte-papel font-bold';
        vazio.textContent = 'Nenhuma transferência pendente no momento.';
        lista.appendChild(vazio);
        return;
    }

    pendentes.forEach(pedido => {
        const card = document.createElement('article');
        card.className = 'rounded-lg border-2 border-amber-800 bg-white/90 p-4 text-[#211b17] shadow-md';
        const titulo = document.createElement('h3');
        titulo.className = 'text-xl font-extrabold';
        titulo.textContent = pedido.item?.nome || 'Item sem nome';
        const qtd = document.createElement('p');
        qtd.className = 'font-bold';
        qtd.textContent = 'Quantidade: ' + (pedido.item?.qtd ?? 1);
        const origem = pedido.origemCampo === 'itensMochila' ? 'Inventário da mochila'
            : String(pedido.origemPosicao || '').startsWith('COFRE:') ? 'Cofre de armazenamento' : 'Equipamento';
        const remetente = document.createElement('p');
        remetente.textContent = 'Enviado por: ' + (pedido.remetenteNome || 'Jogador')
            + ' · personagem: ' + (pedido.fichaOrigemNome || 'Sem nome') + ' · local: ' + origem;
        const nomeDestino = document.createElement('p');
        nomeDestino.className = 'mt-1';
        nomeDestino.textContent = 'Destinatário solicitado: ' + (pedido.destinatarioNome || 'Não informado');
        const detalhes = document.createElement('p');
        detalhes.className = 'text-sm';
        detalhes.textContent = 'Peso unitário: ' + (pedido.item?.peso || '0') + ' kg'
            + (pedido.item?.desc ? ' · ' + pedido.item.desc : '');
        card.append(titulo, qtd, remetente, nomeDestino, detalhes);

        const controles = document.createElement('div');
        controles.className = 'grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_auto_auto] gap-2 mt-3';
        const rotuloDestino = document.createElement('label');
        rotuloDestino.className = 'flex flex-col gap-1 font-bold';
        rotuloDestino.textContent = 'Personagem que receberá no cofre:';
        const seletor = document.createElement('select');
        seletor.className = 'rounded border border-amber-900 bg-[#fff9ed] p-2 text-[#211b17]';
        seletor.setAttribute('aria-label', 'Escolher personagem que receberá o item');
        const opcaoInicial = document.createElement('option');
        opcaoInicial.value = '';
        opcaoInicial.textContent = 'Selecione o destinatário';
        seletor.appendChild(opcaoInicial);
        const alvos = fichas.filter(ficha => ficha.tipo !== 'pdm' && ficha.id !== pedido.fichaOrigemId
            && (ficha.proprietarioUid || ficha.id) !== pedido.remetenteUid);
        alvos.forEach(ficha => {
            const opcao = document.createElement('option');
            opcao.value = ficha.id;
            opcao.textContent = (ficha.nome || 'Personagem sem nome')
                + (ficha.proprietarioNome ? ' · ' + ficha.proprietarioNome : '');
            seletor.appendChild(opcao);
        });
        const solicitado = String(pedido.destinatarioNome || '').trim().toLocaleLowerCase('pt-BR');
        const correspondente = alvos.find(ficha => ficha.id === pedido.destinatarioFichaId)
            || alvos.find(ficha => String(ficha.nome || '').trim().toLocaleLowerCase('pt-BR') === solicitado);
        if (correspondente) seletor.value = correspondente.id;
        rotuloDestino.appendChild(seletor);

        const aceitar = document.createElement('button');
        aceitar.type = 'button';
        aceitar.className = 'rounded bg-emerald-800 px-4 py-2 font-bold text-white hover:bg-emerald-900';
        aceitar.textContent = 'ACEITAR E ENVIAR';
        aceitar.addEventListener('click', async () => {
            if (!seletor.value) { alert('Escolha o personagem destinatário.'); seletor.focus(); return; }
            aceitar.disabled = true;
            try {
                await mestreAceitarTransferenciaItem(pedido.id, seletor.value);
                alert('Transferência aprovada. O item foi para o cofre do destinatário.');
            } catch (erro) {
                console.error('Erro ao aprovar transferência:', erro);
                alert('Não foi possível aprovar: ' + (erro.message || erro));
            } finally { aceitar.disabled = false; }
        });
        const recusar = document.createElement('button');
        recusar.type = 'button';
        recusar.className = 'rounded bg-red-800 px-4 py-2 font-bold text-white hover:bg-red-900';
        recusar.textContent = 'RECUSAR';
        recusar.addEventListener('click', async () => {
            if (!await confirmar('Recusar a transferência de "' + (pedido.item?.nome || 'item') + '"?')) return;
            recusar.disabled = true;
            try {
                await updateDoc(doc(db, 'transferenciasItens', pedido.id), {
                    status: 'recusada', revisadoPor: usuarioAtual.uid, revisadoEm: serverTimestamp()
                });
            } catch (erro) {
                console.error('Erro ao recusar transferência:', erro);
                alert('Não foi possível recusar: ' + (erro.message || erro));
            } finally { recusar.disabled = false; }
        });
        controles.append(rotuloDestino, aceitar, recusar);
        card.appendChild(controles);
        lista.appendChild(card);
    });
}

async function mestreAceitarTransferenciaItem(transferenciaId, fichaDestinoId) {
    if (!commEhMestre()) throw new Error('Somente o Mestre pode aprovar transferências.');
    const {repassarItem}=await import('./repasse-item.js');
    return repassarItem({db,runTransaction,doc,serverTimestamp,usuarioAtual},transferenciaId,fichaDestinoId);
}

const btnAtualizarSolicitacoes = document.getElementById('btn-atualizar-solicitacoes');
if (btnAtualizarSolicitacoes) btnAtualizarSolicitacoes.addEventListener('click', () => { tocarSom(audioClique); carregarSolicitacoesPendentes(); });
inputTransferenciaDestino?.addEventListener('change', atualizarAcaoTransferenciaDestino);
document.getElementById('btn-atualizar-transferencias')?.addEventListener('click', () => {
    tocarSom(audioClique);
    carregarTransferenciasItensMestre().catch(erro => alert('Erro ao atualizar: ' + (erro.message || erro)));
});
btnSolicitarTransferencia?.addEventListener('click', solicitarTransferenciaItemAoMestre);

async function criarPDM() {
    if (!usuarioAtual || (usuarioAtual.email || '').trim().toLowerCase() !== emailMestre.toLowerCase()) return;
    const nome = prompt('Nome do novo PDM:', 'Novo PDM');
    if (nome === null) return;
    try {
        const novaFicha = doc(collection(db, 'fichas'));
        await setDoc(novaFicha, { tipo: 'pdm', proprietarioUid: null, proprietarioNome: '', criadoPor: usuarioAtual.uid, nome: nome.trim() || 'Novo PDM', idade: '', altura: '', sexo: '', etnia: '', corPele: '', nivel: '1', exp: '', forca: '', destreza: '', forcaAcao: '', destrezaAcao: '', constituicao: '', inteligencia: '', percepcao: '', vontade: '', carisma: '', esquiva: '', movimentacao: '6', pontosVidaAtual: '', pontosVidaMaximo: '', condicoesSaude: [], diario: '', armas: [], talentos: [], pesoPersonagem: '', fotoPersonagem: '', itensMochila: [], itensEquipamento: [] });
        await atualizarPainelMestre(); alert('PDM criado!');
    } catch (e) { console.error(e); alert(`Não foi possível criar o PDM: ${e.message}`); }
}

async function excluirFicha(idFicha, ficha) {
    if (!await confirmar(`Tem certeza de que deseja excluir ${ficha.nome || 'esta ficha'}? Esta ação não pode ser desfeita.`)) return;
    try {
        const imagens = await getDocs(collection(db, 'fichas', idFicha, 'imagens'));
        const acessos = await getDocs(collection(db, 'fichas', idFicha, 'acessos'));
        const solicitacoes = await getDocs(collection(db, 'fichas', idFicha, 'solicitacoes'));
        const entrada = politicaEntradaFicha ? await Promise.all([
            getDocs(collection(db, 'fichas', idFicha, 'pedidosEntrada')),
            getDocs(collection(db, 'fichas', idFicha, 'entradas'))
        ]) : [];
        const lote = writeBatch(db);
        imagens.forEach(item => lote.delete(item.ref));
        acessos.forEach(item => lote.delete(item.ref));
        solicitacoes.forEach(item => lote.delete(item.ref));
        for (const docs of entrada) docs.forEach(item => lote.delete(item.ref));
        if (politicaEntradaFicha) lote.delete(doc(db, 'previasFichas', idFicha));
        lote.delete(doc(db, 'fichas', idFicha));
        await lote.commit();
        await atualizarPainelMestre();
        alert('Ficha, imagens, acessos e solicitações excluídos.');
    } catch (e) { console.error(e); alert(`Erro ao excluir ficha: ${e.message}`); }
}

async function duplicarFicha(idFicha, ficha) {
    const novoNome = prompt('Nome da cópia:', `${ficha.nome || 'Personagem'} (Cópia)`); if (novoNome === null) return;
    try {
        const imagensOrigem = await getDocs(collection(db, 'fichas', idFicha, 'imagens'));
        const novaRef = doc(collection(db, 'fichas'));
        const copia = { ...ficha, nome: novoNome.trim() || `${ficha.nome || 'Personagem'} (Cópia)`, tipo: 'pdm', proprietarioUid: null, proprietarioNome: '', proprietarioEmail: '', criadoPor: usuarioAtual.uid };
        delete copia.fotoPersonagem;
        await setDoc(novaRef, copia);
        const lote = writeBatch(db);
        imagensOrigem.forEach(item => lote.set(doc(db, 'fichas', novaRef.id, 'imagens', item.id), item.data()));
        if (!imagensOrigem.empty) await lote.commit();
        await atualizarPainelMestre(); alert('Cópia criada como PDM independente.');
    } catch (e) { console.error(e); alert(`Erro ao duplicar ficha: ${e.message}`); }
}

async function vincularJogador(idFicha, ficha) {
    const uid = prompt('UID da conta Firebase do jogador:', ficha.proprietarioUid || ''); if (uid === null) return;
    const uidLimpo = uid.trim();
    if (!uidLimpo || uidLimpo.length < 10) return alert('Informe o UID completo da conta Firebase.');
    const nomeJogador = prompt('Nome do jogador (opcional):', ficha.proprietarioNome || ''); if (nomeJogador === null) return;

    try {
        let emailEncontrado = '';
        const userSnap = await getDoc(doc(db, 'usuarios', uidLimpo));
        if (userSnap.exists()) {
            emailEncontrado = userSnap.data().email || '';
        }

        await alterarFichaComPrevia(doc(db, 'fichas', idFicha), {
            proprietarioUid: uidLimpo,
            proprietarioNome: nomeJogador.trim(),
            proprietarioEmail: emailEncontrado,
            tipo: 'jogador'
        });

        await setDoc(doc(db, 'participantesMesa', uidLimpo), { fichaId: idFicha });
        await atualizarPainelMestre();
        alert('Jogador vinculado com sucesso!');
    } catch (e) {
        console.error(e);
        alert(`Erro ao vincular jogador: ${e.message}`);
    }
}

async function desvincularJogador(idFicha, ficha) {
    if (!ficha.proprietarioUid) return alert('Esta ficha não possui jogador vinculado.');
    if (!await confirmar(`Desvincular o jogador desta ficha (${ficha.nome || 'Sem nome'})?`)) return;
    try {
        await alterarFichaComPrevia(doc(db, 'fichas', idFicha), { proprietarioUid: null, proprietarioNome: '', proprietarioEmail: '', tipo: 'pdm' });
        const restantes = await getDocs(query(collection(db, 'fichas'), where('proprietarioUid', '==', ficha.proprietarioUid)));
        const outra = restantes.docs.find(item => item.data().tipo !== 'pdm');
        if (outra) await setDoc(doc(db, 'participantesMesa', ficha.proprietarioUid), { fichaId: outra.id });
        await atualizarPainelMestre(); alert('Jogador desvinculado. A ficha agora é um PDM.');
    } catch (e) { console.error(e); alert(`Erro ao desvincular: ${e.message}`); }
}

// =====================================================
// CENTRAL DE COMUNICAÇÃO / RÁDIO PORTÁTIL - FUNÇÕES
// =====================================================
function commEhMestre() { return !!usuarioAtual && (usuarioAtual.email || '').trim().toLowerCase() === emailMestre.toLowerCase(); }
function commLimparListeners() { commUnsubscribers.forEach(fn => { try { fn(); } catch(e) {} }); commUnsubscribers = []; }
const alertaMensagens = criarAlertaRadio(commRadioAudio, () => {
    document.getElementById('walkie-led')?.classList.remove('ativo');
});
const walkie = instalarWalkie(document.getElementById('wt-portatil'), commRadioAudio);

async function carregarJogadoresAlerta() {
    const mestre = usuarioAtual;
    if (!commEhMestre()) throw Error('Apenas o Mestre pode alertar.');
    const snap = await getDocsFromServer(collection(db, 'fichas'));
    if (mestre !== usuarioAtual) throw Error('Sessão alterada.');
    return destinosAmbiente(snap.docs, mestre).filter(f => f.uid !== mestre.uid);
}

async function enviarAlertas(fichas, anteriores) {
    if (!commEhMestre()) throw Error('Apenas o Mestre pode alertar.');
    if (fichas.length > 500) throw Error('Escolha até 500 fichas.');
    const mestre = usuarioAtual, hora = Date.now();
    const lote = writeBatch(db), envios = new Map();
    const canal = collection(db, 'comunicacoes');
    for (const ficha of fichas) {
        const id = doc(canal).id;
        envios.set(id, { ...ficha });
        await commEnviarPara(ficha.uid, '', JSON.stringify({ ficha: ficha.id }), ALERTA, lote, hora, id, false);
    }
    // Limpar só chamadas e recibos antigos, sem cancelar os demais destinatários.
    let vagas = 500 - fichas.length;
    for (const m of anteriores) {
        if (!vagas) break;
        if (m.criadoEm?.toMillis() < hora - 60000) {
            lote.delete(doc(canal, m.id));
            vagas--;
        }
    }
    if (mestre !== usuarioAtual) throw Error('Sessão alterada.');
    await lote.commit();
    return envios;
}

const painelAlertas = criarPainelAlertas(carregarJogadoresAlerta, enviarAlertas);
const alertaFicha = criarAlertaFicha(commRadioAudio, ({ comando, ficha }, estado) =>
    commEnviarPara('MESTRE', '', JSON.stringify({ comando, ficha, estado }), RESPOSTA, null, Date.now(), null, false));

function commPararAlerta() {
    alertaMensagens.parar();
}
function commIniciarAlerta(mensagem) {
    const fim = Number(mensagem.alertaAteMs || (Number(mensagem.criadoEmMs || Date.now()) + 30000));
    if (!Number.isFinite(fim) || fim <= Date.now()) return;
    avisar('radio', 'mensagens', mensagem.id, false);
    commMensagemAlerta = mensagem;
    const tela = document.getElementById('walkie-screen-main');
    const arquivo = lerArquivoDrive(mensagem);
    if (tela) tela.textContent = (arquivo ? 'Arquivo: ' + arquivo.nome : mensagem.texto || 'NOVA COMUNICAÇÃO').slice(0, 65);
    const led = document.getElementById('walkie-led'); if (led) led.classList.add('ativo');
    alertaMensagens.iniciar(fim);
}
function commFormatarHora(ms) { try { return new Date(ms).toLocaleString('pt-BR', {day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}); } catch(e) { return ''; } }

function commCriarElementoMensagem(m, paraMestre=false) {
    const div = document.createElement('article');
    if (paraMestre) div.dataset.commMensagem = m.id;
    const uidDaFicha = modoAcesso === 'mestre' ? fichaAtualProprietarioUid : usuarioAtual?.uid;
    const isMine = paraMestre ? m.senderUid === 'MESTRE' : Boolean(uidDaFicha && m.senderUid === uidDaFicha);
    div.className = 'comm-message ' + (isMine ? 'mine' : 'other');

    const meta = document.createElement('div');
    meta.className = 'comm-message-meta';
    let nomeExibir = m.senderName || (m.senderUid === 'MESTRE' ? 'Mestre' : 'Jogador');
    if (isMine && !paraMestre) nomeExibir = 'Você';
    const remetente = document.createElement('span');
    const destinatario = m.grupoId === 'grupo_geral' ? ' · Grupo Geral'
        : paraMestre ? ` ➔ ${m.recipientName || m.recipientUid}` : '';
    remetente.textContent = `${nomeExibir}${destinatario}`;

    const horario = document.createElement('span');
    const instante = commDataMensagem(m);
    horario.textContent = instante ? commFormatarHora(instante) : '';

    meta.append(remetente, horario);
    div.appendChild(meta);

    const arquivo = lerArquivoDrive(m);
    if (arquivo) {
        let fonte;
        if (['audio', 'video'].includes(arquivo.tipo)) {
            try { fonte = idLinkDeMidia(arquivo.url, arquivo.tipo).slice(4); } catch {}
        }
        div.append(cartaoArquivoDrive(arquivo, true, fonte));
    } else if (m.texto) {
        const txt = document.createElement('div');
        txt.className='comm-message-text';
        txt.textContent=m.texto;
        div.appendChild(txt);
    }

    if (paraMestre && !rolagemIdDaMensagem(m)) {
        const selecao = document.createElement('label');
        selecao.className = 'comm-selecao-mensagem';

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.className = 'comm-mensagem-checkbox';
        checkbox.dataset.messageId = m.id;
        checkbox.addEventListener('change', commAtualizarContadorExclusao);

        selecao.appendChild(checkbox);
        selecao.appendChild(document.createTextNode(' Selecionar'));
        div.appendChild(selecao);

        const apagar = document.createElement('button');
        apagar.type='button';
        apagar.className='block text-red-300 hover:text-red-100';
        apagar.textContent='Excluir mensagem';
        apagar.onclick=()=>commExcluirMensagens([m.id]);
        div.appendChild(apagar);
    }
    return div;
}

function commRenderizarHistoricoJogador() {
    const alvo = document.getElementById('comm-jogador-historico');
    if (!alvo) return;

    const mensagens = [...commMensagens.values()]
        .filter(mensagem => !rolagensDoRadio.has(rolagemIdDaMensagem(mensagem)))
        .map(mensagem => ({
            tipoRegistro: 'mensagem',
            dataRegistro: Number(mensagem.criadoEmMs || 0),
            dados: mensagem
        }));
    const rolagens = (modoAcesso === 'mestre' ? [] : [...rolagensRecebidas.values()]).map(rolagem => ({
        tipoRegistro: 'rolagem',
        dataRegistro: rolagem.criadoEm?.toMillis?.() || rolagem.criadoEmMs || 0,
        dados: rolagem
    }));
    const lista = [...mensagens, ...rolagens].sort((a, b) => a.dataRegistro - b.dataRegistro);

    alvo.innerHTML = '';

    if (!lista.length) {
        alvo.innerHTML = '<p class="text-slate-400 text-center py-8">Nenhuma comunicação registrada.</p>';
    } else {
        lista.forEach(registro => {
            if (registro.tipoRegistro === 'mensagem') {
                alvo.appendChild(commCriarElementoMensagem(registro.dados, false));
                return;
            }
            const rolagem = registro.dados;
            const card = document.createElement('article');
            card.className = 'comm-rolagem-registro rounded-lg border border-amber-700 bg-[#20251d] p-3 my-2 text-amber-100';
            const titulo = document.createElement('strong');
            titulo.textContent = '🎲 ' + (rolagem.remetenteNome || 'Jogador');
            const formula = document.createElement('div');
            formula.textContent = 'Fórmula: ' + String(rolagem.expressao || '') + (rolagem.detalheCalculo ? ' · ' + rolagem.detalheCalculo : '');
            card.append(titulo, formula);
            const agrupada = rolagemAdicionarResultados(card, rolagem);
            const total = document.createElement('strong');
            total.textContent = (agrupada ? 'Total geral: ' : 'Resultado: ') + String(rolagem.total ?? '');
            card.appendChild(total);
            alvo.appendChild(card);
        });
    }

    alvo.scrollTop = alvo.scrollHeight;
}

function commDataMensagem(mensagem) {
    return Number(mensagem.criadoEmMs) || mensagem.criadoEm?.toMillis?.() || 0;
}

function commChaveGrupoGeral(mensagem) {
    const instante = commDataMensagem(mensagem);
    if (mensagem.grupoId !== 'grupo_geral' || mensagem.senderUid !== 'MESTRE' || !instante) return null;
    return JSON.stringify([instante, mensagem.tipo, mensagem.texto, mensagem.mediaPath]);
}

function commRenderizarHistoricoMestre(opcoes = {}) {
    const alvo = document.getElementById('comm-master-historico');
    const anteriores = document.getElementById('comm-chat-anteriores');
    const conversa = commConversaSelecionadaUid;
    if (!alvo) return;
    if (conversa === 'varios') {
        anteriores.hidden = true;
        return;
    }

    const grupos = new Set();
    const uid = conversa.slice('privado:'.length);
    const lista = [...commMensagens.values()].filter(mensagem => {
        if (conversa === 'geral' && mensagem.grupoId !== 'grupo_geral') return false;
        if (conversa.startsWith('privado:') && (mensagem.grupoId === 'grupo_geral'
            || (mensagem.senderUid !== uid && mensagem.recipientUid !== uid))) return false;
        const chave = commChaveGrupoGeral(mensagem);
        if (!chave) return true;
        if (grupos.has(chave)) return false;
        grupos.add(chave);
        return true;
    }).sort((a, b) => commDataMensagem(a) - commDataMensagem(b));

    const indiceMensagem = opcoes.mensagemId ? lista.findIndex(mensagem => mensagem.id === opcoes.mensagemId) : -1;
    if (indiceMensagem >= 0) commLimiteHistorico = Math.max(commLimiteHistorico, lista.length - indiceMensagem);
    anteriores.hidden = lista.length <= commLimiteHistorico;
    const selecionadas = new Set([...alvo.querySelectorAll('.comm-mensagem-checkbox:checked')]
        .map(caixa => caixa.dataset.messageId));
    const alturaAnterior = alvo.scrollHeight;
    const posicao = alvo.scrollTop;
    const pertoDoFim = alturaAnterior - alvo.clientHeight - posicao < 60;
    alvo.replaceChildren();
    lista.slice(-commLimiteHistorico).forEach(mensagem => {
        const elemento = commCriarElementoMensagem(mensagem, true);
        const caixa = elemento.querySelector('.comm-mensagem-checkbox');
        if (caixa) caixa.checked = selecionadas.has(mensagem.id);
        alvo.appendChild(elemento);
    });
    if (!lista.length) {
        const aviso = document.createElement('p');
        aviso.className = 'text-slate-400 text-sm';
        aviso.textContent = 'Nenhuma mensagem nesta conversa.';
        alvo.appendChild(aviso);
    }
    alvo.scrollTop = opcoes.anteriores ? posicao + alvo.scrollHeight - alturaAnterior
        : pertoDoFim ? alvo.scrollHeight : posicao;
    commAtualizarContadorExclusao();
}

function commSelecionarConversaMestre(conversa, moverFoco = true, mensagemId) {
    const central = document.getElementById('central-comunicacao-mestre');
    const campo = document.getElementById('comm-master-texto');
    if (!central || !campo) return;
    const mudou = conversa !== commConversaSelecionadaUid;
    if (mudou) {
        commRascunhosMestre.set(commConversaSelecionadaUid, campo.value);
        commConversaSelecionadaUid = conversa;
        commLimiteHistorico = 100;
        document.querySelector('#central-comunicacao-mestre .gm-chat-manage').open = false;
        campo.value = commRascunhosMestre.get(conversa) || '';
        document.getElementById('comm-master-historico').replaceChildren();
        document.getElementById('comm-chat-retorno').textContent = '';
    }
    if (moverFoco) {
        central.dataset.mobileChat = 'conversa';
        if (conversa.startsWith('privado:')) radioMestre?.marcarConversa(conversa.slice('privado:'.length));
    }
    document.querySelectorAll('#central-comunicacao-mestre [data-chat-conversa]').forEach(botao => {
        const ativa = botao.dataset.chatConversa === conversa;
        botao.classList.toggle('ativa', ativa);
        botao.setAttribute('aria-pressed', String(ativa));
    });
    const jogador = commContatos.find(u => 'privado:' + u.uid === conversa);
    const titulo = document.getElementById('comm-master-conversa-titulo');
    titulo.textContent = {
        geral: 'Grupo Geral', varios: 'Enviar para vários', registro: 'Todos os registros'
    }[conversa] || jogador?.rotulo || 'Jogador';
    document.getElementById('comm-chat-destinos').hidden = conversa !== 'varios';
    document.getElementById('comm-chat-composer').hidden = conversa === 'registro';
    document.getElementById('comm-master-historico').hidden = conversa === 'varios';
    central.querySelector('.gm-chat-manage').hidden = conversa === 'varios';
    commAtualizarDestinosMestre();
    commRenderizarHistoricoMestre({ mensagemId });
    if (moverFoco && matchMedia('(max-width: 767px)').matches) titulo.focus();
    if (mensagemId) {
        const mensagem = central.querySelector(`[data-comm-mensagem="${CSS.escape(mensagemId)}"]`);
        if (mensagem) {
            mensagem.tabIndex = -1;
            mensagem.focus({ preventScroll: true });
            mensagem.scrollIntoView({ block: 'center' });
        }
    }
}

function commAtualizarDestinosMestre() {
    const conversa = commConversaSelecionadaUid;
    const marcados = [...document.querySelectorAll('#comm-master-lista-jogadores input:checked')];
    const botao = document.getElementById('comm-master-enviar');
    const destino = document.getElementById('comm-chat-para');
    if (!botao || !destino) return;
    const jogador = commContatos.find(u => 'privado:' + u.uid === conversa);
    const disponivel = conversa === 'geral' ? commDestinosGerais.length > 0
        : conversa === 'varios' ? marcados.length > 0 : Boolean(jogador);
    destino.textContent = conversa === 'geral' ? 'Para: Grupo Geral'
        : conversa === 'varios' ? 'Para: ' + (marcados.length ? marcados.length + ' jogador(es)' : 'selecione jogadores')
        : 'Para: ' + (jogador?.rotulo || 'Jogador');
    botao.disabled = commEnvioMestreEmCurso || !disponivel;
}

function commAtualizarListaConversasMestre() {
    const lista = document.getElementById('comm-master-conversas-lista');
    const destinos = document.getElementById('comm-master-lista-jogadores');
    const marcados = new Set([...destinos.querySelectorAll('input:checked')].map(caixa => caixa.value));
    lista.replaceChildren();
    destinos.replaceChildren();
    for (const jogador of commContatos) {
        const nome = jogador.rotulo;
        const conversa = 'privado:' + jogador.uid;
        const botao = document.createElement('button');
        botao.type = 'button';
        botao.className = 'comm-conversa-item';
        botao.dataset.chatConversa = conversa;
        botao.textContent = nome;
        botao.addEventListener('click', () => commSelecionarConversaMestre(conversa));
        lista.appendChild(botao);

        const rotulo = document.createElement('label');
        rotulo.className = 'flex items-center gap-2 rounded px-2 py-2 bg-slate-900 text-sm';
        const caixa = document.createElement('input');
        caixa.type = 'checkbox';
        caixa.value = jogador.uid;
        caixa.checked = marcados.has(jogador.uid);
        rotulo.append(caixa, document.createTextNode(nome));
        destinos.appendChild(rotulo);
    }
    if (!commContatos.length) {
        lista.textContent = 'Nenhum jogador cadastrado.';
        destinos.textContent = 'Nenhum jogador cadastrado.';
    }
    const conversa = commConversaSelecionadaUid;
    const ativa = conversa.startsWith('privado:') && !commContatos.some(u => 'privado:' + u.uid === conversa)
        ? 'geral' : conversa;
    commSelecionarConversaMestre(ativa, false);
}

function commAtualizarContatos() {
    const contas = new Map(commJogadores.map(jogador => [jogador.uid, jogador]));
    for (const [uid, ficha] of commFichasPorConta) {
        if (!contas.has(uid)) contas.set(uid, { uid, nome: ficha.nome });
    }
    commDestinosGerais = [...contas.values()];
    for (const mensagem of commMensagens.values()) {
        if (mensagem.recipientUid === 'MESTRE' && mensagem.senderUid && !contas.has(mensagem.senderUid)) {
            contas.set(mensagem.senderUid, { uid: mensagem.senderUid, nome: mensagem.senderName || 'Convidado' });
        }
    }
    const contatos = [...contas.values()].map(contato => {
        const conta = contato.nome || contato.email || 'Jogador';
        const fichas = [...(commFichasPorConta.get(contato.uid)?.personagens || [])].sort().join(', ');
        return { ...contato, rotulo: fichas && fichas !== conta ? fichas + ' · ' + conta : conta };
    }).sort((a, b) => a.rotulo.localeCompare(b.rotulo, 'pt-BR'));
    if (radioAoVivoMestre) {
        const registrados = new Set(commDestinosGerais.map(jogador => jogador.uid));
        radioAoVivoMestre.jogadores(contatos.filter(contato => registrados.has(contato.uid)));
    }
    if (contatos.length !== commContatos.length || contatos.some((c, i) =>
        c.uid !== commContatos[i]?.uid || c.rotulo !== commContatos[i]?.rotulo)) {
        commContatos = contatos;
        commAtualizarListaConversasMestre();
    } else {
        commAtualizarDestinosMestre();
    }
}

async function commCarregarJogadores(abertura) {
    if (!commEhMestre()) return;
    const mestre = usuarioAtual;
    const estado = document.getElementById('comm-lista-estado');
    estado.textContent = 'Atualizando jogadores…';
    const [contas, fichas] = await Promise.allSettled([
        abertura?.contas ?? getDocs(collection(db, 'usuarios')),
        abertura?.fichas ?? getDocs(collection(db, 'fichas'))
    ]);
    if (usuarioAtual !== mestre) return;
    if (contas.status === 'fulfilled') {
        commJogadores = contas.value.docs.map(d => ({ ...d.data(), uid: d.id }))
            .filter(u => u.uid !== mestre.uid && (u.email || '').trim().toLowerCase() !== emailMestre.toLowerCase())
            .sort((a, b) => (a.nome || a.email || '').localeCompare(b.nome || b.email || '', 'pt-BR'));
        rolagemAtualizarDestinatariosMestre();
        trilhaMestre?.jogadores(commJogadores);
    }
    if (fichas.status === 'fulfilled') {
        commFichasPorConta = new Map();
        ambiente.destinos(destinosAmbiente(fichas.value.docs, mestre), mestre.uid);
        for (const docFicha of fichas.value.docs) {
            const { proprietarioUid: uid, proprietarioNome, nome, tipo } = docFicha.data();
            if (!uid || uid === mestre.uid || tipo === 'pdm') continue;
            if (!commFichasPorConta.has(uid)) {
                commFichasPorConta.set(uid, { nome: proprietarioNome || nome || 'Jogador', personagens: new Set() });
            }
            if (nome) commFichasPorConta.get(uid).personagens.add(nome);
        }
    }
    commAtualizarContatos();
    const falhas = [contas, fichas].filter(resultado => resultado.status === 'rejected');
    falhas.forEach(resultado => console.error('Falha ao carregar destinatários do rádio:', resultado.reason));
    if (!commContatos.length) commAtualizarListaConversasMestre();
    estado.textContent = falhas.length ? 'A lista pode estar incompleta. Use Atualizar jogadores para tentar de novo.' : '';
}

async function commEnviarPara(destinatario, nomeDestinatario, texto, grupoId, lote = null, horario = Date.now(), idMensagem = null, notificar = true) {
    const textoSeguro = String(texto || '').trim();
    if (!textoSeguro || textoSeguro.length > 2000) {
        throw new Error('A mensagem precisa ter entre 1 e 2.000 caracteres.');
    }
    const remetenteMestre = commEhMestre();
    const remetenteNome = (remetenteMestre ? 'Mestre' : (usuarioAtual.displayName || usuarioAtual.email?.split('@')[0] || 'Jogador')).slice(0, 100);
    const mensagens = collection(db, 'comunicacoes');
    const mensagem = {
        senderUid: remetenteMestre ? 'MESTRE' : usuarioAtual.uid, senderName: remetenteNome,
        recipientUid: destinatario, recipientName: String(nomeDestinatario || '').slice(0, 100),
        grupoId: String(grupoId || (destinatario === 'MESTRE' ? 'privado_mestre' : `privado_${destinatario}`)).slice(0, 100),
        tipo: 'texto', texto: textoSeguro, mediaPath: null,
        criadoEm: serverTimestamp(), criadoEmMs: horario,
        alertaAteMs: notificar ? horario + 30000 : 0, audioAbertoPor: [], statusArquivo: 'pronto'
    };
    if (lote) lote.set(idMensagem ? doc(mensagens, idMensagem) : doc(mensagens), mensagem);
    else await addDoc(mensagens, mensagem);
}

async function commEnviarMestre(evento) {
    evento.preventDefault();
    if (!commEhMestre() || commEnvioMestreEmCurso) return;
    const conversa = commConversaSelecionadaUid;
    const campo = document.getElementById('comm-master-texto');
    const retorno = document.getElementById('comm-chat-retorno');
    const texto = campo.value.trim();
    const marcados = new Set([...document.querySelectorAll('#comm-master-lista-jogadores input:checked')].map(el => el.value));
    const jogadores = conversa === 'geral' ? commDestinosGerais : commContatos.filter(u =>
        conversa === 'varios' ? marcados.has(u.uid) : conversa === 'privado:' + u.uid);
    if (!jogadores.length || !texto) {
        retorno.textContent = !jogadores.length ? 'Escolha um destinatário.' : 'Digite uma mensagem.';
        return;
    }

    commEnvioMestreEmCurso = true;
    commAtualizarDestinosMestre();
    retorno.textContent = 'Enviando…';
    try {
        if (jogadores.length > 500) throw new Error('Selecione até 500 jogadores por envio.');
        const horario = Date.now();
        const grupoId = conversa === 'geral' ? 'grupo_geral'
            : jogadores.length > 1 ? `grupo_${horario}` : `privado_${jogadores[0].uid}`;
        const lote = writeBatch(db);
        for (const jogador of jogadores) {
            await commEnviarPara(jogador.uid, jogador.nome || jogador.email || 'Jogador', texto, grupoId, lote, horario);
        }
        await lote.commit();
        if (commConversaSelecionadaUid === conversa) {
            if (campo.value.trim() === texto) campo.value = '';
            retorno.textContent = 'Mensagem enviada.';
        } else if (commRascunhosMestre.get(conversa)?.trim() === texto) {
            commRascunhosMestre.delete(conversa);
        }
    } catch (erro) {
        console.error(erro);
        if (commConversaSelecionadaUid === conversa) retorno.textContent = erro.message || 'Não foi possível enviar. Tente novamente.';
    } finally {
        commEnvioMestreEmCurso = false;
        commAtualizarDestinosMestre();
    }
}

async function commEnviarJogador() {
    const campo = document.getElementById('comm-jogador-texto');
    const botao = document.getElementById('comm-jogador-enviar');
    if (!usuarioAtual || commEhMestre() || botao.disabled) return;
    const texto = campo.value.trim();
    if (!texto) {
        alert('Digite uma mensagem antes de enviar.');
        campo.focus();
        return;
    }
    botao.disabled = true;
    botao.textContent = 'ENVIANDO…';
    try {
        await commEnviarPara('MESTRE', 'Mestre', texto, 'privado_mestre');
        if (campo.value.trim() === texto) campo.value = '';
    } catch (erro) {
        console.error('Falha ao enviar mensagem ao Mestre:', erro);
        alert(erro.message || 'Não foi possível enviar.');
    } finally {
        botao.disabled = false;
        botao.textContent = 'ENVIAR';
    }
}

function commAtualizarContadorExclusao() {
    const quantidade = document.querySelectorAll('#comm-master-historico .comm-mensagem-checkbox:checked').length;
    const botao = document.getElementById('comm-excluir-mensagens');
    botao.disabled = commExclusaoEmCurso || quantidade === 0;
    botao.textContent = commExclusaoEmCurso ? 'Excluindo…' : `Excluir selecionadas (${quantidade})`;
    document.getElementById('comm-selecionar-mensagens').disabled = commExclusaoEmCurso
        || !document.querySelector('#comm-master-historico .comm-mensagem-checkbox');
}

async function commExcluirMensagens(selecionadas) {
    if (!commEhMestre() || commExclusaoEmCurso) return;
    const porExcluir = selecionadas.map(id => commMensagens.get(id))
        .filter(mensagem => mensagem && !rolagemIdDaMensagem(mensagem));
    if (!porExcluir.length) return;
    const grupos = new Set(porExcluir.map(commChaveGrupoGeral).filter(Boolean));
    const ids = new Set(porExcluir.map(mensagem => mensagem.id));
    for (const mensagem of commMensagens.values()) {
        if (grupos.has(commChaveGrupoGeral(mensagem))) ids.add(mensagem.id);
    }
    if (!await confirmar(`Excluir ${porExcluir.length} mensagem(ns) do histórico de todos os destinatários?`)) return;

    const retorno = document.getElementById('comm-chat-retorno');
    const conversa = commConversaSelecionadaUid;
    const documentos = [...ids];
    commExclusaoEmCurso = true;
    commAtualizarContadorExclusao();
    try {
        for (let inicio = 0; inicio < documentos.length; inicio += 500) {
            const parte = documentos.slice(inicio, inicio + 500);
            const lote = writeBatch(db);
            parte.forEach(id => lote.delete(doc(db, 'comunicacoes', id)));
            await lote.commit();
            parte.forEach(id => commMensagens.delete(id));
        }
        if (commConversaSelecionadaUid === conversa) retorno.textContent = 'Mensagem(ns) excluída(s).';
    } catch (erro) {
        console.error('Falha ao excluir mensagens:', erro);
        alert('Não foi possível concluir a exclusão. As mensagens restantes podem ser selecionadas novamente.');
    } finally {
        commExclusaoEmCurso = false;
        commRenderizarHistoricoMestre();
        commAtualizarContadorExclusao();
    }
}

const enviosTrilha = new WeakMap();
let ultimoArquivoGrandeTrilha;

async function idArquivoTrilha(arquivo) {
    const digerir = dados => crypto.subtle.digest('SHA-256', dados);
    let hash;
    if (arquivo.size <= MAX_ARQUIVO_PADRAO) {
        hash = await digerir(await arquivo.arrayBuffer());
    } else {
        // Identifica o mesmo MP3 sem carregar o arquivo inteiro na memória.
        const tamanhoBloco = 4 * 1024 * 1024;
        const hashes = new Uint8Array(Math.ceil(arquivo.size / tamanhoBloco) * 32);
        for (let inicio = 0, indice = 0; inicio < arquivo.size; inicio += tamanhoBloco, indice++) {
            const dados = await arquivo.slice(inicio, inicio + tamanhoBloco).arrayBuffer();
            hashes.set(new Uint8Array(await digerir(dados)), indice * 32);
        }
        hash = await digerir(hashes);
    }
    return 'a_' + Array.from(new Uint8Array(hash, 0, 16), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function enviarArquivoTrilha(arquivo, avancarEnvio) {
    if (!commEhMestre()) throw new Error('Apenas o Mestre pode enviar arquivos.');
    const tipo = formatoAudio(arquivo);
    let envio = enviosTrilha.get(arquivo);
    if (!envio) {
        envio = { id: await idArquivoTrilha(arquivo), partesConfirmadas: 0 };
        enviosTrilha.set(arquivo, envio);
    }
    const { id } = envio;
    const tamanho = arquivo.size;
    const ref = doc(db, 'trilhasAudio', id);
    function concluir() {
        enviosTrilha.delete(arquivo);
        if (tamanho > MAX_ARQUIVO_PADRAO) ultimoArquivoGrandeTrilha = { id, blob: arquivo.slice(0, tamanho, tipo) };
        return id;
    }
    if ((await getDoc(ref)).exists()) {
        avancarEnvio(tamanho);
        return concluir();
    }
    const total = Math.ceil(tamanho / TAMANHO_PARTE);
    avancarEnvio(Math.min(tamanho, envio.partesConfirmadas * TAMANHO_PARTE));
    while (envio.partesConfirmadas < total) {
        const inicio = envio.partesConfirmadas;
        const fim = Math.min(inicio + 6, total);
        const lote = writeBatch(db);
        const dados = new Uint8Array(await arquivo.slice(inicio * TAMANHO_PARTE, fim * TAMANHO_PARTE).arrayBuffer());
        for (let numero = inicio; numero < fim; numero++) {
            const offset = (numero - inicio) * TAMANHO_PARTE;
            const trecho = dados.subarray(offset, offset + TAMANHO_PARTE);
            lote.set(doc(ref, 'partes', String(numero)), { bytes: Bytes.fromUint8Array(trecho) });
        }
        await lote.commit();
        envio.partesConfirmadas = fim;
        avancarEnvio(Math.min(tamanho, fim * TAMANHO_PARTE));
    }
    await setDoc(ref, {
        nome: arquivo.name.slice(0, 160), tipo, tamanho, total, criadoEm: serverTimestamp()
    });
    return concluir();
}

async function solicitarArquivoDrive(google, detectar = false) {
    if (!commEhMestre() || !auth.currentUser) throw new Error('Entre com a conta do Mestre para importar o arquivo.');
    const token = await auth.currentUser.getIdToken();
    const resposta = await fetch('/api/importar-audio-drive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ id: google.id, chave: google.chave || '', detectar }),
        signal: detectar ? AbortSignal.timeout(6500) : undefined
    });
    if (!resposta.ok) {
        const dados = await resposta.json().catch(() => null);
        throw new Error(dados?.mensagem || 'Não foi possível importar o arquivo do Drive. Tente novamente.');
    }
    return resposta;
}

async function importarArquivoDrive(google, arquivo, progresso) {
    progresso('Importando arquivo do Google Drive…');
    const resposta = await solicitarArquivoDrive(google);
    const tipo = resposta.headers.get('content-type') === 'audio/x-wav'
        ? 'audio/wav' : resposta.headers.get('content-type');
    const extensao = [...FORMATOS_AUDIO].find(([, mime]) => mime === tipo)?.[0];
    if (!extensao || !tipo.startsWith(arquivo.tipo + '/')) {
        await resposta.body?.cancel();
        throw new Error('O arquivo não corresponde ao tipo selecionado na Central.');
    }
    const blob = await resposta.blob();
    if (!blob.size || blob.size > limiteArquivoTrilha(tipo)) throw new Error('O arquivo está vazio ou excede o limite da Central.');
    const nome = arquivo.nome.toLowerCase().endsWith('.' + extensao) ? arquivo.nome : arquivo.nome + '.' + extensao;
    return enviarArquivoTrilha(new File([blob], nome, { type: tipo }),
        bytes => progresso('Preparando transmissão para os jogadores… ' + Math.floor(bytes / blob.size * 100) + '%'));
}

async function lerMetadadosTrilha(id) {
    if (!ID_AUDIO.test(id)) throw new Error('Arquivo inválido.');
    const snapshot = await getDoc(doc(db, 'trilhasAudio', id));
    if (!snapshot.exists()) throw new Error('Arquivo indisponível.');
    return snapshot.data();
}

async function baixarArquivoTrilha(id, avancarCarregamento, sinal) {
    if (commEhMestre() && ultimoArquivoGrandeTrilha?.id === id) return ultimoArquivoGrandeTrilha.blob;
    const dados = await lerMetadadosTrilha(id);
    if (!Number.isInteger(dados.total) || !Number.isInteger(dados.tamanho)
        || dados.tamanho < 1 || dados.tamanho > limiteArquivoTrilha(dados.tipo)
        || dados.total !== Math.ceil(dados.tamanho / TAMANHO_PARTE)) {
        throw new Error('Arquivo incompleto.');
    }
    const partes = collection(db, 'trilhasAudio', id, 'partes');
    const blocos = [];
    for (let inicio = 0; inicio < dados.total; inicio += 10) {
        sinal?.throwIfAborted();
        const fim = Math.min(inicio + 10, dados.total);
        const ids = Array.from({ length: fim - inicio }, (_, indice) => String(inicio + indice));
        const snapshot = await getDocs(query(partes, where(documentId(), 'in', ids)));
        sinal?.throwIfAborted();
        const porId = new Map(snapshot.docs.map(d => [d.id, d.data().bytes?.toUint8Array()]));
        const trechos = ids.map(idParte => porId.get(idParte));
        const tamanhoValido = trechos.every((trecho, indice) =>
            trecho?.byteLength === Math.min(TAMANHO_PARTE, dados.tamanho - (inicio + indice) * TAMANHO_PARTE));
        if (!tamanhoValido) throw new Error('Arquivo incompleto.');
        blocos.push(new Blob(trechos));
        avancarCarregamento?.(Math.min(dados.tamanho, fim * TAMANHO_PARTE), dados.tamanho);
    }
    return new Blob(blocos, { type: dados.tipo });
}

async function publicarComandosTrilha(canal, comandos, registros) {
    if (!commEhMestre()) throw new Error('Apenas o Mestre pode transmitir trilhas.');
    const hora = Date.now();
    const id = doc(collection(db, 'comunicacoes')).id;
    const lote = writeBatch(db);
    const grupo = grupoTrilha(canal);
    const registrosAntigos = registros.filter(registro => {
        if (registro.grupoId === grupo) return comandos.has(registro.recipientUid);
        if (registro.grupoId !== grupoConfirmacaoTrilha(canal) || registro.recipientUid !== 'MESTRE') return false;
        const modo = comandos.get(registro.senderUid)?.modo;
        return modo === 'preparando' || modo === 'parado';
    });
    if (2 * comandos.size + registrosAntigos.length > 500) throw new Error('Há jogadores demais para transmitir de uma vez. Escolha um grupo menor.');
    for (const [uid, sinal] of comandos) {
        if (canal !== 'youtube') {
            const acesso = canal === 'audio' ? doc(db, 'trilhasAudioAcesso', uid)
                : doc(db, 'trilhasAudioAcesso', uid, 'canais', canal);
            if (sinal.modo === 'parado' || !ID_AUDIO.test(sinal.audio)) {
                lote.delete(acesso);
            } else {
                lote.set(acesso, { audio: sinal.audio, atualizadoEm: serverTimestamp() });
            }
        }
        await commEnviarPara(uid, '', JSON.stringify(sinal), grupo, lote, hora, null, false);
    }
    for (const antigo of registrosAntigos) lote.delete(doc(db, 'comunicacoes', antigo.id));
    await lote.commit();
    return { id, horario: hora };
}

async function publicarRadioAoVivo(estacao, jogadores, animacao = 'disco') {
    if (!commEhMestre()) throw new Error('Apenas o Mestre pode iniciar ou encerrar a rádio.');
    const mestre = usuarioAtual;
    const validada = estacao && validarEstacaoRadio(estacao);
    const sinal = validada && {
        ...validada,
        animacao: animacao === 'fita' ? 'fita' : 'disco',
        ouvintes: jogadores.length
    };
    if (estacao && (!sinal || !jogadores.length || jogadores.length > LIMITE_OUVINTES_RADIO)) {
        throw new Error('Escolha uma estação válida e entre 1 e ' + LIMITE_OUVINTES_RADIO + ' jogadores.');
    }
    const consulta = query(collection(db, 'comunicacoes'), where('grupoId', '==', GRUPO_RADIO_AO_VIVO));
    const transmissoes = await getDocs(consulta);
    if (usuarioAtual !== mestre) throw new Error('A sessão do Mestre mudou. Entre novamente.');
    const anteriores = transmissoes.docs.filter(registro => ehSinalRadioAoVivo(registro.data()));
    if (anteriores.length + jogadores.length > 500) {
        throw new Error('Muitos destinatários ativos. Encerre a transmissão antes de iniciar outra.');
    }
    const lote = writeBatch(db);
    for (const anterior of anteriores) lote.delete(anterior.ref);
    if (sinal) {
        const horario = Date.now();
        const texto = JSON.stringify(sinal);
        for (const jogador of jogadores) {
            await commEnviarPara(jogador.uid, jogador.nome || 'Jogador', texto, GRUPO_RADIO_AO_VIVO, lote, horario, null, false);
        }
    }
    await lote.commit();
}

async function gravarPlaylistTrilha(playlist, anterior, titulos) {
    if (!commEhMestre()) throw new Error('Apenas o Mestre pode salvar playlists.');
    const lote = writeBatch(db);
    const horario = Date.now();
    const id = doc(collection(db, 'comunicacoes')).id;
    await commEnviarPara(usuarioAtual.uid, 'Mestre', JSON.stringify(playlist), GRUPO_PLAYLIST, lote, horario, id, false);
    // Três títulos por registro permitem até 30 nomes sem exceder o limite de uma mensagem.
    for (let i = 0; i < titulos.length; i += 3) {
        await commEnviarPara(usuarioAtual.uid, 'Mestre', JSON.stringify(titulos.slice(i, i + 3)),
            grupoTitulosPlaylist(id), lote, horario, null, false);
    }
    if (anterior) {
        for (const registro of [anterior, ...anterior.titulosDocs]) lote.delete(doc(db, 'comunicacoes', registro.id));
    }
    await lote.commit();
}

async function compartilharArquivoDrive(arquivo, jogadores, todos) {
    if (!commEhMestre()) throw new Error('Apenas o Mestre pode compartilhar arquivos.');
    if (!jogadores.length || jogadores.length > 500) throw new Error('Selecione de 1 a 500 jogadores.');
    const texto = codificarArquivoDrive(arquivo);
    const horario = Date.now();
    const grupo = todos ? 'grupo_geral' : jogadores.length === 1 ? 'privado_' + jogadores[0].uid : 'grupo_' + horario;
    const lote = writeBatch(db);
    const avisar = !['audio', 'video'].includes(arquivo.tipo);
    for (const jogador of jogadores) {
        await commEnviarPara(jogador.uid, jogador.nome || jogador.email || 'Jogador', texto, grupo, lote, horario, null, avisar);
    }
    await lote.commit();
}

async function apagarPlaylistTrilha(registro) {
    if (!commEhMestre()) throw new Error('Apenas o Mestre pode excluir playlists.');
    const lote = writeBatch(db);
    for (const item of [registro, ...registro.titulosDocs]) lote.delete(doc(db, 'comunicacoes', item.id));
    await lote.commit();
}

function configurarRecepcaoTrilha() {
    if (!trilhaJogador) {
        trilhaJogador = configurarTrilhaJogador(document.getElementById('trilha-jogador'), {
            baixarAudio: baixarArquivoTrilha,
            confirmar(canal, inicio, fase) {
                return commEnviarPara('MESTRE', 'Mestre', JSON.stringify({ inicio, fase }),
                    grupoConfirmacaoTrilha(canal), null, Date.now(), null, false);
            },
            indicar(ativa, radioAoVivo) {
                const estado = radioAoVivo ? 'RÁDIO AO VIVO' : ativa ? 'TRILHA DISPONÍVEL' : 'CANAL SEGURO';
                document.getElementById('walkie-trilha-status').textContent = estado;
            }
        });
    }
}

function commAbrirModalJogador() {
    if (!usuarioAtual || !fichaAtualId) return;
    for (const mensagem of commMensagens.values()) {
        if (mensagem.recipientUid === usuarioAtual?.uid) commLidasJogador.add(mensagem.id);
    }
    avisar('radio', 'mensagens', null);
    commMensagemAlerta = null;
    delete document.getElementById('walkie-led').dataset.mensagemPendente;
    if (modoAcesso !== 'mestre') {
        if (cliqueFichaEmCurso) cliqueFichaEmCurso.somExistente = true;
        commRadioAudio.play().then(() => { commRadioAudio.pause(); commRadioAudio.currentTime = 0; }).catch(() => {});
    }

    commPararAlerta();
    const modal = document.getElementById('comm-modal-jogador');
    modal.classList.remove('hidden');
    const tela=document.getElementById('walkie-screen-main');if(tela)tela.textContent='CANAL DE COMUNICAÇÃO';
    commRenderizarHistoricoJogador();
}
function commFecharModalJogador() {
    document.getElementById('comm-modal-jogador').classList.add('hidden');
}

function commProcessarMensagensJogador(lista) {
    const anteriores = new Set(commMensagens.keys());

    commMensagens = new Map(lista.map(m => [m.id, m]));

    const recebidas = lista.filter(m => m.recipientUid === usuarioAtual?.uid && !rolagemIdDaMensagem(m));

    const modalAberto = document.getElementById('comm-modal-jogador').matches(':not(.hidden)');

    const novasRecebidas = recebidas.filter(m => !anteriores.has(m.id));

    if (modalAberto && novasRecebidas.length > 0) {
        walkie.mensagem();
    }

    if (modalAberto) recebidas.forEach(m => commLidasJogador.add(m.id));
    const led = document.getElementById('walkie-led');
    const anterior = commMensagemAlerta;
    if (anterior && !commMensagens.has(anterior.id)) {
        commMensagemAlerta = null;
        commPararAlerta();
        document.getElementById('walkie-screen-main').textContent = 'SEM NOVAS COMUNICAÇÕES';
    }
    const pendente = recebidas
        .filter(m => !commLidasJogador.has(m.id) && Number(m.alertaAteMs || 0) > Date.now())
        .sort((a, b) => commDataMensagem(b) - commDataMensagem(a))[0];
    if (pendente && !modalAberto && pendente.id !== anterior?.id) {
        commIniciarAlerta(pendente);
    }
    if (!commMensagemAlerta || modalAberto) avisar('radio', 'mensagens', null);
    led.toggleAttribute('data-mensagem-pendente', Boolean(commMensagemAlerta));

    rolagemReceberPeloRadio(lista);
}

const GRUPO_FAVORITO_RADIO = 'radio_favorito_v1';
const GRUPO_FAVORITO_RADIO_REMOVIDO = 'radio_favorito_removido_v1';

function ehRegistroFavoritoRadio(registro) {
    return registro.senderUid === 'MESTRE' && [GRUPO_FAVORITO_RADIO, GRUPO_FAVORITO_RADIO_REMOVIDO].includes(registro.grupoId);
}

function iniciarComunicacaoMestre(abertura) {
    commLimparListeners();
    commMensagens = new Map();
    commContatos = [];
    commDestinosGerais = [];
    commFichasPorConta = new Map();
    const estado = document.getElementById('comm-master-conexao');
    estado.textContent = 'Conectando ao histórico…';
    if (!radioMestre) {
        const painelComunicacao = document.getElementById('gm-painel-comunicacao');
        radioMestre = criarRadioMestre(document.getElementById('gm-radio-mestre'), mensagem => {
            if (painelComunicacao.hidden) document.querySelector('[data-gm-open="comunicacao"]').click();
            const conversa = mensagem.grupoId === 'grupo_geral' ? 'geral' : 'privado:' + mensagem.senderUid;
            commSelecionarConversaMestre(conversa, true, mensagem.id);
        }, { chatAberto: () => !painelComunicacao.hidden });
    }
    aplicarVolumeSistema(true);
    const painelRadioAoVivo = document.getElementById('gm-painel-radio-ao-vivo');
    if (painelRadioAoVivo && !radioAoVivoMestre) {
        radioAoVivoMestre = configurarRadioAoVivoMestre(painelRadioAoVivo, {
            publicar: publicarRadioAoVivo
        });
    }
    if (!trilhaMestre) {
        trilhaMestre = configurarCentralTrilhasMestre(document.getElementById('trilha-central'), {
            enviar: publicarComandosTrilha,
            compartilharArquivo: compartilharArquivoDrive,
            importarArquivoDrive,
            detectarGoogle: async google => (await (await solicitarArquivoDrive(google, true)).json()).tipo,
            gravarPlaylist: gravarPlaylistTrilha,
            apagarPlaylist: apagarPlaylistTrilha,
            enviarArquivo: enviarArquivoTrilha,
            baixarAudio: baixarArquivoTrilha,
            lerNome: async id => {
                const { nome, tipo } = await lerMetadadosTrilha(id);
                return { nome, tipo };
            }
        });
    }
    commCarregarJogadores(abertura);
    const cancelar = onSnapshot(collection(db, 'comunicacoes'), { includeMetadataChanges: true }, snap => {
        const registros = snap.docs.map(d => ({ ...d.data(), id: d.id }));
        estado.textContent = snap.metadata?.fromCache === true ? 'Conectando ao histórico…' : '';
        if (!snap.metadata.fromCache && !snap.metadata.hasPendingWrites) {
            painelAlertas.sincronizar(registros);
            ambiente.sincronizarPainel(registros);
        }
        const mensagens = registros.filter(mensagem => !registroAlerta(mensagem) && !registroAmbiente(mensagem) && !ehRegistroDaTrilha(mensagem) && !ehSinalRadioAoVivo(mensagem) && !ehRegistroFavoritoRadio(mensagem));
        commMensagens = new Map(mensagens.map(mensagem => [mensagem.id, mensagem]));
        commAtualizarContatos();
        commRenderizarHistoricoMestre();
        try { radioMestre.atualizar(mensagens, snap.metadata?.fromCache !== true); }
        catch (erro) { console.error('Falha no visor do rádio do Mestre:', erro); }
        if (!snap.metadata.fromCache) {
            radioAoVivoMestre?.atualizar(registros);
            void radioAoVivoMestre?.sincronizarFavoritos(registros.filter(registro =>
                registro.recipientUid === usuarioAtual?.uid && registro.senderUid === 'MESTRE' &&
                registro.grupoId === GRUPO_FAVORITO_RADIO));
        }
        try { trilhaMestre.atualizar(registros, usuarioAtual?.uid); }
        catch (erro) { console.error('Falha ao atualizar mídia do Mestre:', erro); }
        const filtroRolagens = document.getElementById('rolagem-filtro-mestre')?.value;
        if (filtroRolagens && filtroRolagens !== 'todas' && snap.docChanges().some(({ doc }) => {
            const mensagem = doc.data();
            return mensagem.recipientUid === filtroRolagens && rolagemIdDaMensagem(mensagem);
        })) rolagemAtualizarLista();
    }, erro => {
        estado.textContent = 'Não foi possível carregar o histórico. Atualize a página para reconectar.';
        document.querySelector('[data-radio-aviso]').textContent = estado.textContent;
        console.error('Falha ao ouvir central de comunicação:', erro);
    });
    commUnsubscribers.push(cancelar);
}

let cancelarAmbiente;
function iniciarRecepcaoAmbiente(ficha, user) {
    cancelarAmbiente?.();
    const destino = modoAcesso === 'mestre' ? destinosAmbiente([ficha], user)[0].uid : user.uid;
    const consulta = query(collection(db, 'comunicacoes'),
        where('recipientUid', '==', destino), where('grupoId', '==', GRUPO_AMBIENTE));
    let sincronizado = false;
    cancelarAmbiente = onSnapshot(consulta, { includeMetadataChanges: true }, snap => {
        if (usuarioAtual !== user || fichaAtualId !== ficha.id || snap.metadata.fromCache) return;
        ambiente.receber(snap.docs.map(d => ({ ...d.data(), id: d.id })), ficha.id, sincronizado);
        sincronizado = true;
    }, erro => {
        console.error('Falha ao receber o ambiente:', erro);
        document.getElementById('sp-cena').textContent = 'Ambiente desconectado · recarregue';
    });
}

function iniciarComunicacaoJogador() {
    if (!usuarioAtual || !fichaAtualId) return;
    const simulando = modoAcesso === 'mestre';
    const uidDaFicha = simulando ? (fichaAtualTipo === 'pdm' ? usuarioAtual.uid : fichaAtualProprietarioUid || usuarioAtual.uid) : usuarioAtual.uid;
    const texto = document.getElementById('comm-jogador-texto');
    const enviar = document.getElementById('comm-jogador-enviar');
    texto.disabled = simulando;
    enviar.disabled = simulando;
    commLimparListeners();
    commMensagens = new Map();
    let recebidas = [], enviadas = [];
    if (!simulando) configurarRecepcaoTrilha();
    let primeiraAtualizacao = true;
    const falhas = new Set();
    const estado = document.getElementById('comm-jogador-conexao');
    const reconectar = document.getElementById('comm-jogador-reconectar');
    const avisoSimulacao = 'Visão do jogador · histórico em modo de leitura.';
    estado.textContent = 'Carregando comunicações…';
    reconectar.hidden = true;
    if (!uidDaFicha) {
        estado.textContent = 'Esta ficha ainda não está vinculada a um jogador.';
        commRenderizarHistoricoJogador();
        return;
    }
    const informarFalha = (fluxo, erro) => {
        falhas.add(fluxo);
        estado.textContent = 'Não foi possível carregar todas as mensagens do rádio.';
        reconectar.hidden = false;
        console.error('Falha no rádio do jogador (' + fluxo + '):', erro);
    };
    const atualizar = () => {
        if (!falhas.size) estado.textContent = simulando ? avisoSimulacao : '';
        const mensagens = [...new Map([...recebidas, ...enviadas].map(m => [m.id, m])).values()]
            .filter(mensagem => !registroAlerta(mensagem) && !registroAmbiente(mensagem) && !ehRegistroDaTrilha(mensagem) && !ehSinalRadioAoVivo(mensagem) && !ehRegistroFavoritoRadio(mensagem));
        if (primeiraAtualizacao || mensagens.length !== commMensagens.size || mensagens.some(m => !commMensagens.has(m.id))) {
            primeiraAtualizacao = false;
            if (simulando) {
                commMensagens = new Map(mensagens.map(mensagem => [mensagem.id, mensagem]));
                commRenderizarHistoricoJogador();
            } else {
                commProcessarMensagensJogador(mensagens);
            }
        }
    };
    let alertasAnteriores;
    let sinaisAnteriores;
    const consultaRecebidas = query(collection(db, 'comunicacoes'), where('recipientUid', '==', uidDaFicha));
    commUnsubscribers.push(onSnapshot(consultaRecebidas, { includeMetadataChanges: true }, snap => {
        recebidas = snap.docs.map(d => ({ ...d.data(), id: d.id }));
        atualizar();
        if (!simulando && snap.metadata?.fromCache !== true) {
            const nova = novoAlerta(recebidas, alertasAnteriores, fichaAtualId, uidDaFicha, Date.now());
            alertasAnteriores = new Set(recebidas.filter(m => m.grupoId === ALERTA).map(m => m.id));
            if (nova) alertaFicha.chamar(nova, fichaAtualId);
            // Playlists e estações usam o áudio do próprio Rádio.
            const sinais = recebidas.filter(m => ehRegistroDaTrilha(m) || ehSinalRadioAoVivo(m));
            const novos = sinais.filter(m => sinaisAnteriores && sinaisAnteriores.get(m.id) !== m.criadoEmMs);
            if (novos.length) avisar('radio', 'midia', novos, false);
            else if (!sinais.length) avisar('radio', 'midia', null);
            sinaisAnteriores = new Map(sinais.map(m => [m.id, m.criadoEmMs]));
            try { trilhaJogador.atualizar(recebidas, usuarioAtual?.uid); }
            catch (erro) { console.error('Falha ao atualizar mídia do jogador:', erro); }
        }
    }, erro => informarFalha('recebidas', erro)));
    const consultaEnviadas = query(collection(db, 'comunicacoes'), where('senderUid', '==', uidDaFicha));
    commUnsubscribers.push(onSnapshot(consultaEnviadas, snap => {
        enviadas = snap.docs.map(d => ({ ...d.data(), id: d.id }));
        atualizar();
    }, erro => informarFalha('enviadas', erro)));
}

configurarRecepcaoTrilha();
document.getElementById('comm-jogador-enviar')?.addEventListener('click', commEnviarJogador);
document.getElementById('comm-jogador-reconectar')?.addEventListener('click', iniciarComunicacaoJogador);
document.getElementById('comm-chat-composer')?.addEventListener('submit', commEnviarMestre);
for (const conversa of ['geral', 'varios', 'registro']) {
    const botao = document.getElementById('comm-chat-' + conversa);
    if (!botao) continue;
    botao.dataset.chatConversa = conversa;
    botao.addEventListener('click', () => commSelecionarConversaMestre(conversa));
}
document.getElementById('comm-chat-voltar')?.addEventListener('click', () => {
    document.getElementById('central-comunicacao-mestre').dataset.mobileChat = 'lista';
    document.querySelector('#central-comunicacao-mestre [aria-pressed="true"]')?.focus();
});
document.getElementById('comm-master-lista-jogadores')?.addEventListener('change', commAtualizarDestinosMestre);
document.getElementById('comm-selecionar-todos')?.addEventListener('click', () => {
    const caixas = [...document.querySelectorAll('#comm-master-lista-jogadores input')];
    const desmarcar = caixas.every(caixa => caixa.checked);
    caixas.forEach(caixa => { caixa.checked = !desmarcar; });
    commAtualizarDestinosMestre();
});
document.getElementById('comm-master-atualizar')?.addEventListener('click', () => commCarregarJogadores());

for (const id of ['comm-master-texto', 'comm-jogador-texto']) {
    document.getElementById(id)?.addEventListener('keydown', evento => {
        if (evento.key.length === 1 || evento.key === 'Backspace' || evento.key === 'Delete') tocarSomTecla();
        if (id === 'comm-master-texto' && evento.key === 'Enter' && !evento.shiftKey && !evento.isComposing) {
            evento.preventDefault();
            evento.currentTarget.form.requestSubmit();
        }
    });
}
commSelecionarConversaMestre('geral', false);
document.getElementById('walkie-atender')?.addEventListener('click',commAbrirModalJogador);
document.getElementById('comm-fechar-modal')?.addEventListener('click',commFecharModalJogador);
document.getElementById('comm-modal-jogador')?.addEventListener('click',e=>{if(e.target.id==='comm-modal-jogador')commFecharModalJogador();});

document.getElementById('comm-selecionar-mensagens')?.addEventListener('click', () => {
    const caixas = [...document.querySelectorAll('#comm-master-historico .comm-mensagem-checkbox')];
    const todasMarcadas = caixas.length > 0 && caixas.every(el => el.checked);

    caixas.forEach(el => el.checked = !todasMarcadas);
    commAtualizarContadorExclusao();
});

document.getElementById('comm-excluir-mensagens')?.addEventListener('click', () => {
    const selecionadas = [...document.querySelectorAll('#comm-master-historico .comm-mensagem-checkbox:checked')];
    void commExcluirMensagens(selecionadas.map(caixa => caixa.dataset.messageId));
});
document.getElementById('comm-chat-anteriores')?.addEventListener('click', () => {
    commLimiteHistorico += 100;
    commRenderizarHistoricoMestre({ anteriores: true });
});

/* ==========================================
   SISTEMA DE ROLAGEM DE DADOS
========================================== */

let rolagensRecebidas = new Map();
let rolagensPublicas = new Map();
let rolagensPrivadas = new Map();
let rolagensDoRadio = new Map();
let rolagemUnsubscribers = [];
let rolagemAnimacaoAtual = null;
const rolagensAnimadas = new Set();
let rolagemThreePromise = null;
let rolagemThreeAtivo = null;
let rolagemAtributoPendente = null;

function rolagemIdDaMensagem(mensagem) {
    if (mensagem.senderUid !== 'MESTRE') return null;
    return /^rolagem_([A-Za-z0-9]{20})$/.exec(mensagem.grupoId || '')?.[1] || null;
}

function rolagemReceberPeloRadio(mensagens) {
    const uid = usuarioAtual?.uid;
    if (!uid || commEhMestre()) return;

    const anteriores = rolagensDoRadio;
    rolagensDoRadio = new Map();
    let recente = null;

    for (const mensagem of mensagens) {
        const id = rolagemIdDaMensagem(mensagem);
        if (!id || mensagem.recipientUid !== uid) continue;
        const partes = /^🎲 Rolagem privada: ([^\n]+)\nDados: (-?\d+(?:, -?\d+)*)\nTotal: (-?\d+)(?:\nTema: ([a-z:,]+))?$/u.exec(mensagem.texto || '');
        if (!partes) continue;

        const rolagem = {
            id,
            remetenteNome: 'Mestre',
            visibilidade: 'privada',
            expressao: partes[1],
            dados: partes[2].split(', ').map(Number),
            total: Number(partes[3]),
            temaDados: normalizarPerfilDados(partes[4]),
            criadoEm: mensagem.criadoEm,
            criadoEmMs: mensagem.criadoEmMs,
            fechada: false
        };
        rolagensDoRadio.set(id, rolagem);

        if (!anteriores.has(id) && !rolagensPrivadas.has(id)
            && Number(mensagem.alertaAteMs) > Date.now()
            && (!recente || rolagem.criadoEmMs > recente.criadoEmMs)) {
            recente = rolagem;
        }
    }

    rolagemAtualizarLista();
    if (recente) {
        avisar('radio', 'dados', recente.id, false);
        rolagemMostrarAnimacao(recente);
    }
}

function rolagemAtualizarDestinatariosMestre() {
    const lista = document.getElementById('rolagem-destinatario-mestre');
    if (lista) {
        const marcados = new Set([...lista.querySelectorAll('input:checked')].map(campo => campo.value));
        lista.replaceChildren(...commJogadores.map(jogador => {
            const rotulo = document.createElement('label');
            const campo = document.createElement('input');
            campo.type = 'checkbox';
            campo.value = jogador.uid;
            campo.checked = marcados.has(jogador.uid);
            rotulo.append(campo, document.createTextNode(jogador.nome || jogador.email || 'Jogador'));
            return rotulo;
        }));
        if (!commJogadores.length) lista.textContent = 'Nenhum jogador disponível.';
    }

    const filtro = document.getElementById('rolagem-filtro-mestre');
    if (!filtro) return;

    const valorAtual = filtro.value || 'todas';
    filtro.replaceChildren(new Option('Todos', 'todas'));
    commJogadores.forEach(jogador => {
        const option = document.createElement('option');
        option.value = jogador.uid;
        option.textContent = jogador.nome || jogador.email || 'Jogador';
        filtro.appendChild(option);
    });

    if ([...filtro.options].some(option => option.value === valorAtual)) {
        filtro.value = valorAtual;
    }
}

function rolagemAtualizarPrivacidadeMestre() {
    const privacidade = document.getElementById('rolagem-privacidade-mestre');
    const container = document.getElementById('rolagem-destinatario-container');

    if (!privacidade || !container) return;

    const selecionar = privacidade.value === 'selecionados';
    container.classList.toggle('hidden', !selecionar);
    if (!selecionar) container.querySelectorAll('input:checked').forEach(campo => { campo.checked = false; });
}

function formatarAjusteRolagem(valor) {
    return valor > 0 ? `+${valor}` : String(valor);
}

function rolagemInterpretarFormula(texto, modificadorExtra = 0, obterValor = lados => Math.floor(Math.random() * lados) + 1) {
    const grupos = String(texto || '').toLowerCase()
        .replaceAll('−', '-')
        .split(/(?<=\d)\s+(?=\d{1,2}\s*d\s*\d)/)
        .map(grupo => grupo.replace(/\s+/g, ''));
    if (!grupos[0]) throw new Error('Digite uma fórmula de dados válida.');

    const ajusteGeral = grupos.length > 1 ? modificadorExtra : 0;
    if (modificadorExtra && !ajusteGeral) grupos[0] += formatarAjusteRolagem(modificadorExtra);

    // Os espaços e o ajuste entre colchetes preservam os grupos no histórico e no rádio.
    const formula = grupos.join(' ') + (ajusteGeral ? `[${formatarAjusteRolagem(ajusteGeral)}]` : '');
    if (formula.length > 50) {
        throw new Error('A fórmula, incluindo o bônus ou a penalidade, pode ter até 50 caracteres.');
    }

    const dados = [];
    const subtotais = grupos.map(grupo => {
        let posicao = 0;
        let subtotal = 0;
        let ajuste = 0;
        const valores = [];

        while (posicao < grupo.length) {
            const termo = grupo.slice(posicao).match(/^([+-]?)(?:(\d{1,2})d(100|20|12|10|8|6|4)|(\d{1,4}))/);
            if (!termo || (posicao > 0 && !termo[1])) {
                throw new Error('Fórmula inválida. Exemplos: 2d6+4 ou 1d4+1d8+4.');
            }

            const sinal = termo[1] === '-' ? -1 : 1;
            if (termo[3]) {
                const quantidade = Number(termo[2]);
                const lados = Number(termo[3]);
                if (quantidade < 1 || quantidade > 10) {
                    throw new Error('Cada tipo de dado pode ter de 1 a 10 unidades.');
                }
                if (dados.length + quantidade > 30) {
                    throw new Error('O limite é de 30 dados por rolagem.');
                }
                for (let i = 0; i < quantidade; i++) {
                    const valor = obterValor(lados, dados.length);
                    if (!Number.isInteger(valor) || valor < 1 || valor > lados) {
                        throw new Error('Resultado de dado inválido.');
                    }
                    dados.push(valor);
                    const valorComSinal = valor * sinal;
                    valores.push(valorComSinal);
                    subtotal += valorComSinal;
                }
            } else {
                ajuste += Number(termo[4]) * sinal;
            }
            posicao += termo[0].length;
        }

        if (!valores.length) {
            throw new Error('Cada grupo da fórmula precisa conter pelo menos um dado.');
        }
        return { formula: grupo, total: subtotal + ajuste, valores, ajuste };
    });

    const total = subtotais.reduce((soma, grupo) => soma + grupo.total, ajusteGeral);
    return { dados, total, formula, subtotais, ajusteGeral };
}

function rolagemCriarContaDados(valores, ajuste = 0) {
    const linha = document.createElement('small');
    linha.className = 'rolagem-conta-dados';
    linha.textContent = `Dados: ${valores.join('/')}${ajuste ? formatarAjusteRolagem(ajuste) : ''}`;
    return linha;
}

function rolagemAdicionarResultados(alvo, rolagem) {
    const { expressao, dados, total } = rolagem;
    if (!Array.isArray(dados) || !dados.length) return false;

    const texto = String(expressao || '').replace(/^[^:]+:\s*/, '').replace(/\s+(SUCESSO|FALHA)$/i, '');
    const ajuste = /\[([+-]\d{1,4})\]$/.exec(texto);
    const formula = ajuste ? texto.slice(0, ajuste.index) : texto;
    let resultado;
    try {
        resultado = rolagem.detalheCalculo?.startsWith('Dano do Arsenal ·')
            ? interpretarDanoArsenal(formula, (_, indice) => dados[indice])
            : rolagemInterpretarFormula(formula, Number(ajuste?.[1] || 0), (_, indice) => dados[indice]);
    } catch {
        // Registros antigos ou testes de atributo ainda podem mostrar os valores brutos.
    }
    if (!resultado || resultado.dados.length !== dados.length || resultado.total !== total) {
        alvo.appendChild(rolagemCriarContaDados(dados));
        return false;
    }
    if (resultado.subtotais.length === 1) {
        const [grupo] = resultado.subtotais;
        alvo.appendChild(rolagemCriarContaDados(grupo.valores, grupo.ajuste));
        return false;
    }

    const lista = document.createElement('ol');
    lista.className = 'rolagem-subtotais';
    lista.setAttribute('aria-label', 'Resultados por grupo');
    resultado.subtotais.forEach((grupo, indice) => {
        const item = document.createElement('li');
        const legenda = document.createElement('span');
        const valor = document.createElement('strong');
        const rotulo = document.createElement('small');
        legenda.textContent = `${indice + 1}. ${grupo.formula}`;
        rotulo.textContent = 'Resultado:';
        valor.append(rotulo, document.createTextNode(String(grupo.total)));
        item.append(legenda, valor, rolagemCriarContaDados(grupo.valores, grupo.ajuste));
        lista.appendChild(item);
    });
    alvo.appendChild(lista);
    if (resultado.ajusteGeral) {
        const nota = document.createElement('small');
        nota.className = 'rolagem-ajuste-geral';
        nota.textContent = `Ajuste no total: ${formatarAjusteRolagem(resultado.ajusteGeral)}`;
        alvo.appendChild(nota);
    }
    return true;
}

function rolagemCriarDadoVisual(lados, valor, rotulo, tema) {
    const dado = document.createElement('div');
    dado.className = 'dado-animado';
    dado.dataset.lados = String(lados);
    dado.dataset.valor = String(valor);
    dado.dataset.temaDados = tema;
    aplicarTemaDados(dado, tema);
    const direcao = Math.random() * 2 * Math.PI;
    dado.style.setProperty('--dado-entrada-x', `${Math.cos(direcao) * 46}px`);
    dado.style.setProperty('--dado-entrada-y', `${Math.sin(direcao) * 39}px`);
    dado.style.setProperty('--dado-giro', `${(Math.random() < 0.5 ? -1 : 1) * (45 + Math.random() * 65)}deg`);
    dado.setAttribute('role', 'img');
    dado.setAttribute('aria-label', `${rotulo}: resultado ${valor}`);

    const numero = document.createElement('span');
    numero.className = 'dado-valor';
    numero.textContent = String(valor);
    dado.appendChild(numero);

    const tipo = document.createElement('span');
    tipo.className = 'dado-tipo';
    tipo.textContent = rotulo;
    dado.appendChild(tipo);
    return dado;
}

function rolagemMostrarDadosVisuais(alvo, rolagem) {
    const resultados = Array.isArray(rolagem.dados) ? rolagem.dados : [];
    const grupos = String(rolagem.expressao || '').match(/\d{1,2}d(?:100|20|12|10|8|6|4|2)/gi) || [];
    const ladosDosDados = [];

    grupos.forEach(grupo => {
        const [quantidadeTexto, ladosTexto] = grupo.toLowerCase().split('d');
        for (let i = 0; i < Number(quantidadeTexto); i++) ladosDosDados.push(Number(ladosTexto));
    });

    const cor = coresDaRolagem(normalizarPerfilDados(rolagem.temaDados), rolagem.id);
    resultados.forEach((valor, indice) => {
        const lados = ladosDosDados[indice] || 6;
        const tema = cor(lados, indice);

        if (lados === 100) {
            const numero = Number(valor);
            const dezenas = numero === 100 ? '00' : String(Math.floor(numero / 10) * 10).padStart(2, '0');
            const unidades = numero === 100 ? '0' : String(numero % 10);
            const par = document.createElement('div');
            par.className = 'dado-duplo';
            par.setAttribute('aria-label', `D100: resultado ${numero}, dezenas ${dezenas}, unidades ${unidades}`);

            const dadoDezenas = rolagemCriarDadoVisual(100, dezenas, 'D100', tema);
            const dadoUnidades = rolagemCriarDadoVisual(10, unidades, 'D10', tema);
            const legendaDezenas = document.createElement('span');
            legendaDezenas.className = 'dado-papel';
            legendaDezenas.textContent = 'DEZENAS';
            const legendaUnidades = document.createElement('span');
            legendaUnidades.className = 'dado-papel';
            legendaUnidades.textContent = 'UNIDADES';
            const colunaDezenas = document.createElement('div');
            colunaDezenas.className = 'dado-duplo-coluna';
            colunaDezenas.append(dadoDezenas, legendaDezenas);
            const colunaUnidades = document.createElement('div');
            colunaUnidades.className = 'dado-duplo-coluna';
            colunaUnidades.append(dadoUnidades, legendaUnidades);
            const resultado = document.createElement('span');
            resultado.className = 'dado-percentil-total';
            resultado.textContent = `D100 · ${numero}`;
            par.replaceChildren(colunaDezenas, colunaUnidades, resultado);
            alvo.appendChild(par);
            return;
        }

        alvo.appendChild(rolagemCriarDadoVisual(lados, valor, `D${lados}`, tema));
    });
}

async function desenharRepouso(palco, animacao) {
    try {
        const [THREE, { desenharDadosLeves }] = await Promise.all([
            import('./vendor/three.module.min.js?v=170'),
            import('./mesa-canvas.js?v=mesa-pc-5')
        ]);
        if (animacao !== rolagemAnimacaoAtual) return;
        desenharDadosLeves(THREE, palco.querySelectorAll('.dado-animado:not(:has(canvas))'));
    } catch (erro) {
        console.warn('Imagem do dado indisponível. Mantendo o valor em texto.', erro);
    }
}

function rolagemCarregarModulos3D() {
    rolagemThreePromise ||= Promise.all([
        import('./vendor/three.module.min.js?v=170'),
        import('./dados-3d.js?v=mesa-pc-5'),
        import('./mesa-dados-3d.js?v=mesa-pc-5')
    ]).catch(erro => {
        rolagemThreePromise = null;
        throw erro;
    });
    return rolagemThreePromise;
}

// Só o painel do computador reserva um worker. A ficha, o modo leve e a
// preferência de movimento reduzido continuam no caminho local.
let motorPainel = null;
let sequenciaPainel = 0;
function prepararMotorPainel() {
    if (motorPainel || !globalThis.Worker || !globalThis.HTMLCanvasElement?.prototype.transferControlToOffscreen ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    try {
        const motor = new Worker(new URL('./mesa-painel-worker.js?v=3', import.meta.url), { type: 'module' });
        motor.addEventListener('error', () => {
            if (motorPainel === motor) motorPainel = null;
            motor.terminate();
        });
        motorPainel = motor;
    } catch { /* navegador sem suporte a workers de módulo */ }
}

function abrirMesaPainel(alvo, dados, animacao) {
    const motor = motorPainel;
    const id = ++sequenciaPainel;
    const canvas = document.createElement('canvas');
    canvas.className = 'rolagem-canvas-3d';
    canvas.setAttribute('aria-hidden', 'true');
    const tela = canvas.transferControlToOffscreen();
    const enviar = (tipo, campos = {}) => motor.postMessage({ id, tipo, ...campos });
    const medidas = () => ({ largura: alvo.clientWidth, altura: alvo.clientHeight, dpr: devicePixelRatio });
    let anterior, visivel = true;
    const ajustar = () => {
        const atual = medidas();
        if (atual.largura && atual.altura && (anterior.largura !== atual.largura ||
            anterior.altura !== atual.altura || anterior.dpr !== atual.dpr)) {
            anterior = atual;
            enviar('tamanho', { medidas: atual });
        }
    };
    const mover = () => {
        canvas.style.transform = 'translateY(' + alvo.scrollTop + 'px)';
        enviar('rolar', { scroll: alvo.scrollTop });
    };
    const mostrar = () => enviar('visivel', { visivel: visivel && !document.hidden });
    const tamanho = new ResizeObserver(ajustar);
    const area = new IntersectionObserver(([entrada]) => {
        if (visivel === entrada.isIntersecting) return;
        visivel = entrada.isIntersecting;
        mostrar();
    });
    const receber = ({ data }) => {
        if (data.id !== id || rolagemAnimacaoAtual !== animacao) return;
        if (data.tipo === 'impacto') animacao.impacto();
        if (data.tipo === 'pouso') alvo.classList.remove('rolagem-em-movimento');
        if (data.tipo === 'qualidade') {
            try { localStorage.setItem('rolagem-qualidade-pc', String(data.qualidade)); } catch {}
        }
    };
    const limpar = () => {
        motor.removeEventListener('message', receber);
        motor.removeEventListener('error', falha);
        tamanho.disconnect();
        area.disconnect();
        alvo.removeEventListener('scroll', mover);
        window.removeEventListener('resize', ajustar);
        document.removeEventListener('visibilitychange', mostrar);
        canvas.remove();
        alvo.classList.remove('rolagem-com-3d', 'rolagem-em-movimento');
        if (motor === motorPainel) enviar('fechar');
    };
    const falha = () => {
        if (rolagemAnimacaoAtual !== animacao) return;
        rolagemLimparDados3D();
        alvo.classList.add('rolagem-preparando-3d');
        void rolagemAtivarDados3D(alvo, animacao);
    };
    let qualidade = 1;
    try { qualidade = Number(localStorage.getItem('rolagem-qualidade-pc')); } catch {}
    try {
        alvo.prepend(canvas);
        alvo.classList.add('rolagem-com-3d', 'rolagem-em-movimento');
        // Só consulte o layout após montar o palco inteiro.
        anterior = medidas();
        alvo.scrollTop = 0;
        document.getElementById('rolagem-resultado-animacao').scrollTop = 0;
        motor.addEventListener('message', receber);
        motor.addEventListener('error', falha);
        tamanho.observe(alvo);
        area.observe(alvo);
        window.addEventListener('resize', ajustar);
        alvo.addEventListener('scroll', mover, { passive: true });
        document.addEventListener('visibilitychange', mostrar);
        motor.postMessage({
            tipo: 'abrir', id, canvas: tela, qualidade, ...anterior, scroll: alvo.scrollTop,
            visivel: !document.hidden, pendente: alvo.classList.contains('rolagem-aguardando-confirmacao'),
            dados: dados.map(({ dataset: { lados, valor, temaDados } }) => ({ dataset: { lados, valor, temaDados } }))
        }, [tela]);
        return { limpar, atualizar: () => enviar('confirmar') };
    } catch (erro) {
        limpar();
        throw erro;
    }
}

async function rolagemAtivarDados3D(alvo, animacao) {
    let modelos;
    let mesa;
    const limpar = () => {
        mesa?.liberar();
        modelos?.liberar();
        alvo.classList.remove('rolagem-com-3d', 'rolagem-em-movimento');
    };

    try {
        if (rolagemAnimacaoAtual !== animacao || animacao.estatica || !alvo.classList.contains('rolagem-preparando-3d')) return;

        const dados = [...alvo.querySelectorAll('.dado-animado')];
        if (!dados.length) return;
        if (animacao.painelPC && motorPainel && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            try {
                mesa = abrirMesaPainel(alvo, dados, animacao);
                rolagemThreeAtivo = mesa;
                return;
            } catch (erro) {
                console.warn('Usando o Canvas local.', erro);
            }
        }
        const modulos = await rolagemCarregarModulos3D();
        if (rolagemAnimacaoAtual !== animacao || animacao.estatica || !alvo.classList.contains('rolagem-preparando-3d')) return;
        const [THREE, { montarDados3D, montarDadosCanvas }, { jogarDadosNaMesa }] = modulos;
        if (animacao.painelPC) {
            alvo.scrollTop = 0;
            document.getElementById('rolagem-resultado-animacao').scrollTop = 0;
        }
        modelos = window.matchMedia('(pointer: fine)').matches
            ? montarDadosCanvas(THREE, dados) : montarDados3D(THREE, dados);
        if (modelos.objetos.length !== dados.length) {
            limpar();
            return;
        }

        mesa = jogarDadosNaMesa(THREE, alvo, modelos.objetos, animacao.impacto);
        // Em movimento, o próximo quadro já lê a confirmação. ResizeObserver
        // cuida do tamanho. Em repouso (inclusive movimento reduzido), repinte já.
        rolagemThreeAtivo = { limpar, atualizar() {
            if (historicoMestrePC && alvo.classList.contains('rolagem-em-movimento')) return;
            mesa.atualizar();
        } };
    } catch (erro) {
        if (rolagemAnimacaoAtual !== animacao) return;
        limpar();
        console.warn('Animação 3D indisponível; usando dados visuais leves.', erro);
    } finally {
        if (rolagemAnimacaoAtual === animacao && !animacao.estatica) {
            alvo.classList.remove('rolagem-preparando-3d');
            if (!mesa) animacao.impacto();
        }
    }
}

function rolagemLimparDados3D() {
    rolagemThreeAtivo?.limpar();
    rolagemThreeAtivo = null;
}

const expressaoTestePercentual = /^([A-Z]+) (\d+(?:,\d+)?)%([+-]\d+)?=(\d+) (SUCESSO|FALHA) 1d100$/i;

async function rolagemExibirRepouso(palco, animacao) {
    if (animacao.estatica) return;
    animacao.estatica = true;
    palco.classList.add('rolagem-preparando-3d');
    await desenharRepouso(palco, animacao);
    if (rolagemAnimacaoAtual !== animacao) return;

    // O desenho e a confirmação podem chegar em qualquer ordem. No mesmo
    // quadro, revele primeiro o Canvas já pintado e então dispare o impacto.
    const aoExibir = () => requestAnimationFrame(() => {
        if (rolagemAnimacaoAtual !== animacao) return;
        palco.classList.remove('rolagem-preparando-3d');
        animacao.impacto();
    });
    if (palco.classList.contains('rolagem-aguardando-confirmacao')) animacao.aoConfirmar = aoExibir;
    else aoExibir();
}

function rolagemMostrarAnimacao(rolagem, pendente = false) {
    const overlay = document.getElementById('rolagem-overlay');
    const titulo = document.getElementById('rolagem-titulo');
    const palco = document.getElementById('rolagem-dados-animacao');
    const resultado = document.getElementById('rolagem-resultado-animacao');

    if (!overlay || !palco || !resultado) return;
    if (rolagem.fechada || rolagensAnimadas.has(rolagem.id)) return;
    rolagensAnimadas.add(rolagem.id);
    if (rolagensAnimadas.size > 150) rolagensAnimadas.delete(rolagensAnimadas.values().next().value);

    rolagemLimparDados3D();
    // Mesmo se outra aba trocar o modo durante a importação, há um só impacto.
    let tocou = false;
    const animacao = {
        impacto() {
            if (!tocou) tocarSomDado();
            tocou = true;
        }
    };
    rolagemAnimacaoAtual = animacao;
    palco.classList.toggle('rolagem-aguardando-confirmacao', pendente);
    // O espaço da mesa é definido antes de medir o desenho e não muda na confirmação.
    document.getElementById('rolagem-palco').classList.toggle('rolagem-com-teste',
        Boolean(rolagem.teste || /\b(SUCESSO|FALHA)\b/i.test(rolagem.expressao)));
    const animar = !modoLeve();
    animacao.painelPC = animar && Boolean(historicoMestrePC);
    if (animacao.painelPC) overlay.classList.add('rolagem-painel-pc');
    if (!animacao.painelPC) resultado.scrollTop = 0;
    if (pendente) palco.setAttribute('aria-hidden', 'true');
    else palco.removeAttribute('aria-hidden');

    const autor = document.createElement('span');
    autor.textContent = rolagem.remetenteNome || 'Jogador';
    titulo.replaceChildren(autor, ' está rolando os dados');

    palco.innerHTML = '';
    if (!animacao.painelPC) palco.scrollTop = 0;
    palco.classList.toggle('rolagem-preparando-3d', animar);
    palco.classList.toggle('rolagem-iniciada-aqui', Boolean(usuarioAtual?.uid && rolagem.remetenteUid === usuarioAtual.uid));

    rolagemMostrarDadosVisuais(palco, rolagem);

    if (pendente) {
        resultado.textContent = 'Confirmando a rolagem…';
        const status = document.getElementById('rolagem-status-animacao');
        status.textContent = '';
        status.className = 'rolagem-status-animacao hidden';
    } else {
        rolagemMostrarResultado(rolagem, palco, resultado);
    }
    overlay.classList.remove('hidden');
    if (animar) void rolagemAtivarDados3D(palco, animacao);
    else void rolagemExibirRepouso(palco, animacao);
    return animacao;
}

function rolagemMostrarResultado(rolagem, palco, resultado) {
    const destaqueStatus = document.getElementById('rolagem-status-animacao');
    resultado.replaceChildren();
    const total = document.createElement('strong');
    const teste = expressaoTestePercentual.exec(rolagem.expressao || '');
    if (rolagem.contaTeste) {
        total.textContent = rolagem.contaTeste;
        resultado.appendChild(total);
    } else if (teste) {
        const [, atributo, base, ajuste, limite] = teste;
        const nome = { FOR: 'Força', DES: 'Destreza', ESQ: 'Esquiva', DEF: 'Defesa', ATQ: 'Ataque' }[atributo.toUpperCase()] || atributo;
        const tipo = document.createElement('p');
        tipo.className = 'rolagem-teste-tipo';
        tipo.textContent = atributo === 'ATQ' ? 'Ataque do Arsenal · D100' : `Teste de ${nome} · D100`;
        total.className = 'rolagem-teste-numero';
        total.textContent = `Resultado: ${rolagem.total}`;
        const regra = document.createElement('p');
        regra.className = 'rolagem-teste-regra';
        regra.textContent = `Para passar, tire ${limite} ou menos.`;
        resultado.append(tipo, total, regra);
        if (['DEF', 'ATQ'].includes(atributo.toUpperCase()) && rolagem.detalheCalculo) {
            const detalhes = document.createElement('small');
            detalhes.className = 'rolagem-conta-dados rolagem-detalhes-defesa';
            detalhes.textContent = rolagem.detalheCalculo;
            resultado.appendChild(detalhes);
        }
        if (ajuste) {
            const detalhes = document.createElement('small');
            detalhes.className = 'rolagem-conta-dados';
            detalhes.textContent = `Chance inicial: ${base}% · ${Number(ajuste) > 0 ? 'Bônus' : 'Penalidade'}: ${ajuste}`;
            resultado.appendChild(detalhes);
        }
    } else {
        const agrupada = rolagemAdicionarResultados(resultado, rolagem);
        total.textContent = agrupada
            ? `Total geral: ${rolagem.total}`
            : `${rolagem.expressao} — Resultado: ${rolagem.total}`;
        resultado.appendChild(total);
        if ((rolagem.expressao?.startsWith('Medicina:') || rolagem.detalheCalculo?.startsWith('Dano do Arsenal ·')) && rolagem.detalheCalculo) {
            const detalhes = document.createElement('small');
            detalhes.className = 'rolagem-conta-dados';
            detalhes.textContent = rolagem.detalheCalculo;
            resultado.appendChild(detalhes);
        }
        const percentis = [...palco.querySelectorAll('.dado-percentil-total')];
        if (percentis.length) {
            const resumo = document.createElement('small');
            resumo.className = 'rolagem-resumo-percentis';
            resumo.textContent = percentis.map(percentil => percentil.textContent).join('  •  ');
            resultado.appendChild(resumo);
        }
    }
    const resultadoTeste = String(rolagem.expressao || '').match(/\b(SUCESSO|FALHA)\b/i)?.[1]?.toUpperCase();
    if (destaqueStatus) {
        if (resultadoTeste) {
            const passou = resultadoTeste === 'SUCESSO';
            destaqueStatus.textContent = rolagem.contaTeste
                ? (passou ? 'Você percebeu' : 'Você não percebeu')
                : passou ? '✓ SUCESSO!' : '✕ FALHA!';
            destaqueStatus.className = `rolagem-status-animacao rolagem-status-${passou ? 'sucesso' : 'falha'}`;
            if (rolagem.contaTeste) destaqueStatus.classList.add('resultado-percepcao');
        } else {
            destaqueStatus.textContent = '';
            destaqueStatus.className = 'rolagem-status-animacao hidden';
        }
    }

}

function rolagemIniciarLocal(ref, dados, fichaId) {
    const temaDados = (fichaId && fichaId === fichaAtualId ? fichaRemotaAoVivo?.temaDados : undefined)
        ?? fichasParaPersonalizar.get(fichaId || ID_DADOS_MESTRE);
    const animacao = rolagemMostrarAnimacao({ ...dados, id: ref.id, temaDados }, true);
    return {
        ativa: () => Boolean(animacao && rolagemAnimacaoAtual === animacao),
        confirmar(rolagem) {
            if (!animacao || rolagemAnimacaoAtual !== animacao) return;
            const palco = document.getElementById('rolagem-dados-animacao');
            const resultado = document.getElementById('rolagem-resultado-animacao');
            palco.classList.remove('rolagem-aguardando-confirmacao');
            palco.removeAttribute('aria-hidden');
            rolagemMostrarResultado(rolagem, palco, resultado);
            rolagemThreeAtivo?.atualizar();
            animacao.aoConfirmar?.();
        },
        cancelar() {
            if (animacao && rolagemAnimacaoAtual === animacao) rolagemOcultarAnimacao();
        }
    };
}

async function rolagemConfirmarNoServidor(animacao, registrar, obterRolagem = registrado => registrado) {
    let registrado;
    try {
        registrado = await registrar();
    } catch (erro) {
        animacao.cancelar();
        throw erro;
    }
    animacao.confirmar(obterRolagem(registrado));
    return registrado;
}

function rolagemOcultarAnimacao() {
    const overlay = document.getElementById('rolagem-overlay');

    if (overlay) {
        overlay.classList.add('hidden');
        if (rolagemAnimacaoAtual?.painelPC) overlay.classList.remove('rolagem-painel-pc');
    }

    rolagemLimparDados3D();
    rolagemAnimacaoAtual = null;
    if (historicoMestrePC?.pendente) rolagemAtualizarLista();
    const palco = document.getElementById('rolagem-dados-animacao');
    palco?.classList.remove('rolagem-aguardando-confirmacao', 'rolagem-preparando-3d');
    palco?.removeAttribute('aria-hidden');
}

function rolagemFecharAnimacao() {
    // Cada participante fecha a própria tela, sem interromper os demais.
    rolagemOcultarAnimacao();
}

function rolagemAtualizarLista() {
    if (historicoMestrePC) {
        const estado = historicoMestrePC;
        estado.versao++;
        estado.pendente = Boolean(rolagemAnimacaoAtual);
        if (estado.pendente) return;
        const lista = [...rolagensPublicas.values()].sort((a, b) =>
            (a.criadoEm?.toMillis() || 0) - (b.criadoEm?.toMillis() || 0));
        const filtradas = rolagemFiltrarListaMestre(lista);
        if (estado.cursor && filtradas.length < TAMANHO_HISTORICO) {
            completarHistoricoMestre(estado, filtradas).catch(erro => console.error('Erro no histórico:', erro));
        }
        rolagemRenderizarNoHistorico(document.getElementById('rolagem-master-historico'), filtradas);
        rolagemAtualizarContadorExclusao();
        return;
    }
    rolagensRecebidas = new Map([
        ...rolagensDoRadio,
        ...rolagensPublicas,
        ...rolagensPrivadas
    ]);

    const lista = [...rolagensRecebidas.values()].sort((a, b) => {
        const dataA = a.criadoEm?.toMillis?.() || a.criadoEmMs || 0;
        const dataB = b.criadoEm?.toMillis?.() || b.criadoEmMs || 0;
        return dataA - dataB;
    });

    rolagemRenderizarNoHistorico(
        document.getElementById('rolagem-jogador-historico'),
        lista
    );

    rolagemRenderizarNoHistorico(
        document.getElementById('rolagem-master-historico'),
        rolagemFiltrarListaMestre(lista)
    );

    if (!commEhMestre()) commRenderizarHistoricoJogador();
    rolagemAtualizarContadorExclusao();
}

function rolagemFiltrarListaMestre(lista) {
    const uidSelecionado = document.getElementById('rolagem-filtro-mestre')?.value || 'todas';
    if (uidSelecionado === 'todas') return lista;
    const viaRadio = new Set([...commMensagens.values()].filter(mensagem => mensagem.recipientUid === uidSelecionado)
        .map(rolagemIdDaMensagem).filter(Boolean));
    return lista.filter(rolagem => rolagem.remetenteUid === uidSelecionado || viaRadio.has(rolagem.id)
        || (rolagem.visibilidade === 'privada' && (rolagem.allowedUids || []).includes(uidSelecionado)));
}

function rolagemRenderizarNoHistorico(alvo, lista = [...rolagensRecebidas.values()]) {
    if (!alvo) return;

    alvo.innerHTML = '';

    const recentes = [...lista].slice(-50);
    const paraMestre = alvo.id === 'rolagem-master-historico';

    if (!recentes.length) {
        alvo.innerHTML = `
            <p class="text-sm text-slate-400 text-center py-4">
                Nenhuma rolagem registrada.
            </p>
        `;
        return;
    }

    const formatoHorario = new Intl.DateTimeFormat('pt-BR', {
        dateStyle: 'short',
        timeStyle: 'medium'
    });

    recentes.forEach(rolagem => {
        const card = document.createElement('div');
        card.className = 'comm-rolagem-registro rounded-lg border border-amber-700 bg-[#20251d] p-3 my-2 text-amber-100';

        const remetente = document.createElement('strong');
        remetente.textContent = `🎲 ${rolagem.remetenteNome || 'Jogador'}`;

        const formula = document.createElement('div');
        formula.textContent = `Fórmula: ${rolagem.expressao}` + (rolagem.detalheCalculo ? ' · ' + rolagem.detalheCalculo : '');

        const resultadoTeste = String(rolagem.expressao || '').match(/\b(SUCESSO|FALHA)\b/i)?.[1]?.toUpperCase();
        let destaqueStatus = null;
        if (resultadoTeste) {
            const passou = resultadoTeste === 'SUCESSO';
            destaqueStatus = document.createElement('div');
            destaqueStatus.className = `comm-rolagem-status comm-rolagem-status-${passou ? 'sucesso' : 'falha'}`;
            destaqueStatus.textContent = passou ? '✓ SUCESSO' : '✕ FALHA';
        }

        const estado = document.createElement('div');
        estado.className = 'text-xs mt-1 text-amber-300';
        estado.textContent = rolagem.fechada
            ? 'Animação encerrada'
            : 'Rolagem registrada';

        card.appendChild(remetente);
        const instante = rolagem.criadoEm?.toMillis?.() || rolagem.criadoEmMs;
        const dataRolagem = new Date(instante);
        if (instante > 0 && Number.isFinite(dataRolagem.getTime())) {
            const horario = document.createElement('time');
            horario.className = 'block text-sm text-amber-200';
            horario.dateTime = dataRolagem.toISOString();
            horario.textContent = formatoHorario.format(dataRolagem);
            card.appendChild(horario);
        }
        card.appendChild(formula);
        if (destaqueStatus) card.appendChild(destaqueStatus);
        const agrupada = rolagemAdicionarResultados(card, rolagem);
        const total = document.createElement('strong');
        total.textContent = `${agrupada ? 'Total geral' : 'Resultado'}: ${rolagem.total}`;
        card.append(total, estado);

        if (paraMestre) {
            const selecao = document.createElement('label');
            selecao.className = 'comm-selecao-mensagem';

            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.className = 'comm-rolagem-checkbox';
            checkbox.dataset.rolagemId = rolagem.id;
            checkbox.addEventListener('change', rolagemAtualizarContadorExclusao);

            selecao.appendChild(checkbox);
            selecao.appendChild(document.createTextNode(' Selecionar'));
            card.appendChild(selecao);
        }

        alvo.appendChild(card);
    });
}

function rolagemAtualizarContadorExclusao() {
    const selecionadas = document.querySelectorAll('#rolagem-master-historico .comm-rolagem-checkbox:checked');
    const botao = document.getElementById('comm-excluir-rolagens');
    if (botao) botao.textContent = `EXCLUIR ROLAGENS (${selecionadas.length})`;
}

async function rolagemExcluirSelecionadas() {
    if (!commEhMestre()) {
        alert('Somente o Mestre pode excluir rolagens.');
        return;
    }

    const selecionadas = [...document.querySelectorAll('#rolagem-master-historico .comm-rolagem-checkbox:checked')];
    const ids = [...new Set(selecionadas.map(el => el.dataset.rolagemId).filter(Boolean))];

    if (!ids.length) {
        alert('Selecione pelo menos uma rolagem.');
        return;
    }

    if (!await confirmar(`Deseja excluir ${ids.length} rolagem(ns)? Elas desaparecerão do histórico de todos.`)) return;

    const botao = document.getElementById('comm-excluir-rolagens');
    if (botao) {
        botao.disabled = true;
        botao.textContent = 'EXCLUINDO...';
    }

    try {
        for (let inicio = 0; inicio < ids.length; inicio += 10) {
            const grupo = ids.slice(inicio, inicio + 10);
            const mensagens = await getDocsFromServer(query(collection(db, 'comunicacoes'),
                where('grupoId', 'in', grupo.map(id => `rolagem_${id}`))));
            const referencias = new Map(grupo.map(id => [id, [doc(db, 'rolagens', id)]]));
            for (const mensagem of mensagens.docs) {
                const id = rolagemIdDaMensagem(mensagem.data());
                referencias.get(id)?.push(mensagem.ref);
            }
            let lote = writeBatch(db);
            let operacoes = 0;
            for (const refs of referencias.values()) {
                if (operacoes + refs.length > 500) {
                    await lote.commit();
                    lote = writeBatch(db);
                    operacoes = 0;
                }
                refs.forEach(ref => lote.delete(ref));
                operacoes += refs.length;
            }
            if (operacoes) await lote.commit();
        }
        ids.forEach(id => {
            rolagensPublicas.delete(id);
            rolagensPrivadas.delete(id);
            rolagensRecebidas.delete(id);
        });
        rolagemAtualizarLista();
    } catch (e) {
        console.error(e);
        alert('Não foi possível excluir todas as rolagens. Atualize o histórico e tente novamente.');
    } finally {
        if (botao) {
            botao.disabled = false;
            rolagemAtualizarContadorExclusao();
        }
    }
}

// O painel mostra 50 cartões. Mantenha só essa janela na escuta contínua.
// No filtro por jogador, complete os 50 com páginas anteriores sob demanda.
const TAMANHO_HISTORICO = 50;
let historicoMestrePC = null;

function ouvirRolagensMestrePC() {
    const estado = historicoMestrePC = { cursor: null, pendente: false, versao: 0 };
    const recentes = query(collection(db, 'rolagens'), orderBy('criadoEm', 'desc'), limit(TAMANHO_HISTORICO));
    let inicial = true;
    return onSnapshot(recentes, snapshot => {
        if (estado !== historicoMestrePC) return;
        const limiteAnterior = estado.cursor?.data().criadoEm;
        const mudancas = snapshot.docChanges();
        for (const { type, doc: registro } of mudancas) {
            if (type === 'removed') {
                rolagensPublicas.delete(registro.id);
                continue;
            }
            const item = { id: registro.id, ...registro.data() };
            rolagensPublicas.set(item.id, item);
            if (inicial || type !== 'added' || item.fechada) continue;
            // Uma exclusão pode trazer de volta o 51º registro, sem novo lançamento.
            if (limiteAnterior && item.criadoEm && item.criadoEm < limiteAnterior) continue;
            const testeMesa = item.visibilidade === 'privada' &&
                item.remetenteUid === usuarioAtual.uid && item.expressao?.startsWith('Percepção: 1d20 ');
            if (!testeMesa) rolagemMostrarAnimacao(item);
        }
        inicial = false;
        estado.cursor = snapshot.size === TAMANHO_HISTORICO ? snapshot.docs.at(-1) : null;
        rolagemAtualizarLista();
    }, erro => console.error('Erro ao receber rolagens:', erro));
}

async function completarHistoricoMestre(estado, recentes) {
    const versao = estado.versao;
    let cursor = estado.cursor;
    const lista = [...recentes];
    while (cursor && lista.length < TAMANHO_HISTORICO) {
        const pagina = await getDocs(query(collection(db, 'rolagens'), orderBy('criadoEm', 'desc'),
            startAfter(cursor), limit(100)));
        if (historicoMestrePC !== estado || versao !== estado.versao) return;
        if (rolagemAnimacaoAtual) {
            estado.pendente = true;
            return;
        }
        const antigas = pagina.docs.map(d => ({ id: d.id, ...d.data() })).reverse();
        lista.unshift(...rolagemFiltrarListaMestre(antigas));
        cursor = pagina.size === 100 ? pagina.docs.at(-1) : null;
    }
    rolagemRenderizarNoHistorico(document.getElementById('rolagem-master-historico'), lista);
    rolagemAtualizarContadorExclusao();
}

function rolagemPararListener() {
    motorPainel?.terminate();
    motorPainel = null;
    historicoMestrePC = null;
    rolagemUnsubscribers.forEach(unsubscribe => unsubscribe());
    rolagemUnsubscribers = [];

    rolagensRecebidas.clear();
    rolagensPublicas.clear();
    rolagensPrivadas.clear();
    rolagensDoRadio.clear();

    rolagemOcultarAnimacao();
}

function rolagemIniciarListener() {
    if (!usuarioAtual) return;

    rolagemPararListener();

    const ehMestre = (usuarioAtual.email || '').trim().toLowerCase()
        === emailMestre.toLowerCase();

    const painelPC = ehMestre && !fichaSolicitada() && window.matchMedia('(pointer: fine)').matches;
    if (!modoLeve()) {
        if (painelPC) prepararMotorPainel();
        if (!motorPainel) void rolagemCarregarModulos3D().catch(() => {});
    }
    if (painelPC) {
        rolagemUnsubscribers.push(ouvirRolagensMestrePC());
        return;
    }

    if (ehMestre) {
        let primeiraLeitura = true;

        const unsubscribe = onSnapshot(
            collection(db, 'rolagens'),
            snapshot => {
                snapshot.forEach(documento => {
                    const rolagem = { id: documento.id, ...documento.data() };
                    rolagensPublicas.set(documento.id, rolagem);
                });

                if (primeiraLeitura) {
                    primeiraLeitura = false;
                } else {
                    snapshot.docChanges().forEach(mudanca => {
                        const rolagem = {
                            id: mudanca.doc.id,
                            ...mudanca.doc.data()
                        };

                        // O Mestre acompanha estes testes na linha do combate, sem cobrir os controles.
                        const testeMesa = rolagem.visibilidade === 'privada' &&
                            rolagem.remetenteUid === usuarioAtual.uid && rolagem.expressao?.startsWith('Percepção: 1d20 ');
                        if (mudanca.type === 'added' && !rolagem.fechada && !testeMesa) {
                            rolagemMostrarAnimacao(rolagem);
                        }

                    });
                }

                rolagemAtualizarLista();
            },
            erro => console.error('Erro ao receber rolagens:', erro)
        );

        rolagemUnsubscribers.push(unsubscribe);
        return;
    }

    let primeiraLeituraPublica = true;
    let primeiraLeituraPrivada = true;

    const consultaPublica = query(
        collection(db, 'rolagens'),
        where('visibilidade', '==', 'publica')
    );

    const consultaPrivada = query(
        collection(db, 'rolagens'),
        where('allowedUids', 'array-contains', usuarioAtual.uid)
    );

    const unsubscribePublica = onSnapshot(consultaPublica, snapshot => {
        snapshot.docChanges().forEach(mudanca => {
            const rolagem = {
                id: mudanca.doc.id,
                ...mudanca.doc.data()
            };

            if (mudanca.type === 'removed') {
                rolagensPublicas.delete(mudanca.doc.id);
                return;
            }

            rolagensPublicas.set(mudanca.doc.id, rolagem);

            if (!primeiraLeituraPublica &&
                mudanca.type === 'added' &&
                !rolagem.fechada) {
                rolagemMostrarAnimacao(rolagem);
            }

        });

        primeiraLeituraPublica = false;
        rolagemAtualizarLista();
    }, erro => console.error('Erro nas rolagens públicas:', erro));

    const unsubscribePrivada = onSnapshot(consultaPrivada, snapshot => {
        snapshot.docChanges().forEach(mudanca => {
            const rolagem = {
                id: mudanca.doc.id,
                ...mudanca.doc.data()
            };

            if (mudanca.type === 'removed') {
                rolagensPrivadas.delete(mudanca.doc.id);
                return;
            }

            rolagensPrivadas.set(mudanca.doc.id, rolagem);

            if (!primeiraLeituraPrivada &&
                mudanca.type === 'added' &&
                !rolagem.expressao?.startsWith('Percepção: 1d20 ') && !rolagem.fechada && !rolagensDoRadio.has(rolagem.id)) {
                rolagemMostrarAnimacao(rolagem);
            }

        });

        if (primeiraLeituraPrivada) {
            const agora = Date.now();
            const recente = snapshot.docs
                .map(documento => ({ id: documento.id, ...documento.data() }))
                .filter(rolagem => !rolagem.expressao?.startsWith('Percepção: 1d20 ') && rolagem.visibilidade === 'privada'
                    && rolagem.remetenteUid !== usuarioAtual.uid
                    && !rolagem.fechada
                    && !rolagensDoRadio.has(rolagem.id)
                    && rolagem.criadoEm?.toMillis
                    && agora - rolagem.criadoEm.toMillis() >= 0
                    && agora - rolagem.criadoEm.toMillis() < 30000)
                .sort((a, b) => b.criadoEm.toMillis() - a.criadoEm.toMillis())[0];
            if (recente) rolagemMostrarAnimacao(recente);
        }
        primeiraLeituraPrivada = false;
        rolagemAtualizarLista();
    }, erro => console.error('Erro nas rolagens privadas:', erro));

    rolagemUnsubscribers.push(unsubscribePublica, unsubscribePrivada);
}

let iniciativaMesa = null;
let pararIniciativaMesa;
let pararPedidosIniciativa;
const pedidosIniciativaEmCurso = new Set();
let elencoIniciativa = [];

let pararPainelIniciativa;
let movimentosIniciativa = new Map();
let movimentosPublicados = new Map();
let centralVistaEm = 0;
const pedidosDaFicha = new Map();
const validadePresencaMestre = 300000;
let inicioEscutaCentral = 0;
const refAvisoTeste = (combate, id) => doc(refElencoArsenal(combate), 'avisosTeste', id);
const resultadosTeste = document.getElementById('gm-resultados-testes');
const dialogoTeste = criarDialogoTeste({
    acompanhar: (combate, ficha, atualizar) => onSnapshot(refAvisoTeste(combate, ficha),
        snap => atualizar(snap.data()), erro => {
            campoIniciativaFicha('retorno').textContent = 'Não foi possível receber os testes. Reabra a ficha.';
            console.warn('Avisos de teste:', erro);
        }),
    sinalizar: (acao, id) => avisar('iniciativa', acao, id, false),
    enviar: executarIniciativaFicha,
    naFila: acao => pedidosDaFicha.has(fichaAtualId + ':' + acao),
    reservas: Object.fromEntries(['perceber', 'esgueirar'].map(acao =>
        [acao, document.querySelector('#ficha-iniciativa [data-iniciativa="' + acao + '"]')])),
    alerta: criarAlertaRadio(somTeste, undefined, somTeste.volume),
    mesa: document.getElementById('rolagem-overlay'),
    lancar(id, nome, dado) {
        const dados = {
            remetenteUid: usuarioAtual.uid, remetenteNome: fichaRemotaAoVivo?.nome || 'Jogador',
            expressao: nome + ' · 1d20', dados: [dado], total: dado, teste: true
        };
        // Uma nova tentativa após recusa deve animar mesmo usando a mesma solicitação.
        rolagensAnimadas.delete(id);
        const animacao = rolagemIniciarLocal({ id }, dados, fichaAtualId);
        document.getElementById('rolagem-resultado-animacao').textContent =
            nome + ' · Pedido na fila. Se o Mestre estiver em outro aplicativo, será processado quando ele voltar.';
        return animacao;
    }
});

const painelIniciativa = document.getElementById('gm-iniciativa');
const painelIniciativaFicha = document.getElementById('ficha-iniciativa');
const campoIniciativa = nome => painelIniciativa.querySelector('[data-iniciativa="' + nome + '"]');
const campoIniciativaFicha = nome => painelIniciativaFicha.querySelector('[data-iniciativa="' + nome + '"]');
// Avisos de ação pulsam apenas ao mudar, mesmo que a presença seja atualizada a cada 10 s.
for (const alvo of document.querySelectorAll(
    '[data-iniciativa$="retorno"], #gm-aviso-rodada, #gm-combate-erro, [data-iniciativa="central"], ' +
    '#loot-envio-status, #gm-testes-retorno, #gm-novo-turno-status, #comm-chat-retorno, [data-drive-retorno], [data-entrada-mensagem], [data-radio-aviso]'
)) {
    alvo.classList.add('aviso-destaque');
    let anterior = '';
    new MutationObserver(() => {
        const texto = alvo.textContent.trim();
        if (texto === anterior) return;
        anterior = texto;
        alvo.classList.remove('aviso-pulsar');
        if (texto) {
            void alvo.offsetWidth;
            alvo.classList.add('aviso-pulsar');
        }
    }).observe(alvo, { childList:true, subtree:true, characterData:true });
}

const nomesAtuais = new Map();
const nomeEntrada = item => item.membros.map(id => nomesAtuais.get(id) ||
    elencoIniciativa.find(ficha => ficha.id === id)?.nome || item.nome).join(', ');
const d20Iniciativa = () => 1 + Math.floor(Math.random() * 20);
const fichaEmEntrada = (estado, id) => estado?.entradas.find(item => item.membros.includes(id));
const motivoAguardarRodada = (estado, fichaId) => estado && (!estado.rodada || !fichaEmEntrada(estado, fichaId))
    ? (!estado.rodada ? 'Aguardando o Mestre iniciar a rodada.' : 'Aguarde a entrada da ficha na rodada.') : '';
const ancoraDaRodada = (combate, rodada) => 'rodada_' + combate.id + '_' + rodada;
const corridaLocal = () => combateArsenalAtivo() && iniciativaMesa
    ? corridaAtiva(fichaRemotaAoVivo, combateArsenal.id, iniciativaMesa.rodada) : null;

const estacao = document.getElementById('gm-estacao');
const comandos = [...estacao.querySelectorAll('[data-etapa]')];
const faltam = document.getElementById('gm-faltam');
let emExecucao = false;
let ultimaVez = '';
const resumoMesa = estado => resumirVez(estado, nomeEntrada, elencoIniciativa, movimentosIniciativa);

function localizarOrdem(pendentes) {
    const painel = document.getElementById('gm-painel-iniciativa');
    if (document.getElementById('gm-painel-visao').hidden) {
        document.querySelector('.gm-dock-lever[data-gm-open="visao"]').click();
    }
    painel.open = true;
    const alvo = pendentes && painel.querySelector('[data-aguardando]') || campoIniciativa('ordem');
    alvo.scrollIntoView({ block: 'center' });
}
document.getElementById('gm-chamada').onclick = () => localizarOrdem(false);
faltam.onclick = () => localizarOrdem(true);

function exibirVez(estado) {
    const resumo = resumoMesa(estado);
    const { acao, atual, proximo, numero, total, aguardando } = resumo;
    const rodada = estado.rodada;
    estacao.hidden = false;
    estacao.dataset.etapa = acao;
    const mostrar = (id, texto) => {
        const alvo = document.getElementById(id);
        if (alvo.textContent !== texto) alvo.textContent = texto;
        alvo.title = texto;
    };
    mostrar('gm-n-rodada', rodada ? 'Rodada ' + rodada : 'Preparação');
    mostrar('gm-contagem', rodada ? 'Vez ' + numero + ' / ' + total : estado.entradas.length + ' na ordem');
    mostrar('gm-vez', atual ? 'Vez de ' + atual : rodada ? 'Rodada encerrada' : 'Ordem de iniciativa');
    mostrar('gm-proximo', atual ? (proximo ? 'A seguir: ' + proximo : 'Última vez da rodada')
        : rodada ? 'A próxima rodada repõe a Movimentação' : 'Role a iniciativa dos participantes');
    faltam.hidden = !aguardando.length;
    mostrar('gm-faltam', 'Fora da fila (' + aguardando.length + ') · ' + aguardando.map(item => item.nome).join(', '));
    estacao.style.setProperty('--angulo', (-58 + 116 * numero / Math.max(1, total)) + 'deg');
    for (const botao of comandos) {
        botao.hidden = botao.dataset.etapa !== acao;
        if (botao.hidden) continue;
        if (botao.textContent !== resumo.titulo) botao.textContent = resumo.titulo;
        botao.disabled = emExecucao || !estado.entradas.length || Boolean(encerramentoPendente || salvandoCombate);
    }
    const vez = JSON.stringify([rodada, estado.fila[0]]);
    if (ultimaVez !== vez) {
        if (ultimaVez && atual) tocarSom(somLuz);
        ultimaVez = vez;
        estacao.classList.remove('sintonizando');
        void estacao.offsetWidth;
        estacao.classList.add('sintonizando');
    }
}

async function comandarVez(acao) {
    if (emExecucao || !iniciativaMesa || encerramentoPendente || salvandoCombate) return;
    const resumo = resumoMesa(iniciativaMesa);
    if (resumo.acao !== acao) return;
    const chave = chaveDaVez(iniciativaMesa);
    const combate = combateArsenal.id;
    emExecucao = true;
    exibirVez(iniciativaMesa);
    const retorno = campoIniciativa('retorno');
    retorno.textContent = '';
    try {
        const aviso = avisoDaVez(resumo);
        if (aviso && !await confirmar(aviso)) return;
        if (combateArsenal?.id !== combate) throw new Error('O combate mudou.');
        await executarIniciativaMestre(acao, null, chave);
    } catch (erro) {
        retorno.textContent = erro.message;
        retorno.dataset.erro = '';
        localizarOrdem(false);
    } finally {
        // Também cobre o segundo toque que atingiria o próximo botão na mesma posição.
        setTimeout(() => {
            emExecucao = false;
            if (!estacao.hidden && iniciativaMesa) exibirVez(iniciativaMesa);
        }, 650);
    }
}
for (const botao of comandos) botao.onclick = () => comandarVez(botao.dataset.etapa);

function rolarAgora(item) {
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.textContent = 'Rolar agora';
    botao.setAttribute('aria-label', 'Rolar agora por ' + nomeEntrada(item));
    ligarIniciativa(botao, () => executarIniciativaMestre(item.tipo === 'PDM' ? 'inscrever' : 'rolar-jogadores', item.id),
        campoIniciativa('retorno'));
    return botao;
}

function renderizarTabelaIniciativa(alvo, estado) {
    const tabela = document.createElement('table');
    tabela.className = 'iniciativa-tabela';
    tabela.setAttribute('aria-label', 'Ordem de iniciativa');
    tabela.innerHTML = '<thead><tr><th scope="col" aria-label="Posição">#</th><th scope="col">Participante</th>' +
        '<th scope="col">Iniciativa</th><th scope="col" aria-label="Movimento">Movimentação</th></tr></thead>';
    const corpo = tabela.createTBody();
    const porId = new Map(estado.entradas.map(item => [item.id, item]));
    const inscritos = new Set(estado.entradas.flatMap(item => item.membros));
    const atuais = estado.fila[0] || [];
    const linhas = estado.ordem.flatMap((grupo, posicao) => grupo.map(id => ({
        ...porId.get(id), posicao: posicao + 1, empatado: grupo.length > 1
    })));
    linhas.push(...elencoIniciativa.filter(item => !inscritos.has(item.id)).map(item => ({
        ...item, membros: [item.id]
    })));
    for (const item of linhas) {
        const linha = corpo.insertRow();
        const naVez = atuais.includes(item.id);
        linha.toggleAttribute('data-vez', naVez);
        linha.toggleAttribute('data-agiu', estado.agiram.includes(item.id));
        linha.toggleAttribute('data-aguardando', !item.posicao);
        const proxima = item.posicao && estado.rodada && estado.fila.length && !estado.agiram.includes(item.id)
            && !estado.fila.some(grupo => grupo.includes(item.id));
        linha.insertCell().textContent = item.posicao || '—';
        const nome = linha.insertCell();
        const rotulo = document.createElement('strong');
        rotulo.textContent = nomeEntrada(item);
        const marcas = document.createElement('small');
        const perdeuVez = estado.rodada === 1 && item.surpreendido;
        const correndo = item.membros.some(id => movimentosIniciativa.get(id)?.corrida?.rodada === estado.rodada);
        marcas.textContent = [item.tipo, naVez && 'Vez atual', proxima && 'Entra na próxima rodada', item.empatado && 'Empate',
            perdeuVez && 'Surpreendido', correndo && 'Correndo',
            !perdeuVez && estado.agiram.includes(item.id) && 'Já agiu'].filter(Boolean).join(' · ');
        nome.append(rotulo, marcas);
        if (!item.posicao && alvo === campoIniciativa('ordem')) nome.append(rolarAgora(item));
        linha.insertCell().textContent = !item.posicao ? 'Aguardando'
            : Number.isFinite(item.destreza) ? 'DES ' + (item.destreza + (item.descontoCansaco || 0)) + (item.descontoCansaco ? ' − ' + item.descontoCansaco + ' Cansaço' : '') + ' + ' + item.dado + ' = ' + item.iniciativa
                : String(item.iniciativa);
        const celula = linha.insertCell();
        for (const id of item.membros) {
            const movimento = movimentosIniciativa.get(id);
            const verso = document.createElement('span');
            verso.className = 'iniciativa-movimento';
            const membro = item.membros.length > 1 ? elencoIniciativa.find(ficha => ficha.id === id)?.nome || 'PDM' : '';
            verso.textContent = (membro ? membro + ' · ' : '') + (movimento?.maximo == null ? '—'
                : pontosMovimentoRestantes(movimento.maximo, movimento.gasto) + ' / ' + movimento.maximo) +
                (movimento?.corrida?.rodada === estado.rodada
                    ? ' · Correndo ' + movimento.corrida.restantes + '/' + movimento.corrida.total + ' quadrados' : '');
            celula.append(verso);
        }
    }
    alvo.replaceChildren(tabela);
}

function renderizarAvisoIniciativa() {
    const pendente = [...pedidosDaFicha.keys()].some(chave => chave.startsWith(fichaAtualId + ':'));
    const semPresenca = Date.now() - (centralVistaEm || inicioEscutaCentral) > (centralVistaEm ? validadePresencaMestre : 15000);
    const aviso = campoIniciativaFicha('central');
    aviso.textContent = !combateArsenalAtivo() ? '' : pendente
        ? 'Seu pedido está na fila. Se o Mestre estiver em outro aplicativo, a Central vai processá-lo quando ele voltar. Não repita a ação.'
        : semPresenca ? 'Sem sinal recente. O Mestre precisa manter a Central aberta. Os pedidos ficam na fila até ele voltar.' : '';
    for (const acao of ['entrar', 'andar', 'atrasar', 'desempatar', 'correr', 'encerrar-corrida', 'acao-corrida']) {
        if (pedidosDaFicha.has(fichaAtualId + ':' + acao)) campoIniciativaFicha(acao).disabled = true;
    }
}

function atualizarSelecaoIniciativa() {
    const selecionados = [...campoIniciativa('personagens').selectedOptions];
    const apenas = tipo => selecionados.length > 0 && selecionados.every(item => item.dataset.tipo === tipo);
    campoIniciativa('inscrever').disabled = !apenas('PDM');
    campoIniciativa('rolar-jogadores').disabled = !apenas('Jogador');
}
campoIniciativa('personagens').addEventListener('change', atualizarSelecaoIniciativa);

function renderizarIniciativa() {
    const ativo = combateArsenalAtivo();
    dialogoTeste.atualizar(ativo && fichaRegrasEditavel() ? combateArsenal.id : '', fichaAtualId);
    if (commEhMestre()) renderizarEtapaCombate();
    painelIniciativa.hidden = !ativo || !commEhMestre();
    const estado = iniciativaMesa;
    const aviso = document.getElementById('iniciativa-aviso-ficha');
    painelIniciativaFicha.hidden = !ativo || !estado;
    aviso.hidden = !painelIniciativaFicha.hidden;
    if (!commEhMestre() || painelIniciativaFicha.hidden) {
        estacao.hidden = true;
        ultimaVez = '';
    }
    if (painelIniciativaFicha.hidden) {
        avisar('iniciativa', 'vez', null);
        avisar('iniciativa', 'ordem', null);
        aviso.textContent = ativo ? 'Aguardando a ordem de iniciativa…'
            : combateArsenal?.id ? 'Combate encerrado. Aguarde o Mestre iniciar um novo combate.'
            : 'Fora de combate. Quando o Mestre iniciar o combate, a ordem dos turnos aparecerá aqui.';
        painelIniciativa.hidden = true;
        return;
    }
    const inscritos = new Set(estado.entradas.flatMap(item => item.membros));
    const lista = campoIniciativa('personagens');
    const selecionados = new Set([...lista.selectedOptions].map(opcao => opcao.value));
    lista.replaceChildren(...elencoIniciativa.filter(item => !inscritos.has(item.id)).map(item => {
        const opcao = new Option(item.nome + ' · ' + item.tipo, item.id, false, selecionados.has(item.id));
        opcao.dataset.tipo = item.tipo;
        return opcao;
    }));
    atualizarSelecaoIniciativa();
    const porId = new Map(estado.entradas.map(item => [item.id, item]));
    const atuais = estado.fila[0] || [];
    const titulo = estado.rodada ? 'Combate · Rodada ' + estado.rodada : 'Aguardando o Mestre iniciar a rodada.';
    campoIniciativaFicha('rodada').textContent = titulo;
    campoIniciativa('rodada').textContent = atuais.length
        ? 'Vez de ' + atuais.map(id => nomeEntrada(porId.get(id))).join(' e ')
        : estado.rodada ? 'Rodada concluída' : 'Ordem de iniciativa';
    if (commEhMestre()) renderizarTabelaIniciativa(campoIniciativa('ordem'), estado);
    renderizarTabelaIniciativa(campoIniciativaFicha('ordem'), estado);
    const aguardando = lista.options.length;
    const rolagens = painelIniciativa.querySelector('.gm-combate-rolagens');
    if (rolagens.dataset.combate !== combateArsenal.id) {
        rolagens.open = !estado.rodada;
        rolagens.dataset.combate = combateArsenal.id;
    }
    if (rolagens.dataset.fase !== String(Boolean(aguardando))) {
        rolagens.dataset.fase = String(Boolean(aguardando));
        if (!aguardando) rolagens.open = false;
    }
    campoIniciativa('aviso').textContent = !estado.entradas.length
        ? 'Role ao menos uma iniciativa para iniciar a rodada.'
        : aguardando && !estado.fila.length
            ? 'Aguardando (' + aguardando + ') · Se iniciar agora, só quem já rolou terá vez. Os demais entram ao rolar, conforme a ordem.'
            : '';
    if (commEhMestre()) exibirVez(estado);
    for (const nome of ['observador', 'esgueira']) {
        const seletor = campoIniciativa(nome);
        const anterior = seletor.value;
        seletor.replaceChildren(new Option(nome === 'esgueira' ? 'Perigo do ambiente' : 'Escolha quem vai perceber', ''),
            ...elencoIniciativa.map(item => new Option(item.nome, item.id, false, anterior === item.id)));
    }
    campoIniciativa('percepcao').disabled = false;

    const propria = fichaEmEntrada(estado, fichaAtualId);
    const posicao = propria ? estado.ordem.findIndex(grupo => grupo.includes(propria.id)) + 1 : 0;
    const minhaVez = propria && atuais.includes(propria.id);
    campoIniciativaFicha('posicao').textContent = posicao
        ? 'Posição na iniciativa: ' + posicao + (minhaVez ? ' · Sua vez' : '')
        : 'Aguardando iniciativa.';
    const destino = campoIniciativaFicha('destino');
    const escolhido = destino.value;
    destino.replaceChildren(new Option('Atrasar para depois de…', ''), ...estado.fila.slice(1).flat().map(id =>
        new Option(porId.get(id).nome, id, false, id === escolhido)));
    destino.disabled = !minhaVez || !fichaRegrasEditavel();
    campoIniciativaFicha('atrasar').disabled = destino.disabled || !destino.value;
    campoIniciativaFicha('entrar').disabled = Boolean(propria) || !fichaRegrasEditavel();
    const desempate = campoIniciativaFicha('desempatar');
    desempate.hidden = !(minhaVez && estado.empatesPendentes.some(grupo => grupo.includes(propria.id)));
    desempate.disabled = desempate.hidden || !fichaRegrasEditavel() || Object.hasOwn(estado.resultadosDesempate || {}, propria?.id);
    const pedido = !campoIniciativaFicha('entrar').disabled && elencoIniciativa.some(item => item.id === fichaAtualId)
        ? 'entrada' : !desempate.disabled ? 'desempate-' + estado.rodada : '';
    avisar('iniciativa', 'ordem', pedido && !commEhMestre() ? combateArsenal.id + pedido : null);
    const vez = minhaVez && !commEhMestre() && fichaRegrasEditavel() && desempate.hidden;
    avisar('iniciativa', 'vez', vez ? combateArsenal.id + ':' + estado.rodada + ':' + propria.id : null);
    const andar = campoIniciativaFicha('andar');
    const movimento = pontosMovimentoRestantes(calculosSaudeAtuais.movimentacao?.final, movimentoGasto);
    const corrida = corridaLocal();
    const motivo = motivoAguardarRodada(estado, fichaAtualId) || (corrida
        ? (corrida.restantes === 0 ? 'Sem quadrados de corrida restantes.' : '')
        : movimento === 0 ? 'Sem Movimentação restante para andar.' : '');
    andar.disabled = Boolean(motivo) || !fichaRegrasEditavel();
    andar.textContent = corrida ? 'Andar correndo · desconta dos quadrados' : 'Andar · 1 de Movimentação por quadrado';
    campoIniciativaFicha('motivo-andar').textContent = motivo === titulo ? '' : motivo;
    const quadradosCorrida = quadradosDaCorrida(movimento, talentosAdquiridos);
    const correr = campoIniciativaFicha('correr');
    correr.textContent = corrida
        ? 'Correndo · ' + corrida.restantes + ' de ' + corrida.total + ' quadrados'
        : 'Correr · ' + (quadradosCorrida === null ? '—' : quadradosCorrida) + ' quadrados';
    const motivoVezCorrida = corrida ? '' : motivoIniciarCorrida(estado, propria?.id);
    correr.disabled = Boolean(corrida) || Boolean(motivoAguardarRodada(estado, fichaAtualId)) ||
        Boolean(motivoVezCorrida) || movimento < 1 || !fichaRegrasEditavel();
    campoIniciativaFicha('encerrar-corrida').disabled = !corrida || !fichaRegrasEditavel();
    campoIniciativaFicha('acao-corrida').disabled = !corrida || !fichaRegrasEditavel();
    campoIniciativaFicha('motivo-correr').textContent = corrida
        ? 'Correndo: só ações defensivas ou não ofensivas descontam dos quadrados' +
          (motivoAtaqueCorrendo(corrida, talentosAdquiridos, -1) && !talentosAdquiridos.some(item => item.talentoId === 104)
              ? '; ataques bloqueados sem Corrida Aprimorada.' : '; ataque correndo com −10% na AÇÃO%.')
        : motivoAguardarRodada(estado, fichaAtualId) ? ''
        : motivoVezCorrida ? motivoVezCorrida
        : movimento < 1 ? 'Sem Movimentação restante para correr.' : '';
    renderizarAvisoIniciativa();
}

function registrarIniciativasNoEstado(estado, fichas, grupo, emboscador, surpreendido, dados) {
    const valores = fichas.map(({ id, ficha }) => ({ id, destreza: baseIniciativa(ficha) }));
    if (grupo) {
        const membros = fichas.map(item => item.id);
        const total = iniciativaDoGrupo(valores, dados[0]);
        return inscreverIniciativa(estado, {
            id: membros[0], membros, nome: fichas.map(item => item.ficha.nome || 'PDM').join(', '),
            iniciativa: total, destreza: total - dados[0], dado: dados[0], tipo: 'Grupo', emboscador, surpreendido
        });
    }
    return fichas.reduce((atual, { id, ficha }, indice) => inscreverIniciativa(atual, {
        id, membros: [id], nome: ficha.nome || 'Personagem',
        iniciativa: iniciativa(valores[indice].destreza, dados[indice]),
        descontoCansaco: penalidadeIniciativa(ficha.sobrevivencia, sobrevivencia.ativa),
        destreza: valores[indice].destreza, dado: dados[indice], tipo: ficha.tipo === 'pdm' ? 'PDM' : 'Jogador', emboscador, surpreendido
    }), estado);
}

async function executarIniciativaMestre(acao, individual, chave) {
    if (!commEhMestre() || !combateArsenalAtivo()) return;
    const combate = combateArsenal;
    const inscrevendo = ['inscrever', 'rolar-jogadores'].includes(acao);
    const ids = individual ? [individual] : [...campoIniciativa('personagens').selectedOptions].map(opcao => opcao.value);
    const grupo = !individual && acao === 'inscrever' && campoIniciativa('agrupar').checked;
    const emboscador = !(individual && iniciativaMesa.rodada) && campoIniciativa('surpresa').value === 'emboscador';
    const surpreendido = !(individual && iniciativaMesa.rodada) && campoIniciativa('surpresa').value === 'surpreendido';
    const dados = inscrevendo ? Array.from({ length: grupo ? 1 : ids.length }, d20Iniciativa) : [];
    const empateAtual = acao === 'desempatar' && iniciativaMesa?.empatesPendentes.find(grupo =>
        grupo.some(id => iniciativaMesa.fila[0]?.includes(id)));
    const dadosDesempate = new Map((empateAtual || []).map(id => [id, d20Iniciativa()]));
    const carregarFichas = async (tx, participantes) => Promise.all(participantes.map(async id => {
        const ref = doc(db, 'fichas', id);
        const ficha = (await tx.get(ref)).data();
        if (!ficha) throw new Error('Uma ficha selecionada não está disponível.');
        return { id, ref, ficha };
    }));
    await runTransaction(db, async tx => {
        const atual = (await tx.get(refCombateArsenal())).data();
        if (!atual?.ativo || atual.id !== combate.id) throw new Error('O combate mudou.');
        const ref = refElencoArsenal(combate.id);
        const estado = lerOrdemDeIniciativa((await tx.get(ref)).data()?.iniciativa);
        if (!estado) throw new Error('Inicie um combate com a nova ordem de iniciativa.');
        if (!inscrevendo) validarEtapa(estado, chave, acao);
        let proximo;
        if (inscrevendo) {
            if (!ids.length) throw new Error('Selecione os personagens que vão rolar.');
            if ((emboscador || surpreendido) && estado.rodada) throw new Error('Configure a surpresa antes da primeira rodada.');
            const fichas = await carregarFichas(tx, ids);
            const pdms = acao === 'inscrever';
            if (fichas.some(item => (item.ficha.tipo === 'pdm') !== pdms)) {
                throw new Error(pdms ? 'Selecione apenas PDMs.' : 'Selecione apenas personagens de jogadores.');
            }
            if (grupo && (fichas.length < 2 || fichas.some(item => item.ficha.tipo !== 'pdm'))) {
                throw new Error('Selecione dois ou mais PDMs iguais para compartilhar a iniciativa.');
            }
            proximo = registrarIniciativasNoEstado(estado, fichas, grupo, emboscador, surpreendido, dados);
            if (estado.rodada) {
                for (const { ref: fichaRef } of fichas) tx.update(fichaRef, {
                    movimentoGasto: 0, movimentoReposicaoId: ancoraDaRodada(combate, estado.rodada),
                    defesaNaSurpresa: 0, combateMovimentoId: combate.id, corrida: null
                });
            }
        } else if (acao === 'desempatar') {
            const empatados = estado.empatesPendentes.find(item => item.some(id => estado.fila[0]?.includes(id)));
            if (!empatados || empatados.some(id => !dadosDesempate.has(id))) throw new Error('O empate da vez mudou.');
            const entradas = estado.entradas.filter(item => empatados.includes(item.id) &&
                !Object.hasOwn(estado.resultadosDesempate || {}, item.id));
            const fichas = await carregarFichas(tx, entradas.flatMap(item => item.membros));
            const valores = new Map(fichas.map(({ id, ficha }) => [id, baseIniciativa(ficha)]));
            proximo = entradas.reduce((resultado, entrada) => registrarDesempateDaVez(resultado, entrada.id,
                iniciativaDoGrupo(entrada.membros.map(id => ({ id, destreza: valores.get(id) })), dadosDesempate.get(entrada.id))), estado);
        } else if (acao === 'passar' || acao === 'encerrar') {
            proximo = avancarVez(estado);
        } else {
            proximo = iniciarRodada(estado);
            const fichas = await carregarFichas(tx, estado.entradas.flatMap(item => item.membros));
            for (const { ref: fichaRef, ficha } of fichas) {
                const capacidade = calcularRegrasDaFicha(ficha).movimentacao.final;
                const reposicao = reporMovimentacaoDaRodada(capacidade, ficha.combateMovimentoId === combate.id &&
                    proximo.rodada === 2 ? ficha.defesaNaSurpresa || 0 : 0);
                tx.update(fichaRef, {
                    movimentoGasto: reposicao.gastos, movimentoReposicaoId: ancoraDaRodada(combate, proximo.rodada),
                    defesaNaSurpresa: 0, combateMovimentoId: combate.id, corrida: null
                });
                auditarRegraNaTransacao(tx, fichaRef, ['Rodada ' + proximo.rodada + ' · Movimentação disponível: ' + reposicao.restante]);
            }
        }
        tx.update(ref, { iniciativa: gravarOrdemDeIniciativa(proximo) });
    });
}

function ligarIniciativa(botao, executar, retorno) {
    botao.addEventListener('click', async () => {
        if (botao.disabled) return;
        botao.disabled = true;
        retorno.textContent = '';
        retorno.removeAttribute('data-erro');
        try { await executar(); }
        catch (erro) {
            retorno.dataset.erro = '';
            retorno.textContent = erro.message;
            retorno.scrollIntoView({ block:'nearest' });
        }
        finally { renderizarIniciativa(); }
    });
}

for (const acao of ['inscrever', 'rolar-jogadores']) {
    ligarIniciativa(campoIniciativa(acao), () => executarIniciativaMestre(acao), campoIniciativa('retorno'));
}
campoIniciativaFicha('destino').addEventListener('change', () => renderizarIniciativa());

function limparAvisoTeste() {
    campoIniciativa('dificuldade').removeAttribute('aria-invalid');
    campoIniciativa('percepcao-retorno').textContent = '';
}
for (const nome of ['dificuldade','observador','esgueira']) {
    campoIniciativa(nome).addEventListener('input', limparAvisoTeste);
}
async function testarPercepcaoNaMesa() {
    if (!commEhMestre() || !combateArsenalAtivo()) return;
    const combate = combateArsenal;
    const observador = campoIniciativa('observador').value;
    const esgueira = campoIniciativa('esgueira').value;
    const dificuldadeAmbiente = campoIniciativa('dificuldade').valueAsNumber;
    if (!observador || observador === esgueira) throw new Error('Escolha um observador diferente do oponente.');
    if (!esgueira && !Number.isFinite(dificuldadeAmbiente)) {
        const campo = campoIniciativa('dificuldade');
        campo.setAttribute('aria-invalid', 'true');
        campo.focus();
        throw new Error('Informe a Dificuldade do ambiente.');
    }
    const dadoOponente = d20Iniciativa();
    const dadoPercepcao = d20Iniciativa();
    const ref = doc(db, 'fichas', observador);
    const resultadoRef = doc(collection(db, 'rolagens'));
    const autor = usuarioAtual;
    const registro = await runTransaction(db, async tx => {
        const oponenteRef = esgueira ? doc(db, 'fichas', esgueira) : null;
        const [config, jogador, oponente] = await Promise.all([
            tx.get(refCombateArsenal()), tx.get(ref), oponenteRef && tx.get(oponenteRef)
        ]);
        if (!config.data()?.ativo || config.data().id !== combate.id) throw new Error('O combate mudou.');
        if (!jogador.exists() || (oponenteRef && !oponente?.exists())) throw new Error('A ficha selecionada não existe.');
        if (oponente && oponente.data().tipo !== 'pdm') {
            const furtividadeRef = refTesteFurtividade(combate.id, esgueira);
            if ((await tx.get(furtividadeRef)).data()?.pendente) throw new Error('Esse personagem já tem uma rolagem para se esgueirar pendente.');
            const id = resultadoRef.id;
            tx.set(furtividadeRef, { observador, id, pendente: true });
            tx.set(refAvisoTeste(combate.id, esgueira), { esgueirar: { id } }, { mergeFields: ['esgueirar'] });
            return { aviso: 'Teste enviado a quem está se esgueirando. A Percepção fica disponível depois dessa rolagem.' };
        }
        const dificuldade = oponente ? calcularDificuldadeDeFurtividade(oponente.data(), dadoOponente)
            : { dificuldade: dificuldadeAmbiente, contexto: '' };
        return encaminharPercepcao(tx, combate.id, ref, resultadoRef, jogador.data(), dificuldade, dadoPercepcao, autor);
    });
    if (registro.aviso) {
        campoIniciativa('percepcao-retorno').textContent = registro.aviso;
        return;
    }
    campoIniciativa('percepcao-retorno').textContent = registro.detalheCalculo;
}

const refTestePercepcao = (combateId, fichaId) => doc(refElencoArsenal(combateId), 'testesPercepcao', fichaId);
const refTesteFurtividade = (combateId, fichaId) => doc(refElencoArsenal(combateId), 'testesFurtividade', fichaId);

function calcularDificuldadeDeFurtividade(ficha, dado) {
    const valor = calcularRegrasDaFicha(ficha).destreza.final;
    return { dificuldade: iniciativa(valor, dado), contexto: ' (DES ' + valor + ' + D20 ' + dado + ')' };
}

async function encaminharPercepcao(tx, combateId, fichaRef, resultadoRef, ficha, dificuldade, dado, autor) {
    if (ficha.tipo === 'pdm') return registrarPercepcao(tx, combateId, fichaRef, resultadoRef, ficha, dificuldade, dado, autor);
    const testeRef = refTestePercepcao(combateId, fichaRef.id);
    if ((await tx.get(testeRef)).data()?.pendente) throw new Error('Esse personagem já tem um teste de Percepção pendente.');
    const id = resultadoRef.id;
    tx.set(testeRef, { ...dificuldade, id, pendente: true });
    tx.set(refAvisoTeste(combateId, fichaRef.id), { perceber: { id } }, { mergeFields: ['perceber'] });
    return { aviso: 'Teste enviado. O jogador pode rolar Percepção na ficha.' };
}

function registrarPercepcao(tx, combateId, ref, resultadoRef, ficha, { dificuldade, contexto }, dadoPercepcao, autor) {
    const percepcao = calcularRegrasDaFicha(ficha).percepcao.final;
    const teste = detectarPerigo({ percepcao, dado: dadoPercepcao, dificuldade });
    const status = teste.percebeu ? 'SUCESSO' : 'FALHA';
    const detalhe = 'Percepção ' + percepcao + ' + D20 ' + dadoPercepcao + ' = ' + teste.total +
        ' · Dificuldade ' + dificuldade + contexto;
    const uid = ficha.proprietarioUid;
    const linha = {
        remetenteUid: autor.uid,
        remetenteNome: (String(ficha.proprietarioNome || '').trim() || ficha.nome || 'Jogador').slice(0, 80),
        visibilidade: 'privada',
        allowedUids: uid && uid !== autor.uid ? [autor.uid, uid] : [autor.uid],
        dados: [dadoPercepcao], total: teste.total, expressao: 'Percepção: 1d20 ' + status,
        detalheCalculo: detalhe, criadoEm: serverTimestamp(), fechada: false, fechadaEm: null, fechadaPor: null
    };
    tx.set(resultadoRef, linha);
    registrarLinhaTeste(tx, combateId, resultadoRef.id, ficha, (teste.percebeu ? 'PASSOU' : 'FALHOU') + ' · ' + detalhe);
    auditarRegraNaTransacao(tx, ref, [status + ' · ' + detalhe]);
    return linha;
}

function registrarLinhaTeste(tx, combateId, id, ficha, conta) {
    tx.set(doc(refElencoArsenal(combateId), 'resultadosTeste', id), {
        texto: (ficha.nome || 'Personagem') + ' · ' + conta, quando: serverTimestamp()
    });
}

ligarIniciativa(campoIniciativa('percepcao'), testarPercepcaoNaMesa, campoIniciativa('percepcao-retorno'));

async function processarPedidoIniciativa(combate, pedidoRef) {
    if (!commEhMestre() || pedidosIniciativaEmCurso.has(pedidoRef.path)) return;
    pedidosIniciativaEmCurso.add(pedidoRef.path);
    const dadoObservadorPdm = d20Iniciativa();
    try {
        await runTransaction(db, async tx => {
            const refMesa = refElencoArsenal(combate.id);
            const [config, retrato, registroMesa] = await Promise.all([
                tx.get(refCombateArsenal()), tx.get(pedidoRef), tx.get(refMesa)
            ]);
            const pedido = retrato.data();
            if (!pedido || pedido.estado !== 'pendente') return;
            if (!config.data()?.ativo || config.data()?.id !== combate.id) {
                tx.update(pedidoRef, { estado: 'rejeitado', motivo: 'O combate terminou.' });
                return;
            }
            const fichaRef = doc(db, 'fichas', pedido.fichaId);
            const ficha = (await tx.get(fichaRef)).data();
            const estado = lerOrdemDeIniciativa(registroMesa.data()?.iniciativa);
            try {
                // Testes privados pertencem à solicitação. Andar e atrasar dependem da rodada.
                const testePrivado = ['perceber', 'esgueirar'].includes(pedido.acao);
                const iniciando = pedido.acao === 'correr';
                if (iniciando && (estado?.rodada !== pedido.rodada || !marcaDaVez(estado, pedido.fichaId))) {
                    throw new Error(AVISO_VEZ_PASSOU);
                }
                if (['correr', 'andar', 'acao-corrida', 'encerrar-corrida'].includes(pedido.acao) && pedido.destino.startsWith('vez:')) {
                    conferirVez(estado, pedido.fichaId, pedido.destino.slice(4));
                }
                if (!ficha || ficha.edicaoBloqueada || !estado || (!testePrivado && estado.rodada !== pedido.rodada)) {
                    throw new Error('A ficha ou a rodada mudou. Faça o pedido novamente.');
                }
                const entrada = fichaEmEntrada(estado, pedido.fichaId);
                // A fila pode voltar antes do observador de saúde após reconectar.
                if (corridaAtiva(ficha, combate.id, estado?.rodada) &&
                    ['andar', 'acao-corrida', 'encerrar-corrida'].includes(pedido.acao)) {
                    const ajuste = {};
                    ajustarCorridaNaFicha(tx, fichaRef, ficha, ajuste);
                    if (ajuste.corrida) {
                        tx.update(fichaRef, ajuste);
                        Object.assign(ficha, ajuste);
                        if (!ajuste.corrida.ativa) {
                            tx.update(pedidoRef, { estado: 'rejeitado', motivo: 'Sem quadrados de corrida restantes.' });
                            return;
                        }
                    }
                }
                let retorno = '';
                if (pedido.acao === 'esgueirar') {
                    const furtividadeRef = refTesteFurtividade(combate.id, pedido.fichaId);
                    const teste = (await tx.get(furtividadeRef)).data();
                    if (!teste?.pendente) throw new Error('O Mestre ainda não solicitou uma rolagem para se esgueirar nesta ficha.');
                    if (teste.id !== pedido.destino) throw new Error('A solicitação mudou.');
                    const observadorRef = doc(db, 'fichas', teste.observador);
                    const observador = (await tx.get(observadorRef)).data();
                    if (!observador) throw new Error('A ficha do observador não está disponível.');
                    const dificuldade = calcularDificuldadeDeFurtividade(ficha, pedido.dado);
                    await encaminharPercepcao(tx, combate.id, observadorRef, doc(collection(db, 'rolagens')),
                        observador, dificuldade, dadoObservadorPdm, usuarioAtual);
                    retorno = 'Furtividade ' + dificuldade.contexto.trim() + ' = ' + dificuldade.dificuldade + '.';
                    auditarRegraNaTransacao(tx, fichaRef, [retorno]);
                    registrarLinhaTeste(tx, combate.id, teste.id, ficha, retorno);
                    tx.update(furtividadeRef, { pendente: false });
                } else if (pedido.acao === 'perceber') {
                    const testeRef = refTestePercepcao(combate.id, pedido.fichaId);
                    const teste = (await tx.get(testeRef)).data();
                    if (!teste?.pendente) throw new Error('O Mestre ainda não solicitou um teste de Percepção para esta ficha.');
                    if (teste.id !== pedido.destino) throw new Error('A solicitação mudou.');
                    const resultadoRef = doc(db, 'rolagens', teste.id);
                    const resultado = registrarPercepcao(tx, combate.id, fichaRef, resultadoRef, ficha, teste, pedido.dado, usuarioAtual);
                    retorno = resultado.expressao + ' · ' + resultado.detalheCalculo;
                    tx.update(testeRef, { pendente: false });
                } else if (pedido.acao === 'desempatar') {
                    const total = iniciativa(baseIniciativa(ficha), pedido.dado);
                    const proximo = registrarDesempateDaVez(estado, entrada?.id, total);
                    tx.update(refMesa, { iniciativa: gravarOrdemDeIniciativa(proximo) });
                    retorno = 'Desempate registrado. Total ' + total + '.';
                } else if (pedido.acao === 'correr') {
                    if (!entrada || !estado.rodada) throw new Error('Entre na iniciativa antes de correr.');
                    const motivoVez = motivoIniciarCorrida(estado, entrada.id);
                    if (motivoVez) throw new Error(motivoVez);
                    if (corridaAtiva(ficha, combate.id, estado.rodada)) throw new Error('O personagem já está correndo nesta rodada.');
                    const { movimentacao } = calcularRegrasDaFicha(ficha);
                    const inicio = iniciarCorrida({ maximo: movimentacao.final, gastos: ficha.movimentoGasto || 0,
                        talentos: ficha.talentosAdquiridos, combateId: combate.id, rodada: estado.rodada, naVez: true });
                    tx.update(fichaRef, { movimentoGasto: inicio.movimentoGasto, corrida: inicio.corrida });
                    retorno = 'Correndo · ' + inicio.corrida.total + ' quadrados nesta rodada.';
                    auditarRegraNaTransacao(tx, fichaRef, [retorno + ' · Rodada ' + estado.rodada],
                        usuarioAtual.uid, { antes: ficha.movimentoGasto || 0, depois: inicio.movimentoGasto });
                } else if (pedido.acao === 'encerrar-corrida') {
                    const corrida = corridaAtiva(ficha, combate.id, estado.rodada);
                    if (!corrida) throw new Error('O personagem não está correndo.');
                    const maximo = calcularRegrasDaFicha(ficha).movimentacao.final;
                    const fim = finalizarCorrida(corrida, ficha, maximo);
                    tx.update(fichaRef, fim);
                    retorno = 'Corrida encerrada · ' + corrida.restantes + ' quadrados → ' +
                        pontosMovimentoRestantes(maximo, fim.movimentoGasto) + ' de Movimentação.';
                    auditarRegraNaTransacao(tx, fichaRef, [retorno + ' · Rodada ' + estado.rodada], usuarioAtual.uid);
                } else if (pedido.acao === 'andar' || pedido.acao === 'acao-corrida') {
                    if (!entrada || !estado.rodada) throw new Error('Entre na iniciativa antes de andar.');
                    const corrida = corridaAtiva(ficha, combate.id, estado.rodada);
                    if (pedido.acao === 'acao-corrida' && !corrida) throw new Error('O personagem não está correndo.');
                    if (corrida) {
                        const nova = descontarDaCorrida(corrida, pedido.quadrados,
                            pedido.acao === 'andar' ? 'andar correndo' : 'ação correndo');
                        tx.update(fichaRef, { corrida: nova });
                        retorno = (pedido.acao === 'andar' ? 'Andou correndo ' : 'Ação correndo · custo ') +
                            pedido.quadrados + ' quadrado(s) · Restam ' + nova.restantes + ' de ' + nova.total + '.';
                        auditarRegraNaTransacao(tx, fichaRef, [retorno + ' · Rodada ' + estado.rodada], usuarioAtual.uid);
                    } else {
                        const { movimentacao } = calcularRegrasDaFicha(ficha);
                        const gasto = custoMovimentacao({
                            maximo: movimentacao.final, gastos: ficha.movimentoGasto || 0, custo: pedido.quadrados
                        });
                        tx.update(fichaRef, { movimentoGasto: gasto.gastos });
                        auditarRegraNaTransacao(tx, fichaRef, ['Andou ' + pedido.quadrados + ' quadrado(s) · Rodada ' + estado.rodada],
                            usuarioAtual.uid, { antes: ficha.movimentoGasto || 0, depois: gasto.gastos });
                    }
                } else {
                    const proximo = pedido.acao === 'entrar'
                        ? registrarIniciativasNoEstado(estado, [{ id: pedido.fichaId, ficha }], false, false, false, [pedido.dado])
                        : adiarVez(estado, entrada?.id, pedido.destino);
                    tx.update(refMesa, { iniciativa: gravarOrdemDeIniciativa(proximo) });
                    if (pedido.acao === 'entrar' && estado.rodada) tx.update(fichaRef, {
                        movimentoGasto: 0, movimentoReposicaoId: ancoraDaRodada(combate, estado.rodada),
                        defesaNaSurpresa: 0, combateMovimentoId: combate.id, corrida: null
                    });
                }
                if (testePrivado) {
                    tx.update(refAvisoTeste(combate.id, pedido.fichaId), {
                        [pedido.acao]: { id: pedido.destino, resultado: retorno, dado: pedido.dado }
                    });
                }
                tx.update(pedidoRef, { estado: 'aceito', motivo: retorno });
            } catch (erro) {
                // Uma falha de transporte não é uma recusa da ação. Deixe a transação tentar de novo.
                if (erro.code) throw erro;
                tx.update(pedidoRef, { estado: 'rejeitado', motivo: erro.message });
            }
        });
    } finally {
        pedidosIniciativaEmCurso.delete(pedidoRef.path);
    }
}

async function executarIniciativaFicha(acao, solicitacao = '', aoLancar) {
    if (!fichaRegrasEditavel() || !combateArsenalAtivo()) return;
    const id = fichaAtualId;
    const combate = combateArsenal;
    const marca = acao === 'correr' || (corridaLocal() && ['andar', 'acao-corrida', 'encerrar-corrida'].includes(acao))
        ? marcaDaVez(iniciativaMesa, id) : '';
    const destino = marca ? 'vez:' + marca : solicitacao || campoIniciativaFicha('destino').value;
    const quadrados = campoIniciativaFicha('quadrados').valueAsNumber;
    if (!iniciativaMesa) throw new Error('A ordem da rodada ainda não está disponível.');
    const chave = id + ':' + acao;
    if (pedidosDaFicha.has(chave)) throw new Error('Já existe um pedido dessa ação aguardando a Central do Mestre.');
    if (['andar', 'acao-corrida'].includes(acao) && (!Number.isSafeInteger(quadrados) || quadrados < 1)) throw new Error('Informe quantos quadrados vai andar.');
    const pedidoRef = doc(collection(refElencoArsenal(combate.id), 'acoesIniciativa'));
    const pedido = {
        fichaId: id, autorUid: usuarioAtual.uid, rodada: iniciativaMesa.rodada, acao, destino,
        dado: ['entrar', 'perceber', 'esgueirar', 'desempatar'].includes(acao) ? d20Iniciativa() : 0,
        quadrados: ['andar', 'acao-corrida'].includes(acao) ? quadrados : 0,
        estado: 'pendente', motivo: '', criadoEm: serverTimestamp()
    };
    pedidosDaFicha.set(chave, pedidoRef.id);
    renderizarAvisoIniciativa();
    try {
        if (acao === 'correr' || (corridaLocal() && ['andar', 'acao-corrida', 'encerrar-corrida'].includes(acao))) {
            await salvarFicha({ silencioso: true, semAlerta: true, exigirGravacao: true });
            if (fichaAtualId !== id || usuarioAtual?.uid !== pedido.autorUid) throw new Error('A ficha ativa mudou.');
        }
        aoLancar?.(pedido.dado);
        await setDoc(pedidoRef, pedido);
        // A gravação já é a confirmação de entrada na fila. O acompanhamento do Mestre
        // e a consulta periódica retomam o processamento se o navegador suspender a aba.
        if (commEhMestre()) void processarPedidoIniciativa(combate, pedidoRef)
            .catch(erro => console.warn('Pedido na fila da Central:', erro));
    } catch (erro) {
        pedidosDaFicha.delete(chave);
        throw erro;
    }

}
for (const acao of ['entrar', 'atrasar', 'andar', 'desempatar', 'correr', 'encerrar-corrida', 'acao-corrida']) {
    ligarIniciativa(campoIniciativaFicha(acao), () => executarIniciativaFicha(acao), campoIniciativaFicha('retorno'));
}

const refCombateArsenal = () => doc(db, 'configuracoes', 'combateArsenal');
const refElencoArsenal = id => doc(db, 'combatesArsenal', id);
const refCoberturaArsenal = (id, alvo) => doc(refElencoArsenal(id), 'coberturas', alvo);
const combateArsenalAtivo = () => combateArsenal?.ativo === true;

// Releitura transacional evita que um snapshot antigo restaure quadrados
// gastos em outra aba ou em uma reação que chegou durante o recálculo.
async function reconciliarCorrida(combateId, id, ficha) {
    if (!commEhMestre() || !ficha?.corrida?.ativa || ficha.corrida.combateId !== combateId) return;
    await catalogosDaFicha;
    if (!commEhMestre() || erroCatalogoRegras || !protecoesCatalogo.length) return;
    const maximo = calcularRegrasDaFicha(ficha).movimentacao.final;
    if (recalcularCorrida(ficha.corrida, ficha, maximo).total === ficha.corrida.total) return;
    const ref = doc(db, 'fichas', id);
    await runTransaction(db, async tx => {
        const [config, mesa, registro] = await Promise.all([
            tx.get(refCombateArsenal()), tx.get(refElencoArsenal(combateId)), tx.get(ref)
        ]);
        if (!config.data()?.ativo || config.data().id !== combateId) return;
        const atual = registro.data();
        if (!corridaAtiva(atual, combateId, mesa.data()?.iniciativa?.rodada)) return;
        const alteracoes = {};
        ajustarCorridaNaFicha(tx, ref, atual, alteracoes);
        if (alteracoes.corrida) tx.update(ref, alteracoes);
    });
}

function publicarMovimentoIniciativa(combateId, id, ficha) {
    if (erroCatalogoRegras || !protecoesCatalogo.length || !ficha) return;
    const maximo = calcularRegrasDaFicha(ficha).movimentacao.final;
    const gasto = Number(ficha.movimentoGasto) || 0;
    const corrida = ficha.corrida?.ativa && ficha.corrida.combateId === combateId
        ? { restantes: ficha.corrida.restantes, total: ficha.corrida.total, rodada: ficha.corrida.rodada } : null;
    const chave = combateId + ':' + id;
    const assinatura = maximo + '/' + gasto + '/' + JSON.stringify(corrida);
    if (movimentosPublicados.get(chave) === assinatura) return;
    const primeiraPublicacao = !movimentosPublicados.has(chave);
    movimentosPublicados.set(chave, assinatura);
    // Ao reabrir a Central, o saldo já pode estar publicado pela ficha.
    const publicado = movimentosIniciativa.get(id);
    if (primeiraPublicacao && publicado && publicado.maximo === maximo && publicado.gasto === gasto &&
        JSON.stringify(publicado.corrida || null) === JSON.stringify(corrida)) return;
    void setDoc(doc(refElencoArsenal(combateId), 'movimentacao', id), { maximo, gasto, corrida }).catch(erro => {
        if (movimentosPublicados.get(chave) === assinatura) movimentosPublicados.delete(chave);
        if (combateArsenal?.id === combateId && combateArsenalAtivo()) console.warn('Movimentação da iniciativa:', erro);
    });
}

function acompanharTestesMestre(ref, parar) {
    const topo = document.getElementById('gm-testes-topo');
    const todos = document.getElementById('gm-excluir-testes');
    const caixa = document.getElementById('gm-confirmar-testes');
    const retorno = document.getElementById('gm-testes-retorno');
    const listas = new Map();
    const historico = document.getElementById('gm-historico-testes');
    let expandido = false;
    historico.onclick = () => { expandido = !expandido; renderizar(); };
    let selecao = [], ocupado = false, ativo = true;
    function confirmar(itens) {
        selecao = itens;
        caixa.querySelector('h3').textContent = itens.length === 1 ? 'Excluir este teste?' : 'Excluir os ' + itens.length + ' testes?';
        caixa.querySelector('p').textContent = (itens.length === 1 ? itens[0].texto + '. ' : '') +
            'Os pedidos pendentes selecionados serão cancelados. O histórico de rolagens será preservado.';
        caixa.returnValue = '';
        caixa.showModal();
    }
    function renderizar() {
        const itens = [...listas.values()].flat();
        topo.hidden = !itens.length;
        todos.disabled = ocupado;
        todos.onclick = () => confirmar(itens);
        const prontos = itens.filter(item => !item.acao);
        historico.hidden = prontos.length <= 5;
        historico.textContent = expandido ? 'Mostrar só os 5 últimos' : 'Ver todos os resultados (' + prontos.length + ')';
        const visiveis = itens.filter(item => item.acao).concat(expandido ? prontos : prontos.slice(0, 5));
        resultadosTeste.replaceChildren(...visiveis.map(item => {
            const li = document.createElement('li');
            const texto = document.createElement('span');
            texto.textContent = item.acao ? (nomesAtuais.get(item.ref.id) || 'Personagem') +
                ' · ' + (item.acao === 'perceber' ? 'Percepção' : 'Furtividade') + ' pendente' : item.texto;
            if (!item.acao) {
                texto.textContent = texto.textContent.replace(' · SUCESSO · Percepção ', ' · PASSOU · Percepção ')
                    .replace(' · FALHA · Percepção ', ' · FALHOU · Percepção ');
            }
            const botao = document.createElement('button');
            botao.type = 'button';
            botao.className = 'btn-metal';
            botao.textContent = 'Excluir';
            botao.setAttribute('aria-label', 'Excluir ' + texto.textContent);
            botao.disabled = ocupado;
            botao.onclick = () => confirmar([{ ...item, texto: texto.textContent }]);
            li.append(texto, botao);
            return li;
        }));
    }
    caixa.onclose = async () => {
        if (caixa.returnValue !== 'excluir' || ocupado || !ativo) return;
        ocupado = true;
        renderizar();
        retorno.textContent = 'Excluindo…';
        let excluidos = 0;
        try {
            // Só remove as solicitações confirmadas, mesmo que outro Mestre envie uma nova.
            for (let i = 0; i < selecao.length && ativo; i += 200) {
                const lote = selecao.slice(i, i + 200);
                await runTransaction(db, async tx => {
                    const pendentes = lote.filter(item => item.acao);
                    const atuais = await Promise.all(pendentes.map(item => tx.get(item.ref)));
                    if (atuais.some((snap, n) => !snap.data()?.pendente || snap.data().id !== pendentes[n].id)) {
                        throw new Error('Um pedido mudou. Confira a lista e tente novamente.');
                    }
                    for (const item of lote) {
                        tx.delete(item.ref);
                        if (item.acao) tx.update(doc(ref, 'avisosTeste', item.ref.id), { [item.acao]: deleteField() });
                    }
                });
                excluidos += lote.length;
            }
            if (!ativo) return;
            limparAvisoTeste();
            retorno.textContent = excluidos === 1 ? 'Teste excluído.' : excluidos + ' testes excluídos.';
        } catch (erro) {
            if (ativo) retorno.textContent = excluidos + ' excluídos. ' + erro.message;
        } finally {
            ocupado = false;
            if (ativo) renderizar();
        }
    };
    for (const [nome, acao] of [['testesPercepcao','perceber'], ['testesFurtividade','esgueirar'], ['resultadosTeste',null]]) {
        const registros = collection(ref, nome);
        const consulta = query(registros, acao ? where('pendente','==',true) : orderBy('quando','desc'));
        listas.set(nome, []);
        parar.push(onSnapshot(consulta, snap => {
            listas.set(nome, snap.docs.map(d => ({ ref:d.ref, acao, id:d.data().id, texto:d.data().texto })));
            renderizar();
        }, erro => { retorno.textContent = 'Erro ao carregar testes. ' + erro.message; }));
    }
    parar.push(() => {
        ativo = false;
        historico.hidden = true;
        historico.onclick = caixa.onclose = todos.onclick = null;
        caixa.close();
        topo.hidden = true;
        retorno.textContent = '';
        nomesAtuais.clear();
        limparAvisoTeste();
    });
    return renderizar;
}

function acompanharPainelIniciativa(combate, autor) {
    movimentosIniciativa = new Map();
    movimentosPublicados = new Map();
    centralVistaEm = 0;
    inicioEscutaCentral = Date.now();
    pedidosDaFicha.clear();
    const ref = refElencoArsenal(combate.id);
    const refCentral = doc(ref, 'painel', 'central');
    const parar = [
        onSnapshot(collection(ref, 'movimentacao'), itens => {
            movimentosIniciativa = new Map(itens.docs.map(item => [item.id, item.data()]));
            renderizarIniciativa();
        }, erro => console.warn('Movimentação da mesa:', erro)),
        onSnapshot(refCentral, retrato => {
            centralVistaEm = retrato.data()?.vistoEm?.toMillis() || 0;
            renderizarAvisoIniciativa();
        }, erro => console.warn('Presença do Mestre:', erro)),
        onSnapshot(query(collection(ref, 'acoesIniciativa'), where('autorUid', '==', autor.uid)), retrato => {
            const resultado = campoIniciativaFicha('retorno');
            for (const alteracao of retrato.docChanges()) {
                const pedido = alteracao.doc.data();
                const chave = pedido.fichaId + ':' + pedido.acao;
                if (pedido.estado === 'pendente') {
                    pedidosDaFicha.set(chave, alteracao.doc.id);
                } else if (pedidosDaFicha.get(chave) === alteracao.doc.id) {
                    pedidosDaFicha.delete(chave);
                    if (pedido.fichaId === fichaAtualId && pedido.estado === 'rejeitado') dialogoTeste.recusado(pedido.acao, pedido.motivo);
                    if (pedido.fichaId === fichaAtualId) resultado.textContent = pedido.motivo || 'Ação registrada.';
                }
            }
            renderizarIniciativa();
        }, erro => {
            campoIniciativaFicha('retorno').textContent = 'Não foi possível acompanhar os pedidos desta ficha.';
            console.warn('Pedidos da ficha:', erro);
        })
    ];
    let consultando = false;
    const consultarPedidos = async () => {
        const pendentes = await getDocsFromServer(query(collection(ref, 'acoesIniciativa'), where('estado', '==', 'pendente')));
        if (usuarioAtual !== autor || !combateArsenalAtivo() || combateArsenal.id !== combate.id) return;
        await Promise.all(pendentes.docs.map(pedido => processarPedidoIniciativa(combate, pedido.ref)));
    };
    const atualizarPresenca = () => {
        if (usuarioAtual !== autor || !combateArsenalAtivo() || combateArsenal.id !== combate.id) return;
        if (commEhMestre() && !document.getElementById('dashboard-mestre').classList.contains('hidden')) {
            void setDoc(refCentral, { vistoEm: serverTimestamp() }).catch(erro => console.warn('Presença do Mestre:', erro));
            if (!consultando) {
                consultando = true;
                void consultarPedidos().catch(erro => console.warn('Consulta de pedidos de iniciativa:', erro))
                    .finally(() => { consultando = false; });
            }
        }
        renderizarAvisoIniciativa();
    };
    const retomar = () => {
        if (!document.hidden) atualizarPresenca();
    };
    window.addEventListener('pageshow', retomar);
    window.addEventListener('online', retomar);
    document.addEventListener('visibilitychange', retomar);
    document.addEventListener('resume', retomar);
    window.addEventListener('focus', retomar);
    const temporizador = setInterval(atualizarPresenca, 10000);
    atualizarPresenca();
    if (commEhMestre()) {
        const atualizarTestes = acompanharTestesMestre(ref, parar);
        parar.push(onSnapshot(collection(db, 'fichas'), retrato => {
            let mudou = false;
            for (const item of retrato.docChanges()) {
                if (item.type === 'removed') continue;
                const ficha = item.doc.data();
                publicarMovimentoIniciativa(combate.id, item.doc.id, ficha);
                void reconciliarCorrida(combate.id, item.doc.id, ficha)
                    .catch(erro => console.warn('Recálculo da corrida:', erro));
                const nome = String(ficha.nome || 'Personagem').slice(0,100);
                if (nomesAtuais.get(item.doc.id) === nome) continue;
                nomesAtuais.set(item.doc.id, nome);
                mudou = true;
            }
            if (mudou) {
                elencoIniciativa = elencoIniciativa.map(item => ({ ...item, nome: nomesAtuais.get(item.id) || item.nome }));
                renderizarIniciativa();
                atualizarTestes();
            }
        }, erro => console.warn('Fichas para a iniciativa:', erro)));
    }
    return () => {
        parar.forEach(cancelar => cancelar());
        clearInterval(temporizador);
        window.removeEventListener('focus', retomar);
        window.removeEventListener('pageshow', retomar);
        window.removeEventListener('online', retomar);
        document.removeEventListener('visibilitychange', retomar);
        document.removeEventListener('resume', retomar);
        resultadosTeste.replaceChildren();
        pedidosDaFicha.clear();
        centralVistaEm = 0;
        campoIniciativaFicha('retorno').textContent = '';
    };
}

function iniciarCombateArsenal(autor) {
    pararCombateArsenal = onSnapshot(refCombateArsenal(), snap => {
        if (usuarioAtual !== autor) return;
        combateCarregado = true;
        const proximo = snap.data() || null;
        const mudou = proximo?.id !== combateArsenal?.id || proximo?.ativo !== combateArsenal?.ativo;
        combateArsenal = proximo;
        if (mudou) {
            encerramentoPendente = null;
            erroCombate.textContent = '';
            campoIniciativa('retorno').textContent = '';
            campoIniciativa('percepcao-retorno').textContent = '';
            pararCoberturasArsenal?.();
            pararIniciativaMesa?.();
            pararPedidosIniciativa?.();
            iniciativaMesa = null;
            elencoIniciativa = [];
            coberturasArsenal.clear();
            pararPainelIniciativa?.();
            if (combateArsenalAtivo()) {
                pararPainelIniciativa = acompanharPainelIniciativa(proximo, autor);
                pararIniciativaMesa = onSnapshot(refElencoArsenal(proximo.id), retrato => {
                    if (usuarioAtual !== autor || combateArsenal?.id !== proximo.id) return;
                    const dados = retrato.data();
                    iniciativaMesa = lerOrdemDeIniciativa(dados?.iniciativa);
                    elencoIniciativa = (dados?.elenco || []).map(item => ({ ...item, nome: nomesAtuais.get(item.id) || item.nome }));
                    renderizarMovimentoFicha();
                }, erro => console.warn('Ordem de combate:', erro));
                if (commEhMestre()) {
                    const acoes = query(collection(refElencoArsenal(proximo.id), 'acoesIniciativa'), where('estado', '==', 'pendente'));
                    pararPedidosIniciativa = onSnapshot(acoes, pedidos => {
                        for (const pedido of pedidos.docs) void processarPedidoIniciativa(proximo, pedido.ref)
                            .catch(erro => console.warn('Pedido de iniciativa:', erro));
                    }, erro => console.warn('Fila da iniciativa:', erro));
                }
                const consulta = query(collection(refElencoArsenal(proximo.id), 'coberturas'), where('encerrada', '==', false));
                pararCoberturasArsenal = onSnapshot(consulta, registros => {
                    if (usuarioAtual !== autor || combateArsenal?.id !== proximo.id || !combateArsenalAtivo()) return;
                    coberturasArsenal = new Map(registros.docs.map(item => [item.id, item.data()]));
                    renderizarCombateArsenal();
                }, erro => console.warn('Coberturas do combate:', erro));
            }
        }
        renderizarCombateArsenal();
    }, erro => {
        combateCarregado = false;
        erroCombate.textContent = 'Não foi possível consultar o combate. Recarregue a página. ' + erro.message;
        renderizarEtapaCombate();
    });
}

const botaoIniciarCombate = document.getElementById('gm-combate-iniciar');
const botaoEncerrarCombate = document.getElementById('gm-combate-encerrar');
const confirmarFim = document.getElementById('gm-confirmar-fim');
const cancelarFim = document.getElementById('gm-fim-cancelar');
const erroCombate = document.getElementById('gm-combate-erro');
let combateCarregado = false;
let encerramentoPendente = null;
let salvandoCombate = '';

function renderizarEtapaCombate() {
    const ativo = combateArsenalAtivo();
    const bloqueado = !combateCarregado || Boolean(salvandoCombate);
    botaoIniciarCombate.disabled = bloqueado || ativo;
    botaoEncerrarCombate.disabled = bloqueado || !ativo || Boolean(encerramentoPendente);
    confirmarFim.hidden = !encerramentoPendente;
    if (!estacao.hidden && iniciativaMesa) exibirVez(iniciativaMesa);
    botaoEncerrarCombate.setAttribute('aria-expanded', String(!confirmarFim.hidden));

    const rodada = iniciativaMesa?.rodada || 0;
    const emTurno = Boolean(iniciativaMesa?.fila.length);
    const etapa = encerramentoPendente || salvandoCombate === 'encerrar' ? 5
        : !ativo ? 1 : emTurno ? 4 : iniciativaMesa?.entradas.length ? 3 : 2;
    document.querySelectorAll('#gm-combate-passos li').forEach((passo, indice) => {
        if (indice + 1 === etapa) passo.setAttribute('aria-current', 'step');
        else passo.removeAttribute('aria-current');
    });
    const fase = rodada ? 'Rodada ' + rodada + (emTurno ? ' · Em andamento' : ' · Concluída') : 'Preparação';
    const progresso = { iniciar: 'Iniciando combate…', encerrar: 'Encerrando combate…' };
    document.getElementById('gm-combate-estado').textContent = progresso[salvandoCombate] || (
        !combateCarregado ? 'Consultando combate…'
            : ativo ? fase : combateArsenal?.id ? 'Combate encerrado' : 'Fora de combate');
}

function renderizarCombateArsenal() {
    renderizarMovimentoFicha();
    atualizarBotoesAtaqueArsenal();
    atualizarResumoAtaqueArsenal();
    atualizarModalArmaMunicao();
    const lista = document.getElementById('gm-coberturas-ativas');
    const ativo = combateArsenalAtivo();
    if (!commEhMestre()) return;
    document.getElementById('gm-turno-por-rodada').hidden = !ativo;
    for (const botao of document.querySelectorAll('#btn-gm-novo-turno, [data-novo-turno]')) {
        botao.disabled = ativo || Boolean(botao.dataset.repondo);
    }
    lista.replaceChildren(...[...coberturasArsenal].map(([id, efeito]) => {
        const item = document.createElement('li');
        const titulo = document.createElement('strong');
        titulo.textContent = efeito.inimigo + ' · −' + (10 * efeito.fontes.length) + '% no próximo ataque contra um aliado';
        const acoes = document.createElement('div');
        acoes.className = 'reposicoes-acoes';
        const botao = (rotulo, motivo) => {
            const controle = document.createElement('button');
            controle.type = 'button';
            controle.className = 'btn-metal';
            controle.textContent = rotulo;
            controle.onclick = async () => {
                controle.disabled = true;
                try {
                    await updateDoc(refCoberturaArsenal(efeito.combateId, id), { encerrada: true, motivo });
                } catch (erro) { erroCombate.textContent = erro.message; }
                finally { controle.disabled = false; }
            };
            return controle;
        };
        if (!efeito.fichaAlvo) acoes.append(botao('Marcar ataque realizado', 'ataque'));
        acoes.append(botao('Limpar cobertura', 'mestre'));
        item.append(titulo, acoes);
        return item;
    }));
}

async function mudarCombateArsenal(ativo) {
    if (salvandoCombate || !combateCarregado) return;
    const esperado = encerramentoPendente;
    encerramentoPendente = null;
    erroCombate.textContent = '';
    try {
        if (!commEhMestre()) throw new Error('Apenas o Mestre pode alterar o combate.');
        if (ativo === combateArsenalAtivo() || (!ativo && esperado !== combateArsenal.id)) {
            throw new Error('O combate mudou. Confira a situação atual.');
        }
        salvandoCombate = ativo ? 'iniciar' : 'encerrar';
        renderizarEtapaCombate();
        if (ativo) {
            const fichas = await getDocsFromServer(collection(db, 'fichas'));
            const elenco = fichas.docs.map(item => ({ id: item.id, nome: String(item.data().nome || 'Personagem').slice(0, 100),
                tipo: item.data().tipo === 'pdm' ? 'PDM' : 'Jogador' }))
                .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
            const id = criarIdArma();
            await runTransaction(db, async tx => {
                if ((await tx.get(refCombateArsenal())).data()?.ativo) throw new Error('O combate já foi iniciado.');
                tx.set(refElencoArsenal(id), { elenco, iniciativa: gravarOrdemDeIniciativa(criarCombateDeIniciativa()) });
                tx.set(refCombateArsenal(), { ativo, id });
            });
        } else {
            await runTransaction(db, async tx => {
                const combate = (await tx.get(refCombateArsenal())).data();
                if (combate?.id !== esperado || !combate.ativo) throw new Error('O combate ativo mudou.');
                tx.update(refCombateArsenal(), { ativo });
            });
        }
    } catch (erro) {
        const motivo = erro.code === 'permission-denied' ? 'Acesso negado. Confira a conta do Mestre.' : erro.message;
        erroCombate.textContent = (ativo ? 'Não foi possível iniciar' : 'Não foi possível encerrar') + ' o combate. ' + motivo;
    } finally {
        salvandoCombate = '';
        renderizarEtapaCombate();
    }
}

function arsenalMochilaLocal() {
    return [...document.querySelectorAll('#inventario > .slot-vazio[data-item-data]')].map(slot => ({
        dados: JSON.parse(slot.dataset.itemData)
    }));
}

async function alterarMunicaoArsenal(id, ajuste = 0) {
    const vezRecarga = !ajuste && corridaLocal() ? marcaDaVez(iniciativaMesa, fichaAtualId) : '';
    if (!fichaRegrasEditavel() || !usuarioAtual || executandoAtaqueArsenal) return;
    const autor = usuarioAtual;
    const fichaId = fichaAtualId;
    const estado = document.getElementById('arsenal-ataque-status');
    executandoAtaqueArsenal = true;
    atualizarBotoesAtaqueArsenal();
    try {
        if (salvandoEmProgresso) throw new Error('Aguarde a ficha terminar de salvar.');
        await salvarFicha({ silencioso: true, semAlerta: true, exigirGravacao: true });
        if (fichaAtualId !== fichaId || usuarioAtual !== autor) throw new Error('A ficha ativa mudou.');
        const ref = doc(db, 'fichas', fichaId);
        const mensagem = await runTransaction(db, async tx => {
            const ficha = (await tx.get(ref)).data();
            fichaPermiteAjusteEmJogo(ficha);
            const combate = (await tx.get(refCombateArsenal())).data();
            const armas = [...(ficha.armas || [])];
            const indice = armas.findIndex(item => item.id === id);
            if (indice < 0) throw new Error('Arma indisponível.');
            const arma = normalizarArmaFicha(armas[indice]);
            if (!arma.usaMunicao) throw new Error('Esta arma não usa munição.');
            const dados = { armas };
            let texto;
            if (ajuste) {
                const nova = planejarAjusteMunicao(arma, ajuste, combate?.ativo, commEhMestre());
                texto = 'Ajuste manual · ' + arma.nome + ' · Munição ' + arma.municao + ' → ' + nova;
                arma.municao = nova;
            } else {
                const faseRecarga = combate?.ativo
                    ? (await tx.get(refElencoArsenal(combate.id))).data()?.iniciativa : null;
                conferirVez(lerOrdemDeIniciativa(faseRecarga), fichaId, vezRecarga);
                const corrida = combate?.ativo ? corridaAtiva(ficha, combate.id, faseRecarga?.rodada) : null;
                const movimento = corrida ? corrida.restantes
                    : pontosMovimentoRestantes(calcularRegrasDaFicha(ficha).movimentacao.final, ficha.movimentoGasto);
                const recarga = planejarRecargaArsenal(arma, ficha.itensMochila || [], movimento);
                arma.municao = recarga.municao;
                dados.itensMochila = recarga.itensMochila;
                if (corrida) dados.corrida = descontarDaCorrida(corrida, recarga.custo, 'recarga');
                else dados.movimentoGasto = (ficha.movimentoGasto || 0) + recarga.custo;
                texto = 'Recarga · ' + arma.nome + ' · +' + recarga.transferir + ' do tipo ' + arma.tipoMunicao + ' · ' +
                    recarga.custo + (corrida ? ' quadrados da corrida' : ' Movimentação');
            }
            armas[indice] = arma;
            tx.update(ref, dados);
            auditarRegraNaTransacao(tx, ref, [texto], autor.uid, 'movimentoGasto' in dados
                ? { antes: ficha.movimentoGasto || 0, depois: dados.movimentoGasto } : undefined,
                debitoQuadrados(ficha, ficha.corrida, dados.corrida));
            return texto;
        });
        if (fichaAtualId === fichaId && usuarioAtual === autor) estado.textContent = mensagem;
    } catch (erro) { estado.textContent = erro.message; }
    finally {
        executandoAtaqueArsenal = false;
        atualizarBotoesAtaqueArsenal();
    }
}

async function registrarJogadaArsenal(tx, fichaRef, ficha, contexto, idRolagem, autorUid, registro) {
    fichaPermiteAjusteEmJogo(ficha);
    const { arma: esperada, extra = 0, dado, dano, modo = 'normal' } = contexto;
    const armas = [...(ficha.armas || [])];
    const indice = armas.findIndex(item => String(item.id) === esperada.id);
    if (indice < 0) throw new Error('Salve a arma antes de rolar.');
    const arma = normalizarArmaFicha(armas[indice]);
    if (arma.ultimoAtaque?.id !== esperada.ultimoAtaque?.id) {
        throw new Error('O último ataque mudou. Confira a arma e tente novamente.');
    }
    const nome = (arma.nome || 'Arma').slice(0, 60);
    if (dano) {
        const ataque = arma.ultimoAtaque;
        if (!ataque?.sucesso || (!ataque.danoPendente && !ataque.rajada && !ataque.explosao)) {
            throw new Error('Não há dano pendente desse ataque.');
        }
        const plano = ataque.rajada ? distribuirRajada(ataque.rajada, contexto.alvos) : null;
        const formula = plano?.formula || ataque.explosao?.formula || ataque.danoPendente;
        const resultado = contexto.dadosDano;
        if (resultado.formula !== formula) throw new Error('O dano do ataque mudou. Confira a arma.');
        let detalhe = 'Dano do Arsenal · ' + nome + ' · ' + resultado.total;
        if (ataque.explosao) {
            if (!commEhMestre()) throw new Error('O Mestre seleciona as fichas atingidas pela explosão.');
            const IDs = [...new Set(contexto.alvosExplosao || [])];
            if (!IDs.length || IDs.length > 100) throw new Error('Selecione de 1 a 100 fichas atingidas.');
            const alvos = await Promise.all(IDs.map(async id => {
                const ref = doc(db, 'fichas', id);
                const alvo = (await tx.get(ref)).data();
                const pv = String(alvo?.pontosVidaAtual ?? '').trim();
                if (!pv || !Number.isFinite(Number(pv))) throw new Error('Preencha os PV atuais de ' + (alvo?.nome || 'cada ficha selecionada') + '.');
                const valor = Math.max(0, Number(pv) - Math.max(0, resultado.total));
                return { ref, alvo, valor, pv };
            }));
            detalhe += ' para cada uma das ' + alvos.length + ' fichas atingidas · Área ' + ataque.explosao.area;
            for (const alvo of alvos) {
                const campos = { pontosVidaAtual: String(alvo.valor) };
                ajustarCorridaNaFicha(tx, alvo.ref, alvo.alvo, campos);
                tx.update(alvo.ref, campos);
                monitorarPreviaEntrada(tx, alvo.ref.id, alvo.alvo, campos);
                auditarRegraNaTransacao(tx, alvo.ref, [detalhe, 'PV ' + alvo.pv + ' → ' + alvo.valor], autorUid);
            }
        } else if (plano) {
            detalhe = 'Dano do Arsenal · ' + nome + ' · ' + plano.grupos.map((alvo, i) =>
                alvo.nome + ' ' + resultado.subtotais[i].total + ' (' + alvo.tiros + ')').join(' · ') +
                (plano.semDestino ? ' · ' + plano.semDestino + ' sem alvo' : '');
        }
        arma.ultimoAtaque = { ...ataque, danoPendente: '', rajada: null, explosao: null, danoTotal: resultado.total };
        armas[indice] = arma;
        tx.update(fichaRef, { armas });
        if (plano || ataque.explosao) auditarRegraNaTransacao(tx, fichaRef, [detalhe], autorUid);
        return { ...registro, visibilidade: ataque.visibilidade, dados: resultado.dados, total: resultado.total,
            expressao: resultado.formula, detalheCalculo: detalhe };
    }

    if (!protecoesCatalogo.length || erroCatalogoRegras) throw new Error('Aguarde o carregamento das regras da ficha.');
    if (['familiaAtaque', 'tipo', 'atributoAtaque', 'usaMunicao', 'movimentosGastos', 'modelo', 'movimentosAtaque'].some(campo => arma[campo] !== esperada[campo])) {
        throw new Error('A configuração da arma mudou. Confira os custos e tente novamente.');
    }
    const combate = (await tx.get(refCombateArsenal())).data();
    const estado = combate?.ativo ? (await tx.get(refElencoArsenal(combate.id))).data()?.iniciativa : null;
    if (contexto.vezCorrida && combate?.id !== contexto.combateId) throw new Error(AVISO_VEZ_PASSOU);
    conferirVez(lerOrdemDeIniciativa(estado), fichaRef.id, contexto.vezCorrida);
    const aguardando = motivoAguardarRodada(estado, fichaRef.id);
    if (aguardando) throw new Error(aguardando);
    const atributos = calcularRegrasDaFicha(ficha);
    const inspiracaoRef = doc(fichaRef, 'inspiracoes', 'tatica');
    const inspirado = modo !== 'cobertura' && (await tx.get(inspiracaoRef)).exists();
    let coberturaRef, penalidade = 0;
    if (combate?.ativo && modo !== 'cobertura') {
        coberturaRef = refCoberturaArsenal(combate.id, fichaRef.id);
        const cobertura = (await tx.get(coberturaRef)).data();
        if (cobertura && !cobertura.encerrada && !contexto.alvoPressionado) throw new Error('Identifique o alvo do ataque para conferir a cobertura.');
        penalidade = penalidadeCobertura(cobertura, combate,
            !cobertura?.encerrada && Boolean(cobertura?.aliados.includes(contexto.alvoPressionado)));
    }
    const corrida = combate?.ativo ? corridaAtiva(ficha, combate.id, estado?.rodada) : null;
    const perfilBase = perfilJogadaArsenal(arma, atributos, ficha.talentosAdquiridos, modo, extra + penalidade, inspirado, municaoDaArma(arma));
    if (!perfilBase) throw new Error('Esta arma ou os talentos atuais não permitem esta ação.');
    const motivoCorrida = motivoAtaqueCorrendo(corrida, ficha.talentosAdquiridos, perfilBase.familia?.id);
    if (motivoCorrida) throw new Error(motivoCorrida);
    const ajusteCorrida = ajusteCorrendo(corrida, modo);
    const perfil = ajusteCorrida ? perfilJogadaArsenal(arma, atributos, ficha.talentosAdquiridos, modo,
        extra + penalidade + ajusteCorrida, inspirado, municaoDaArma(arma)) : perfilBase;
    if (modo !== 'cobertura' && contexto.chanceExibida != null && perfil.chance !== contexto.chanceExibida) {
        throw new Error('A chance de ataque mudou. Confira a nova chance e confirme novamente.');
    }
    const movimentoAntes = corrida ? corrida.restantes
        : pontosMovimentoRestantes(atributos.movimentacao.final, ficha.movimentoGasto);
    const gastos = planejarAtaqueArsenal(arma, perfil, movimentoAntes, ficha.movimentoReposicaoId);
    const movimentoDepois = corrida ? (ficha.movimentoGasto || 0) : (ficha.movimentoGasto || 0) + perfil.movimento;
    const corridaDepois = corrida ? descontarDaCorrida(corrida, perfil.movimento, 'ataque correndo') : null;
    if (modo === 'cobertura') {
        if (!combate?.ativo || combate.id !== contexto.combateId) throw new Error('O Mestre precisa iniciar o combate.');
        const { elenco = [] } = (await tx.get(refElencoArsenal(combate.id))).data() || {};
        const inimigoFicha = elenco.find(item => item.id === contexto.inimigoFicha && item.id !== fichaRef.id);
        const inimigo = inimigoFicha?.nome || (contexto.inimigoFicha === 'externo' ? String(contexto.inimigo || '').trim().slice(0, 60) : '');
        if (!inimigo) throw new Error('Informe o inimigo pressionado.');
        const aliados = [...new Set(contexto.aliados || [])].filter(id => id !== inimigoFicha?.id && elenco.some(item => item.id === id));
        if (!aliados.length) throw new Error('Selecione os aliados protegidos.');
        const alvoId = inimigoFicha?.id || 'externo-' + encodeURIComponent(inimigo.toLocaleLowerCase('pt-BR'));
        const efeitoRef = refCoberturaArsenal(combate.id, alvoId);
        const anterior = (await tx.get(efeitoRef)).data();
        const efeitoAtivo = anterior && !anterior.encerrada ? anterior : null;
        const fontes = adicionarCobertura(efeitoAtivo, fichaRef.id, combate.id);
        tx.set(efeitoRef, {
            combateId: combate.id, inimigo, fichaAlvo: inimigoFicha?.id || '', fontes,
            aliados: [...new Set([...(efeitoAtivo?.aliados || []), ...aliados])],
            fonteNova: fichaRef.id, encerrada: false
        });
        arma.ultimaCobertura = { id: idRolagem, inimigo, alvoId, combateId: combate.id };
        armas[indice] = { ...arma, ...gastos };
        tx.update(fichaRef, { armas, movimentoGasto: movimentoDepois, ...(corrida ? { corrida: corridaDepois } : {}) });
        auditarRegraNaTransacao(tx, fichaRef, [
            'Tiro de Cobertura · ' + nome + ' · ' + inimigo + ' · −' + (fontes.length * 10) + '%',
            corrida ? 'Correndo · Quadrados ' + movimentoAntes + ' → ' + (movimentoAntes - perfil.movimento)
                : 'Movimentação ' + movimentoAntes + ' → ' + (movimentoAntes - perfil.movimento),
            'Munição ' + arma.municao + ' → ' + gastos.municao
        ], autorUid, corrida ? undefined : { antes: ficha.movimentoGasto || 0, depois: movimentoDepois }, debitoQuadrados(ficha, corrida, corridaDepois));
        return null;
    }
    const acerto = dado <= perfil.chance;
    let danoPendente = '';
    if (acerto && modo === 'normal' && !perfil.explosao && danoDaArma(arma)) {
        try { danoPendente = interpretarDanoArsenal(danoDaArma(arma), () => 1).formula; }
        catch { /* Uma arma antiga pode ter dano preenchido como texto. */ }
    }
    const rajada = acerto && modo === 'rajada' ? { municao: perfil.municao, dados: perfil.dados, lados: perfil.lados, bonus: perfil.bonus || 0, danoBase: perfil.danoBase || null } : null;
    const explosao = acerto ? perfil.explosao || null : null;
    arma.ultimoAtaque = { id: idRolagem, sucesso: acerto, dado, chance: perfil.chance,
        danoPendente, visibilidade: registro.visibilidade, modo, rajada, explosao };
    armas[indice] = { ...arma, ...gastos };
    if (inspirado) tx.delete(inspiracaoRef);
    if (penalidade) tx.update(coberturaRef, { encerrada: true, motivo: 'ataque', rolagemId: idRolagem });
    tx.update(fichaRef, { armas, movimentoGasto: movimentoDepois, ...(corrida ? { corrida: corridaDepois } : {}) });
    const detalheCalculo = [
        nome + ' · ' + perfil.familia.nome,
        modo === 'rajada' ? 'Rajada Fixa · ' + perfil.municao + ' tiros · área ' + perfil.area : '',
        perfil.explosao ? 'Explosão · Área ' + perfil.explosao.area + ' · Dano ' + perfil.explosao.formula : '',
        (perfil.atributo === 'forca' ? 'Força' : 'Destreza') + ' ' + numeroPercentualArsenal.format(perfil.base) + '%',
        textoTreinamentoArsenal(perfil), extra ? 'Ajuste ' + formatoAjusteSaude(extra) + '%' : '',
        inspirado ? 'Inspiração Tática usada' : '', penalidade ? 'Tiro de Cobertura ' + penalidade + '%' : '',
        corrida ? 'Correndo −10% na AÇÃO%' : '',
        corrida ? 'Quadrados da corrida ' + movimentoAntes + ' → ' + (movimentoAntes - perfil.movimento)
            : 'Movimentação ' + movimentoAntes + ' → ' + (movimentoAntes - perfil.movimento),
        perfil.municao ? 'Munição ' + arma.municao + ' → ' + gastos.municao : '',
        acerto && !danoPendente && !rajada && !explosao ? 'Sem fórmula de dano para rolar' : ''
    ].filter(Boolean).join(' · ');
    const expressao = 'ATQ ' + perfil.chance + '%=' + perfil.chance + (acerto ? ' SUCESSO' : ' FALHA') + ' 1d100';
    auditarRegraNaTransacao(tx, fichaRef, [expressao, detalheCalculo], autorUid,
        corrida ? undefined : { antes: ficha.movimentoGasto || 0, depois: movimentoDepois }, debitoQuadrados(ficha, corrida, corridaDepois));
    return { ...registro, dados: [dado], total: dado, expressao, detalheCalculo };
}

async function gravarRolagem(ref, registro, fichaId, destinatarios = [], contexto = null) {
    const dadosRef = fichaId ? doc(db, 'fichas', fichaId) : commEhMestre() ? dadosMestreRef : null;
    if (destinatarios.length > 499) throw new Error('Selecione até 499 jogadores por rolagem.');
    if (!dadosRef && !destinatarios.length) {
        await setDoc(ref, registro);
        return { id: ref.id, ...registro };
    }
    const horario = Date.now();
    const gravar = async (lote, temaDados = TEMA_DADOS_PADRAO, resultado = registro) => {
        const dados = temaDados === TEMA_DADOS_PADRAO ? resultado : { ...resultado, fichaId, temaDados };
        lote.set(ref, dados);
        if (destinatarios.length) {
            const grupo = `rolagem_${ref.id}`;
            const tema = temaDados === TEMA_DADOS_PADRAO ? '' : `\nTema: ${temaDados}`;
            const texto = `🎲 Rolagem privada: ${resultado.expressao}\nDados: ${resultado.dados.join(', ')}\nTotal: ${resultado.total}${tema}`;
            for (const [ind, destinatario] of destinatarios.entries()) {
                const idMensagem = destinatarios.length === 1 ? grupo : `${grupo}_${ind}`;
                await commEnviarPara(destinatario.uid, destinatario.nome || destinatario.email,
                    texto, grupo, lote, horario, idMensagem);
            }
        }
        return { id: ref.id, ...dados };
    };

    if (dadosRef) {
        // Registra o perfil selecionado no momento da jogada.
        return runTransaction(db, async transacao => {
            const preferencias = await transacao.get(dadosRef);
            const ficha = preferencias.data();
            if (contexto?.atributoId === 'esquiva') {
                const combate = (await transacao.get(refCombateArsenal())).data();
                const fase = combate?.ativo ? (await transacao.get(refElencoArsenal(combate.id))).data()?.iniciativa : null;
                if (fase && (!fase.rodada || !fichaEmEntrada(fase, fichaId))) throw new Error('Aguarde a entrada da ficha na rodada.');
                if (fase?.rodada === 1 && fichaEmEntrada(fase, fichaId)?.surpreendido) {
                    throw new Error('O personagem surpreendido não pode esquivar na primeira rodada.');
                }
            }
            if (contexto?.arsenal) {
                if (usuarioAtual?.uid !== registro.remetenteUid || fichaAtualId !== fichaId) throw new Error('A ficha ativa mudou.');
                const jogada = await registrarJogadaArsenal(transacao, dadosRef, ficha, contexto.arsenal, ref.id, registro.remetenteUid, registro);
                return jogada ? gravar(transacao, normalizarPerfilDados(ficha.temaDados), jogada) : null;
            }
            const resultado = { ...registro };
            if (contexto?.ataque) {
                const combate = (await transacao.get(refCombateArsenal())).data();
                const rodada = combate?.ativo ? (await transacao.get(refElencoArsenal(combate.id))).data()?.iniciativa?.rodada : null;
                const corrida = combate?.ativo ? corridaAtiva(ficha, combate.id, rodada) : null;
                const motivo = motivoAtaqueCorrendo(corrida, ficha.talentosAdquiridos, contexto.categoria);
                if (motivo) throw new Error(motivo);
                if (ajusteCorrendo(corrida, 'normal') !== contexto.penalidade) throw new Error('A corrida mudou. Confira a chance novamente.');
            }
            const tipoInspiracao = contexto?.ataque ? 'tatica' : contexto?.tipo === 'atributo' ? 'tecnica' : '';
            if (tipoInspiracao && fichaId && modoAcesso !== 'convidado-visualizar' && !fichaBloqueada) {
                const refInspiracao = doc(dadosRef, 'inspiracoes', tipoInspiracao);
                const temInspiracao = (await transacao.get(refInspiracao)).exists() && (!ficha?.edicaoBloqueada || commEhMestre());
                if (contexto.ataque && temInspiracao !== contexto.inspirado) throw new Error('A inspiração mudou. Confira a chance novamente.');
                if (temInspiracao) {
                    const dado = resultado.dados[0];
                    if (tipoInspiracao === 'tecnica') {
                        const reducao = Math.max(5, contexto.reducao);
                        const alvo = contexto.dificuldade - reducao;
                        const sucesso = dado !== 1 && resultado.total >= alvo ? 'SUCESSO' : 'FALHA';
                        resultado.expressao = resultado.expressao.replace(/(SUCESSO|FALHA)$/, sucesso);
                        resultado.detalheCalculo += ' · Inspiração Técnica usada · Dificuldade final ' + alvo;
                    } else {
                        const bonus = contexto.bonus + 5;
                        const chance = Math.max(0, Math.min(100, Math.floor(contexto.calculo.final) + bonus));
                        const sucesso = dado <= chance ? 'SUCESSO' : 'FALHA';
                        const base = contexto.calculo.final.toLocaleString('pt-BR', { useGrouping: false });
                        const extra = bonus ? (bonus > 0 ? '+' : '') + bonus : '';
                        resultado.expressao = `${contexto.nome} ${base}%${extra}=${chance} ${sucesso} 1d100`;
                        resultado.detalheCalculo += ' · Inspiração Tática na estimativa · Chance final ' + chance + '%';
                    }
                    if (tipoInspiracao === 'tecnica') {
                        transacao.delete(refInspiracao);
                        auditarRegraNaTransacao(transacao, dadosRef, [resultado.expressao, resultado.detalheCalculo]);
                    }
                }
            }
            if (contexto?.atributoId === 'esquiva') {
                fichaPermiteAjusteEmJogo(ficha);
                const calculo = calcularRegrasDaFicha(ficha);
                const combateEsquiva = (await transacao.get(refCombateArsenal())).data();
                const faseEsquiva = combateEsquiva?.ativo
                    ? (await transacao.get(refElencoArsenal(combateEsquiva.id))).data()?.iniciativa : null;
                const corrida = combateEsquiva?.ativo
                    ? corridaAtiva(ficha, combateEsquiva.id, faseEsquiva?.rodada) : null;
                const disponivel = corrida ? corrida.restantes
                    : pontosMovimentoRestantes(calculo.movimentacao.final, ficha.movimentoGasto);
                if (disponivel < 2) throw new Error(corrida
                    ? 'A Esquiva correndo custa 2 quadrados da corrida.' : 'A Esquiva custa 2 Pontos de Movimentação.');
                if (calculo.esquiva.final === null) throw new Error('Preencha a Destreza antes de esquivar.');
                const chance = Math.max(0, Math.min(100, Math.floor(calculo.esquiva.final) + contexto.bonus));
                const sucesso = resultado.dados[0] <= chance ? 'SUCESSO' : 'FALHA';
                const base = calculo.esquiva.final.toLocaleString('pt-BR', { useGrouping: false });
                const extra = contexto.bonus ? (contexto.bonus > 0 ? '+' : '') + contexto.bonus : '';
                resultado.expressao = `ESQ ${base}%${extra}=${chance} ${sucesso} 1d100`;
                resultado.detalheCalculo = formatarCalculoSaude(calculo.esquiva, true) + ' · Chance ' + chance + '% · D100 ' +
                    resultado.dados[0] + (corrida
                        ? ' · Correndo · Quadrados ' + disponivel + ' → ' + (disponivel - 2)
                        : ' · Movimento ' + disponivel + ' → ' + (disponivel - 2));
                if (corrida) {
                    const depois = descontarDaCorrida(corrida, 2, 'Esquiva');
                    transacao.update(dadosRef, { corrida: depois });
                    auditarRegraNaTransacao(transacao, dadosRef, [resultado.expressao, resultado.detalheCalculo],
                        registro.remetenteUid, undefined, debitoQuadrados(ficha, corrida, depois));
                } else {
                    transacao.update(dadosRef, { movimentoGasto: (ficha.movimentoGasto || 0) + 2 });
                    auditarRegraNaTransacao(transacao, dadosRef, [resultado.expressao, resultado.detalheCalculo], registro.remetenteUid,
                        { antes: ficha.movimentoGasto || 0, depois: (ficha.movimentoGasto || 0) + 2 });
                }
            }
            return gravar(transacao, normalizarPerfilDados(ficha?.temaDados), resultado);
        });
    }
    const lote = writeBatch(db);
    const rolagem = await gravar(lote);
    await lote.commit();
    return rolagem;
}

async function rolagemExecutar(ehMestre, formulaSobrescrita = null, contextoAtributo = null) {
    if (!usuarioAtual) {
        alert('Você precisa estar conectado para rolar os dados.');
        return false;
    }

    const prefixo = ehMestre ? 'mestre' : 'jogador';

    const campoFormula = document.getElementById(`rolagem-formula-${prefixo}`);
    const campoModificador = document.getElementById(`rolagem-modificador-${prefixo}`);
    const botao = document.getElementById(`rolagem-executar-${prefixo}`);

    if (!campoFormula || !botao) {
        alert('Não foi possível localizar os campos da rolagem.');
        return false;
    }

    let formulaParaUsar = formulaSobrescrita ?? campoFormula.value.trim();

    if (!formulaParaUsar) {
        const selectQtd = document.getElementById(`rolagem-qtd-${prefixo}`);
        const selectTipo = document.getElementById(`rolagem-tipo-${prefixo}`);

        if (selectQtd && selectTipo) {
            const qtd = Number(selectQtd.value);
            const tipo = Number(selectTipo.value);
            formulaParaUsar = `${qtd}d${tipo}`;
        }
    }

    if (!formulaParaUsar) {
        alert('Escolha uma quantidade e um tipo de dado, ou digite uma fórmula.');
        return false;
    }

    let modificador = 0;
    if (formulaSobrescrita === null && campoModificador) {
        const texto = campoModificador.value.trim().replace(/^−/, '-');
        if (texto && !/^[+-]?\d{1,4}$/.test(texto)) {
            alert('Digite um número inteiro de até quatro algarismos para o bônus ou a penalidade.');
            campoModificador.focus();
            return false;
        }
        modificador = Number(texto);
    }

    let resultado;

    try {
        resultado = rolagemInterpretarFormula(formulaParaUsar, modificador);
    } catch (erro) {
        alert(erro.message);
        campoFormula.focus();
        return false;
    }

    let visibilidade = 'publica';
    const allowedUids = [usuarioAtual.uid];
    let destinatarios = [];

    if (ehMestre) {
        const privacidade = document.getElementById(
            'rolagem-privacidade-mestre'
        )?.value || 'publica';

        if (privacidade === 'mestre') {
            visibilidade = 'privada';
        }

        if (privacidade === 'selecionados') {
            const marcados = new Set([...document.querySelectorAll('#rolagem-destinatario-mestre input:checked')]
                .map(campo => campo.value));
            destinatarios = commJogadores.filter(jogador => jogador.uid !== usuarioAtual.uid && marcados.has(jogador.uid));
            if (!destinatarios.length) {
                alert('Selecione pelo menos um jogador para ver esta rolagem.');
                return false;
            }

            visibilidade = 'privada';
            // As entregas individuais do rádio dão acesso aos selecionados sem ampliar a leitura do documento original.
            if (destinatarios.length === 1) allowedUids.push(destinatarios[0].uid);
        }
    } else {
        const privacidade = document.getElementById(
            'rolagem-privacidade-jogador'
        )?.value || 'publica';

        if (privacidade === 'mestre') {
            visibilidade = 'privada';
        }
    }

    formulaParaUsar = resultado.formula;
    let expressaoRegistrada = formulaParaUsar;
    let detalheCalculo = '';
    if (contextoAtributo?.tipo === 'percentual') {
        const base = contextoAtributo.calculo.final;
        const baseTeste = Math.floor(base);
        const bonus = Number(contextoAtributo.bonus) || 0;
        const alvo = Math.max(0, Math.min(100, baseTeste + bonus));
        const sucesso = resultado.dados[0] <= alvo;
        const baseTexto = Number.isInteger(base) ? String(base) : String(base).replace('.', ',');
        const bonusTexto = bonus === 0 ? '' : `${bonus > 0 ? '+' : ''}${bonus}`;
        expressaoRegistrada = `${contextoAtributo.nome} ${baseTexto}%${bonusTexto}=${alvo} ${sucesso ? 'SUCESSO' : 'FALHA'} ${formulaParaUsar}`;
        detalheCalculo = formatarCalculoSaude(contextoAtributo.calculo, true) + ' · Ajuste extra ' +
                formatoAjusteSaude(bonus - contextoAtributo.bonusArma - (contextoAtributo.penalidade || 0)) +
                (contextoAtributo.penalidade ? ' · −10% correndo' : '') +
            (contextoAtributo.ataque ? ' · Treinamento ' + formatoAjusteSaude(contextoAtributo.bonusArma) : '') +
            ' · Chance ' + alvo + '% · D100 ' + resultado.dados[0];
    } else if (contextoAtributo?.tipo === 'atributo') {
        const { nome, calculo, bonus, dificuldade, reducao, talento } = contextoAtributo;
        const alvo = dificuldade - reducao;
        const falhaNatural = resultado.dados[0] === 1;
        const sucesso = !falhaNatural && resultado.total >= alvo;
        expressaoRegistrada = `${nome}: ${formulaParaUsar} ${sucesso ? 'SUCESSO' : 'FALHA'}`;
        detalheCalculo = formatarCalculoSaude(calculo) + ' · Bônus ' + formatoAjusteSaude(bonus) +
            ' · D20 ' + resultado.dados[0] + ' · Total ' + resultado.total + ' · Dificuldade ' + dificuldade +
            (talento ? ' − ' + reducao + ' (' + talento + ') = ' + alvo : '') +
            (falhaNatural ? ' · Falha automática (1 natural)' : '');
    }

    const nomeRemetente = ehMestre
        ? 'Mestre'
        : (usuarioAtual.displayName ||
           usuarioAtual.email?.split('@')[0] ||
           'Jogador');

    botao.disabled = true;
    botao.textContent = 'ROLANDO...';

    try {
        if (cliqueFichaEmCurso) cliqueFichaEmCurso.somExistente = true;

        const registro = {
            remetenteUid: usuarioAtual.uid,
            remetenteNome: nomeRemetente,
            visibilidade,
            allowedUids,
            dados: resultado.dados,
            expressao: expressaoRegistrada,
            ...(detalheCalculo ? { detalheCalculo } : {}),
            total: resultado.total,
            criadoEm: serverTimestamp(),
            fechada: false,
            fechadaEm: null,
            fechadaPor: null
        };

        const areaFichaVisivel = !document.getElementById('area-ficha').classList.contains('hidden');
        const fichaId = areaFichaVisivel && ['dono', 'mestre', 'convidado-editar', 'convidado-visualizar'].includes(modoAcesso)
            ? fichaAtualId : null;
        const ref = doc(collection(db, 'rolagens'));
        const animacao = rolagemIniciarLocal(ref, registro, fichaId);
        await rolagemConfirmarNoServidor(animacao,
            () => gravarRolagem(ref, registro, fichaId, destinatarios, contextoAtributo));

        if (formulaSobrescrita === null) {
            campoFormula.value = '';
            if (campoModificador) campoModificador.value = '';
        }
        return true;

    } catch (erro) {
        console.error('Erro ao executar rolagem:', erro);
        alert(`Não foi possível realizar a rolagem: ${erro.message}`);
        return false;
    } finally {
        botao.disabled = false;
        botao.textContent = '🎲 ROLAR DADOS';
    }
}

function atualizarInstrucaoRolagemAtributo() {
    const pendente = rolagemAtributoPendente;
    if (!pendente) return;
    const calculo = calculosSaudeAtuais[pendente.atributoId];
    const instrucao = pendente.atributoId === 'esquiva' ? 'Role igual ou abaixo da chance ajustada. Custa 2 Pontos de Movimentação.'
        : pendente.percentual ? 'Role igual ou abaixo da chance ajustada.'
        : 'Atributo ajustado + 1d20 deve alcançar a Dificuldade. Um 1 natural é falha.';
    document.getElementById('rolagem-atributo-instrucao').textContent = (calculo.base === null
        ? 'Preencha o atributo na ficha. ' : formatarCalculoSaude(calculo, pendente.percentual) + '. ') + instrucao;
    renderizarOrigensRolagem('rolagem-atributo-ajustes', calculo.efeitos.map(efeito =>
        textoEfeitoRolagem(efeito, pendente.percentual)));
}

function opcoesTesteTalento(pendente) {
    const admitidos = new Set(talentosAdquiridos.map(item => item.talentoId));
    const atributos = atributosTalentos.map(([, nome]) => nome);
    const nomeAtributo = atributosTalentos.find(([id]) => id === pendente.atributoId)?.[1];
    const opcoes = talentosCatalogo.filter(talento => {
        if (!admitidos.has(talento.id)) return false;
        if (![93].includes(talento.id) && !/reduz em 5 a dificuldade/i.test(talento.bonus)) return false;
        if (talento.id === 90) return false; // Inspiração é aplicada ao teste de um aliado.
        const mencionados = atributos.filter(nome => talento.onde_se_aplica.includes(nome));
        return !mencionados.length || mencionados.includes(nomeAtributo);
    });
    return opcoes.map(talento => new Option(talento.nome + (talento.id === 93 ? ' + Domesticação (−10)' : ' (−5)'), talento.id));
}

function rolagemAbrirModalAtributo(evento) {
    const botao = evento.target.closest?.('[data-rolagem-atributo]');
    if (!botao) return;

    const modal = document.getElementById('rolagem-atributo-modal');
    const campoBonus = document.getElementById('rolagem-atributo-bonus');
    rolagemAtributoPendente = {
        nome: botao.dataset.nome,
        rotulo: botao.dataset.rotulo,
        lados: Number(botao.dataset.dado),
        percentual: botao.dataset.percentual === 'true',
        atributoId: botao.dataset.valorId
    };

    document.getElementById('rolagem-atributo-titulo').textContent =
        'ROLAR ' + rolagemAtributoPendente.rotulo.toUpperCase() + ' · D' + rolagemAtributoPendente.lados;
    atualizarInstrucaoRolagemAtributo();
    campoBonus.value = '';
    const dificuldade = document.getElementById('rolagem-atributo-dificuldade');
    const talento = document.getElementById('rolagem-atributo-talento');
    dificuldade.value = '';
    dificuldade.parentElement.hidden = rolagemAtributoPendente.percentual;
    talento.parentElement.hidden = rolagemAtributoPendente.percentual;
    talento.replaceChildren(new Option('Nenhum', ''), ...opcoesTesteTalento(rolagemAtributoPendente));
    const arma = document.getElementById('rolagem-atributo-arma');
    arma.parentElement.hidden = !rolagemAtributoPendente.atributoId.endsWith('-acao');
    const categorias = rolagemAtributoPendente.atributoId === 'destreza-acao' ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 13, 17, 18] : [13, 17, 18];
    arma.replaceChildren(new Option('Teste sem categoria de ataque', ''), ...talentosCatalogo.filter(talento => categorias.includes(talento.id))
        .map(talento => new Option(({ 13: 'Arremesso', 17: 'Desarmado', 18: 'Arma branca' })[talento.id] || talento.nome, talento.id)));
    const avisoChance = document.getElementById('rolagem-atributo-arma-aviso');
    const avisoTreino = document.getElementById('rolagem-atributo-treino');
    arma.onchange = () => {
        const categoria = !arma.parentElement.hidden && talentosCatalogo.find(talento => talento.id === Number(arma.value));
        avisoChance.hidden = avisoTreino.hidden = !categoria;
        avisoTreino.textContent = categoria ? textoMotivoTreinamento(
            ajusteTreinamentoAtaque(categoria.id, talentosAdquiridos), categoria.nome) : '';
        const corrida = corridaLocal();
        const motivo = categoria && motivoAtaqueCorrendo(corrida, talentosAdquiridos, categoria.id);
        const confirmar = document.getElementById('rolagem-atributo-confirmar');
        confirmar.disabled = Boolean(motivo);
        if (!categoria) return;
        const base = calculosSaudeAtuais[rolagemAtributoPendente.atributoId].final;
        const ajuste = Number(campoBonus.value) + ajusteTreinamentoAtaque(categoria.id, talentosAdquiridos).ajuste +
            (rolagemAtributoPendente.inspirado ? 5 : 0);
        if (motivo) avisoTreino.textContent = motivo;
        else if (Number.isFinite(base)) avisoTreino.textContent += ' · AÇÃO% ' + estimarAtaque(base, ajuste, corrida).texto;
    };
    campoBonus.oninput = arma.onchange;
    arma.onchange();
    if (!arma.parentElement.hidden && fichaAtualId && fichaRegrasEditavel()) {
        const pendente = rolagemAtributoPendente;
        getDoc(doc(db, 'fichas', fichaAtualId, 'inspiracoes', 'tatica')).then(snap => {
            if (pendente !== rolagemAtributoPendente) return;
            pendente.inspirado = snap.exists();
            arma.onchange();
        }).catch(erro => console.warn('Estimativa de inspiração:', erro));
    }
    modal.classList.remove('hidden');
    campoBonus.focus();
}

function rolagemFecharModalAtributo() {
    document.getElementById('rolagem-atributo-modal')?.classList.add('hidden');
    rolagemAtributoPendente = null;
}

async function rolagemConfirmarModalAtributo() {
    const pendente = rolagemAtributoPendente;
    const campoBonus = document.getElementById('rolagem-atributo-bonus');
    const botao = document.getElementById('rolagem-atributo-confirmar');
    if (!pendente || !campoBonus || !botao) return;

    const bonusDigitado = Number(campoBonus.value || 0);
    const maxBonus = pendente.percentual ? 100 : 999;
    if (!Number.isInteger(bonusDigitado) || bonusDigitado < -maxBonus || bonusDigitado > maxBonus) {
        alert(`Digite um bônus inteiro entre -${maxBonus} e ${maxBonus}.`);
        campoBonus.focus();
        return;
    }
    const calculo = calculosSaudeAtuais[pendente.atributoId];
    if (calculo.final === null) {
        alert('Preencha o atributo na ficha antes de rolar.');
        return;
    }
    let dificuldade;
    let reducao = 0;
    let talento;
    if (!pendente.percentual) {
        const campoDificuldade = document.getElementById('rolagem-atributo-dificuldade');
        if (!campoDificuldade.reportValidity()) return;
        dificuldade = Number(campoDificuldade.value);
        if (!Number.isSafeInteger(dificuldade)) return;
        const talentoId = Number(document.getElementById('rolagem-atributo-talento').value);
        talento = talentosCatalogo.find(item => item.id === talentoId && talentosAdquiridos.some(compra => compra.talentoId === talentoId));
        reducao = talento ? (talento.id === 93 ? 10 : 5) : 0;
    }
    const modificador = calculo.final + bonusDigitado;
    if (!pendente.percentual && (!Number.isInteger(modificador) || Math.abs(modificador) > 9999)) {
        alert('Use um atributo e um bônus que resultem em um modificador inteiro de até quatro algarismos.');
        return;
    }
    const formula = pendente.percentual || modificador === 0 ? `1d${pendente.lados}`
        : `1d${pendente.lados}${modificador > 0 ? '+' : ''}${modificador}`;
    const categoria = Number(document.getElementById('rolagem-atributo-arma').value);
    const ataque = pendente.atributoId.endsWith('-acao') && categoria > 0;
    const bonusArma = ataque ? ajusteTreinamentoAtaque(categoria, talentosAdquiridos).ajuste : 0;
    const corrida = ataque ? corridaLocal() : null;
    const motivo = motivoAtaqueCorrendo(corrida, talentosAdquiridos, categoria);
    if (motivo) return alert(motivo);
    const penalidade = ajusteCorrendo(corrida, 'normal');
    const contexto = { tipo: pendente.percentual ? 'percentual' : 'atributo', nome: pendente.nome,
        atributoId: pendente.atributoId, calculo, bonus: bonusDigitado + bonusArma + penalidade, bonusArma, ataque,
        categoria, penalidade, inspirado: Boolean(pendente.inspirado),
        dificuldade, reducao, talento: talento?.nome };

    botao.disabled = true;
    botao.textContent = 'ROLANDO...';
    try {
        const sucesso = await rolagemExecutar(modoAcesso === 'mestre', formula, contexto);
        if (sucesso) rolagemFecharModalAtributo();
    } finally {
        botao.disabled = false;
        botao.textContent = '🎲 ROLAR';
    }
}

const dialogoAtaqueArsenal = document.getElementById('ataque-arsenal-dialogo');
const formAtaqueArsenal = dialogoAtaqueArsenal.querySelector('form');
const numeroPercentualArsenal = new Intl.NumberFormat('pt-BR');
let ataqueArsenalPendente;
let executandoAtaqueArsenal = false;

function textoTreinamentoArsenal(perfil) {
    if (!perfil.treinado) return 'Sem treinamento (' + formatoAjusteSaude(perfil.ajuste) + '%)';
    return 'Treinado' + (perfil.ajuste ? ' (+' + perfil.ajuste + '%)' : '');
}

function textoMotivoTreinamento({ treinado, ajuste }, talento) {
    if (!treinado) return textoEfeitoRolagem({ valor: ajuste, origem: 'falta do talento “' + talento + '” para esta categoria de ataque' }, true);
    if (ajuste) return textoEfeitoRolagem({ valor: ajuste, origem: 'treinamento com o talento “' + talento + '”' }, true);
    return 'O talento “' + talento + '” elimina a penalidade por falta de treinamento nesta categoria.';
}

function criarAreaAtaqueArsenal(arma, detalhesAbertos) {
    const painel = document.createElement('section');
    painel.className = 'arma-ataque';
    painel.innerHTML = `
        <div class="arma-ataque-acoes">
            <button type="button" class="dado-rolagem-solto" data-ataque-rolar><img class="arma-dado-percentual" src="dado-percentual-3d.png?v=branco-neve" alt="D100" width="26" height="25"> Rolar ataque</button>
            <button type="button" class="btn-metal" data-ataque-configurar>Configurar ataque</button>
            <span data-ajuda-regra="rajada"><button type="button" class="btn-metal" data-ataque-rajada></button></span>
            <span data-ajuda-regra="cobertura"><button type="button" class="btn-metal" data-ataque-cobertura></button></span>
            <span data-ajuda-regra="recarregar"><button type="button" class="btn-verde" data-ataque-recarregar>Recarregar</button></span>
            <button type="button" class="btn-metal" data-ataque-dano>Rolar dano</button>
            <button type="button" class="btn-verde" data-ataque-novo-turno title="Repõe a Movimentação e renova o limite de ataques do personagem" aria-describedby="arsenal-ataque-status">Novo turno</button>
        </div>
        <p data-ataque-motivo></p>
        <p data-ataque-bloqueio></p>
        <details class="arma-ficha-detalhes">
            <summary>Detalhes da arma</summary>
            <div class="arma-ataque-informacoes">
                <div class="arma-ataque-resumo">
                    <strong data-ataque-chance></strong>
                    <div><b data-ataque-familia></b><small data-ataque-calculo></small></div>
                </div>
                <p data-ataque-formula></p>
                <p data-ataque-custos></p>
                <p data-ataque-turno></p>
                <p data-ataque-reserva></p>
                <p data-ataque-ultimo></p>
                <p data-ataque-cobertura-info></p>
                <p class="arma-ataque-aviso" data-ataque-aviso></p>
            </div>
        </details>`;
    prepararAjudas(painel);
    const detalhes = painel.querySelector('.arma-ficha-detalhes');
    detalhes.open = detalhesAbertos;
    detalhes.querySelector('summary').setAttribute('aria-label', 'Detalhes de ' + (arma.nome || 'arma sem nome'));
    painel.querySelector('[data-ataque-configurar]').onclick = () => abrirModalArmaFicha(arma.id, true);
    painel.querySelector('[data-ataque-rolar]').onclick = evento => abrirAtaqueArsenal(arma.id, evento.currentTarget);
    painel.querySelector('[data-ataque-rajada]').onclick = evento => abrirAtaqueArsenal(arma.id, evento.currentTarget, 'rajada');
    painel.querySelector('[data-ataque-cobertura]').onclick = evento => abrirAtaqueArsenal(arma.id, evento.currentTarget, 'cobertura');
    painel.querySelector('[data-ataque-recarregar]').onclick = () => alterarMunicaoArsenal(arma.id);
    painel.querySelector('[data-ataque-novo-turno]').onclick = () => renovarTurnoFicha(document.getElementById('arsenal-ataque-status'));
    painel.querySelector('[data-ataque-dano]').onclick = evento => {
        const ultimo = armasFicha.find(item => item.id === arma.id)?.ultimoAtaque;
        if (ultimo?.explosao) {
            abrirAtaqueArsenal(arma.id, evento.currentTarget, 'dano-explosao');
        } else if (ultimo?.rajada) {
            abrirAtaqueArsenal(arma.id, evento.currentTarget, 'dano-rajada');
        } else void executarAtaqueArsenal(arma.id, { dano: true }, evento.currentTarget);
    };
    atualizarAreaAtaqueArsenal(arma, painel);
    return painel;
}

function atualizarAreaAtaqueArsenal(arma, painel) {
    const campo = nome => painel.querySelector('[data-ataque-' + nome + ']');
    atualizarBotaoNovoTurno(campo('novo-turno'));
    const corrida = corridaLocal();
    const perfil = perfilJogadaArsenal(arma, calculosSaudeAtuais, talentosAdquiridos, 'normal',
        corrida ? PENALIDADE_ATAQUE_CORRENDO : 0, false, municaoDaArma(arma));
    const movimento = corrida ? corrida.restantes
        : pontosMovimentoRestantes(calculosSaudeAtuais.movimentacao?.final, movimentoGasto);
    const turno = usosArmaTurno(arma, turnoArsenal);
    const motivoLimite = custo => turno.restantes !== null && turno.restantes < custo.usos ? 'Limite de tiros ou ataques deste turno atingido.' : '';
    const aviso = motivoAtaqueCorrendo(corrida, talentosAdquiridos, perfil.familia?.id) ||
        validarRecursosAtaque(perfil, movimento, arma.municao) || motivoLimite(perfil);
    const configurada = perfil.familia && perfil.movimento !== null;
    campo('chance').textContent = configurada && perfil.chance !== null ? perfil.chance + '%' : 'D100';
    campo('familia').textContent = perfil.familia?.nome || 'Ataque por configurar';
    campo('formula').textContent = danoDaArma(arma) ? 'Dano · ' + danoDaArma(arma) : '';
    campo('calculo').textContent = perfil.familia && perfil.chance !== null
        ? (perfil.atributo === 'forca' ? 'Força' : 'Destreza') + ' ' + numeroPercentualArsenal.format(perfil.base) + '% · ' + textoTreinamentoArsenal(perfil) +
          (corrida ? ' · Correndo −10%' : '')
        : '';
    campo('custos').textContent = configurada ? 'Custo por ataque · ' + textoCustoArsenal(perfil) +
        (perfil.explosao ? ' · Área ' + perfil.explosao.area + ' · ' + perfil.explosao.formula : '') : '';
    campo('turno').textContent = turno.limite === null ? 'Sem limite configurado · ' + turno.usados + ' usado(s) neste turno'
        : 'Neste turno · ' + turno.usados + ' de ' + turno.limite + ' usados · ' + turno.restantes + ' restantes';
    campo('turno').classList.toggle('arma-ataque-aviso', turno.limite === null);
    let mensagem = aviso;
    const ultimo = arma.ultimoAtaque;
    campo('ultimo').textContent = ultimo ? (ultimo.modo === 'rajada' ? 'Última rajada · ' : 'Último ataque · ') +
        (ultimo.sucesso ? 'Acerto' : 'Falha') +
        ' · D100 ' + ultimo.dado + ' / ' + ultimo.chance + '%' +
        (Number.isInteger(ultimo.danoTotal) ? ' · Dano ' + ultimo.danoTotal : '') : '';
    campo('configurar').hidden = Boolean(configurada);
    campo('configurar').disabled = !fichaRegrasEditavel();
    campo('rolar').hidden = false;
    campo('motivo').textContent = !configurada ? 'Ataque indisponível. ' + aviso :
        aviso || (!fichaRegrasEditavel() ? 'Esta ficha está apenas para leitura.' : '');
    campo('bloqueio').textContent = combateArsenalAtivo() ? 'Novo turno bloqueado. A rodada repõe a Movimentação e os ataques.' : '';
    campo('rolar').disabled = !configurada || !fichaRegrasEditavel() || Boolean(aviso) || executandoAtaqueArsenal;
    for (const [modo, rotulo] of [['rajada', 'Rajada Fixa'], ['cobertura', 'Tiro de Cobertura']]) {
        campo(modo).hidden = arma.tipo === 'branca' || perfil.familia?.tipo === 'branca';
        if (campo(modo).hidden) continue;
        const especial = especialArsenal(arma, talentosAdquiridos, modo);
        const custo = especial.perfil;
        const botao = campo(modo);
        botao.textContent = rotulo + (custo ? ' · ' + textoCustoArsenal(custo) : '');
        const motivo = especial.motivo || motivoAtaqueCorrendo(corrida, talentosAdquiridos, perfil.familia?.id) ||
            (modo === 'cobertura' && !combateArsenalAtivo() ? 'O Mestre precisa iniciar o combate.'
            : validarRecursosAtaque({ ...perfil, ...custo, requisito: '' }, movimento, arma.municao) || motivoLimite(custo));
        botao.disabled = Boolean(motivo) || !fichaRegrasEditavel() || executandoAtaqueArsenal;
        botao.title = motivo;
        if (motivo) mensagem += (mensagem ? ' · ' : '') + rotulo + ': ' + motivo;
    }
    campo('aviso').textContent = mensagem;
    const efeito = arma.ultimaCobertura?.combateId === combateArsenal?.id ? coberturasArsenal.get(arma.ultimaCobertura?.alvoId) : null;
    campo('cobertura-info').textContent = efeito?.fontes.includes(fichaAtualId)
        ? 'Cobertura ativa · ' + efeito.inimigo + ' · −' + 10 * efeito.fontes.length + '% no próximo ataque contra um aliado.'
        : ultimo?.explosao && !commEhMestre() ? 'O Mestre indica as fichas atingidas e resolve o dano da explosão.' : '';
    const recarregar = campo('recarregar');
    recarregar.hidden = !arma.usaMunicao;
    if (arma.usaMunicao) {
        const reserva = reservaArsenal(arsenalMochilaLocal(), arma.tipoMunicao);
        campo('reserva').textContent = 'Reserva na Mochila · ' + (arma.tipoMunicao ? reserva + ' (' + arma.tipoMunicao + ')' : 'tipo de munição por configurar');
        const custoRecarga = custoRecargaArsenal(arma);
        recarregar.textContent = 'Recarregar' + (custoRecarga !== null ? ' · ' + custoRecarga + ' Movimentação' : '');
        recarregar.disabled = !fichaRegrasEditavel() || executandoAtaqueArsenal || !reserva ||
            !arma.capacidade || arma.municao >= arma.capacidade || custoRecarga === null || movimento < custoRecarga;
    }
    campo('dano').hidden = !ultimo?.danoPendente && !ultimo?.rajada && !(ultimo?.explosao && commEhMestre());
    campo('dano').textContent = ultimo?.rajada ? 'Distribuir tiros e rolar dano'
        : ultimo?.explosao ? 'Indicar atingidos e rolar dano' : 'Rolar dano';
    campo('dano').disabled = !fichaRegrasEditavel() || executandoAtaqueArsenal;
}

function atualizarBotoesAtaqueArsenal() {
    const lista = document.getElementById('armas-lista');
    if (!lista) return;
    renderizarAtaqueCombate();
    const maximo = calculosSaudeAtuais.movimentacao?.final;
    const restante = pontosMovimentoRestantes(maximo, movimentoGasto);
    const corrida = corridaLocal();
    document.getElementById('arsenal-movimento').textContent = corrida
        ? 'Corrida · ' + corrida.restantes + ' de ' + corrida.total + ' quadrados'
        : maximo == null ? 'Movimentação —' : 'Movimentação restante · ' + restante + ' de ' + maximo;
    const cobrindo = coberturasArsenal.get(fichaAtualId);
    document.getElementById('arsenal-combate').textContent = combateArsenalAtivo()
        ? 'Combate em andamento' + (cobrindo ? ' · Sob cobertura −' + 10 * cobrindo.fontes.length + '%' : '')
        : 'Fora de combate';
    const canonico = nome => String(nome || '').trim().normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR');
    const nomesManuais = new Set([...talentosAnteriores, ...talentosAdquiridos.filter(item => item.talentoId === 0).map(item => item.nome)].map(canonico));
    const coincidencias = talentosCatalogo.filter(item => ([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 17, 18].includes(item.id)) &&
        nomesManuais.has(canonico(item.nome)) && !talentosAdquiridos.some(registro => registro.talentoId === item.id));
    document.getElementById('arsenal-talento-manual').textContent = coincidencias.length
        ? 'Talentos manuais sem ativação automática no Arsenal · ' + coincidencias.map(item => item.nome).join(', ') : '';
    const armas = new Map(armasFicha.map(arma => [arma.id, arma]));
    for (const cartao of lista.querySelectorAll('[data-arma-id]')) {
        const arma = armas.get(cartao.dataset.armaId);
        if (!arma) continue;
        atualizarAreaAtaqueArsenal(arma, cartao.querySelector('.arma-ataque'));
        const tipo = municaoDaArma(arma);
        const info = cartao.querySelector('[data-reserva-arma]');
        if (info && tipo) {
            const qtd = reservaArsenal(arsenalMochilaLocal(), tipo.nome);
            info.textContent = tipo.nome + ' · ' + (danoDaArma(arma) || 'Dano a definir') + ' · Mochila: ' + qtd;
        }
        for (const botao of cartao.querySelectorAll('[data-ajuste-municao]')) {
            const nova = arma.municao + Number(botao.dataset.ajusteMunicao);
            botao.disabled = !fichaRegrasEditavel() || executandoAtaqueArsenal || (combateArsenalAtivo() && !commEhMestre()) ||
                nova < 0 || (arma.capacidade > 0 && nova > arma.capacidade);
        }
    }
}

function textoCustoArsenal(perfil) {
    return perfil.movimento + ' Movimentação' + (perfil.municao ? ' · ' + perfil.municao +
        (perfil.municao === 1 ? ' munição' : ' munições') : '');
}

function lerAlvosRajada() {
    return [...document.querySelectorAll('#alvos-rajada .rajada-alvo')].map(linha => ({
        nome: linha.querySelector('[data-rajada-nome]').value,
        tiros: Number(linha.querySelector('[data-rajada-tiros]').value),
        estrutura: linha.querySelector('[data-rajada-estrutura]').checked
    }));
}

function adicionarAlvoRajada() {
    const lista = document.getElementById('alvos-rajada');
    const arma = armasFicha.find(item => item.id === ataqueArsenalPendente?.armaId);
    const rajada = arma?.ultimoAtaque?.rajada;
    if (!rajada || lista.children.length >= rajada.municao) return;
    const linha = document.createElement('div');
    linha.className = 'rajada-alvo';
    linha.innerHTML = `
        <label>Alvo <input data-rajada-nome maxlength="24" required></label>
        <label>Tiros <input data-rajada-tiros type="number" value="1" min="1" max="3" step="1" inputmode="numeric" required></label>
        <label class="rajada-estrutura"><input type="checkbox" data-rajada-estrutura> Estrutura</label>
        <button type="button" class="btn-perigo" data-rajada-remover>Remover alvo</button>`;
    linha.querySelector('[data-rajada-estrutura]').onchange = evento => {
        linha.querySelector('[data-rajada-tiros]').max = evento.currentTarget.checked ? rajada.municao : 3;
    };
    linha.querySelector('[data-rajada-remover]').onclick = () => {
        linha.remove();
        atualizarResumoAtaqueArsenal();
    };
    lista.append(linha);
    atualizarResumoAtaqueArsenal();
    if (dialogoAtaqueArsenal.open) linha.querySelector('[data-rajada-nome]').focus();
}

function atualizarResumoAtaqueArsenal() {
    if (!ataqueArsenalPendente) return;
    const { armaId, modo, inspirado } = ataqueArsenalPendente;
    const arma = armasFicha.find(item => item.id === armaId);
    if (!arma) return;
    const instrucao = document.getElementById('ataque-arsenal-instrucao');
    const listaAjustes = 'ataque-arsenal-ajustes';
    if (modo.startsWith('dano-') || modo === 'cobertura') renderizarOrigensRolagem(listaAjustes, []);
    if (modo === 'dano-explosao') {
        const explosao = arma.ultimoAtaque?.explosao;
        instrucao.textContent = explosao ? 'Área ' + explosao.area + ' · Dano ' + explosao.formula +
            '. O mesmo resultado será aplicado aos PV das fichas indicadas pelo Mestre.' : 'Nenhum dano explosivo pendente.';
        return;
    }
    if (modo === 'dano-rajada') {
        const total = arma.ultimoAtaque?.rajada?.municao || 0;
        const usados = lerAlvosRajada().reduce((soma, alvo) => soma + alvo.tiros, 0);
        document.getElementById('rajada-adicionar-alvo').disabled = usados >= total || document.getElementById('alvos-rajada').children.length >= total;
        instrucao.textContent = usados + ' de ' + total + ' tiros atribuídos. Até 3 por criatura. Estruturas podem receber mais.';
        return;
    }
    const alvo = formAtaqueArsenal.elements.alvoPressionado.value;
    const efeito = coberturasArsenal.get(fichaAtualId);
    const penalidade = modo === 'cobertura' ? 0 : penalidadeCobertura(efeito, combateArsenal, Boolean(efeito?.aliados.includes(alvo)));
    const extra = Number(formAtaqueArsenal.elements.ajuste.value);
    const corrida = corridaLocal();
    const perfil = perfilJogadaArsenal(arma, calculosSaudeAtuais, talentosAdquiridos, modo,
        extra + penalidade + ajusteCorrendo(corrida, modo), inspirado, municaoDaArma(arma));
    if (!perfil) return;
    ataqueArsenalPendente.chanceExibida = perfil.chance;
    document.getElementById('ataque-arsenal-chance').textContent = perfil.chance === null ? '—' : perfil.chance + '%';
    document.getElementById('ataque-arsenal-custos').textContent = textoCustoArsenal(perfil) +
        (perfil.inspiracao ? ' · Inspiração Tática' : '');
    instrucao.textContent = modo === 'rajada' ? 'Área de ' + perfil.area + '. Distribua os tiros depois de acertar.'
        : modo === 'cobertura' ? 'Aplica −10% no próximo ataque do inimigo contra um dos aliados protegidos.'
            : perfil.explosao ? 'Área ' + perfil.explosao.area + ' · Dano ' + perfil.explosao.formula : '';
    if (modo === 'cobertura' || perfil.chance === null || !perfil.familia) {
        renderizarOrigensRolagem(listaAjustes, []);
        return;
    }
    const atributo = perfil.atributo === 'forca' ? 'Força' : 'Destreza';
    const calculo = calculosSaudeAtuais[perfil.atributo + '-acao'];
    const nomeTalento = talentosCatalogo.find(talento => talento.id === perfil.familia.id)?.nome || perfil.familia.nome;
    const linhas = [
        (calculo.efeitos.length ? 'AÇÃO% de ' + atributo + ' após os ajustes da ficha: ' : 'AÇÃO% de ' + atributo + ': ') +
            numeroPercentualArsenal.format(perfil.base) + '%.',
        ...calculo.efeitos.map(efeito => textoEfeitoRolagem(efeito, true)),
        textoMotivoTreinamento(perfil, nomeTalento)
    ];
    if (extra) linhas.push(textoEfeitoRolagem({ valor: extra, origem: 'ajuste informado nesta jogada' }, true));
    if (penalidade) linhas.push(textoEfeitoRolagem({ valor: penalidade, origem: 'Tiro de Cobertura inimigo' }, true));
    if (corrida) linhas.push(textoEfeitoRolagem({ valor: PENALIDADE_ATAQUE_CORRENDO, origem: 'ataque correndo (Corrida Aprimorada)' }, true));
    if (perfil.inspiracao) linhas.push(textoEfeitoRolagem({ valor: perfil.inspiracao, origem: 'Inspiração Tática' }, true));
    const soma = Math.floor(perfil.base) + perfil.ajuste + extra + penalidade + (corrida ? PENALIDADE_ATAQUE_CORRENDO : 0) + perfil.inspiracao;
    if (perfil.chance !== soma) linhas.push('A chance de acerto fica entre 0% e 100%.');
    linhas.push(perfil.chance ? 'Acerte com ' + perfil.chance + ' ou menos no D100.' : 'Com 0% de chance, o ataque falha.');
    renderizarOrigensRolagem(listaAjustes, linhas);
}

function criarAlvoArsenal(item) {
    const rotulo = document.createElement('label');
    rotulo.className = 'arsenal-alvo';
    const campo = document.createElement('input');
    campo.type = 'checkbox';
    campo.value = item.id;
    rotulo.append(campo, document.createTextNode(item.nome));
    return rotulo;
}

async function prepararAlvosArsenal(pendente, cobertura, explosao) {
    const alvo = formAtaqueArsenal.elements.alvoPressionado;
    const efeito = coberturasArsenal.get(pendente.fichaId);
    const contraAliado = !cobertura && !explosao && Boolean(efeito);
    const rotulo = alvo.parentElement;
    rotulo.hidden = alvo.disabled = !contraAliado;
    alvo.required = contraAliado;
    if (!cobertura && !explosao && !contraAliado) return;
    const confirmar = formAtaqueArsenal.querySelector('[type="submit"]');
    confirmar.disabled = true;
    try {
        const elenco = explosao
            ? (await getDocsFromServer(collection(db, 'fichas'))).docs.map(item => ({ id: item.id, nome: item.data().nome || 'Personagem' }))
            : (await getDocFromServer(refElencoArsenal(combateArsenal.id))).data()?.elenco || [];
        if (ataqueArsenalPendente !== pendente || !dialogoAtaqueArsenal.open) return;
        if (explosao) {
            document.getElementById('alvos-explosao').replaceChildren(...elenco.map(criarAlvoArsenal));
        } else if (cobertura) {
            const inimigos = formAtaqueArsenal.elements.inimigoFicha;
            inimigos.replaceChildren(new Option('Escolha o inimigo', ''), new Option('Fora do sistema', 'externo'),
                ...elenco.filter(item => item.id !== pendente.fichaId).map(item => new Option(item.nome, item.id)));
            const aliados = document.getElementById('aliados-cobertura');
            aliados.querySelectorAll('label').forEach(label => label.remove());
            aliados.append(...elenco.map(criarAlvoArsenal));
        } else {
            alvo.replaceChildren(new Option('Indique o alvo', ''),
                ...elenco.filter(item => efeito.aliados.includes(item.id)).map(item => new Option(item.nome, item.id)),
                new Option('Outro alvo', 'outro'));
        }
        confirmar.disabled = false;
    } catch (erro) {
        if (ataqueArsenalPendente === pendente) document.getElementById('ataque-arsenal-retorno').textContent = 'Não foi possível carregar as fichas para a ação.';
        console.warn('Alvos do Arsenal:', erro);
    }
}

function abrirAtaqueArsenal(armaId, botao, modo = 'normal') {
    const arma = armasFicha.find(arma => arma.id === armaId);
    const autoria = usuarioAtual;
    const fichaId = fichaAtualId;
    if (!arma || !autoria || !fichaRegrasEditavel() || executandoAtaqueArsenal) return;
    ataqueArsenalPendente = { armaId, fichaId, autoria, botao, modo, combateId: combateArsenal?.id || '',
        vezCorrida: corridaLocal() ? marcaDaVez(iniciativaMesa, fichaId) : '' };
    const pendente = ataqueArsenalPendente;
    const cobertura = modo === 'cobertura';
    const dano = modo === 'dano-rajada' || modo === 'dano-explosao';
    const explosao = modo === 'dano-explosao';
    formAtaqueArsenal.reset();
    for (const [seletor, ativo] of [
        ['[data-campos-ataque]', !cobertura && !dano],
        ['[data-campos-cobertura]', cobertura],
        ['[data-campos-rajada]', dano && !explosao],
        ['[data-campos-explosao]', explosao]
    ]) {
        const campos = formAtaqueArsenal.querySelector(seletor);
        campos.hidden = campos.disabled = !ativo;
    }
    formAtaqueArsenal.querySelector('[data-previa-ataque]').hidden = dano;
    formAtaqueArsenal.querySelector('[data-chance-ataque]').hidden = cobertura;
    document.getElementById('alvos-rajada').replaceChildren();
    if (dano && !explosao) adicionarAlvoRajada();
    document.getElementById('alvos-explosao').replaceChildren();
    campoInimigoArsenal();
    const rotulos = { normal: 'Ataque do Arsenal · D100', rajada: 'Rajada Fixa · D100',
        cobertura: 'Tiro de Cobertura', 'dano-rajada': 'Dano da Rajada Fixa', 'dano-explosao': 'Dano explosivo' };
    document.getElementById('ataque-arsenal-modo').textContent = rotulos[modo];
    formAtaqueArsenal.querySelector('[type="submit"]').textContent = cobertura ? 'Registrar cobertura'
        : explosao ? 'Rolar e aplicar dano' : dano ? 'Rolar dano por alvo'
            : modo === 'rajada' ? 'Confirmar rajada · D100' : 'Confirmar ataque · D100';
    formAtaqueArsenal.querySelector('[type="submit"]').disabled = false;
    document.getElementById('ataque-arsenal-titulo').textContent = arma.nome || 'Ataque do Arsenal';
    document.getElementById('ataque-arsenal-retorno').textContent = '';
    document.getElementById('ataque-arsenal-pendente').textContent =
        !cobertura && !dano && (arma.ultimoAtaque?.danoPendente || arma.ultimoAtaque?.rajada || arma.ultimoAtaque?.explosao)
            ? 'O novo ataque substitui o dano pendente desta arma.' : '';
    atualizarResumoAtaqueArsenal();
    dialogoAtaqueArsenal.showModal();
    void prepararAlvosArsenal(pendente, cobertura, explosao);
    if (cobertura || dano) return;
    getDoc(doc(db, 'fichas', fichaId, 'inspiracoes', 'tatica')).then(retrato => {
        if (ataqueArsenalPendente !== pendente || !dialogoAtaqueArsenal.open) return;
        pendente.inspirado = retrato.exists();
        atualizarResumoAtaqueArsenal();
    }).catch(erro => console.warn('Inspiração Tática:', erro));
}

async function executarAtaqueArsenal(id, opcoes, botaoOrigem) {
    const arma = armasFicha.find(item => item.id === id);
    if (!arma || executandoAtaqueArsenal || !fichaRegrasEditavel() || !usuarioAtual) return;
    const autor = usuarioAtual;
    const fichaId = fichaAtualId;
    const ehMestre = modoAcesso === 'mestre';
    const statusArsenal = document.getElementById('arsenal-ataque-status');
    const retorno = dialogoAtaqueArsenal.open ? document.getElementById('ataque-arsenal-retorno') : statusArsenal;
    statusArsenal.textContent = '';
    const confirmar = formAtaqueArsenal.querySelector('[type="submit"]');
    retorno.textContent = '';
    if (cliqueFichaEmCurso) cliqueFichaEmCurso.somExistente = true;
    executandoAtaqueArsenal = confirmar.disabled = true;
    atualizarBotoesAtaqueArsenal();
    let apresentouAnimacao = false;
    try {
        if (salvandoEmProgresso) throw new Error('Aguarde a ficha terminar de salvar e tente de novo.');
        const registro = {
            remetenteUid: autor.uid,
            remetenteNome: (ehMestre ? 'Mestre' : autor.displayName || autor.email?.split('@')[0] || 'Jogador').slice(0, 80),
            visibilidade: opcoes.visibilidade || 'privada',
            allowedUids: [autor.uid],
            criadoEm: serverTimestamp(), fechada: false, fechadaEm: null, fechadaPor: null
        };
        const dado = opcoes.dano || opcoes.modo === 'cobertura' ? null : 1 + Math.floor(Math.random() * 100);
        const formulaDano = opcoes.dano && arma.ultimoAtaque?.rajada
            ? distribuirRajada(arma.ultimoAtaque.rajada, opcoes.alvos).formula
            : arma.ultimoAtaque?.explosao?.formula || arma.ultimoAtaque?.danoPendente;
        const dadosDano = opcoes.dano ? interpretarDanoArsenal(formulaDano) : null;
        const ref = doc(collection(db, 'rolagens'));
        const registrar = async () => {
            await salvarFicha({ silencioso: true, semAlerta: true, exigirGravacao: true });
            if (fichaId !== fichaAtualId || usuarioAtual !== autor) throw new Error('A ficha ativa mudou.');
            return gravarRolagem(ref, registro, fichaId, [], { arsenal: { arma, dado, dadosDano, ...opcoes } });
        };
        if (dado !== null || dadosDano) {
            apresentouAnimacao = dialogoAtaqueArsenal.open;
            if (apresentouAnimacao) dialogoAtaqueArsenal.close();
            const animacao = rolagemIniciarLocal(ref, { ...registro,
                expressao: dadosDano?.formula || '1d100', dados: dadosDano?.dados || [dado], teste: !dadosDano
            }, fichaId);
            await rolagemConfirmarNoServidor(animacao, registrar);
            if (apresentouAnimacao) ataqueArsenalPendente = null;
        } else {
            await registrar();
            if (usuarioAtual !== autor || fichaAtualId !== fichaId) return;
            if (dialogoAtaqueArsenal.open) dialogoAtaqueArsenal.close();
            statusArsenal.textContent = 'Tiro de Cobertura registrado no histórico da ficha.';
        }
    } catch (erro) {
        if (usuarioAtual !== autor || fichaAtualId !== fichaId) return;
        if (apresentouAnimacao && ataqueArsenalPendente && !dialogoAtaqueArsenal.open) dialogoAtaqueArsenal.showModal();
        retorno.textContent = erro.message || 'Não foi possível rolar os dados.';
        if (opcoes.dano && !dialogoAtaqueArsenal.open) botaoOrigem?.focus();
    } finally {
        executandoAtaqueArsenal = confirmar.disabled = false;
        atualizarBotoesAtaqueArsenal();
    }
}

formAtaqueArsenal.elements.ajuste.addEventListener('input', atualizarResumoAtaqueArsenal);
formAtaqueArsenal.elements.alvoPressionado.addEventListener('change', atualizarResumoAtaqueArsenal);
function campoInimigoArsenal() {
    const campo = formAtaqueArsenal.elements.inimigo;
    const id = formAtaqueArsenal.elements.inimigoFicha.value;
    const externo = id === 'externo';
    campo.parentElement.hidden = campo.disabled = !externo;
    campo.required = externo;
    for (const aliado of document.querySelectorAll('#aliados-cobertura input')) {
        aliado.disabled = aliado.value === id;
        if (aliado.disabled) aliado.checked = false;
    }
}
formAtaqueArsenal.elements.inimigoFicha.addEventListener('change', campoInimigoArsenal);
document.getElementById('alvos-rajada').addEventListener('input', atualizarResumoAtaqueArsenal);
document.getElementById('rajada-adicionar-alvo').addEventListener('click', adicionarAlvoRajada);
formAtaqueArsenal.querySelector('[data-ataque-cancelar]').onclick = () => {
    if (!executandoAtaqueArsenal) dialogoAtaqueArsenal.close();
};
dialogoAtaqueArsenal.addEventListener('cancel', evento => {
    if (executandoAtaqueArsenal) evento.preventDefault();
});
dialogoAtaqueArsenal.addEventListener('close', () => {
    if (dialogoAtaqueArsenal.open || (executandoAtaqueArsenal && ataqueArsenalPendente?.modo !== 'cobertura')) return;
    ataqueArsenalPendente?.botao.focus();
    ataqueArsenalPendente = null;
});
formAtaqueArsenal.addEventListener('submit', async evento => {
    evento.preventDefault();
    if (!ataqueArsenalPendente || !formAtaqueArsenal.reportValidity()) return;
    const { armaId, fichaId, autoria, botao, modo, combateId } = ataqueArsenalPendente;
    if (fichaId !== fichaAtualId || autoria !== usuarioAtual) {
        dialogoAtaqueArsenal.close();
        return;
    }
    const alvosExplosao = [...document.querySelectorAll('#alvos-explosao input:checked')].map(campo => campo.value);
    if (modo === 'dano-explosao' && (!alvosExplosao.length || !await confirmar('Aplicar o mesmo dano rolado aos PV dessas fichas?'))) {
        if (!alvosExplosao.length) document.getElementById('ataque-arsenal-retorno').textContent = 'Selecione as fichas atingidas na área.';
        return;
    }
    void executarAtaqueArsenal(armaId, {
        modo,
        combateId,
        chanceExibida: ataqueArsenalPendente.chanceExibida,
        vezCorrida: ataqueArsenalPendente.vezCorrida,
        dano: modo === 'dano-rajada' || modo === 'dano-explosao',
        alvos: modo === 'dano-rajada' ? lerAlvosRajada() : [],
        alvosExplosao,
        alvoPressionado: formAtaqueArsenal.elements.alvoPressionado.disabled ? '' : formAtaqueArsenal.elements.alvoPressionado.value,
        aliados: [...document.querySelectorAll('#aliados-cobertura input:checked')].map(campo => campo.value),
        inimigoFicha: formAtaqueArsenal.elements.inimigoFicha.value,
        inimigo: formAtaqueArsenal.elements.inimigo.value,
        extra: Number(formAtaqueArsenal.elements.ajuste.value),
        visibilidade: formAtaqueArsenal.elements.visibilidade.value
    }, botao);
});

document.getElementById('adicionar-arma-ficha')?.addEventListener('click', adicionarArmaNaFicha);
document.getElementById('arma-modal-salvar')?.addEventListener('click', salvarArmaDoModal);
document.getElementById('arma-modal-cancelar')?.addEventListener('click', fecharModalArmaFicha);
document.querySelectorAll('[data-fecha-modal-arma]').forEach(botao => botao.addEventListener('click', fecharModalArmaFicha));
document.getElementById('arma-modal-tipo')?.addEventListener('change', () => { atualizarModalArmaTipo(); atualizarModelosArsenal(); });
document.getElementById('arma-modal-familia').addEventListener('change', () => {
    atualizarModelosArsenal();
    const modelos = document.getElementById('arma-modal-modelo');
    if (modelos.options.length === 2) {
        modelos.selectedIndex = 1;
        sugerirModeloArsenal();
    }
});
document.getElementById('arma-modal-modelo').addEventListener('change', sugerirModeloArsenal);
document.getElementById('arma-modal-usa-municao')?.addEventListener('change', () => { atualizarModalArmaTipo(); atualizarModalArmaMunicao(); });
botaoIniciarCombate.onclick = () => mudarCombateArsenal(true);
botaoEncerrarCombate.onclick = () => {
    encerramentoPendente = combateArsenal.id;
    erroCombate.textContent = '';
    renderizarEtapaCombate();
    cancelarFim.focus();
};
cancelarFim.onclick = () => {
    encerramentoPendente = null;
    renderizarEtapaCombate();
    botaoEncerrarCombate.focus();
};
document.getElementById('gm-fim-confirmar').onclick = () => mudarCombateArsenal(false);
document.getElementById('arma-modal-municao-menos')?.addEventListener('click', () => ajustarMunicaoNoModal(-1));
document.getElementById('arma-modal-municao-mais')?.addEventListener('click', () => ajustarMunicaoNoModal(1));
document.getElementById('arma-modal-municao')?.addEventListener('input', atualizarModalArmaMunicao);
document.getElementById('arma-modal-municao')?.addEventListener('change', limitarMunicaoModal);
document.getElementById('arma-modal-capacidade')?.addEventListener('input', atualizarModalArmaMunicao);
document.getElementById('arma-modal-capacidade')?.addEventListener('change', limitarMunicaoModal);
document.getElementById('modal-arma-ficha')?.addEventListener('click', evento => {
    if (evento.target.id === 'modal-arma-ficha') fecharModalArmaFicha();
});
document.addEventListener('keydown', evento => {
    if (evento.key === 'Escape' && !document.getElementById('modal-arma-ficha')?.classList.contains('hidden')) fecharModalArmaFicha();
});

document.getElementById('rolagem-privacidade-mestre')
    ?.addEventListener('change', rolagemAtualizarPrivacidadeMestre);

document.getElementById('rolagem-filtro-mestre')
    ?.addEventListener('change', rolagemAtualizarLista);

document.getElementById('rolagem-executar-mestre')
    ?.addEventListener('click', () => rolagemExecutar(true));

document.getElementById('rolagem-executar-jogador')
    ?.addEventListener('click', () => rolagemExecutar(false));

document.addEventListener('click', rolagemAbrirModalAtributo);

const ajudasDeTeste = ['esquiva', 'defesa'].map(teste => {
    const painel = document.getElementById('ajuda-' + teste);
    const resumo = painel.querySelector('summary');
    const fechar = () => {
        painel.open = false;
        resumo.focus();
    };
    document.getElementById('fechar-ajuda-' + teste).addEventListener('click', fechar);
    return { painel, fechar };
});
document.addEventListener('click', evento => {
    for (const { painel } of ajudasDeTeste) {
        if (painel.open && !painel.contains(evento.target)) painel.open = false;
    }
});
document.addEventListener('keydown', evento => {
    if (evento.key !== 'Escape') return;
    for (const { painel, fechar } of ajudasDeTeste) {
        if (painel.open) fechar();
    }
});
document.getElementById('rolagem-atributo-confirmar')
    ?.addEventListener('click', rolagemConfirmarModalAtributo);
document.getElementById('rolagem-atributo-fechar')
    ?.addEventListener('click', rolagemFecharModalAtributo);
document.getElementById('rolagem-atributo-cancelar')
    ?.addEventListener('click', rolagemFecharModalAtributo);

document.getElementById('rolagem-fechar')?.addEventListener('click', () => {
    tocarSom(document.getElementById('area-ficha')?.matches(':not(.hidden)') ? audioBotaoFicha : somCliqueCentral);
    rolagemFecharAnimacao();
});

document.getElementById('comm-selecionar-rolagens')?.addEventListener('click', () => {
    const caixas = [...document.querySelectorAll('#rolagem-master-historico .comm-rolagem-checkbox')];
    const todasMarcadas = caixas.length > 0 && caixas.every(el => el.checked);
    caixas.forEach(el => el.checked = !todasMarcadas);
    rolagemAtualizarContadorExclusao();
});

document.getElementById('comm-excluir-rolagens')?.addEventListener('click', rolagemExcluirSelecionadas);

rolagemAtualizarDestinatariosMestre();

const walkieArea = document.getElementById('walkie-area');
const walkieAreaHome = document.getElementById('walkie-area-home');
const walkieDesktopSlot = document.getElementById('walkie-desktop-slot');
const walkieDesktopQuery = window.matchMedia('(min-width: 1024px)');

function atualizarPosicaoRadio() {
    if (!walkieArea || !walkieAreaHome || !walkieDesktopSlot) return;
    const desktop = walkieDesktopQuery.matches;
    const destino = desktop ? walkieDesktopSlot : walkieAreaHome;
    if (walkieArea.parentElement !== destino) destino.appendChild(walkieArea);
    walkieArea.classList.toggle('walkie-desktop-layout', desktop);
}

atualizarPosicaoRadio();
walkieDesktopQuery.addEventListener?.('change', atualizarPosicaoRadio);

const somLuz = somDaSessao('./sinal-estacao.wav');
somLuz.volume = .4;
const somAtalhoCentral = somDaSessao('./alavanca-metal.wav');
somAtalhoCentral.volume = 0.65;
function tocarSomAtalhoCentral() {
    if (modoLeve()) return;
    try {
        somAtalhoCentral.currentTime = 0;
        const reproducao = somAtalhoCentral.play();
        if (reproducao?.catch) reproducao.catch(erro => console.warn('Som do console indisponível:', erro));
    } catch (erro) {
        console.warn('Som do console indisponível:', erro);
    }
}

const somCliqueCentral = new Audio('./clique-metal.wav');
somCliqueCentral.preload = 'auto';
sonsCliqueInterface.add(somCliqueCentral);

// COMPLETO: botões das telas de rádio e do modal do relógio sempre com o
// clique padrão do sistema, respeitando volume/mudo. Captura no documento
// cobre controles criados depois, fora do Painel (o modal do relógio fica no
// corpo da página) e os que param a propagação; a marca evita duplicar.
document.addEventListener('click', evento => {
    if (!evento.isTrusted || modoLeve()) return;
    const controle = evento.target.closest?.(
        '#gm-radio-mestre :is(button, [role="slider"], [role="switch"]), ' +
        '#gm-painel-radio-ao-vivo :is(button, [role="button"]), ' +
        '#trilha-console-mestre button, #trilha-jogador button, ' +
        '#relogio-modal :is(button, input[type="checkbox"], input[type="time"])');
    if (!controle || controle.matches(':disabled, [aria-disabled="true"]')) return;
    evento.cliquePadraoTocou = true;
    cliqueCentralEmCurso = true;
    setTimeout(() => { cliqueCentralEmCurso = false; }, 0);
    tocarSom(controle.closest('#dashboard-mestre, #relogio-modal') ? somCliqueCentral : audioBotaoFicha);
}, { capture: true });

document.getElementById('dashboard-mestre')?.addEventListener('click', evento => {
    if (modoLeve() || evento.cliquePadraoTocou) return;
    // O clique que escolhe LEVE já entra no padrão novo: sem som.
    if (evento.target.closest?.('.modo-opcoes [data-modo="leve"]')) return;
    if (!evento.isTrusted || evento.target.closest?.('.gm-dock-lever')) return;
    if (!evento.target.closest?.('button, summary, input[type="checkbox"], input[type="radio"], select, a[href], [role="button"]')) return;
    const rotulo = evento.target.closest?.('label');
    // O controle associado ao rótulo recebe seu próprio clique.
    if (rotulo?.control && evento.target !== rotulo.control) return;
    cliqueCentralEmCurso = true;
    setTimeout(() => { cliqueCentralEmCurso = false; }, 0);
    // Um único efeito mecânico por ação. O sorteio conserva o som de dados.
    if (evento.target.closest('[onclick^="gerarLoot"], #municao-gerar button')) return;
    if (evento.target.closest('[role="switch"]')) tocarSomAtalhoCentral();
    else tocarSom(somCliqueCentral);
}, { capture: true });

function configurarNavegacaoCentralMestre() {
    const central = document.getElementById('dashboard-mestre');
    const visao = central?.querySelector('#gm-painel-visao');
    const titulo = central?.querySelector('#gm-visao-titulo');
    const voltar = central?.querySelector('#gm-voltar-visao');
    if (!visao || !titulo || !voltar) return;

    const paineis = Array.from(central.querySelectorAll('.gm-tab-panel'));
    const atalhos = Array.from(central.querySelectorAll('[data-gm-open][aria-controls]'));
    let ultimoAtalho = null;
    function mostrarPainel(destino, animar = true, atualizarEndereco = true) {
        if (atualizarEndereco) {
            const url = new URL(window.location.href);
            url.searchParams.delete('comunicacao');
            if (destino === visao) url.searchParams.delete('painel');
            else url.searchParams.set('painel', destino.id.replace(/^gm-painel-/, ''));
            if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url);
        }
        for (const painel of paineis) painel.hidden = painel !== destino;
        if (destino.id === 'gm-painel-comunicacao') radioMestre?.silenciarAlerta();
        titulo.hidden = destino !== visao;
        voltar.hidden = destino === visao;
        central.dataset.activePanel = destino.id;
        if (destino.id === 'gm-painel-loot') atualizarCotaMestre();
        if (destino.id === 'gm-painel-radio-ao-vivo') radioAoVivoMestre?.abrir();
        for (const atalho of atalhos) {
            const ativo = atalho.getAttribute('aria-controls') === destino.id;
            atalho.setAttribute('aria-pressed', String(ativo));
            atalho.classList.toggle('is-active', ativo);
        }
        const status = central.querySelector('[data-gm-dock-status]');
        const atalhoAtivo = atalhos.find(botao => !botao.classList.contains('rc-dados') && botao.getAttribute('aria-controls') === destino.id);
        const rotulo = atalhoAtivo?.querySelector('strong')?.textContent?.trim()
            || atalhoAtivo?.innerText?.trim().split('\n')[0]
            || (destino === visao ? 'Visão geral' : 'Seção');
        if (status) status.textContent = `Sistema ativo · ${rotulo}`;
        if (animar) {
            destino.classList.remove('gm-panel-enter');
            void destino.offsetWidth;
            if (!modoLeve()) destino.classList.add('gm-panel-enter');
        }
    }

    for (const atalho of atalhos) {
        atalho.addEventListener('click', () => {
            const painel = paineis.find(item => item.id === atalho.getAttribute('aria-controls'));
            if (!painel) return;
            ultimoAtalho = atalho;
            mostrarPainel(painel);
            if (atalho.classList.contains('gm-dock-lever')) tocarSomAtalhoCentral();
            if (painel !== visao) {
                voltar.focus();
                voltar.scrollIntoView({ block: 'nearest' });
            }
        });
    }

    voltar.addEventListener('click', () => {
        mostrarPainel(visao);
        ultimoAtalho?.focus();
    });
    mostrarPainel(visao, false, false);
    return () => {
        const consulta = parametros();
        const secao = consulta.get('comunicacao') === '1' ? 'comunicacao' : consulta.get('painel');
        const destino = paineis.find(painel => painel.id === 'gm-painel-' + secao) || visao;
        mostrarPainel(destino, false);
    };
}

function configurarControlesDockMestre() {
    const central = document.getElementById('dashboard-mestre');
    if (!central) return;
    const tamanho = central.querySelector('#gm-dock-tamanho-texto');
    const saida = central.querySelector('output[for="gm-dock-tamanho-texto"]');
    const modos = [...central.querySelectorAll('input[name="gm-dock-alertas"]')];
    const chave = 'central-mestre-controles';
    let preferencias;
    try {
        preferencias = JSON.parse(localStorage.getItem(chave));
    } catch {
        // Os controles continuam funcionando na página com o armazenamento indisponível.
    }

    if (tamanho && saida && modos.length) {
        const tamanhoSalvo = Number(preferencias?.tamanho);
        if (tamanhoSalvo >= Number(tamanho.min) && tamanhoSalvo <= Number(tamanho.max)) {
            tamanho.value = String(tamanhoSalvo);
        }
        const modoSalvo = modos.find(modo => modo.value === preferencias?.alertas);
        if (modoSalvo) modoSalvo.checked = true;

        const aplicar = (salvar) => {
            const valor = Number(tamanho.value);
            const alertas = modos.find(modo => modo.checked)?.value || 'todos';
            saida.value = valor + '%';
            tamanho.setAttribute('aria-valuetext', saida.value);
            central.style.setProperty('--gm-escala-texto', String(valor / 100));
            central.toggleAttribute('data-gm-texto-ampliado', valor > 100);
            central.dataset.gmAlertas = alertas;
            if (salvar) {
                try { localStorage.setItem(chave, JSON.stringify({ tamanho: valor, alertas })); }
                catch { /* A preferência já foi aplicada nesta página. */ }
            }
        };
        tamanho.addEventListener('input', () => aplicar(false));
        tamanho.addEventListener('change', () => aplicar(true));
        for (const modo of modos) modo.addEventListener('change', () => aplicar(true));
        aplicar(false);
    }

    const botaoSom = central.querySelector('#gm-dock-radio-power');
    const controleSom = central.querySelector('#gm-radio-mestre [data-radio-som]');
    if (botaoSom && controleSom) {
        const espelharEstado = () => {
            const ativo = controleSom.getAttribute('aria-checked') === 'true';
            botaoSom.setAttribute('aria-checked', String(ativo));
            botaoSom.classList.toggle('is-on', ativo);
        };
        botaoSom.addEventListener('click', () => {
            controleSom.click();
            espelharEstado();
        });
        new MutationObserver(espelharEstado).observe(controleSom, { attributes: true, attributeFilter: ['aria-checked'] });
        espelharEstado();
    }
}

const radioCampanha = instalarRadioCampanha(document.getElementById('gm-radio-mestre'));
const chaveVolumeSistema = 'gm-volume-sistema-v1';
const canaisVolumeSistema = [
    ['cliques', 'Cliques do painel', [somCliqueCentral]],
    ['luzes', 'Sinal da vez', [somLuz]],
    ['sintonia', 'Giro e chiado do rádio', []],
    ['alavancas', 'Alavancas', [somAtalhoCentral]],
    ['cliques-ficha', 'Cliques das fichas', [audioClique]],
    ['dados', 'Rolagem de dados', sonsDados],
    ['sobrevivencia','Pontos de Vida, Fome, Sede e Cansaço',[...sonsSobrevivencia, somCoracaoPV]],
    ['teclas', 'Teclas', [audioTecla]],
    ['alerta-radio', 'Alerta do rádio', []],
    ['mensagem-radio', 'Mensagem recebida', []],
    ['salvar-manual', 'Salvamento manual', [audioSalvarManual]],
    ['verificar-acesso', 'Verificação de acesso', [audioVerificacaoAcesso]],
    ['entrar-painel', 'Entrada do painel', [audioEntrarPainel]],
    ['sair-painel', 'Saída do painel', [audioSairPainel]],
    ['entrar-ficha', 'Entrada da ficha', [audioEntrarFicha]],
    ['sair-ficha', 'Saída da ficha', [audioSairFicha]],
    ['cancelar-item', 'Cancelar item', [audioCancelarItem]]
];
const volumesOriginaisSistema = new Map(canaisVolumeSistema.flatMap(([, , sons]) =>
    sons.filter(Boolean).map(audio => [audio, audio.volume])));
let preferenciasVolumeSistema = {};
try {
    preferenciasVolumeSistema = JSON.parse(localStorage.getItem(chaveVolumeSistema)) || {};
} catch {}

function volumeCanalSistema(chave, ativos) {
    const sons = canaisVolumeSistema.find(([id]) => id === chave)[2];
    const original = Math.round((volumesOriginaisSistema.get(sons[0]) ?? 1) * 100);
    const preferencia = ativos || chave === 'dados' || chave === 'sobrevivencia' ? preferenciasVolumeSistema[chave] : null;
    const nivel = Number(preferencia?.nivel ?? original);
    return {
        nivel: Number.isFinite(nivel) ? Math.min(100, Math.max(0, nivel)) : original,
        mudo: preferencia?.mudo === true
    };
}

function aplicarVolumeSistema(ativos) {
    for (const [chave, , sons] of canaisVolumeSistema) {
        const { nivel, mudo } = volumeCanalSistema(chave, ativos);
        for (const audio of sons.filter(Boolean)) {
            audio.volume = nivel / 100;
            audio.muted = mudo || nivel === 0;
        }
    }
    const fator = chave => {
        const { nivel, mudo } = volumeCanalSistema(chave, ativos);
        return mudo ? 0 : nivel / 100;
    };
    radioCampanha.volume(ativos ? fator('sintonia') : 0);
    radioMestre?.ajustarVolumesSistema(fator('alerta-radio'), fator('mensagem-radio'));
}

function configurarVolumeSistema() {
    const lista = document.querySelector('[data-volume-sistema-lista]');
    lista.replaceChildren();
    for (const [chave, titulo] of canaisVolumeSistema) {
        const linha = document.createElement('div');
        const id = 'gm-volume-sistema-' + chave;
        linha.className = 'gm-volume-sistema-canal';
        linha.innerHTML = '<label for="' + id + '">' + titulo + '</label>' +
            '<output for="' + id + '"></output>' +
            '<input id="' + id + '" type="range" min="0" max="100">' +
            '<button type="button" aria-label="Mudo: ' + titulo + '">Mudo</button>';
        const slider = linha.querySelector('input');
        const botao = linha.querySelector('button');
        const estado = volumeCanalSistema(chave, true);
        slider.value = estado.nivel;

        function atualizarExibicao() {
            linha.querySelector('output').value = estado.nivel + '%';
            botao.setAttribute('aria-pressed', String(estado.mudo));
            if (chave === 'dados') {
                volumeDados.value = estado.nivel;
                mudoDados.setAttribute('aria-pressed', String(estado.mudo));
                document.getElementById('rolagem-ondas').setAttribute('d',
                    estado.mudo || !estado.nivel ? 'M16 9l6 6m0-6l-6 6' : 'M16 8q4 4 0 8M19 5q7 7 0 14');
            }
        }

        function salvar() {
            document.getElementById('gm-volume-sistema-status').textContent = '';
            preferenciasVolumeSistema[chave] = { ...estado };
            try { localStorage.setItem(chaveVolumeSistema, JSON.stringify(preferenciasVolumeSistema)); } catch {}
            atualizarExibicao();
            aplicarVolumeSistema(commEhMestre());
        }

        slider.addEventListener('input', () => {
            estado.nivel = Number(slider.value);
            salvar();
        });
        botao.addEventListener('click', () => {
            estado.mudo = !estado.mudo;
            salvar();
        });
        if (chave === 'dados') {
            volumeDados.oninput = () => {
                estado.nivel = Number(volumeDados.value);
                estado.mudo = false;
                slider.value = estado.nivel;
                salvar();
            };
            mudoDados.onclick = () => {
                estado.mudo = !estado.mudo;
                salvar();
            };
        }
        atualizarExibicao();
        lista.append(linha);
    }
}

const mudoDados = document.getElementById('rolagem-mudo');
const volumeDados = document.getElementById('rolagem-volume');
configurarVolumeSistema();
const volumeInicialDados = volumeCanalSistema('dados', true);
for (const audio of sonsDados) {
    audio.volume = volumeInicialDados.nivel / 100;
    audio.muted = volumeInicialDados.mudo || !volumeInicialDados.nivel;
}
document.getElementById('gm-restaurar-volume-sistema').addEventListener('click', () => {
    preferenciasVolumeSistema = {};
    try { localStorage.removeItem(chaveVolumeSistema); } catch {}
    aplicarVolumeSistema(commEhMestre());
    configurarVolumeSistema();
    document.getElementById('gm-volume-sistema-status').textContent = 'Volumes padrão restaurados.';
});
const restaurarPainelCentralMestre = configurarNavegacaoCentralMestre();
configurarControlesDockMestre();

function atualizarContagemPedidosCentral(tipo, quantidade) {
    const status = document.getElementById('gm-status-pedidos');
    const selo = document.querySelector('#gm-painel-visao [data-gm-count]');
    if (!status || !selo) return;

    const contador = document.querySelector('[data-contagem="' + tipo + '"]');
    if (contador) {
        contador.hidden = quantidade === 0;
        contador.textContent = quantidade ? String(quantidade) : '';
        contador.setAttribute('aria-label', quantidade + (quantidade === 1 ? ' pendente' : ' pendentes'));
        contador.closest('.gm-caixa-compacta').toggleAttribute('data-pendente', quantidade > 0);
    }
    status.dataset[tipo] = String(quantidade);
    const acessos = status.dataset.acessos;
    const transferencias = status.dataset.transferencias;
    const total = Number(acessos || 0) + Number(transferencias || 0);
    selo.hidden = total === 0;
    selo.textContent = String(total);
    const central = status.closest('#dashboard-mestre');
    central?.toggleAttribute('data-gm-pedidos-pendentes', total > 0);
    const atalho = central?.querySelector('.gm-dock-lever[data-gm-open="pedidos"]');
    if (atalho) {
        const rotulo = total === 1 ? 'Pedidos, 1 pendente' : 'Pedidos, ' + total + ' pendentes';
        if (total > 0) atalho.setAttribute('aria-label', rotulo);
        else atalho.removeAttribute('aria-label');
    }
    if (total > 0) {
        status.textContent = total === 1 ? '1 pedido pendente' : total + ' pedidos pendentes';
    } else if (acessos !== undefined && transferencias !== undefined) {
        status.textContent = 'Nenhum pedido pendente';
    }
}

// A mesma ação atende à ficha e à aba Iniciativa, sem duplicar campos de Defesa.
const painelVez = document.getElementById('ficha-iniciativa');
const armaVez = document.getElementById('arma-combate');
function renderizarAtaqueCombate() {
    const seletor = document.getElementById('arma-combate');
    const painel = document.getElementById('ataque-combate');
    if (!seletor || !combateArsenalAtivo()) return;
    const armas = armasFicha.map(arma => [arma.id, (arma.nome || 'Sem nome') +
        (arma.usaMunicao ? ' · ' + arma.municao + '/' + arma.capacidade : '')]);
    const assinatura = JSON.stringify(armas);
    if (assinatura !== seletor.dataset.armas) {
        const anterior = seletor.value;
        seletor.replaceChildren(...armas.map(([id, nome]) => new Option(nome, id, false, anterior === id)));
        seletor.dataset.armas = assinatura;
    }
    seletor.hidden = !armas.length;
    document.getElementById('sem-arma').hidden = Boolean(armas.length);
    const arma = armasFicha.find(item => item.id === seletor.value);
    if (!arma) {
        painel.replaceChildren();
        delete painel.dataset.arma;
    } else if (painel.dataset.arma !== arma.id) {
        painel.dataset.arma = arma.id;
        painel.replaceChildren(criarAreaAtaqueArsenal(arma, false));
    } else atualizarAreaAtaqueArsenal(arma, painel.firstElementChild);
}
armaVez.onchange = renderizarAtaqueCombate;
const defesas = ['teste-esquiva-ficha', 'teste-defesa-ficha'].map(id => {
    const bloco = document.getElementById(id);
    const lugar = document.createComment(id);
    bloco.before(lugar);
    return { bloco, lugar };
});
function sincronizarAcoes() {
    const ativo = !painelVez.hidden && !document.getElementById('abrigo-iniciativa').hidden;
    for (const item of defesas) {
        if (ativo && item.lugar.parentNode === item.bloco.parentNode) {
            item.aberto = item.bloco.open;
            document.getElementById('defesas-combate').append(item.bloco);
            item.bloco.open = true;
        } else if (!ativo && item.lugar.parentNode !== item.bloco.parentNode) {
            item.lugar.after(item.bloco);
            item.bloco.open = item.aberto;
        }
    }
    if (ativo) renderizarAtaqueCombate();
}
const observarVez = new MutationObserver(sincronizarAcoes);
for (const alvo of [painelVez, document.getElementById('abrigo-iniciativa')]) {
    observarVez.observe(alvo, { attributes:true, attributeFilter:['hidden'] });
}
const mensagemAtaque = document.getElementById('arsenal-ataque-status');
new MutationObserver(() => {
    document.getElementById('retorno-ataque').textContent = mensagemAtaque.textContent;
}).observe(mensagemAtaque, { childList:true, subtree:true, characterData:true });
instalarAjuda();

const alavancasSimples = (navigator.deviceMemory || 8) <= 2 || (navigator.hardwareConcurrency || 8) <= 2 ||
    !CSS.supports('transform-style', 'preserve-3d');
acompanharDesempenho(leve => {
    document.documentElement.classList.toggle('simples', leve || alavancasSimples);
    if (leve) document.querySelectorAll('.gm-panel-enter').forEach(painel => painel.classList.remove('gm-panel-enter'));
    if (leve && rolagemAnimacaoAtual) {
        rolagemLimparDados3D();
        void rolagemExibirRepouso(document.getElementById('rolagem-dados-animacao'), rolagemAnimacaoAtual);
    }
});
if ('IntersectionObserver' in window) {
    const visibilidade = new IntersectionObserver(itens => {
        for (const item of itens) item.target.classList.toggle('em-tela', item.isIntersecting);
    });
    document.querySelectorAll('.gm-dock-lever, .gm-radio').forEach(elemento => visibilidade.observe(elemento));
}
