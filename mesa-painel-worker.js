import * as THREE from './vendor/three.module.min.js?v=170';
import { montarDadosCanvas } from './dados-3d.js?v=mesa-pc-5';
import { jogarDadosNaMesa } from './mesa-dados-3d.js?v=painel-3';

let mesa, painel;
self.onmessage = ({ data }) => {
    const { id, tipo } = data;
    if (tipo === 'abrir') {
        mesa?.liberar();
        const enviar = (tipo, qualidade) => postMessage({ id, tipo, qualidade });
        painel = { ...data, aoPousar: () => enviar('pouso'), aoReduzir: q => enviar('qualidade', q) };
        const { objetos } = montarDadosCanvas(THREE, data.dados);
        mesa = jogarDadosNaMesa(THREE, null, objetos, () => enviar('impacto'), painel);
        return;
    }
    if (!mesa || painel.id !== id) return;
    switch (tipo) {
        case 'confirmar':
            painel.pendente = false;
            break;
        case 'tamanho':
            Object.assign(painel, data.medidas);
            mesa.redimensionar();
            break;
        case 'rolar':
            painel.scroll = data.scroll;
            mesa.rolarMesa();
            break;
        case 'visivel':
            painel.visivel = data.visivel;
            mesa.visibilidade();
            break;
        case 'fechar':
            mesa.liberar();
            mesa = painel = null;
    }
};
