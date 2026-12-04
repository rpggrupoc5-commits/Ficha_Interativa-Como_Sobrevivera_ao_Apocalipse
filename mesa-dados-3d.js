const TEMPO_DE_LANCAMENTO = 1320;

function alturaDoSalto(progresso) {
    if (progresso < 0.25) {
        const queda = progresso / 0.25;
        return (1 - queda) * (0.85 + 1.55 * queda);
    }

    for (const [inicio, fim, altura] of [[0.25, 0.48, 0.32], [0.48, 0.63, 0.12], [0.63, 0.73, 0.04]]) {
        if (progresso < fim) {
            const salto = (progresso - inicio) / (fim - inicio);
            return 4 * altura * salto * (1 - salto);
        }
    }
    return 0;
}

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

export function jogarDadosNaMesa(THREE, alvo, objetos, contextoPerdido) {
    const mesaAmpla = getComputedStyle(alvo).getPropertyValue('--mesa-ampla').trim() === '1';
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    const densidade = Math.min(window.devicePixelRatio || 1, 2);
    if (!mesaAmpla) renderer.setPixelRatio(densidade);
    renderer.setClearColor(0, 0);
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
    const profundidadeDaCamara = mesaAmpla ? 1080 : 900;
    const inclinacao = 1800 / Math.hypot(1800, profundidadeDaCamara);
    camara.position.set(0, 1800, profundidadeDaCamara);
    camara.lookAt(0, 0, 0);

    const movimentoReduzido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const intensidade = movimentoReduzido ? 0.22 : 1;
    const ladoDoLancamento = mesaAmpla && Math.random() < 0.25 ? 1 : -1;
    const textura = texturaDaSombra(THREE);
    const geometria = new THREE.PlaneGeometry(2.3, 2.0);
    const dados = objetos.map((objeto, indice) => {
        const sombra = new THREE.Mesh(geometria, new THREE.MeshBasicMaterial({
            map: textura, transparent: true, depthWrite: false
        }));
        sombra.rotation.x = -Math.PI / 2;
        cena.add(sombra, objeto.grupo);
        return {
            ...objeto, sombra, eixo: new THREE.Vector3(),
            atraso: Math.min(indice, 7) * (movimentoReduzido ? 8 : 24),
            duracao: movimentoReduzido ? (mesaAmpla ? 540 : 460) :
                TEMPO_DE_LANCAMENTO + (mesaAmpla ? 320 : 0) + (indice % 4) * 70,
            variacao: 0.85 + Math.random() * 0.3
        };
    });

    let largura = 0;
    let altura = 0;
    let tempo = 0;
    let quadro = 0;

    const rotacao = new THREE.Quaternion();
    const ponto = new THREE.Vector3();
    const medir = () => {
        const larguraAtual = alvo.clientWidth;
        const alturaAtual = alvo.clientHeight;
        if (!larguraAtual || !alturaAtual) return;
        if (larguraAtual !== largura || alturaAtual !== altura) {
            largura = larguraAtual;
            altura = alturaAtual;
            if (mesaAmpla) {
                renderer.setPixelRatio(Math.min(densidade, Math.sqrt(1_450_000 / (largura * altura))));
            }
            renderer.setSize(largura, altura);
            camara.left = -largura / 2;
            camara.right = largura / 2;
            camara.top = altura / 2;
            camara.bottom = -altura / 2;
            camara.updateProjectionMatrix();
        }

        canvas.style.transform = `translateY(${alvo.scrollTop}px)`;
        const caixaDaMesa = alvo.getBoundingClientRect();
        for (const dado of dados) {
            const caixa = dado.elemento.getBoundingClientRect();
            const centroX = caixa.left - caixaDaMesa.left + caixa.width / 2;
            const centroY = caixa.top - caixaDaMesa.top + caixa.height / 2;
            dado.escala = Math.min(caixa.width, caixa.height) * 0.41;
            const margem = dado.escala * 1.2;
            let deslocamento = dado.escala * (centroX < largura * 0.72 ? -2.65 : 2.35);
            let alcanceEmProfundidade = dado.escala * 3;
            if (mesaAmpla) {
                // Lança todos do mesmo lado e preserva espaço entre as trajetórias.
                const espaco = ladoDoLancamento < 0 ? centroX - margem : largura - centroX - margem;
                deslocamento = ladoDoLancamento * Math.min(largura * 0.43, dado.escala * 5.8, Math.max(0, espaco) * 0.8);
                alcanceEmProfundidade = dado.escala * (1.3 + dado.variacao);
            }
            const partidaX = centroX + deslocamento * dado.variacao * intensidade;
            dado.distanciaX = Math.max(margem, Math.min(largura - margem, partidaX)) - centroX;
            dado.distanciaZ = -Math.min(alcanceEmProfundidade * intensidade, Math.max(0, centroY - margem)) / inclinacao;
            dado.x = centroX - largura / 2;
            dado.z = (centroY - altura / 2) / inclinacao;
            dado.eixo.set(-dado.distanciaZ, dado.escala * 0.42, dado.distanciaX).normalize();
            dado.grupo.scale.setScalar(dado.escala);
        }
    };

    const desenhar = () => {
        if (!largura || !altura) return false;
        let emMovimento = false;
        for (const dado of dados) {
            const progresso = Math.min(1, Math.max(0, (tempo - dado.atraso) / dado.duracao));
            if (progresso < 1) emMovimento = true;
            const restante = (1 - progresso) ** (mesaAmpla ? 1.7 : 2.15);
            const alturaDoDado = alturaDoSalto(progresso) * intensidade;
            const x = dado.x + dado.distanciaX * restante;
            const z = dado.z + dado.distanciaZ * restante;
            const percurso = Math.hypot(dado.distanciaX, dado.distanciaZ) / Math.max(1, dado.escala);
            const voltas = movimentoReduzido ? (mesaAmpla ? 0.76 : 0.55) : 4.6 + percurso;
            const angulo = restante * voltas
                + Math.sin(progresso * Math.PI * 16) * (1 - progresso) * 0.13 * intensidade;
            rotacao.setFromAxisAngle(dado.eixo, angulo);
            dado.grupo.quaternion.copy(rotacao).multiply(dado.fim);

            // Encosta a parte mais baixa do sólido na mesa a cada giro.
            let minimoY = Infinity;
            for (const apoio of dado.apoio) {
                minimoY = Math.min(minimoY, ponto.copy(apoio).applyQuaternion(dado.grupo.quaternion).y);
            }
            dado.grupo.position.set(x, (alturaDoDado - minimoY) * dado.escala + 0.1, z);
            dado.sombra.position.set(x, 0, z);
            dado.sombra.scale.setScalar(dado.escala * (1 + alturaDoDado * 0.26));
            dado.sombra.material.opacity = 0.68 / (1 + alturaDoDado * 1.3);
            dado.numeros.visible = progresso < 1;
            dado.resultado.visible = progresso === 1;
        }
        renderer.render(cena, camara);
        alvo.classList.toggle('rolagem-em-movimento', emMovimento);
        return emMovimento;
    };

    const redimensionar = () => {
        medir();
        desenhar();
    };

    const liberar = () => {
        cancelAnimationFrame(quadro);
        alvo.removeEventListener('scroll', redimensionar);
        window.removeEventListener('resize', redimensionar);
        canvas.removeEventListener('webglcontextlost', contextoPerdido);
        canvas.remove();
        for (const dado of dados) dado.sombra.material.dispose();
        textura.dispose();
        geometria.dispose();
        renderer.dispose();
        if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
    };

    try {
        alvo.prepend(canvas);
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
        alvo.addEventListener('scroll', redimensionar, { passive: true });
        window.addEventListener('resize', redimensionar);
        canvas.addEventListener('webglcontextlost', contextoPerdido);
        return { liberar };
    } catch (erro) {
        liberar();
        throw erro;
    }
}
