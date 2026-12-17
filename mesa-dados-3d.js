import { planejarFaceEmRepouso } from './dados-3d.js?v=faces-1';
import { prepararLancamento, avancarLancamento } from './fisica-dados.js?v=faces-1';
import { criarMesaCanvas } from './mesa-canvas.js?v=faces-1';

const TEMPO_DE_LANCAMENTO = 1320;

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

function criarRenderizador(THREE) {
    const canvas = document.createElement('canvas');
    try {
        const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
        if (context) {
            const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
            return {
                canvas,
                dimensionar: (w, h, densidade) => renderer.setDrawingBufferSize(w, h, densidade),
                renderizar: (cena, camara) => renderer.render(cena, camara),
                liberar() {
                    renderer.dispose();
                    if (!context.isContextLost()) renderer.forceContextLoss();
                }
            };
        }
    } catch (erro) {
        console.warn('WebGL indisponível. Usando a projeção em Canvas.', erro);
    }
    return criarMesaCanvas(THREE);
}

export function jogarDadosNaMesa(THREE, alvo, objetos, contextoPerdido) {
    let renderizador = criarRenderizador(THREE);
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

    const computador = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const giroSolicitado = computador && alvo.classList.contains('rolagem-iniciada-aqui');
    const movimentoReduzido = !giroSolicitado && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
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
            velocidade: 6.8 + Math.random() * 6.5,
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

    const dimensionar = () => {
        const densidade = Math.min(Math.max(window.devicePixelRatio || 1, 1.5), 2,
            Math.sqrt(1_450_000 / (largura * altura)));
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

        const caixaDaMesa = alvo.getBoundingClientRect();
        for (const dado of dados) {
            const caixa = dado.elemento.getBoundingClientRect();
            const centroX = caixa.left - caixaDaMesa.left - alvo.clientLeft + caixa.width / 2;
            const centroY = caixa.top - caixaDaMesa.top - alvo.clientTop + caixa.height / 2 + alvo.scrollTop;
            dado.escala = Math.min(Math.min(caixa.width, caixa.height) * 0.41,
                (largura - 4) / (2 * dado.raioExterno),
                (altura - 6) / (2.45 * dado.raioExterno + 0.56));
            dado.colunaX = centroX - largura / 2;
            dado.linhaZ = (centroY - altura / 2) / inclinacao;
            dado.grupo.scale.setScalar(dado.escala);
        }

        const limites = {
            esquerda: -largura / 2,
            direita: largura / 2,
            cima: -altura / (2 * inclinacao),
            baixo: (alturaTotal - altura / 2) / inclinacao
        };
        const copia = dados.map(dado => ({ ...dado, orientacao: new THREE.Quaternion() }));
        const previsao = prepararLancamento(THREE, copia, limites, intensidade);
        avancarLancamento(previsao, 6500);
        dados.forEach((dado, i) => {
            const previsto = previsao.dados[i];
            const plano = planejarFaceEmRepouso(THREE, dado, previsto.orientacao);
            dado.simetria = plano.simetria;
            dado.ajuste = plano.ajuste;
            dado.fimDoAjuste = previsto.parouEm ?? previsao.tempo;
            dado.inicioDoAjuste = Math.max(dado.atraso,
                dado.fimDoAjuste - (movimentoReduzido ? 250 : 470));
        });
        lancamento = prepararLancamento(THREE, dados, limites, intensidade);
    };

    const desenhar = () => {
        if (!lancamento) return false;
        avancarLancamento(lancamento, tempo);
        const pendente = alvo.classList.contains('rolagem-aguardando-confirmacao');
        if (pendente) ultimoQuadroPendente = tempo;
        // Só suaviza a saída se a resposta demorou a ponto de alcançar o pouso.
        let espera = pendente ? 1 : 0;
        if (!pendente && !movimentoReduzido && ultimoQuadroPendente !== null) {
            espera = 1 - THREE.MathUtils.smootherstep(tempo - ultimoQuadroPendente, 0, 160);
        }
        let emMovimento = false;

        for (const dado of dados) {
            const parou = dado.parouEm !== null && tempo >= dado.fimDoAjuste;
            const repouso = THREE.MathUtils.smootherstep(tempo, dado.inicioDoAjuste, dado.fimDoAjuste);
            const girando = espera > 0 && ultimoQuadroPendente > dado.inicioDoAjuste;
            emMovimento ||= !parou || (girando && !movimentoReduzido);
            const entrou = tempo >= dado.atraso;
            dado.grupo.visible = entrou;
            dado.sombra.visible = entrou;
            if (!entrou) continue;

            const { x, z, alturaFisica: salto } = dado;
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
        renderizador.renderizar(cena, camara, dados);
        alvo.classList.toggle('rolagem-em-movimento', emMovimento);
        return emMovimento;
    };

    const redimensionar = () => {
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
            montarCanvas();
            dimensionar();
            rolarMesa();
        } catch (erro) {
            console.warn('Falha ao recuperar a mesa.', erro);
            contextoPerdido();
        }
    }

    const liberar = () => {
        cancelAnimationFrame(quadro);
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
        let anterior = performance.now();
        const animar = agora => {
            // Mesmo após um quadro demorado, reserve tempo para mostrar o restante do lançamento.
            tempo += Math.max(0, Math.min(agora - anterior, 85));
            anterior = agora;
            if (desenhar()) quadro = requestAnimationFrame(animar);
        };
        animar(anterior);
        alvo.addEventListener('scroll', rolarMesa, { passive: true });
        window.addEventListener('resize', redimensionar);
        observador?.observe(alvo);
        return { liberar, atualizar: redimensionar };
    } catch (erro) {
        liberar();
        throw erro;
    }
}
