import { planejarFaceEmRepouso } from './dados-3d.js?v=mesa-responsiva';
import { prepararLancamento, avancarLancamento } from './fisica-dados.js?v=mesa-responsiva';

const TEMPO_DE_LANCAMENTO = 1320;
let rendererDaMesa;

export function prepararRendererDaMesa(THREE) {
    if (!rendererDaMesa || rendererDaMesa.getContext().isContextLost()) {
        rendererDaMesa?.dispose();
        rendererDaMesa = new THREE.WebGLRenderer({ alpha: true, antialias: true });
        rendererDaMesa.setClearColor(0, 0);
    }
    return rendererDaMesa;
}

function texturaDaSombra(THREE) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const pincel = canvas.getContext('2d');
    pincel.scale(2, 2);
    const degradê = pincel.createRadialGradient(32, 32, 5, 32, 32, 32);
    degradê.addColorStop(0, 'rgba(0, 0, 0, .92)');
    degradê.addColorStop(0.55, 'rgba(0, 0, 0, .55)');
    degradê.addColorStop(1, 'rgba(0, 0, 0, 0)');
    pincel.fillStyle = degradê;
    pincel.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(canvas);
}

export function jogarDadosNaMesa(THREE, alvo, objetos, contextoPerdido) {
    const mesaAmpla = getComputedStyle(alvo).getPropertyValue('--mesa-ampla').trim() === '1';
    const renderer = prepararRendererDaMesa(THREE);
    const densidade = Math.min(3, Math.max(1.5, window.devicePixelRatio || 1));
    const limitePixels = mesaAmpla ? 3_600_000 : 2_300_000;
    const gl = renderer.getContext();
    const suavizarContornos = gl.getParameter(gl.SAMPLES) > 0;
    const anisotropia = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    const pinturas = new Set(objetos.flatMap(({ numeros, resultado }) => [numeros.material, ...resultado.material]));
    for (const pintura of pinturas) {
        pintura.alphaToCoverage = suavizarContornos;
        pintura.map.anisotropy = anisotropia;
    }
    const canvas = renderer.domElement;
    canvas.className = 'rolagem-canvas-3d';
    canvas.setAttribute('aria-hidden', 'true');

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
    const dados = objetos.map(objeto => {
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
            atraso: 0,
            duracao: movimentoReduzido ? 460 : TEMPO_DE_LANCAMENTO + Math.random() * 360
        };
    });

    let largura = 0;
    let altura = 0;
    let tempo = 0;
    let quadro = 0;
    let lancamento;
    let quadrosLentos = 0;
    let escalaDaTela = 1;
    let escalaEmRepouso = 1;

    const ponto = new THREE.Vector3();
    const inclinacaoDaFace = new THREE.Quaternion();
    const moverCamera = () => {
        const rolagem = alvo.scrollTop;
        canvas.style.transform = `translateY(${rolagem}px)`;
        const profundidade = rolagem / inclinacao;
        camara.position.z = 900 + profundidade;
        camara.lookAt(0, 0, profundidade);
    };

    const ajustarResolucao = escala => {
        escalaDaTela = escala;
        renderer.setDrawingBufferSize(largura, altura, escala);
        canvas.style.width = `${largura}px`;
        canvas.style.height = `${altura}px`;
    };

    const medir = () => {
        const larguraAtual = alvo.clientWidth;
        const alturaAtual = alvo.clientHeight;
        if (!larguraAtual || !alturaAtual) return;
        if (larguraAtual !== largura || alturaAtual !== altura) {
            largura = larguraAtual;
            altura = alturaAtual;
            const limiteDoHardware = renderer.capabilities.maxTextureSize / Math.max(largura, altura);
            escalaEmRepouso = Math.min(densidade, Math.sqrt(limitePixels / (largura * altura)), limiteDoHardware);
            const limiteEmMovimento = mesaAmpla ? 1_450_000 : 850_000;
            const escalaEmMovimento = Math.min(escalaEmRepouso, Math.sqrt(limiteEmMovimento / (largura * altura)));
            ajustarResolucao(escalaEmMovimento);
            camara.left = -largura / 2;
            camara.right = largura / 2;
            camara.top = altura / 2;
            camara.bottom = -altura / 2;
            camara.updateProjectionMatrix();
        }
        moverCamera();

        const caixaDaMesa = alvo.getBoundingClientRect();
        for (const dado of dados) {
            const caixa = dado.elemento.getBoundingClientRect();
            const centroX = caixa.left - caixaDaMesa.left - alvo.clientLeft + caixa.width / 2;
            const centroY = caixa.top - caixaDaMesa.top - alvo.clientTop + caixa.height / 2 + alvo.scrollTop;
            dado.escala = Math.min(caixa.width, caixa.height) * 0.41;
            dado.colunaX = centroX - largura / 2;
            dado.linhaZ = (centroY - altura / 2) / inclinacao;
            dado.grupo.scale.setScalar(dado.escala);
        }

        const limites = {
            esquerda: -largura / 2,
            direita: largura / 2,
            cima: -altura / (2 * inclinacao),
            baixo: (alvo.scrollHeight - altura / 2) / inclinacao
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
        let emMovimento = false;

        for (const dado of dados) {
            const parou = dado.parouEm !== null && tempo >= dado.fimDoAjuste;
            const repouso = THREE.MathUtils.smootherstep(tempo, dado.inicioDoAjuste, dado.fimDoAjuste);
            emMovimento ||= !parou;
            const entrou = tempo >= dado.atraso;
            dado.grupo.visible = entrou;
            dado.sombra.visible = entrou;
            if (!entrou) continue;

            const { x, z, alturaFisica: salto } = dado;
            inclinacaoDaFace.identity().slerp(dado.ajuste, repouso);
            dado.grupo.quaternion.copy(inclinacaoDaFace).multiply(dado.orientacao).multiply(dado.simetria);

            let minimoY = Infinity;
            for (const apoio of dado.apoio) {
                minimoY = Math.min(minimoY, ponto.copy(apoio).applyQuaternion(dado.grupo.quaternion).y);
            }
            dado.grupo.position.set(x, salto - minimoY * dado.escala + 0.1, z);

            const alturaRelativa = salto / dado.escala;
            dado.sombra.position.set(x, 0, z);
            dado.sombra.scale.setScalar(dado.escala * (1 + alturaRelativa * 0.26));
            dado.sombra.material.opacity = 0.68 / (1 + alturaRelativa * 1.3);
            dado.numeros.visible = !parou;
            dado.resultado.visible = parou;
        }
        if (!emMovimento && escalaDaTela !== escalaEmRepouso) ajustarResolucao(escalaEmRepouso);
        renderer.render(cena, camara);
        alvo.classList.toggle('rolagem-em-movimento', emMovimento);
        return emMovimento;
    };

    const redimensionar = () => {
        medir();
        desenhar();
    };

    const rolarMesa = () => {
        moverCamera();
        desenhar();
    };

    const liberar = () => {
        cancelAnimationFrame(quadro);
        alvo.removeEventListener('scroll', rolarMesa);
        window.removeEventListener('resize', redimensionar);
        canvas.removeEventListener('webglcontextlost', contextoPerdido);
        canvas.remove();
        for (const dado of dados) dado.sombra.material.dispose();
        textura.dispose();
        geometria.dispose();
        renderer.renderLists.dispose();
    };

    try {
        alvo.prepend(canvas);
        alvo.classList.add('rolagem-com-3d');
        medir();
        const inicio = performance.now();
        let anterior = inicio;
        desenhar();
        const animar = agora => {
            const intervalo = agora - anterior;
            anterior = agora;
            quadrosLentos = intervalo > 34 ? quadrosLentos + 1 : 0;
            if (quadrosLentos >= 3 && escalaDaTela > 1) {
                ajustarResolucao(Math.max(1, escalaDaTela * 0.75));
                quadrosLentos = 0;
            }
            tempo = agora - inicio;
            if (desenhar()) quadro = requestAnimationFrame(animar);
        };
        quadro = requestAnimationFrame(animar);
        alvo.addEventListener('scroll', rolarMesa, { passive: true });
        window.addEventListener('resize', redimensionar);
        canvas.addEventListener('webglcontextlost', contextoPerdido);
        return { liberar };
    } catch (erro) {
        liberar();
        throw erro;
    }
}
