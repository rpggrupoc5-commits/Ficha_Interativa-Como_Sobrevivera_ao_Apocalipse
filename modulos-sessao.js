// Somente dependências da ficha e da Central. O login não monta esses controles.
import './walk-talk-radio.js?v=historia-vidro-1';
export { ALERTA, RESPOSTA, registroAlerta, novoAlerta, criarPainelAlertas, criarAlertaFicha } from './alertas.js';
export { criarSoundPads, registroAmbiente, GRUPO_AMBIENTE, RECIBO } from './soundpads.js?v=desempenho-1';
export { criarReferenciasDeImagem, aguardaImagem, confirmarImagens } from './imagens-itens.js?v=1';
export { configurarMunicoes } from './painel-municoes.js?v=alinhamento-municao-1';
export { configurarArmaduras } from './painel-armaduras.js?v=armaduras-personalizadas-1';
export { confirmar } from './confirmar.js';
export { avisar, limparAvisos, somTeste } from './acoes-avisos.js?v=dados-sem-verde-1';
export { resumirVez, chaveDaVez, validarEtapa, avisoDaVez } from './turnos.js';
export { instalarAjuda, prepararAjudas, instalarAjudaSaude, instalarAjudaFerimentos, instalarAjudaCondicao } from './ajuda-interface.js?v=historia-vidro-1';
export { criarDialogoTeste, criarAlertaRadio } from './testes-emboscada.js?v=avisos-1';
export { iniciativa, iniciativaDoGrupo, detectarPerigo, criarCombateDeIniciativa, inscreverIniciativa, iniciarRodada, avancarVez, adiarVez, registrarDesempateDaVez, custoMovimentacao, reporMovimentacaoDaRodada, gravarOrdemDeIniciativa, lerOrdemDeIniciativa } from './regras-iniciativa.js?v=1';
export { FAMILIAS_ARSENAL, MODELOS_ARMA, ajusteTreinamentoAtaque, validarRecursosAtaque, especialArsenal, perfilJogadaArsenal, distribuirRajada, modeloArsenal, normalizarTipoMunicao, faltasTabelaArsenal, usosArmaTurno, planejarAtaqueArsenal, planejarRecargaArsenal, custoRecargaArsenal, planejarAjusteMunicao, reservaArsenal, interpretarDanoArsenal, adicionarCobertura, penalidadeCobertura } from './regras-ataque-arsenal.js?v=municoes';
export { diferencasDaColecao, mesclarColecaoFicha } from './sincronizacao-ficha.js?v=1';
export { areaProtecao, efeitosDasProtecoes, pesoDasProtecoes, pontosMovimentoRestantes, calcularPPDepoisDoDano, resolverTesteDefesa, itemCorrespondeAProtecao, CAMPOS_INVENTARIO_PROTECAO, entradaProtecaoGerenciada, planejarPosicaoProtecao } from './regras-defesa.js?v=armaduras-personalizadas-1';
export { configurarPainelProtecoes, obterImagemReferenciaProtecao } from './painel-protecoes.js?v=corrida-2';
export { custoTalento, validarCompraTalento, removerRegistroTalento, efeitosPermanentesTalentos, saldoPontosTalento, migrarTalentosProtecao, TALENTO_DEFESA_APRIMORADA } from './regras-talentos.js?v=talentos-1';
export { iniciarCorrida, corridaAtiva, descontarDaCorrida, finalizarCorrida, recalcularCorrida, saldoParaAcao, estimarAtaque, gastoInspiracao, ajusteCorrendo, marcaDaVez, conferirVez, AVISO_VEZ_PASSOU, motivoAtaqueCorrendo, motivoIniciarCorrida, quadradosDaCorrida, PENALIDADE_ATAQUE_CORRENDO } from './regras-corrida.js?v=corrida-2';
export { configurarPainelTalentos, configurarTabelaTalentos, ocupacaoTabelaTalentos, configurarEditorTalentoManual } from './painel-talentos.js?v=desempenho-1';
export { criarPainelMedicina, resolverTesteMedicina } from './painel-medicina.js?v=dados-branco-neve';
export { ATRIBUTOS_BASE, SAUDE_ID_VENENO, SAUDE_ID_DOENTE, estadoPontosVida,
    configuracaoEstadoSaude, ajustarEstadoSaude, calcularSaudeFicha } from './regras-saude.js?v=iniciativa-rodadas';
export { bancoDeItens } from './itens.js';
export { instalarWalkie } from './walkie.js?v=leve-cliques-1';
export { instalarRadioCampanha } from './radio-campanha.js?v=leve-cliques-1';
export { criarRadioMestre } from './radio-mestre.js?v=volume-sistema';
export { configurarCentralTrilhasMestre, configurarTrilhaJogador, ehRegistroDaTrilha, grupoTrilha, grupoConfirmacaoTrilha,
    GRUPO_PLAYLIST, grupoTitulosPlaylist, ID_AUDIO, idLinkDeMidia, FORMATOS_AUDIO, MAX_ARQUIVO_PADRAO, TAMANHO_PARTE, formatoAudio, limiteArquivoTrilha } from './trilhas-radio.js?v=historia-vidro-1';
export { cartaoArquivoDrive, codificarArquivoDrive, lerArquivoDrive } from './links-drives.js?v=4';
export { descreverLoot, imagemParaLoot, posicaoLivreCofre } from './loot-cofre.js?v=descricao-catalogo-v2';
export { TEMAS_DADOS, TEMA_DADOS_PADRAO, normalizarTemaDados, TIPOS_DE_DADOS, normalizarPerfilDados, coresDaRolagem } from './temas-dados.js?v=acabamentos-1';
export { gerarImagemApocalipse } from './gerador-imagem-ia.js?v=iluminacao-clara';
export { consultarCotaImagem, criarPainelExtraImagem, tempoParaTentar } from './cota-imagem-ui.js?v=controles-ficha';
export { configurarRadioAoVivoMestre, ehSinalRadioAoVivo, GRUPO_RADIO_AO_VIVO, LIMITE_OUVINTES_RADIO, validarEstacaoRadio } from './radio-ao-vivo.js?v=historia-vidro-1';

export { criarSobrevivencia } from './sobrevivencia-mesa.js?v=ajustar-perigo-1';
export { penalidades, penalidadeIniciativa } from './sobrevivencia.js?v=historia-vidro-1';
