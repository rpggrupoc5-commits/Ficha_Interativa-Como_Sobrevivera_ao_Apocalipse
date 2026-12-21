export const PASSO_MS = 8;
const PASSO_S = PASSO_MS / 1000;

export function progressoDoDado(dado, tempo) {
    return Math.min(1, Math.max(0, (tempo - dado.atraso) / dado.duracao));
}

const QUIQUES = [[0.25, 0.48, 0.32], [0.48, 0.63, 0.12], [0.63, 0.73, 0.04]];
const IMPACTOS = [0.25, ...QUIQUES.map(([, fim]) => fim)];
function alturaDoSalto(progresso) {
    if (progresso < 0.25) {
        const queda = progresso / 0.25;
        return (1 - queda) * (0.85 + 1.55 * queda);
    }

    for (const [inicio, fim, altura] of QUIQUES) {
        if (progresso < fim) {
            const salto = (progresso - inicio) / (fim - inicio);
            return 4 * altura * salto * (1 - salto);
        }
    }
    return 0;
}

function conterPosicao(posicao, min, max, margemInicial, margemFinal = margemInicial) {
    if (margemInicial + margemFinal > max - min) return (min + max) / 2;
    return Math.max(min + margemInicial, Math.min(max - margemFinal, posicao));
}

export function prepararLancamento(THREE, dados, limites, intensidade) {
    for (const dado of dados) {
        const escala = dado.escala;
        // Cada poliedro tem uma distância diferente do centro até os cantos.
        const raioExterno = escala * dado.raioExterno;
        dado.raio = raioExterno;
        dado.margemLateral = raioExterno + 1;
        // Na câmera inclinada, a altura também desloca a projeção para cima.
        dado.margemAlta = raioExterno * (Math.sqrt(5) + 1) / 2 + 2;
        dado.margemBaixa = raioExterno * Math.sqrt(5) / 2 + 2;
        const eixoX = Math.cos(dado.entrada);
        const eixoZ = Math.sin(dado.entrada);
        const faixa = escala * 3.4;
        const cima = Math.max(limites.cima, dado.linhaZ - faixa);
        const baixo = Math.min(limites.baixo, dado.linhaZ + faixa);
        const deslocamento = dado.posicaoEntrada * escala * 3.5;
        const pelaLateral = Math.abs(eixoX) >= Math.abs(eixoZ);
        const origemX = dados.length > 1 ? dado.colunaX : pelaLateral ? (eixoX > 0 ? limites.esquerda : limites.direita) : dado.colunaX + deslocamento;
        const origemZ = dados.length > 1 ? dado.linhaZ : pelaLateral ? dado.linhaZ + deslocamento : (eixoZ > 0 ? cima : baixo);
        dado.x = conterPosicao(dado.colunaX + (origemX - dado.colunaX) * intensidade, limites.esquerda, limites.direita, dado.margemLateral);
        dado.alturaFisica = alturaDoSalto(0) * dado.forca * intensidade * escala;
        dado.z = conterPosicao(dado.linhaZ + (origemZ - dado.linhaZ) * intensidade, limites.cima, limites.baixo,
            dado.margemAlta + dado.alturaFisica / 2, dado.margemBaixa);
        dado.vx = eixoX * dado.velocidade * escala * intensidade;
        dado.vz = eixoZ * dado.velocidade * escala * intensidade;
        dado.rodopio = dado.giroVertical * intensidade;
        dado.orientacao.copy(dado.fim).slerp(dado.orientacaoInicial, intensidade);
        dado.parouEm = null;
        dado.entrou = false;
        dado.impacto = 0;
    }
    return {
        dados, limites, intensidade, tempo: 0,
        eixo: new THREE.Vector3(), giro: new THREE.Quaternion()
    };
}

function rebaterNasBordas(dado, limites) {
    const x = conterPosicao(dado.x, limites.esquerda, limites.direita, dado.margemLateral);
    const z = conterPosicao(dado.z, limites.cima, limites.baixo, dado.margemAlta + dado.alturaFisica / 2, dado.margemBaixa);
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
    // Um pequeno espaço extra protege as quinas na projeção inclinada.
    const alcance = (a.raio + b.raio) * 1.08;
    const distancia2 = dx * dx + dz * dz;
    if (distancia2 >= alcance * alcance - 1e-6) return false;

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
    if (aproximacao <= 0) return true;

    const impulso = aproximacao * 1.65;
    a.vx -= impulso * parteA * nx;
    a.vz -= impulso * parteA * nz;
    b.vx += impulso * parteB * nx;
    b.vz += impulso * parteB * nz;

    // Um impacto fora do centro também pode mudar o giro.
    const tangente = (a.vx - b.vx) * -nz + (a.vz - b.vz) * nx;
    const torque = Math.max(-4, Math.min(4, tangente / alcance));
    for (const dado of [a, b]) {
        if (dado.parouEm !== null) dado.parouEm = null;
    }
    a.rodopio += torque * parteA;
    b.rodopio -= torque * parteB;
    return true;
}

export function avancarLancamento(lancamento, tempo) {
    const { dados, limites, intensidade, eixo, giro } = lancamento;
    while (lancamento.tempo + PASSO_MS <= tempo) {
        if (dados.every(dado => dado.parouEm !== null)) {
            lancamento.tempo = tempo;
            break;
        }
        lancamento.tempo += PASSO_MS;

        for (const dado of dados) {
            dado.entrou = lancamento.tempo >= dado.atraso;
            if (!dado.entrou || dado.parouEm !== null) continue;

            const progresso = progressoDoDado(dado, lancamento.tempo);
            dado.alturaFisica = alturaDoSalto(progresso) * dado.forca * intensidade * dado.escala;
            const noAr = dado.alturaFisica > dado.escala * 0.04;
            const impacto = progresso >= IMPACTOS[dado.impacto];
            if (impacto) dado.impacto++;
            if (impacto) {
                if (dado.desviarNoQuique) {
                    // A quina que toca o feltro desvia o avanço. O giro lateral
                    // influencia mais o primeiro quique e perde força nos seguintes.
                    const angulo = dado.rodopio * 0.07 / dado.impacto;
                    const c = Math.cos(angulo), s = Math.sin(angulo);
                    const vx = dado.vx;
                    dado.vx = vx * c - dado.vz * s;
                    dado.vz = vx * s + dado.vz * c;
                }
                dado.vx *= 0.82;
                dado.vz *= 0.82;
                dado.rodopio *= 0.78;
            }
            const atrito = noAr ? 0.998 : intensidade < 1 ? 0.923 : 0.971;
            dado.vx *= atrito;
            dado.vz *= atrito;
            dado.x += dado.vx * PASSO_S;
            dado.z += dado.vz * PASSO_S;
            rebaterNasBordas(dado, limites);
        }

        // Resolva também contatos encadeados contra a borda antes de desenhar.
        for (let passo = 0; passo < 6; passo++) {
            let contato = false;
            for (let i = 0; i < dados.length; i++) {
                const a = dados[i];
                if (!a.entrou) continue;
                for (let j = i + 1; j < dados.length; j++) {
                    const b = dados[j];
                    if (b.entrou && resolverImpacto(a, b)) contato = true;
                }
                rebaterNasBordas(a, limites);
            }
            if (!contato) break;
        }

        for (const dado of dados) {
            if (!dado.entrou) continue;
            rebaterNasBordas(dado, limites);
            if (dado.parouEm !== null) continue;

            dado.rodopio *= dado.alturaFisica > 0 ? 0.998 : 0.964;
            eixo.set(dado.vz / dado.raio, dado.rodopio, -dado.vx / dado.raio);
            const velocidadeAngular = eixo.length();
            if (velocidadeAngular > 0) {
                giro.setFromAxisAngle(eixo.multiplyScalar(1 / velocidadeAngular), Math.min(velocidadeAngular, 28) * PASSO_S);
                dado.orientacao.premultiply(giro).normalize();
            }

            if (!dado.alturaFisica && Math.hypot(dado.vx, dado.vz) < dado.escala * 0.15 &&
                Math.abs(dado.rodopio) < 0.5) {
                dado.vx = dado.vz = dado.rodopio = 0;
                dado.parouEm = lancamento.tempo;
            }
        }
    }
}
