import { TEMAS_DADOS, normalizarTemaDados } from './temas-dados.js?v=acabamentos-1';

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

function geometriaDoCorpo(THREE, faces, cores, texturizado) {
    const posicoes = [];
    const grupos = [];
    const cantos = new Map();
    const arestas = new Map();
    const chave = vertice => vertice.toArray().map(coordenada => Math.round(coordenada * 1e5)).join(',');

    for (const [indice, face] of faces.entries()) {
        const inicio = posicoes.length / 3;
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
        if (cores > 1) grupos.push([inicio, posicoes.length / 3 - inicio, indice % cores]);
    }

    const inicioDosCantos = posicoes.length / 3;
    for (const { normal, recortes } of cantos.values()) {
        adicionarPoligono(posicoes, ordemAoRedor(THREE, recortes, media(THREE, recortes), normal));
    }

    const geometria = new THREE.BufferGeometry();
    geometria.setAttribute('position', new THREE.Float32BufferAttribute(posicoes, 3));
    if (texturizado) {
        const uv = [];
        for (let i = 0; i < posicoes.length; i += 3) {
            const x = posicoes[i];
            const y = posicoes[i + 1];
            const z = posicoes[i + 2];
            uv.push(x * 0.8 + z * 0.45, y * 0.9 + z * 0.55);
        }
        geometria.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    }
    geometria.computeVertexNormals();
    if (cores > 1) {
        for (const grupo of grupos) geometria.addGroup(...grupo);
        geometria.addGroup(inicioDosCantos, posicoes.length / 3 - inicioDosCantos, 0);
    }
    return geometria;
}

function criarTexturaDosNumeros(THREE) {
    const numeros = [...Array.from({ length: 21 }, (_, i) => String(i)),
        '00', '20', '30', '40', '50', '60', '70', '80', '90'];
    const tamanho = 192;
    const escala = tamanho / 128;
    const atlas = document.createElement('canvas');
    atlas.width = 8 * tamanho;
    atlas.height = 4 * tamanho;
    const pincel = atlas.getContext('2d');
    pincel.font = '800 100px Arial, sans-serif';
    pincel.fillStyle = '#ffffff';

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
        pincel.scale(escala, escala);
        pincel.scale(106 / largura, (marcado ? 88 : 106) / altura);
        const linhaBase = (medidas.actualBoundingBoxAscent - medidas.actualBoundingBoxDescent) / 2;
        pincel.fillText(numero, (medidas.actualBoundingBoxLeft - medidas.actualBoundingBoxRight) / 2,
            linhaBase - (marcado ? 6 : 0));
        pincel.restore();
        if (marcado) pincel.fillRect(x + 28 * escala, y + 116 * escala, 72 * escala, 6 * escala);
        coordenadas.set(numero, [x / atlas.width, 1 - (y + tamanho) / atlas.height]);
    }

    const textura = new THREE.CanvasTexture(atlas);
    textura.colorSpace = THREE.SRGBColorSpace;
    textura.generateMipmaps = true;
    textura.minFilter = THREE.LinearMipmapLinearFilter;
    textura.magFilter = THREE.LinearFilter;
    textura.anisotropy = 4;
    return { textura, coordenadas };
}

function marcasDoDado(faces, lados) {
    if (lados !== 4) {
        return faces.map(face => ({
            ...face,
            rotulo: lados === 100 ? String(face.valor * 10).padStart(2, '0') : String(face.valor)
        }));
    }

    // No tetraedro, cada vértice mostra o mesmo número nas três faces que o tocam.
    return faces.flatMap(face => face.contorno.map(vertice => {
        const base = faces.find(outra => !outra.contorno.some(ponto => ponto.distanceToSquared(vertice) < 1e-10));
        const cima = vertice.clone().sub(face.centro).normalize();
        const direita = cima.clone().cross(face.normal);
        return {
            ...face, cima, direita,
            centroDaFace: face.centro,
            centro: face.centro.clone().lerp(vertice, 0.46),
            valor: base.valor, rotulo: String(base.valor)
        };
    }));
}

export function dimensoesDaMarca({ rotulo, centro, contorno, destaque }) {
    const raio = Math.min(...contorno.map((vertice, i) => {
        const aresta = contorno[(i + 1) % contorno.length].clone().sub(vertice);
        return aresta.clone().cross(centro.clone().sub(vertice)).length() / aresta.length();
    }));
    const altura = raio * (rotulo.length > 1 ? 0.54 : 0.7) * (destaque ? 1.12 : 1);
    return { altura, largura: altura * (rotulo.length > 1 ? 1.45 : rotulo === '1' ? 0.55 : 0.75) };
}

function geometriaDosNumeros(THREE, marcas, coordenadas) {
    const posicoes = [];
    const uvs = [];
    for (const marca of marcas) {
        const { rotulo, centro, normal, direita, cima } = marca;
        const [u, v] = coordenadas.get(rotulo);
        const { largura, altura } = dimensoesDaMarca(marca);
        const origem = centro.clone().addScaledVector(normal, 0.002);
        const cantos = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
        adicionarPoligono(posicoes, cantos.map(([x, y]) => origem.clone()
            .addScaledVector(direita, x * largura)
            .addScaledVector(cima, y * altura)));
        uvs.push(u, v, u + 1 / 8, v, u + 1 / 8, v + 1 / 4,
            u, v, u + 1 / 8, v + 1 / 4, u, v + 1 / 4);
    }

    const geometria = new THREE.BufferGeometry();
    geometria.setAttribute('position', new THREE.Float32BufferAttribute(posicoes, 3));
    geometria.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));

    const indiceDestaque = marcas.findIndex(marca => marca.destaque);
    if (indiceDestaque !== -1) {
        const inicio = indiceDestaque * 6;
        const fim = inicio + 6;
        if (inicio > 0) geometria.addGroup(0, inicio, 0);
        geometria.addGroup(inicio, 6, 1);
        const total = posicoes.length / 3;
        if (fim < total) geometria.addGroup(fim, total - fim, 0);
    }
    return geometria;
}

function orientacaoNaMesa(THREE, face, marca, lados) {
    const base = new THREE.Matrix4().makeBasis(face.direita, face.cima, face.normal);
    const repouso = new THREE.Quaternion().setFromEuler(new THREE.Euler(lados === 4 ? Math.PI / 2 : -Math.PI / 2, 0, 0))
        .multiply(new THREE.Quaternion().setFromRotationMatrix(base).invert());
    if (lados !== 4) return repouso;

    const normalDaMarca = marca.normal.clone().applyQuaternion(repouso);
    const giro = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.atan2(normalDaMarca.x, normalDaMarca.z));
    return giro.multiply(repouso);
}

export function planejarFaceEmRepouso(THREE, dado, orientacao) {
    const vertical = new THREE.Vector3(0, dado.lados === 4 ? -1 : 1, 0);
    const verticalLocal = vertical.clone().applyQuaternion(orientacao.clone().invert());
    const face = dado.faces.reduce((maisProxima, outra) =>
        outra.normal.dot(verticalLocal) > maisProxima.normal.dot(verticalLocal) ? outra : maisProxima);

    const normalEmMovimento = face.normal.clone().applyQuaternion(orientacao).normalize();
    const ajuste = new THREE.Quaternion().setFromUnitVectors(normalEmMovimento, vertical);
    const orientacaoApoiada = ajuste.clone().multiply(orientacao);

    // Escolhe de antemão uma rotação que preserve o sólido e leve o resultado à face que vai pousar.
    const fonte = dado.faceDoResultado;
    const matriz = new THREE.Matrix4().makeBasis(face.direita, face.cima, face.normal)
        .multiply(new THREE.Matrix4().makeBasis(fonte.direita, fonte.cima, fonte.normal).transpose());
    const trocaDeFace = new THREE.Quaternion().setFromRotationMatrix(matriz).normalize();
    const simetria = new THREE.Quaternion();
    const direcao = new THREE.Vector3();
    const candidato = new THREE.Quaternion();
    const final = new THREE.Quaternion();
    const repeticoes = dado.lados === 10 || dado.lados === 100 ? 1 : face.contorno.length;
    let melhorLeitura = -Infinity;

    for (let i = 0; i < repeticoes; i += 1) {
        candidato.setFromAxisAngle(face.normal, i * 2 * Math.PI / repeticoes).multiply(trocaDeFace);
        final.copy(orientacaoApoiada).multiply(candidato);
        direcao.copy(dado.lados === 4 ? dado.normalDoNumero : fonte.cima).applyQuaternion(final);
        const leitura = dado.lados === 4 ? direcao.z : -direcao.z;
        if (leitura > melhorLeitura) {
            melhorLeitura = leitura;
            simetria.copy(candidato);
        }
    }
    // Deixa o número legível sem alinhar todos os dados exatamente iguais.
    // O giro é do sólido inteiro em torno da vertical e mantém a face sorteada.
    final.copy(orientacaoApoiada).multiply(simetria);
    direcao.copy(dado.lados === 4 ? dado.normalDoNumero : fonte.cima).applyQuaternion(final);
    const giro = dado.lados === 4 ? -Math.atan2(direcao.x, direcao.z) : Math.atan2(direcao.x, -direcao.z);
    const desvio = 0.25 * Math.sin(2 * giro);
    ajuste.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), giro - desvio));
    return { ajuste, simetria };
}

function criarTexturaCamuflagem(THREE, cores) {
    const tela = document.createElement('canvas');
    tela.width = tela.height = 32;
    const pincel = tela.getContext('2d');
    pincel.fillStyle = cores[0];
    pincel.fillRect(0, 0, 32, 32);

    const manchas = [
        [[0, 3, 11, 4], [5, 7, 11, 4], [12, 11, 5, 5], [25, 18, 7, 5], [19, 23, 13, 4], [2, 26, 6, 4]],
        [[20, 0, 8, 5], [17, 5, 7, 4], [1, 16, 7, 5], [6, 20, 8, 4], [14, 29, 8, 3], [28, 10, 4, 4]]
    ];
    manchas.forEach((blocos, indice) => {
        pincel.fillStyle = cores[indice + 1];
        blocos.forEach(bloco => pincel.fillRect(...bloco));
    });

    const textura = new THREE.CanvasTexture(tela);
    textura.colorSpace = THREE.SRGBColorSpace;
    textura.wrapS = textura.wrapT = THREE.RepeatWrapping;
    textura.magFilter = THREE.NearestFilter;
    return textura;
}

function pontosDeApoio(THREE, geometria) {
    const atributo = geometria.getAttribute('position');
    const pontos = new Map();
    for (let i = 0; i < atributo.count; i += 1) {
        const ponto = new THREE.Vector3().fromBufferAttribute(atributo, i);
        pontos.set(ponto.toArray().join(','), ponto);
    }
    return [...pontos.values()];
}

let atlasNumeros;
// O mesmo mapeamento de faces alimenta a mesa animada e a imagem estática.
function identificarFace(modelo, lados, numero) {
    const valor = lados === 100 ? numero / 10 : lados === 10 ? numero % 10 : numero;
    const face = modelo.faces.find(face => face.valor === valor);
    if (!face) return null;
    const marca = modelo.marcas.find(marca => marca.valor === valor);
    const rotuloFinal = lados === 10 && numero === 10 ? '10' : marca.rotulo;
    return { face, marca, rotuloFinal };
}

function destacarResultado(modelo, lados, marca, rotuloFinal) {
    const centro = lados === 4 ? marca.centro.clone().lerp(marca.centroDaFace, 0.42) : marca.centro;
    const final = { ...marca, centro, rotulo: rotuloFinal, destaque: true };
    return modelo.marcas.map(outra => outra === marca ? final : outra);
}

const formasLeves = new Map();
export function dadoEmRepouso(THREE, elemento) {
    const lados = Number(elemento.dataset.lados);
    if (!formasLeves.has(lados)) {
        const faces = montarFaces(THREE, lados);
        formasLeves.set(lados, { faces, marcas: marcasDoDado(faces, lados) });
    }
    const modelo = formasLeves.get(lados);
    const { face, marca, rotuloFinal } = identificarFace(modelo, lados, Number(elemento.dataset.valor));
    const grupo = new THREE.Object3D();
    grupo.quaternion.copy(orientacaoNaMesa(THREE, face, marca, lados));
    return {
        grupo, faces: modelo.faces, tema: TEMAS_DADOS[normalizarTemaDados(elemento.dataset.temaDados)],
        resultado: { visible: true }, marcasEmRepouso: destacarResultado(modelo, lados, marca, rotuloFinal)
    };
}

// A projeção em Canvas só precisa das faces, das marcas e dos apoios.
// Conserve os mesmos chanfros da malha original, uma vez por formato,
// sem criar atlas, materiais ou uma malha de números para cada resultado.
export function montarDadosCanvas(THREE, elementos) {
    const objetos = elementos.map(elemento => {
        const dado = dadoEmRepouso(THREE, elemento);
        const lados = Number(elemento.dataset.lados);
        const modelo = formasLeves.get(lados);
        if (!modelo.apoio) {
            const corpo = geometriaDoCorpo(THREE, modelo.faces, 1, false);
            modelo.apoio = pontosDeApoio(THREE, corpo);
            // O Canvas desenha até a quina inteira, além do chanfro de apoio.
            modelo.raioExterno = Math.max(...modelo.faces.flatMap(f => f.contorno.map(p => p.length())));
            corpo.dispose();
        }
        const { face, marca } = identificarFace(modelo, lados, Number(elemento.dataset.valor));
        return {
            ...dado, elemento, lados, numeros: { visible: true }, marcas: modelo.marcas,
            apoio: modelo.apoio, raioExterno: modelo.raioExterno,
            faceDoResultado: face, normalDoNumero: marca.normal, fim: dado.grupo.quaternion.clone()
        };
    });
    return { objetos, liberar() {} };
}

export function montarDados3D(THREE, elementos, temaId) {
    const { textura, coordenadas } = atlasNumeros ??= criarTexturaDosNumeros(THREE);
    const estilos = new Map();
    function materiais(id) {
        if (estilos.has(id)) return estilos.get(id);
        const tema = TEMAS_DADOS[id];
        const camuflagem = tema.camuflagem ? criarTexturaCamuflagem(THREE, tema.corpo) : null;
        const corpos = camuflagem
            ? [new THREE.MeshStandardMaterial({ map: camuflagem, roughness: 0.87 })]
            : tema.corpo.map(color => {
                const material = {
                    color,
                    metalness: tema.metalico ?? 0,
                    roughness: tema.rugosidade ?? (tema.translucido ? 0.3 : 0.87)
                };
                if (!tema.verniz && !tema.translucido) return new THREE.MeshStandardMaterial(material);
                return new THREE.MeshPhysicalMaterial({
                    ...material,
                    clearcoat: tema.verniz ?? 0.8,
                    clearcoatRoughness: tema.verniz ? 0.24 : 0,
                    transparent: Boolean(tema.translucido),
                    opacity: tema.opacidade ?? (tema.translucido ? 0.82 : 1)
                });
            });
        const corpo = corpos.length === 1 ? corpos[0] : corpos;
        const pintura = new THREE.MeshBasicMaterial({
            color: tema.numeros, map: textura, transparent: true, depthWrite: false, toneMapped: false
        });
        const pinturaDasOutrasFaces = pintura.clone();
        const tintaEscura = pintura.color.r + pintura.color.g + pintura.color.b < 0.6;
        pinturaDasOutrasFaces.color.lerp(corpos[0].color, tintaEscura ? 0.06 : 0.14);
        const pinturasEmRepouso = [pinturaDasOutrasFaces, pintura];
        const estilo = { corpos, corpo, pintura, pinturaDasOutrasFaces, pinturasEmRepouso, camuflagem };
        estilos.set(id, estilo);
        return estilo;
    }
    const modelos = new Map();
    const objetos = elementos.map(elemento => {
        const lados = Number(elemento.dataset.lados);
        const id = normalizarTemaDados(elemento.dataset.temaDados || temaId);
        const { corpos, corpo, pintura, pinturasEmRepouso, camuflagem } = materiais(id);
        const chave = `${lados}:${corpos.length}:${Boolean(camuflagem)}`;
        if (!modelos.has(chave)) {
            const faces = montarFaces(THREE, lados);
            const marcas = marcasDoDado(faces, lados);
            const geometria = geometriaDoCorpo(THREE, faces, corpos.length, Boolean(camuflagem));
            modelos.set(chave, {
                faces, marcas, corpo: geometria,
                numeros: geometriaDosNumeros(THREE, marcas, coordenadas),
                resultados: new Map(),
                apoio: pontosDeApoio(THREE, geometria)
            });
        }
        const modelo = modelos.get(chave);
        const resultadoFace = identificarFace(modelo, lados, Number(elemento.dataset.valor));
        if (!resultadoFace) return null;
        const { face, marca, rotuloFinal } = resultadoFace;
        if (!modelo.resultados.has(rotuloFinal)) {
            const marcasEmRepouso = destacarResultado(modelo, lados, marca, rotuloFinal);
            modelo.resultados.set(rotuloFinal, {
                marcas: marcasEmRepouso,
                geometria: geometriaDosNumeros(THREE, marcasEmRepouso, coordenadas)
            });
        }
        const grupo = new THREE.Group();
        const numeros = new THREE.Mesh(modelo.numeros, pintura);
        const repouso = modelo.resultados.get(rotuloFinal);
        const resultado = new THREE.Mesh(repouso.geometria, pinturasEmRepouso);
        // Preserve a cobertura parcial dos pixels nas bordas, inclusive nos dados translúcidos.
        numeros.renderOrder = resultado.renderOrder = 1;
        grupo.add(new THREE.Mesh(modelo.corpo, corpo), numeros, resultado);
        return {
            elemento, grupo, numeros, resultado, lados, apoio: modelo.apoio,
            tema: TEMAS_DADOS[id], marcas: modelo.marcas, marcasEmRepouso: repouso.marcas,
            raioExterno: Math.max(...modelo.apoio.map(ponto => ponto.length())),
            faces: modelo.faces, faceDoResultado: face, normalDoNumero: marca.normal,
            fim: orientacaoNaMesa(THREE, face, marca, lados)
        };
    });
    return {
        objetos: objetos.filter(Boolean),
        liberar() {
            for (const modelo of modelos.values()) {
                modelo.corpo.dispose();
                modelo.numeros.dispose();
                for (const resultado of modelo.resultados.values()) resultado.geometria.dispose();
            }
            for (const estilo of estilos.values()) {
                estilo.camuflagem?.dispose();
                estilo.corpos.forEach(material => material.dispose());
                estilo.pinturaDasOutrasFaces.dispose();
                estilo.pintura.dispose();
            }
            // O atlas de números é único e compartilhado entre lançamentos.
        }
    };
}

