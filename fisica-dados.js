const PASSO_MS = 8;
const PASSO_S = PASSO_MS / 1000;

export function progressoDoDado(dado, tempo) {
    return Math.min(1, Math.max(0, (tempo - dado.atraso) / dado.duracao));
}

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

function conterPosicao(posicao, min, max, raio) {
    const margem = Math.min(raio, (max - min) / 2);
    return Math.max(min + margem, Math.min(max - margem, posicao));
}

export function prepararLancamento(THREE, dados, limites, intensidade) {
    for (const dado of dados) {
        const escala = dado.escala;
        dado.raio = escala * 0.86;
        const alcance = escala * dado.alcance * intensidade;
        const x = conterPosicao(dado.alvoX + Math.cos(dado.entrada) * alcance, limites.esquerda, limites.direita, dado.raio);
        const z = conterPosicao(dado.alvoZ + Math.sin(dado.entrada) * alcance, limites.cima, limites.baixo, dado.raio);
        const pontoDeEncontroX = dado.alvoX * (1 - intensidade * 0.76);
        const pontoDeEncontroZ = dado.alvoZ - Math.max(-escala, Math.min(escala, dado.alvoZ * 0.26)) * intensidade;

        dado.x = x;
        dado.z = z;
        dado.vx = (pontoDeEncontroX - x) / dado.tempoDeEntrada - Math.sin(dado.entrada) * dado.desvio * escala * intensidade;
        dado.vz = (pontoDeEncontroZ - z) / dado.tempoDeEntrada + Math.cos(dado.entrada) * dado.desvio * escala * intensidade;
        dado.alturaFisica = alturaDoSalto(0) * dado.forca * intensidade * escala;
        dado.rodopio = dado.giroVertical * intensidade;
        dado.orientacao.copy(dado.fim).slerp(dado.orientacaoInicial, intensidade);
        dado.colidivel = false;
    }
    return {
        dados, limites, intensidade, tempo: 0,
        eixo: new THREE.Vector3(), giro: new THREE.Quaternion()
    };
}

function rebaterNasBordas(dado, limites) {
    const x = conterPosicao(dado.x, limites.esquerda, limites.direita, dado.raio);
    const z = conterPosicao(dado.z, limites.cima, limites.baixo, dado.raio);
    if (x !== dado.x && dado.vx * (dado.x - x) > 0) {
        dado.vx *= -0.65;
        dado.rodopio *= -0.75;
    }
    if (z !== dado.z && dado.vz * (dado.z - z) > 0) {
        dado.vz *= -0.65;
        dado.rodopio *= -0.75;
    }
    dado.x = x;
    dado.z = z;
}

function resolverImpacto(a, b) {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const alcance = a.raio + b.raio;
    const distancia2 = dx * dx + dz * dz;
    if (distancia2 >= alcance * alcance ||
        Math.abs(a.alturaFisica - b.alturaFisica) > Math.min(a.raio, b.raio)) return;

    const distancia = Math.sqrt(distancia2);
    const nx = distancia ? dx / distancia : 1;
    const nz = distancia ? dz / distancia : 0;
    const massaA = a.raio ** 2;
    const massaB = b.raio ** 2;
    const parteA = massaB / (massaA + massaB);
    const parteB = 1 - parteA;
    const penetracao = alcance - distancia;

    a.x -= penetracao * parteA * nx;
    a.z -= penetracao * parteA * nz;
    b.x += penetracao * parteB * nx;
    b.z += penetracao * parteB * nz;

    const aproximacao = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
    if (aproximacao <= 0) return;

    const impulso = aproximacao * 1.65;
    a.vx -= impulso * parteA * nx;
    a.vz -= impulso * parteA * nz;
    b.vx += impulso * parteB * nx;
    b.vz += impulso * parteB * nz;

    // Um impacto fora do centro também pode mudar o giro.
    const tangente = (a.vx - b.vx) * -nz + (a.vz - b.vz) * nx;
    const torque = Math.max(-4, Math.min(4, tangente / alcance));
    a.rodopio += torque * parteA;
    b.rodopio -= torque * parteB;
}

export function avancarLancamento(lancamento, tempo) {
    const { dados, limites, intensidade, eixo, giro } = lancamento;
    while (lancamento.tempo + PASSO_MS <= tempo) {
        lancamento.tempo += PASSO_MS;

        for (const dado of dados) {
            const progresso = progressoDoDado(dado, lancamento.tempo);
            dado.emMovimento = lancamento.tempo >= dado.atraso && progresso < 1;
            dado.colidivel = dado.emMovimento && progresso < 0.72;
            if (!dado.emMovimento) continue;

            dado.alturaFisica = alturaDoSalto(progresso) * dado.forca * intensidade * dado.escala;
            const atrito = dado.alturaFisica > dado.escala * 0.12 ? 0.994 : 0.975;
            dado.vx *= atrito;
            dado.vz *= atrito;
            dado.x += dado.vx * PASSO_S;
            dado.z += dado.vz * PASSO_S;
            rebaterNasBordas(dado, limites);
        }

        for (let i = 0; i < dados.length; i += 1) {
            if (!dados[i].colidivel) continue;
            for (let j = i + 1; j < dados.length; j += 1) {
                if (dados[j].colidivel) resolverImpacto(dados[i], dados[j]);
            }
        }

        for (const dado of dados) {
            if (!dado.emMovimento) continue;
            if (!dado.colidivel) continue;
            rebaterNasBordas(dado, limites);
            dado.rodopio *= 0.994;
            eixo.set(dado.vz / dado.raio, dado.rodopio, -dado.vx / dado.raio);
            const velocidadeAngular = eixo.length();
            if (velocidadeAngular > 0) {
                giro.setFromAxisAngle(eixo.multiplyScalar(1 / velocidadeAngular), Math.min(velocidadeAngular, 28) * PASSO_S);
                dado.orientacao.premultiply(giro);
            }
        }
    }
}
