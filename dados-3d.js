const COR_NUMEROS = '#a6ff36';

function facesDoDado(THREE, lados) {
    if (lados === 10 || lados === 100) {
        const cosseno = Math.cos(Math.PI / 5);
        const altura = (1 - cosseno) / (1 + cosseno);
        const anel = Array.from({ length: 10 }, (_, i) => {
            const angulo = i * Math.PI / 5;
            return new THREE.Vector3(Math.cos(angulo), i % 2 ? -altura : altura, Math.sin(angulo));
        });

        // Os quatro vértices de cada pipa estão no mesmo plano.
        return anel.map((vertice, i) => [
            new THREE.Vector3(0, i % 2 ? 1 : -1, 0),
            anel[(i + 9) % 10],
            vertice,
            anel[(i + 1) % 10]
        ]);
    }

    const formas = {
        4: () => new THREE.TetrahedronGeometry(1.13, 0),
        6: () => new THREE.BoxGeometry(1.5, 1.5, 1.5),
        8: () => new THREE.OctahedronGeometry(1.14, 0),
        12: () => new THREE.DodecahedronGeometry(1.08, 0),
        20: () => new THREE.IcosahedronGeometry(1.12, 0)
    };
    const geometria = formas[lados]();
    const posicoes = geometria.getAttribute('position');
    const indices = geometria.getIndex();
    const planos = [];

    for (let i = 0; i < (indices?.count ?? posicoes.count); i += 3) {
        const triangulo = [0, 1, 2].map(offset => new THREE.Vector3().fromBufferAttribute(
            posicoes, indices ? indices.getX(i + offset) : i + offset
        ));
        const normal = normalExterior(THREE, triangulo);
        let plano = planos.find(face => normal.dot(face.normal) > 0.99999);
        if (!plano) {
            plano = { normal, vertices: [] };
            planos.push(plano);
        }
        for (const vertice of triangulo) {
            if (!plano.vertices.some(outro => outro.distanceToSquared(vertice) < 1e-10)) {
                plano.vertices.push(vertice);
            }
        }
    }

    geometria.dispose();
    return planos.map(plano => plano.vertices);
}

function normalExterior(THREE, vertices) {
    const normal = new THREE.Triangle(...vertices.slice(0, 3)).getNormal(new THREE.Vector3());
    return normal.dot(vertices[0]) < 0 ? normal.negate() : normal;
}

function media(THREE, vertices) {
    return vertices.reduce((centro, vertice) => centro.add(vertice), new THREE.Vector3())
        .multiplyScalar(1 / vertices.length);
}

function ordemAoRedor(THREE, vertices, centro, normal, referencia = vertices[0]) {
    const eixoX = referencia.clone().sub(centro).normalize();
    const eixoY = new THREE.Vector3().crossVectors(normal, eixoX).normalize();
    const angulo = vertice => Math.atan2(vertice.dot(eixoY) - centro.dot(eixoY),
        vertice.dot(eixoX) - centro.dot(eixoX));
    return [...vertices].sort((a, b) => angulo(a) - angulo(b));
}

function montarFaces(THREE, lados) {
    const faces = facesDoDado(THREE, lados).map(vertices => {
        const normal = normalExterior(THREE, vertices);
        const centro = media(THREE, vertices);
        const contorno = ordemAoRedor(THREE, vertices, centro, normal);
        const referencia = lados === 6 ? centro.clone().sub(
            contorno[0].clone().add(contorno[1]).multiplyScalar(0.5).sub(centro)
        ) : vertices[0];
        const cima = referencia.clone().sub(centro).normalize();
        const direita = new THREE.Vector3().crossVectors(cima, normal);
        return { normal, centro, contorno, cima, direita };
    });

    const pares = lados === 10 || lados === 100 ? 10 : lados;
    const primeiro = lados === 10 || lados === 100 ? 0 : 1;
    let valor = primeiro;
    for (const face of faces) {
        if (face.valor !== undefined) continue;
        face.valor = valor;
        if (lados !== 4) {
            const oposta = faces.find(outra => face.normal.dot(outra.normal) < -0.99999);
            oposta.valor = (2 * primeiro + pares - 1) - valor;
        }
        valor += 1;
    }
    return faces;
}

function adicionarPoligono(posicoes, vertices) {
    for (let i = 1; i < vertices.length - 1; i += 1) {
        for (const vertice of [vertices[0], vertices[i], vertices[i + 1]]) {
            posicoes.push(vertice.x, vertice.y, vertice.z);
        }
    }
}

function geometriaDoCorpo(THREE, faces) {
    const posicoes = [];
    const cantos = new Map();
    const arestas = new Map();
    const chave = vertice => vertice.toArray().map(coordenada => Math.round(coordenada * 1e5)).join(',');

    for (const face of faces) {
        const ids = face.contorno.map(chave);
        const recortes = face.contorno.map(vertice => vertice.clone().lerp(face.centro, 0.045));
        adicionarPoligono(posicoes, recortes);
        for (let i = 0; i < ids.length; i += 1) {
            const seguinte = (i + 1) % ids.length;
            const idCanto = ids[i];
            const idAresta = [idCanto, ids[seguinte]].sort().join('|');
            if (!cantos.has(idCanto)) cantos.set(idCanto, { normal: face.contorno[i].clone().normalize(), recortes: [] });
            cantos.get(idCanto).recortes.push(recortes[i]);
            const outraFace = arestas.get(idAresta);
            if (outraFace) {
                adicionarPoligono(posicoes, [recortes[seguinte], recortes[i], ...outraFace]);
            } else {
                arestas.set(idAresta, [recortes[seguinte], recortes[i]]);
            }
        }
    }

    for (const { normal, recortes } of cantos.values()) {
        adicionarPoligono(posicoes, ordemAoRedor(THREE, recortes, media(THREE, recortes), normal));
    }

    const geometria = new THREE.BufferGeometry();
    geometria.setAttribute('position', new THREE.Float32BufferAttribute(posicoes, 3));
    geometria.computeVertexNormals();
    return geometria;
}

function criarTexturaDosNumeros(THREE) {
    const numeros = [...Array.from({ length: 21 }, (_, i) => String(i)),
        '00', '20', '30', '40', '50', '60', '70', '80', '90'];
    const tamanho = 128;
    const atlas = document.createElement('canvas');
    atlas.width = 8 * tamanho;
    atlas.height = 4 * tamanho;
    const pincel = atlas.getContext('2d');
    pincel.font = '800 100px Arial, sans-serif';
    pincel.fillStyle = COR_NUMEROS;

    const coordenadas = new Map();
    for (const [indice, numero] of numeros.entries()) {
        const x = (indice % 8) * tamanho;
        const y = Math.floor(indice / 8) * tamanho;
        const medidas = pincel.measureText(numero);
        const largura = medidas.actualBoundingBoxLeft + medidas.actualBoundingBoxRight;
        const altura = medidas.actualBoundingBoxAscent + medidas.actualBoundingBoxDescent;
        const marcado = numero === '6' || numero === '9';
        pincel.save();
        pincel.translate(x + tamanho / 2, y + tamanho / 2);
        pincel.scale(106 / largura, (marcado ? 88 : 106) / altura);
        const linhaBase = (medidas.actualBoundingBoxAscent - medidas.actualBoundingBoxDescent) / 2;
        pincel.fillText(numero, (medidas.actualBoundingBoxLeft - medidas.actualBoundingBoxRight) / 2,
            linhaBase - (marcado ? 6 : 0));
        pincel.restore();
        if (marcado) pincel.fillRect(x + 28, y + 116, 72, 6);
        coordenadas.set(numero, [x / atlas.width, 1 - (y + tamanho) / atlas.height]);
    }

    const textura = new THREE.CanvasTexture(atlas);
    textura.colorSpace = THREE.SRGBColorSpace;
    return { textura, coordenadas };
}

function geometriaDosNumeros(THREE, faces, lados, coordenadas) {
    const posicoes = [];
    const uvs = [];
    for (const face of faces) {
        const rotulo = lados === 100 ? String(face.valor * 10).padStart(2, '0') : String(face.valor);
        const [u, v] = coordenadas.get(rotulo);
        const raio = Math.min(...face.contorno.map((vertice, i) => {
            const aresta = face.contorno[(i + 1) % face.contorno.length].clone().sub(vertice);
            return aresta.clone().cross(face.centro.clone().sub(vertice)).length() / aresta.length();
        }));
        const altura = raio * (rotulo.length > 1 ? 0.54 : 0.7);
        const largura = altura * (rotulo.length > 1 ? 1.5 : 0.82);
        const centro = face.centro.clone().addScaledVector(face.normal, 0.002);
        const cantos = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
        adicionarPoligono(posicoes, cantos.map(([x, y]) => centro.clone()
            .addScaledVector(face.direita, x * largura)
            .addScaledVector(face.cima, y * altura)));
        uvs.push(u, v, u + 1 / 8, v, u + 1 / 8, v + 1 / 4,
            u, v, u + 1 / 8, v + 1 / 4, u, v + 1 / 4);
    }

    const geometria = new THREE.BufferGeometry();
    geometria.setAttribute('position', new THREE.Float32BufferAttribute(posicoes, 3));
    geometria.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    return geometria;
}

function orientacaoDoResultado(THREE, face) {
    const base = new THREE.Matrix4().makeBasis(face.direita, face.cima, face.normal);
    const inclinacao = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.30, 0.31, -0.06));
    return inclinacao.multiply(new THREE.Quaternion().setFromRotationMatrix(base).invert());
}

export function montarDados3D(THREE, elementos) {
    const { textura, coordenadas } = criarTexturaDosNumeros(THREE);
    const corpo = new THREE.MeshStandardMaterial({ color: 0x282b2c, metalness: 0, roughness: 0.87 });
    const pintura = new THREE.MeshBasicMaterial({ map: textura, alphaTest: 0.45, toneMapped: false });
    const modelos = new Map();
    const objetos = elementos.map(elemento => {
        const lados = Number(elemento.dataset.lados);
        if (!modelos.has(lados)) {
            const faces = montarFaces(THREE, lados);
            modelos.set(lados, {
                faces,
                corpo: geometriaDoCorpo(THREE, faces),
                numeros: geometriaDosNumeros(THREE, faces, lados, coordenadas)
            });
        }
        const modelo = modelos.get(lados);
        const grupo = new THREE.Group();
        grupo.add(new THREE.Mesh(modelo.corpo, corpo), new THREE.Mesh(modelo.numeros, pintura));
        const numero = Number(elemento.dataset.valor);
        const valorFace = lados === 100 ? numero / 10 : lados === 10 ? numero % 10 : numero;
        const face = modelo.faces.find(face => face.valor === valorFace);
        return { elemento, grupo, fim: orientacaoDoResultado(THREE, face) };
    });
    return {
        objetos,
        liberar() {
            for (const modelo of modelos.values()) {
                modelo.corpo.dispose();
                modelo.numeros.dispose();
            }
            corpo.dispose();
            pintura.dispose();
            textura.dispose();
        }
    };
}
