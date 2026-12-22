import { planejarFaceEmRepouso } from './dados-3d.js?v=mesa-pc-5';
import { PASSO_MS, prepararLancamento, avancarLancamento } from './fisica-dados.js?v=mesa-pc-5';
import { criarMesaCanvas } from './mesa-canvas.js?v=painel-3';

const TEMPO_DE_LANCAMENTO = 1340;

function texturaDaSombra(THREE) {
    const canvas = typeof document === 'undefined' ? new OffscreenCanvas(64, 64) : document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const pincel = canvas.getContext('2d');
    const degradê = pincel.createRadialGradient(32, 32, 5, 32, 32, 32);
    degradê.addColorStop(0, 'rgba(0, 0, 0, .92)');
    degradê.addColorStop(0.55, 'rgba(0, 0, 0, .55)');
    degradê.addColorStop(1, 'rgba(0, 0, 0, 0)');
    pincel.fillStyle = degradê;
    pincel.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(canvas);
}

// Os dados saem da mesma mão. O lado e a inclinação mudam por lançamento,
// e cada sólido tem impulso e giro próprios. Reuse as amostras aleatórias
// do lançamento para que redimensionar a janela não mude a jogada.
function distribuirNaMesa(dados, largura, altura) {
    const quantidade = dados.length;
    const linhas = Math.min(quantidade, Math.max(quantidade >= 4 ? 2 : 1,
        Math.round(Math.sqrt(1.55 * quantidade * altura / largura))));
    const colunas = Math.ceil(quantidade / linhas);
    // Folga para os cantos, o salto na câmera inclinada e a separação inicial.
    const raio = Math.min(108, altura * 0.225, altura / (2.35 * linhas + 0.85),
        largura / (2.42 * colunas + 1.15));
    const lado = Math.cos(dados[0].entrada) < 0 ? -1 : 1;
    const angulo = Math.sin(dados[0].entrada) * 0.29;
    const espaco = largura - 2 * raio;
    for (const [i, dado] of dados.entries()) {
        const coluna = Math.floor(i / linhas);
        const fila = i % linhas;
        const nestaColuna = Math.min(linhas, quantidade - coluna * linhas);
        const variacao = Math.sin(dado.entrada * 3);
        dado.escala = raio / dado.raioExterno;
        dado.grupo.scale.setScalar(dado.escala);
        dado.colunaX = lado * (-espaco / 2 + raio * (0.56 + coluna * 2.48 + 0.36 * variacao));
        dado.linhaZ = raio * (0.54 + (fila - (nestaColuna - 1) / 2) * 2.35 + dado.posicaoEntrada * 0.84);
        dado.direcao = (lado < 0 ? Math.PI : 0) + angulo + dado.posicaoEntrada * 1.28;
        // Impulso proporcional à pista, com um limite para não atravessar
        // a mesa em poucos quadros. A física resolve os impactos e o atrito.
        dado.impulso = Math.min(espaco * 1.55, raio * 19) * dado.velocidade / 10;
    }
}

export function jogarDadosNaMesa(THREE, alvo, objetos, aoImpacto, painel = null) {
    // A projeção do celular mantém a câmera e as faces 3D sem inicializar WebGL no lançamento.
    const computador = Boolean(painel) || window.matchMedia('(pointer: fine)').matches;
    const renderizador = criarMesaCanvas(THREE, computador, painel?.canvas);
    const leve = globalThis.navigator?.deviceMemory <= 4 || globalThis.navigator?.hardwareConcurrency <= 4 ||
        (!painel && window.matchMedia('(pointer: coarse)').matches) || objetos.length > 12;
    // No computador, comece na qualidade que este aparelho já provou aguentar.
    // Assim a rolagem não nasce pesada para só aliviar no meio do giro.
    let qualidadeAprendida = 1;
    if (computador) {
        try {
            const guardada = Number(painel?.qualidade ?? globalThis.localStorage?.getItem('rolagem-qualidade-pc'));
            if (guardada >= 0.45 && guardada <= 1) qualidadeAprendida = guardada;
        } catch { /* sem armazenamento, usa o padrão */ }
    }
    let qualidade = computador ? Math.min(qualidadeAprendida, objetos.length >= 6 ? 0.85 : 1)
        : leve && window.devicePixelRatio > 1 ? 0.75 : 1;
    let impactoTocado = false;
    let primeiroImpacto = Infinity;

    const camara = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 6000);
    const inclinacao = 2 / Math.sqrt(5);
    camara.position.set(0, 1800, 900);
    camara.lookAt(0, 0, 0);

    const movimentoReduzido = !painel && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const intensidade = movimentoReduzido ? 0.22 : 1;
    const textura = texturaDaSombra(THREE);
    const geometria = new THREE.PlaneGeometry(2.3, 2.0);
    const dados = objetos.map((objeto, indice) => {
        const sombra = new THREE.Mesh(geometria, new THREE.MeshBasicMaterial({
            map: textura, transparent: true, depthWrite: false
        }));
        sombra.rotation.x = -Math.PI / 2;
        return {
            ...objeto, sombra, orientacao: new THREE.Quaternion(),
            entrada: Math.random() * 2 * Math.PI,
            velocidade: 7.6 + Math.random() * 5.5,
            posicaoEntrada: Math.random() - 0.5,
            forca: 0.7 + Math.random() * 0.6,
            giroVertical: (Math.random() < 0.5 ? -1 : 1) * (3 + Math.random() * 5),
            orientacaoInicial: new THREE.Quaternion().setFromEuler(new THREE.Euler(
                Math.random() * 2 * Math.PI, Math.random() * 2 * Math.PI, Math.random() * 2 * Math.PI
            )),
            atraso: (indice === 0 ? 0 : Math.random() * 130) * (movimentoReduzido ? 0.38 : 1),
            duracao: movimentoReduzido ? 460 : TEMPO_DE_LANCAMENTO + Math.random() * 360
        };
    });

    let largura = 0;
    let altura = 0;
    let tempo = 0;
    let quadro = 0;
    let lancamento;

    const ponto = new THREE.Vector3();
    const inclinacaoDaFace = new THREE.Quaternion();
    const eixoDeEspera = new THREE.Vector3(1, 0.45, 0.6).normalize();
    const giroDeEspera = new THREE.Quaternion();
    let ultimoQuadroPendente = null;
    const moverCamera = () => {
        const rolagem = painel ? painel.scroll : alvo.scrollTop;
        if (!painel) renderizador.canvas.style.transform = `translateY(${rolagem}px)`;
        const profundidade = rolagem / inclinacao;
        camara.position.z = 900 + profundidade;
        camara.lookAt(0, 0, profundidade);
    };

    // O custo de alta resolução só é pago uma vez, ao repousar.
    let pixelsX = 0, pixelsY = 0;
    const dimensionar = (repouso = false) => {
        const dpr = painel ? painel.dpr : window.devicePixelRatio || 1;
        // No computador o palco é largo: desenhar acima da resolução da tela
        // durante o giro só pesa e o navegador ainda reduz cada quadro.
        // Giro na densidade nativa com orçamento de pixels menor; ao pousar,
        // uma única pintura mais fina deixa os números nítidos sem serrilhado.
        const limite = computador ? (repouso ? 900000 : 420000) : repouso ? 1350000 : 950000;
        const giro = computador ? Math.min(dpr, 1.15)
            : qualidade * Math.min(Math.max(dpr, leve ? 1 : 1.25), 2);
        const escala = repouso
            ? computador ? THREE.MathUtils.clamp(dpr, 1.5, 2) : Math.max(2, Math.min(3, dpr))
            : giro;
        // Aplique os degraus depois do limite de pixels, inclusive em telas grandes.
        const base = Math.min(escala, Math.sqrt(limite / (largura * altura)));
        const densidade = computador && !repouso ? base * qualidade : base;
        const w = Math.max(1, Math.floor(largura * densidade)), h = Math.max(1, Math.floor(altura * densidade));
        if (w === pixelsX && h === pixelsY) return;
        // Degrau pequeno no meio do giro vira salto na tela; só redimensione
        // quando a mudança é de verdade (ou no pouso, para a leitura fina).
        if (!repouso && pixelsX && Math.abs(w - pixelsX) / pixelsX < 0.03 && Math.abs(h - pixelsY) / pixelsY < 0.03) return;
        pixelsX = w;
        pixelsY = h;
        renderizador.dimensionar(largura, altura, densidade);
    };

    let alturaTotal = 0;
    const medir = () => {
        const larguraAtual = painel ? painel.largura : alvo.clientWidth;
        const alturaAtual = painel ? painel.altura : alvo.clientHeight;
        if (!larguraAtual || !alturaAtual) return;
        if (larguraAtual === largura && alturaAtual === altura && alturaTotal === (painel ? painel.altura : alvo.scrollHeight)) return;
        if (larguraAtual !== largura || alturaAtual !== altura) {
            largura = larguraAtual;
            altura = alturaAtual;
            dimensionar();
            camara.left = -largura / 2;
            camara.right = largura / 2;
            camara.top = altura / 2;
            camara.bottom = -altura / 2;
            camara.updateProjectionMatrix();
        }
        moverCamera();
        alturaTotal = (painel ? painel.altura : alvo.scrollHeight);

        const arremesso = computador && !movimentoReduzido;
        if (arremesso) {
            distribuirNaMesa(dados, largura, altura);
        } else {
            // Distribui as origens sem depender do tamanho das legendas ou do scroll.
            const colunas = Math.min(dados.length, Math.max(1, Math.round(Math.sqrt(dados.length * largura / altura))));
            const linhas = Math.ceil(dados.length / colunas);
            const celulaX = largura / colunas;
            const celulaY = altura / linhas;
            let indice = 0;
            for (const dado of dados) {
                const caixa = dado.elemento.getBoundingClientRect();
                dado.escala = Math.min(Math.min(caixa.width, caixa.height) * 0.41,
                    (largura - 4) / (2 * dado.raioExterno),
                    (altura - 6) / (2.45 * dado.raioExterno + 0.56));
                dado.colunaX = 0;
                dado.linhaZ = 0;
                if (dados.length > 1) {
                    const fila = Math.floor(indice / colunas);
                    const n = Math.min(colunas, dados.length - fila * colunas);
                    dado.colunaX = (indice % colunas + 0.5 - n / 2) * celulaX;
                    dado.linhaZ = ((fila + 0.5) * celulaY - altura / 2) / inclinacao;
                    dado.escala = Math.min(dado.escala, celulaX * 0.35 / dado.raioExterno,
                        celulaY * 0.285 / dado.raioExterno);
                    indice++;
                }
                dado.grupo.scale.setScalar(dado.escala);
            }
        }

        const borda = arremesso ? 2 : 0;
        const limites = {
            esquerda: -largura / 2 + borda,
            direita: largura / 2 - borda,
            cima: -altura / (2 * inclinacao),
            baixo: altura / (2 * inclinacao)
        };
        const copia = dados.map(dado => ({
            ...dado, orientacao: new THREE.Quaternion(),
            desviarNoQuique: arremesso,
            entrada: arremesso ? dado.direcao : dado.entrada,
            velocidade: arremesso ? dado.impulso / dado.escala : dado.velocidade
        }));
        const previsao = prepararLancamento(THREE, copia, limites, intensidade);
        // Calcule a trajetória uma vez. Interpole entre amostras no relógio da tela.
        const trilhas = dados.map(() => new Float32Array(7 * 815));
        let amostra = 0;
        do {
            for (let i = 0; i < copia.length; i++) {
                const corpo = copia[i], trilha = trilhas[i], k = amostra * 7;
                trilha[k] = corpo.x;
                trilha[k+1] = corpo.z;
                trilha[k+2] = corpo.alturaFisica;
                corpo.orientacao.toArray(trilha, k+3);
            }
            if (copia.every(corpo => corpo.parouEm !== null)) break;
            avancarLancamento(previsao, ++amostra * PASSO_MS);
        } while (amostra < 814);
        lancamento = { trilhas, ultima: amostra };
        primeiroImpacto = Math.min(...dados.map(dado => dado.atraso + dado.duracao * 0.25));
        dados.forEach((dado, i) => {
            const previsto = previsao.dados[i];
            const plano = planejarFaceEmRepouso(THREE, dado, previsto.orientacao);
            dado.parouEm = previsto.parouEm ?? previsao.tempo;
            dado.simetria = plano.simetria;
            dado.ajuste = plano.ajuste;
            dado.fimDoAjuste = previsto.parouEm ?? previsao.tempo;
            dado.inicioDoAjuste = Math.max(dado.atraso,
                dado.fimDoAjuste - (movimentoReduzido ? 250 : 340));
        });

    };

    const desenhar = () => {
        if (!lancamento) return false;
        const instante = Math.min(tempo / PASSO_MS, lancamento.ultima);
        const atual = Math.floor(instante);
        const k = atual * 7, proximo = Math.min(atual + 1, lancamento.ultima) * 7;
        const t = instante - atual;
        if (!impactoTocado && tempo >= primeiroImpacto) {
            impactoTocado = true;
            aoImpacto?.();
        }
        const pendente = painel ? painel.pendente : alvo.classList.contains('rolagem-aguardando-confirmacao');
        if (pendente) ultimoQuadroPendente = tempo;
        // Só suaviza a saída se a resposta demorou a ponto de alcançar o pouso.
        let espera = pendente ? 1 : 0;
        if (!pendente && !movimentoReduzido && ultimoQuadroPendente !== null) {
            espera = 1 - THREE.MathUtils.smootherstep(tempo - ultimoQuadroPendente, 0, 160);
        }
        let emMovimento = false;

        for (let i = 0; i < dados.length; i++) {
            const dado = dados[i], trilha = lancamento.trilhas[i];
            const parou = tempo >= dado.fimDoAjuste;
            const repouso = THREE.MathUtils.smootherstep(tempo, dado.inicioDoAjuste, dado.fimDoAjuste);
            const girando = espera > 0 && ultimoQuadroPendente > dado.inicioDoAjuste;
            emMovimento ||= !parou || (girando && !movimentoReduzido);
            const entrou = tempo >= dado.atraso;
            dado.grupo.visible = entrou;
            dado.sombra.visible = entrou;
            if (!entrou) continue;

            const x = THREE.MathUtils.lerp(trilha[k], trilha[proximo], t);
            const z = THREE.MathUtils.lerp(trilha[k+1], trilha[proximo+1], t);
            const salto = THREE.MathUtils.lerp(trilha[k+2], trilha[proximo+2], t);
            dado.z = z;
            dado.orientacao.fromArray(trilha, k+3).slerp(inclinacaoDaFace.fromArray(trilha, proximo+3), t);
            inclinacaoDaFace.identity().slerp(dado.ajuste, repouso);
            dado.grupo.quaternion.copy(inclinacaoDaFace).multiply(dado.orientacao).multiply(dado.simetria);

            // Enquanto a mesa não confirmar, mantenha o sólido numerado em giro,
            // sem fixar a face vencedora. Não sorteia outro valor nem refaz a física.
            if (girando) {
                const decorrido = ultimoQuadroPendente - dado.inicioDoAjuste;
                const angulo = movimentoReduzido ? 0.72 * repouso : decorrido * 0.004 * Math.sign(dado.giroVertical);
                giroDeEspera.setFromAxisAngle(eixoDeEspera, angulo);
                inclinacaoDaFace.identity().slerp(giroDeEspera, espera);
                dado.grupo.quaternion.premultiply(inclinacaoDaFace);
            }

            let minimoY = Infinity;
            for (const apoio of dado.apoio) {
                minimoY = Math.min(minimoY, ponto.copy(apoio).applyQuaternion(dado.grupo.quaternion).y);
            }
            dado.grupo.position.set(x, salto - minimoY * dado.escala + 0.1, z);

            const alturaRelativa = salto / dado.escala;
            dado.sombra.position.set(x, 0, z);
            dado.sombra.scale.setScalar(dado.escala * (computador ? 1.35 : 1) * (1 + alturaRelativa * 0.26));
            dado.sombra.material.opacity = 0.68 / (1 + alturaRelativa * 1.3);
            dado.resultado.visible = parou && !pendente && !girando;
            dado.numeros.visible = !dado.resultado.visible;
        }
        const repouso = !pendente && !emMovimento;
        if (repouso) dimensionar(true);
        renderizador.renderizar(camara, dados, repouso);
        if (painel) {
            if (repouso && !painel.pousou) {
                painel.pousou = true;
                painel.aoPousar();
            }
        } else if (alvo.classList.contains('rolagem-em-movimento') !== emMovimento) {
            alvo.classList.toggle('rolagem-em-movimento', emMovimento);
        }
        return emMovimento;
    };

    const redimensionar = () => {
        if (encerrado || !visivel || (!painel && document.hidden)) return;
        const concluido = lancamento && (painel ? painel.pousou : !alvo.classList.contains('rolagem-em-movimento'));
        medir();
        if (concluido) tempo = Math.max(tempo, ...dados.map(dado => dado.fimDoAjuste));
        desenhar();
    };

    const rolarMesa = () => {
        moverCamera();
        desenhar();
    };

    const observador = painel || typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
        if (alvo.clientWidth !== largura || alvo.clientHeight !== altura) redimensionar();
    });
    const { canvas } = renderizador;
    let visivel = true, encerrado = false, anterior, lentos = 0, resfriamento = 0, custoMedio = 0;
    function animar(agora) {
        quadro = 0;
        if (encerrado || !visivel || (!painel && document.hidden)) return;
        const intervalo = Math.max(0, agora - (anterior ?? agora));
        anterior = agora;
        if (computador) {
            // A trajetória já foi calculada. Desenhe a amostra do instante
            // atual mesmo em quadros lentos. retomar() exclui o tempo oculto.
            tempo += intervalo;
            // Adapte pelo custo medido do desenho e pelo intervalo entre quadros.
            // Dois quadros pesados seguidos já aliviam, em degraus, até 45% da
            // densidade (cerca de 20% dos pixels); quadros alternados rápido/lento
            // não zeram a contagem, que era o furo da adaptação anterior.
            const pesado = intervalo > 26 || custoMedio > 13;
            lentos = pesado ? lentos + 1 : Math.max(0, lentos - 0.34);
            if (resfriamento > 0) resfriamento--;
            if (lentos >= 2 && resfriamento === 0 && qualidade > 0.45) {
                lentos = 0;
                resfriamento = 5;
                qualidade = Math.max(0.45, qualidade * 0.78);
                if (painel) painel.aoReduzir(qualidade);
                else try { globalThis.localStorage?.setItem('rolagem-qualidade-pc', String(qualidade)); } catch { /* segue sem guardar */ }
                dimensionar();
            }
        } else {
            // Preserve o ritmo e a adaptação da mesa no celular.
            if (intervalo > 32 && ++lentos === 5 && qualidade > 0.6) {
                qualidade *= 0.75;
                dimensionar();
            }
            tempo += Math.min(intervalo, 48);
        }
        const inicioDesenho = computador ? performance.now() : 0;
        const continua = desenhar();
        if (computador) {
            const custo = performance.now() - inicioDesenho;
            custoMedio = custoMedio ? custoMedio * 0.6 + custo * 0.4 : custo;
        }
        if (continua) quadro = requestAnimationFrame(animar);
    }
    function retomar() {
        cancelAnimationFrame(quadro);
        anterior = undefined;
        if (visivel && (painel || !document.hidden) && !encerrado) {
            medir();
            quadro = requestAnimationFrame(animar);
        }
    }
    const intersecao = painel || typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entrada]) => {
        if (visivel === entrada.isIntersecting) return;
        visivel = entrada.isIntersecting;
        retomar();
    });
    const liberar = () => {
        encerrado = true;
        cancelAnimationFrame(quadro);
        if (!painel) {
            intersecao?.disconnect();
            document.removeEventListener?.('visibilitychange', retomar);
            observador?.disconnect();
            alvo.removeEventListener('scroll', rolarMesa);
            window.removeEventListener('resize', redimensionar);
            canvas.remove();
        }
        renderizador.liberar();
        for (const dado of dados) dado.sombra.material.dispose();
        textura.dispose();
        geometria.dispose();
    };

    try {
        // No worker não há DOM. O painel envia apenas mudanças de tamanho,
        // visibilidade e confirmação. A física e o desenho acima são os mesmos.
        if (painel) {
            visivel = painel.visivel;
            retomar();
            return { liberar, redimensionar, rolarMesa, visibilidade() {
                visivel = painel.visivel;
                if (!painel.pousou) retomar();
                else if (visivel) redimensionar();
            } };
        }
        canvas.className = 'rolagem-canvas-3d';
        canvas.setAttribute('aria-hidden', 'true');
        alvo.prepend(canvas);
        alvo.classList.add('rolagem-com-3d');
        medir();
        document.addEventListener?.('visibilitychange', retomar);
        intersecao?.observe(alvo);
        animar(performance.now());
        alvo.addEventListener('scroll', rolarMesa, { passive: true });
        window.addEventListener('resize', redimensionar);
        observador?.observe(alvo);
        return { liberar, atualizar: redimensionar };
    } catch (erro) {
        liberar();
        throw erro;
    }
}
