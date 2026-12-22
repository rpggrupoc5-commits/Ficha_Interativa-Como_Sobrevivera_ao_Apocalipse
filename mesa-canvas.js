import { dimensoesDaMarca, dadoEmRepouso } from './dados-3d.js?v=mesa-pc-5';

// Usa a mesma câmera ortográfica, orientação e geometria da mesa WebGL.
// Os sólidos são convexos, então basta desenhar as faces voltadas para a câmera.
export function criarMesaCanvas(THREE, computador = false, canvas = document.createElement('canvas')) {
    const ctx = canvas.getContext('2d');
    const local = new THREE.Matrix4();
    const rotacao = new THREE.Quaternion();
    const normal = new THREE.Vector3();
    const ponto = new THREE.Vector3();
    const cor = new THREE.Color();
    const branco = new THREE.Color(0xffffff);
    const luz = new THREE.Vector3(-0.45, 0.7, 0.65).normalize();
    const reflexo = luz.clone().add(new THREE.Vector3(0, 0, 1)).normalize();
    const dimensoes = new WeakMap();
    // Estilos de face em cache: converter cor para texto a cada face e quadro
    // gera lixo e pesa em computador fraco. O brilho é quantizado em degraus
    // pequenos, sem mudança visível.
    const estilos = new Map();
    function estiloDaFace(base, brilho) {
        const degrau = Math.round(brilho * 24);
        const chave = base + ':' + degrau;
        if (!estilos.has(chave)) {
            cor.set(base).multiplyScalar(degrau / 24);
            const preenchimento = cor.getStyle();
            const contorno = cor.lerp(branco, 0.075).getStyle();
            estilos.set(chave, [preenchimento, contorno]);
        }
        return estilos.get(chave);
    }
    const visiveis = [];
    // Reutilize a tinta rasterizada. Girar texto vetorial a cada quadro é caro em celulares.
    const carimbos = new Map();
    function carimbo(rotulo, cor, largura, repouso) {
        const chave = cor + ':' + rotulo + ':' + repouso;
        if (!carimbos.has(chave)) {
            const imagem = typeof document === 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas');
            // Duas resoluções por glifo. A menor evita reduzir um desenho enorme em cada giro.
            const escala = repouso ? 2 : computador ? 1 : 0.5;
            imagem.width = Math.ceil((largura + 8) * escala);
            imagem.height = 104 * escala;
            const tinta = imagem.getContext('2d');
            tinta.scale(escala, escala);
            const meio = imagem.width / (2 * escala);
            tinta.font = 'bold 100px Arial, sans-serif';
            tinta.textAlign = 'center';
            tinta.fillStyle = cor;
            tinta.fillText(rotulo, meio, 87, largura);
            if (rotulo === '6' || rotulo === '9') tinta.fillRect(meio - largura * 0.4, 94, largura * 0.8, 5);
            carimbos.set(chave, imagem);
        }
        return carimbos.get(chave);
    }
    const porFace = new WeakMap();
    function marcasPorFace(marcas) {
        if (!porFace.has(marcas)) {
            const mapa = new Map();
            for (const marca of marcas) {
                if (!mapa.has(marca.normal)) mapa.set(marca.normal, []);
                mapa.get(marca.normal).push(marca);
            }
            porFace.set(marcas, mapa);
        }
        return porFace.get(marcas);
    }
    const projetar = v => ponto.copy(v).applyMatrix4(local);

    function desenharMarca(marca, escalaDoDado, repouso) {
        if (!dimensoes.has(marca)) dimensoes.set(marca, dimensoesDaMarca(marca));
        const { altura, largura } = dimensoes.get(marca);
        const { x, y } = projetar(marca.centro);
        const { x: dx, y: dy } = ponto.copy(marca.direita).applyQuaternion(rotacao);
        const { x: cx, y: cy } = ponto.copy(marca.cima).applyQuaternion(rotacao);
        ctx.save();
        ctx.transform(dx, -dy, -cx, cy, x, -y);
        const sublinhar = marca.rotulo === '6' || marca.rotulo === '9';
        const h = sublinhar ? 1.3 : 1.6;
        const escala = altura * h * escalaDoDado / 70;
        ctx.scale(escala, escala);
        const w = largura * 1.7 * 70 / (altura * h);
        const numero = carimbo(marca.rotulo, ctx.fillStyle, w, repouso);
        const larguraOriginal = numero.width * 104 / numero.height;
        ctx.drawImage(numero, -larguraOriginal / 2, -52, larguraOriginal, 104);
        ctx.restore();
    }

    function desenharDado(dado, camara, repouso) {
        dado.grupo.updateMatrix();
        local.multiplyMatrices(camara.matrixWorldInverse, dado.grupo.matrix);
        rotacao.copy(camara.quaternion).invert().multiply(dado.grupo.quaternion);
        const { tema } = dado;
        const marcas = dado.resultado.visible ? dado.marcasEmRepouso : dado.numeros.visible ? dado.marcas : [];
        const mapa = marcasPorFace(marcas);
        for (const [i, face] of dado.faces.entries()) {
            normal.copy(face.normal).transformDirection(local);
            if (normal.z <= 0) continue;
            const base = tema.corpo[i % tema.corpo.length];
            const incidencia = Math.max(0, normal.dot(luz));
            const brilho = computador
                ? 0.26 + 1.6 * incidencia + 0.65 * Math.max(0, normal.dot(reflexo)) ** 12
                : 0.35 + 1.25 * incidencia;
            const [preenchimento, contorno] = estiloDaFace(base, brilho);
            ctx.beginPath();
            for (const vertice of face.contorno) {
                const { x, y } = projetar(vertice);
                ctx.lineTo(x, -y);
            }
            ctx.closePath();
            ctx.fillStyle = preenchimento;
            ctx.fill();
            // A borda acompanha a luz da mesa em vez de desenhar uma
            // grade uniforme sobre o sólido. No giro reutilize as cores.
            ctx.strokeStyle = computador && incidencia < 0.22 ? preenchimento : contorno;
            ctx.lineWidth = Math.max(0.8, dado.escala * (computador ? 0.016 : 0.024));
            ctx.stroke();
            if (computador && repouso && normal.z > 0.2) {
                const centro = projetar(face.centro);
                const x = centro.x, y = -centro.y, r = dado.escala * 0.8;
                const luzDaFace = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
                luzDaFace.addColorStop(0, 'rgba(255,255,255,0.14)');
                luzDaFace.addColorStop(0.47, 'rgba(255,255,255,0.01)');
                luzDaFace.addColorStop(1, 'rgba(0,0,0,0.32)');
                ctx.fillStyle = luzDaFace;
                ctx.fill();
            }
            if (normal.z < (dado.resultado.visible ? 0.04 : 0.19)) continue;
            if (computador && repouso && !dado.marcasEmRepouso.some(m => m.destaque && m.normal === face.normal)) {
                ctx.globalAlpha = 0.72;
            }
            ctx.fillStyle = tema.numeros;
            for (const marca of mapa.get(face.normal) || []) {
                desenharMarca(marca, dado.escala, repouso);
            }
            ctx.globalAlpha = 1;
        }
    }

    return {
        canvas, desenharDado,
        dimensionar(w, h, densidade) {
            canvas.width = Math.max(1, Math.floor(w * densidade));
            canvas.height = Math.max(1, Math.floor(h * densidade));
            ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, canvas.width / 2, canvas.height / 2);
            ctx.textAlign = 'center';
            ctx.font = 'bold 100px Arial, sans-serif';
            ctx.lineJoin = 'round';
        },
        renderizar(camara, dados, repouso) {
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = repouso ? 'high' : 'low';
            camara.updateMatrixWorld();
            ctx.clearRect(camara.left, camara.bottom, camara.right * 2, camara.top * 2);
            visiveis.length = 0;
            for (const dado of dados) if (dado.grupo.visible) visiveis.push(dado);
            for (const { sombra } of visiveis) {
                const { x, y } = ponto.copy(sombra.position).applyMatrix4(camara.matrixWorldInverse);
                const raio = sombra.scale.x;
                ctx.globalAlpha = sombra.material.opacity;
                ctx.drawImage(sombra.material.map.image, x - raio, -y - raio * 0.85, raio * 2, raio * 1.7);
            }
            ctx.globalAlpha = 1;
            visiveis.sort((a, b) => a.grupo.position.y - b.grupo.position.y || a.z - b.z);
            for (const dado of visiveis) desenharDado(dado, camara, repouso);
        },
        liberar() {
            canvas.width = canvas.height = 0;
        }
    };
}

// Uma única pintura em 2D por dado, sem WebGL, física ou ciclo de animação.
export function desenharDadosLeves(THREE, elementos) {
    const camara = new THREE.OrthographicCamera();
    camara.position.set(0, 2, 1);
    camara.lookAt(0, 0, 0);
    camara.updateMatrixWorld();
    const mesa = criarMesaCanvas(THREE);
    const tamanho = 288;
    mesa.dimensionar(tamanho, tamanho, 1);
    const ctx = mesa.canvas.getContext('2d');
    for (const elemento of elementos) {
        const dado = dadoEmRepouso(THREE, elemento);
        const raio = Math.max(...dado.faces.flatMap(face => face.contorno.map(p => p.length())));
        dado.escala = tamanho * .48 / raio;
        dado.grupo.scale.setScalar(dado.escala);
        ctx.clearRect(-tamanho/2, -tamanho/2, tamanho, tamanho);
        mesa.desenharDado(dado, camara, true);
        const imagem = document.createElement('canvas');
        imagem.width = imagem.height = tamanho;
        imagem.setAttribute('aria-hidden', 'true');
        imagem.getContext('2d').drawImage(mesa.canvas, 0, 0);
        elemento.prepend(imagem);
    }
    mesa.liberar();
}
