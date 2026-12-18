const iniciativas = {
    entrar:'Role o dado para entrar na ordem da rodada.',
    andar:'Digite a distância em quadrados antes de andar. Cada quadrado usa um ponto de Movimentação.',
    quadrados:'Quantos quadrados quer percorrer agora? Informe um número inteiro a partir de 1.',
    atrasar:'Escolha quem deve agir antes de você e confirme para esperar a vez dessa pessoa.',
    destino:'Escolha o personagem depois de quem você quer agir.',
    desempatar:'Role novamente para decidir a ordem entre os empatados.',
    perceber:'Quando o Mestre pedir, role para tentar notar um perigo ou uma pessoa escondida.',
    esgueirar:'Quando o Mestre pedir, role para tentar passar despercebido.',
    observador:'Escolha quem vai tentar notar o perigo.',
    esgueira:'Escolha quem se esconde. Para uma armadilha ou perigo fixo, deixe Perigo do ambiente.',
    dificuldade:'Digite o total que o personagem precisa alcançar para notar o perigo do ambiente.',
    percepcao:'Envia o teste para a ficha escolhida. Se houver alguém escondido, a Furtividade vem primeiro.',
    avancar:'Começa a rodada, passa a vez ou abre a rodada seguinte conforme a etapa indicada.',
    personagens:'Marque as fichas para as quais o Mestre vai rolar. No computador, use Ctrl ou Command para marcar várias.',
    inscrever:'Role a iniciativa dos personagens do Mestre selecionados.',
    'rolar-jogadores':'Role pelo jogador selecionado se ele não puder usar a ficha.'
};
const campos = {
    'btn-voltar-painel':'Volte à lista de fichas para escolher outro personagem.',
    'gm-voltar-visao':'Volte ao resumo da mesa para acompanhar o combate e os pedidos.',
    'gm-radio-volume':'Ajuste o som que você ouve no comunicador.',
    'gm-dock-tamanho-texto':'Aumente ou diminua as letras da Central.',
    'gm-dock-radio-power':'Ligue ou desligue o comunicador da Central.',
    'gm-fim-confirmar':'Fecha o combate atual para toda a mesa.',
    'gm-fim-cancelar':'Mantenha o combate na mesma etapa.',
    'gm-historico-testes':'Alterne entre os cinco resultados mais recentes e a lista completa.',
    'arma-modal-nome':'Dê um nome curto para reconhecer esta arma na hora do ataque.',
    'arma-modal-tipo':'Escolha entre arma branca e arma de fogo.',
    'arma-modal-categoria':'Descreva a categoria da arma para identificá-la no Arsenal.',
    'arma-modal-familia':'Indique o grupo da arma para aplicar o treinamento correto.',
    'arma-modal-modelo':'Escolha o modelo da arma para preencher os dados disponíveis.',
    'arma-modal-atributo':'Escolha qual atributo a ficha usará na jogada de ataque.',
    'arma-modal-dano':'Escreva os dados usados para calcular o dano. Por exemplo, 1d6.',
    'arma-modal-movimentos-gastos':'Informe quantos pontos de Movimentação cada ataque consome. Use zero se for gratuito.',
    'arma-modal-movimentos-ataque':'Limite de ataques por turno. Deixe vazio quando não houver um limite configurado.',
    'arma-modal-usa-municao':'Marque para controlar a carga da arma e a reserva na mochila.',
    'arma-modal-capacidade':'Quantidade máxima de munição que cabe na arma.',
    'arma-modal-tipo-municao':'Use o mesmo tipo indicado na pilha de munição da mochila.',
    'arma-modal-area':'Indique a área que o disparo atinge.',
    'rolagem-atributo-confirmar':'Confirme o ajuste e jogue os dados. O resultado aparecerá na tela.',
    'gm-combate-iniciar':'Abre a preparação do combate para os jogadores rolarem as iniciativas.',
    'gm-combate-encerrar':'Pede confirmação antes de fechar o combate da mesa.',
    'arma-combate':'Escolha uma arma do Arsenal para usar nesta vez. O número ao lado mostra a munição.',
    'pv-atual':'Quantos pontos de vida restam depois dos ferimentos ou da cura.',
    'pv-maximo':'Quantos pontos de vida o personagem tem quando está totalmente recuperado.',
    movimentacao:'Quantidade de pontos que o personagem pode gastar em ações e deslocamento.',
    'btn-salvar-ficha':'Grava as mudanças feitas nesta ficha.',
    'gm-excluir-testes':'Remove a lista de testes e cancela os pedidos pendentes após confirmação.',
    forca:'Mede a força física e ajuda em ataques de perto.',
    destreza:'Mede agilidade e precisão. Também é usada na iniciativa.',
    constituicao:'Representa a resistência física do personagem.',
    inteligencia:'Representa o raciocínio e a capacidade de resolver problemas.',
    percepcao:'Ajuda a notar perigos e pessoas escondidas.',
    vontade:'Representa a capacidade de resistir à pressão.',
    carisma:'Representa a facilidade de lidar com outras pessoas.'
};
const dicas = [
    ['#teste-emboscada .btn-verde','Responda ao pedido do Mestre agora. O dado será lançado aqui.'],
    ['#teste-emboscada .btn-metal','Feche o aviso. Se ainda não rolou, use o botão na Iniciativa.'],
    ['#ataque-arsenal-dialogo [type=submit]','Confirme para gastar os recursos indicados e resolver o ataque.'],
    ['[name=ajuste]','Digite o bônus ou a penalidade indicado pelo Mestre. Use zero para uma jogada normal.'],
    ['[name=visibilidade]','Escolha quem pode acompanhar o resultado desta jogada.'],
    ['[data-gm-open=jogadores]','Consulte as fichas da mesa e ajuste as permissões de cada jogador.'],
    ['[data-gm-open]','Abra este painel da Central. Para retornar ao combate, use Visão Geral.'],
    ['[data-trilha-liberar]','Toque para permitir que o navegador reproduza a faixa da mesa.'],
    ['[data-ataque-rolar]','Role o D100 para tentar acertar com esta arma. Confira os custos nos detalhes.'],
    ['[data-ataque-configurar]','Escolha a família da arma e informe o custo de cada ataque.'],
    ['[data-ataque-recarregar]','Use munição compatível da mochila para completar a carga da arma.'],
    ['[data-ataque-rajada]','Dispare vários tiros de uma vez. Confira os custos antes de confirmar.'],
    ['[data-ataque-cobertura]','Escolha um inimigo para dificultar o ataque dele a um aliado.'],
    ['[data-ataque-dano]','Depois de acertar, role para saber quanto dano o ataque causa.'],
    ['[data-defesa-alvo]','Escolha a proteção que o Mestre indicou para absorver o golpe.'],
    ['[data-defesa-dano]','Digite o dano informado pelo Mestre se já souber o valor.'],
    ['[data-defesa-testar]','Role para verificar se a proteção segura o golpe.'],
    ['[data-defesa-descontar]','Desconte o dano dos pontos de proteção da peça escolhida.'],
    ['[data-valor-id="esquiva"]','Tente evitar o golpe. A tentativa custa dois pontos de Movimentação.'],
    ['[data-rolagem-atributo]','Abra o teste, confira o bônus ou a penalidade e role o dado indicado.'],
    ['[data-ataque-novo-turno],[data-novo-turno],#btn-gm-novo-turno,#btn-novo-turno-ficha','Fora de combate, repõe os recursos do turno. Em combate, aguarde a nova rodada.'],
    ['[data-abrigo-tab="iniciativa"]','Veja a ordem, ande, ataque ou se defenda sem sair desta aba.'],
    ['[data-abrigo-tab="arsenal"]','Cadastre armas, edite os custos e confira a munição.'],
    ['[data-abrigo-tab="radio"]','Ouça a mesa, veja mensagens e ajuste o som.'],
    ['[data-abrigo-tab="mochila"]','Guarde ou consulte os itens que está carregando.'],
    ['[data-abrigo-tab="equipamento"]','Confira o que está vestido ou pronto para usar.'],
    ['[data-abrigo-tab="talentos"]','Consulte as habilidades e os requisitos para aprender outras.'],
    ['[data-abrigo-tab="diario"]','Anote pistas e acontecimentos da aventura.'],
    ['[data-abrigo-tab="ficha"]','Consulte ou atualize seus dados, atributos e saúde.'],
    ['[type=range]','Arraste para escolher a intensidade desejada.'],
    ['[type=file]','Escolha um arquivo do aparelho para usar aqui.']
];
function ajuda(el) {
    const rotulo = el.getAttribute('aria-label') || el.dataset.rotulo || el.labels?.[0]?.firstChild?.textContent?.trim() ||
        el.placeholder || (el.tagName === 'BUTTON' ? el.textContent.trim() : '') || el.title ||
        (el.id || el.name || 'Campo').replaceAll('-', ' ');
    const dica = iniciativas[el.dataset.iniciativa] || campos[el.id] || dicas.find(([regra]) => el.matches(regra))?.[1];
    if (dica) return [rotulo, dica];
    const descricao = document.getElementById(el.getAttribute('aria-describedby')?.split(' ')[0])?.textContent.trim();
    const texto = [
        [/excluir|remover|apagar/i,'Retira o item escolhido. Confira o nome antes de continuar.'],
        [/salvar|gravar/i,'Guarda as alterações feitas nesta tela.'],
        [/fechar|voltar|cancelar/i,'Retorna à tela anterior. Confira se salvou as mudanças importantes.'],
        [/adicionar|criar|novo/i,'Inclui uma nova entrada nesta seção. Preencha os dados solicitados.'],
        [/editar|configurar/i,'Abre os ajustes do item selecionado.'],
        [/munição/i,'Confira a quantidade de projéteis disponíveis para esta arma.'],
        [/rolar|d20|d100/i,'Lança o dado indicado e mostra o resultado do teste.'],
        [/pesquisar|filtrar|buscar/i,'Digite parte do nome para reduzir a lista.'],
        [/enviar/i,'Confira o destinatário e o conteúdo antes de enviar.'],
        [/sair/i,'Encerra o acesso atual. Salve as mudanças antes de sair.']
    ].find(([padrao]) => padrao.test(rotulo))?.[1];
    return [rotulo, (el.title !== rotulo && el.title) || descricao || texto ||
        (el.readOnly ? 'Valor calculado pela ficha. Ele muda quando os dados usados no cálculo mudam.' :
        el.matches('select') ? 'Abra a lista e escolha a opção que vale para esta situação.' :
        el.matches('[type=checkbox],[type=radio]') ? 'Marque se esta opção se aplica ao personagem.' :
        el.matches('button') ? 'Use este botão para acessar a ação indicada nesta seção.' :
        el.type === 'number' ? 'Informe o valor numérico indicado na ficha ou pelo Mestre.' :
        'Preencha este campo com a informação indicada no título.')];
}

// Camada separada para não alterar os filhos das grades, formulários e listas de itens.
export function instalarAjuda() {
    const balao = document.createElement('aside');
    balao.id = 'ajuda-curta';
    balao.hidden = true;
    balao.setAttribute('role','status');
    const camada = document.createElement('div');
    document.body.append(camada, balao);
    const botoes = new Map();
    let aberto, quadro;
    const raizes = '#area-ficha,#dashboard-mestre,#modal-arma-ficha,#rolagem-atributo-modal,#comm-modal-jogador,#rolagem-modal-jogador,#modal-item,#modal-foto,#trilha-jogador,dialog';
    function fechar() {
        aberto?.setAttribute('aria-expanded','false');
        balao.hidden = true;
        aberto = null;
    }
    function mostrar(el, botao) {
        const fecharAgora = aberto === botao;
        fechar();
        if (fecharAgora) return;
        aberto = botao;
        botao.setAttribute('aria-expanded','true');
        const [titulo, texto] = ajuda(el);
        const nome = document.createElement('strong');
        nome.textContent = titulo;
        balao.replaceChildren(nome, texto);
        balao.hidden = false;
        const r = botao.getBoundingClientRect();
        balao.style.left = Math.max(6, Math.min(innerWidth-balao.offsetWidth-6, r.right-balao.offsetWidth))+'px';
        balao.style.top = (r.bottom+balao.offsetHeight+8 < innerHeight ? r.bottom+5 : Math.max(4,r.top-balao.offsetHeight-5))+'px';
    }
    function dispor() {
        quadro = 0;
        const modal = document.querySelector('dialog:modal') || document.body;
        if (camada.parentNode !== modal) {
            fechar();
            modal.append(camada, balao);
        }
        const vistos = new Set();
        for (const el of document.querySelectorAll(':is(' + raizes + ') :is(button:not(.ajuda-pino),input:not([type=hidden]),textarea,select)')) {
            if (el.hidden || el.closest('[hidden],.hidden,dialog:not([open])')) continue;
            const r = el.getBoundingClientRect();
            if (!r.width || !r.height || r.bottom < 10 || r.top < -5 || r.top > innerHeight || r.left >= innerWidth || r.right < 0) continue;
            const x = Math.max(1,Math.min(innerWidth-20,r.right-(r.width<36 ? 5 : 15)));
            const y = Math.max(0,r.top-(r.height < 28 ? 12 : 7));
            const alvo = document.elementFromPoint(Math.min(innerWidth-1, r.left+r.width/2),Math.min(innerHeight-1,r.top+Math.min(22,r.height/2)));
            if (!alvo || (!el.contains(alvo) && !alvo.contains(el) && !camada.contains(alvo) && !balao.contains(alvo))) continue;
            vistos.add(el);
            let botao = botoes.get(el);
            if (!botao) {
                botao = document.createElement('button');
                botao.type = 'button';
                botao.className = 'ajuda-pino';
                botao.textContent = '▸';
                botao.setAttribute('aria-expanded','false');
                botao.setAttribute('aria-controls',balao.id);
                botao.onclick = () => mostrar(el, botao);
                camada.append(botao);
                botoes.set(el,botao);
            }
            botao.setAttribute('aria-label','Ajuda sobre ' + ajuda(el)[0]);
            botao.style.left = x+'px';
            botao.style.top = y+'px';
        }
        for (const [el, botao] of botoes) if (!vistos.has(el)) {
            if (botao === aberto) fechar();
            botao.remove();
            botoes.delete(el);
        }
    }
    function agendar() { if (!quadro) quadro = requestAnimationFrame(dispor); }
    const observer = new MutationObserver(mudancas => {
        if (mudancas.some(m => !camada.contains(m.target) && !balao.contains(m.target))) agendar();
    });
    for (const raiz of document.querySelectorAll(raizes)) {
        observer.observe(raiz,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','class','open','style']});
        new ResizeObserver(agendar).observe(raiz);
    }
    document.addEventListener('toggle',agendar,true);
    document.addEventListener('pointerdown', e => { if (!camada.contains(e.target) && !balao.contains(e.target)) fechar(); },true);
    document.addEventListener('keydown', e => { if (aberto && e.key==='Escape') {e.stopPropagation();fechar();} },true);
    document.addEventListener('scroll', () => { fechar();agendar(); },true);
    window.addEventListener('resize', agendar);
    agendar();
}
