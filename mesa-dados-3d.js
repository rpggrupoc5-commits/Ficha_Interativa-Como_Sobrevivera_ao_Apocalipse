import { planejarFaceEmRepouso } from './dados-3d.js?v=nitidez-227';
import { PASSO_MS, prepararLancamento, avancarLancamento } from './fisica-dados.js?v=mesa-226';
import { criarMesaCanvas } from './mesa-canvas.js?v=nitidez-227';

const TEMPO_DE_LANCAMENTO = 1340;
let reservaGL;
let aceleracao = false;
// A consulta é assíncrona e nunca bloqueia o primeiro lançamento.
if (!globalThis.window?.matchMedia('(pointer: coarse)').matches && globalThis.navigator?.gpu) globalThis.navigator.gpu.requestAdapter().then(adaptador => {
    aceleracao = Boolean(adaptador && !adaptador.info?.isFallbackAdapter &&
        !/swiftshader|llvmpipe|software/i.test(adaptador.info?.description || ''));
}).catch(() => {});

function texturaDaSombra(THREE) {
    const canvas = document.createElement('canvas');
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

function criarRenderizador(THREE, leve) {
    if (leve || !aceleracao) return criarMesaCanvas(THREE);
    if (reservaGL) {
        const reutilizado = reservaGL;
        reservaGL = null;
        clearTimeout(reutilizado.descarte);
        if (!reutilizado.perdido()) return reutilizado;
    }
    const canvas = document.createElement('canvas');
    try {
        const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
        if (context) {
            const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
            return {
                canvas,
                dimensionar: (w, h, densidade) => renderer.setDrawingBufferSize(w, h, densidade),
                renderizar: (cena, camara) => renderer.render(cena, camara),
                perdido: () => context.isContextLost(),
                liberar() {
                    renderer.renderLists.dispose();
                    if (context.isContextLost()) {
                        renderer.dispose();
                        return;
                    }
                    reservaGL = this;
                    this.descarte = setTimeout(() => {
                        if (reservaGL === this) reservaGL = null;
                        renderer.dispose();
                        renderer.forceContextLoss();
                    }, 30000);
                }
            };
        }
    } catch (erro) {
        console.warn('WebGL indisponível. Usando a projeção em Canvas.', erro);
    }
    return criarMesaCanvas(THREE);
}

export function jogarDadosNaMesa(THREE, alvo, objetos, contextoPerdido, aoImpacto) {
    const leve = globalThis.navigator?.deviceMemory <= 4 || globalThis.navigator?.hardwareConcurrency <= 4 ||
        window.matchMedia('(pointer: coarse)').matches || objetos.length > 12;
    let renderizador = criarRenderizador(THREE, leve);
    let qualidade = leve && window.devicePixelRatio > 1 ? 0.75 : 1;
    let impactoTocado = false;
    let primeiroImpacto = Infinity;
    const cena = new THREE.Scene();
    cena.add(new THREE.HemisphereLight(0xe9f0fc, 0x697273, 2.1));
    const luz = new THREE.DirectionalLight(0xfff4e8, 3.1);
    luz.position.set(-3, 9, 5);
    cena.add(luz);
    const luzDeRecorte = new THREE.DirectionalLight(0xd2e5ff, 1.45);
    luzDeRecorte.position.set(4, 3, -5);
    cena.add(luzDeRecorte);

    const camara = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 6000);
    const inclinacao = 2 / Math.sqrt(5);
    camara.position.set(0, 1800, 900);
    camara.lookAt(0, 0, 0);

    const movimentoReduzido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const intensidade = movimentoReduzido ? 0.22 : 1;
    const textura = texturaDaSombra(THREE);
    const geometria = new THREE.PlaneGeometry(2.3, 2.0);
    const dados = objetos.map((objeto, indice) => {
        const sombra = new THREE.Mesh(geometria, new THREE.MeshBasicMaterial({
            map: textura, transparent: true, depthWrite: false
        }));
        sombra.rotation.x = -Math.PI / 2;
        cena.add(sombra, objeto.grupo);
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
        const rolagem = alvo.scrollTop;
        renderizador.canvas.style.transform = `translateY(${rolagem}px)`;
        const profundidade = rolagem / inclinacao;
        camara.position.z = 900 + profundidade;
        camara.lookAt(0, 0, profundidade);
    };

    // O custo de alta resolução só é pago uma vez, ao repousar.
    let pixelsX = 0, pixelsY = 0;
    const dimensionar = (repouso = false) => {
        const dpr = window.devicePixelRatio || 1;
        const limite = repouso ? 1350000 : 950000;
        const escala = repouso ? Math.max(2, Math.min(3, dpr)) :
            qualidade * Math.min(Math.max(dpr, leve ? 1 : 1.25), 2);
        const densidade = Math.min(escala, Math.sqrt(limite / (largura * altura)));
        const w = Math.round(largura * densidade), h = Math.round(altura * densidade);
        if (w === pixelsX && h === pixelsY) return;
        pixelsX = w;
        pixelsY = h;
        renderizador.dimensionar(largura, altura, densidade);
    };

    let alturaTotal = 0;
    const medir = () => {
        const larguraAtual = alvo.clientWidth;
        const alturaAtual = alvo.clientHeight;
        if (!larguraAtual || !alturaAtual) return;
        if (larguraAtual === largura && alturaAtual === altura && alturaTotal === alvo.scrollHeight) return;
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
        alturaTotal = alvo.scrollHeight;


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

        const limites = {
            esquerda: -largura / 2,
            direita: largura / 2,
            cima: -altura / (2 * inclinacao),
            baixo: altura / (2 * inclinacao)
        };
        const copia = dados.map(dado => ({ ...dado, orientacao: new THREE.Quaternion() }));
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
                dado.fimDoAjuste - (movimentoReduzido ? 250 : 470));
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
        const pendente = alvo.classList.contains('rolagem-aguardando-confirmacao');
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
            dado.sombra.scale.setScalar(dado.escala * (1 + alturaRelativa * 0.26));
            dado.sombra.material.opacity = 0.68 / (1 + alturaRelativa * 1.3);
            dado.resultado.visible = parou && !pendente && !girando;
            dado.numeros.visible = !dado.resultado.visible;
        }
        const repouso = !pendente && !emMovimento;
        if (repouso) dimensionar(true);
        renderizador.renderizar(cena, camara, dados, repouso);
        if (alvo.classList.contains('rolagem-em-movimento') !== emMovimento) {
            alvo.classList.toggle('rolagem-em-movimento', emMovimento);
        }
        return emMovimento;
    };

    const redimensionar = () => {
        if (encerrado || !visivel || document.hidden) return;
        const concluido = lancamento && !alvo.classList.contains('rolagem-em-movimento');
        medir();
        if (concluido) tempo = Math.max(tempo, ...dados.map(dado => dado.fimDoAjuste));
        desenhar();
    };

    const rolarMesa = () => {
        moverCamera();
        desenhar();
    };

    const observador = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
        if (alvo.clientWidth !== largura || alvo.clientHeight !== altura) redimensionar();
    });
    const montarCanvas = () => {
        const { canvas } = renderizador;
        canvas.className = 'rolagem-canvas-3d';
        canvas.setAttribute('aria-hidden', 'true');
        canvas.addEventListener('webglcontextlost', trocarParaCanvas);
        alvo.prepend(canvas);
    };
    const removerCanvas = () => {
        const { canvas } = renderizador;
        canvas.removeEventListener('webglcontextlost', trocarParaCanvas);
        canvas.remove();
        renderizador.liberar();
    };
    function trocarParaCanvas() {
        try {
            removerCanvas();
            renderizador = criarMesaCanvas(THREE);
            pixelsX = pixelsY = 0;
            montarCanvas();
            dimensionar();
            rolarMesa();
        } catch (erro) {
            console.warn('Falha ao recuperar a mesa.', erro);
            contextoPerdido();
        }
    }

    let visivel = true, encerrado = false, anterior, lentos = 0;
    function animar(agora) {
        quadro = 0;
        if (encerrado || !visivel || document.hidden) return;
        const intervalo = Math.max(0, agora - (anterior ?? agora));
        anterior = agora;
        if (intervalo > 32 && ++lentos === 5 && qualidade > 0.6) {
            qualidade *= 0.75;
            dimensionar();
        }
        tempo += Math.min(intervalo, 48);
        if (desenhar()) quadro = requestAnimationFrame(animar);
    }
    function retomar() {
        cancelAnimationFrame(quadro);
        anterior = undefined;
        if (visivel && !document.hidden && !encerrado) {
            medir();
            quadro = requestAnimationFrame(animar);
        }
    }
    const intersecao = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entrada]) => {
        if (visivel === entrada.isIntersecting) return;
        visivel = entrada.isIntersecting;
        retomar();
    });
    const liberar = () => {
        encerrado = true;
        cancelAnimationFrame(quadro);
        intersecao?.disconnect();
        document.removeEventListener?.('visibilitychange', retomar);
        observador?.disconnect();
        alvo.removeEventListener('scroll', rolarMesa);
        window.removeEventListener('resize', redimensionar);
        removerCanvas();
        for (const dado of dados) dado.sombra.material.dispose();
        textura.dispose();
        geometria.dispose();
    };

    try {
        montarCanvas();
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
