const main = document.querySelector('.abrigo-main');
const tabs = [...main.querySelectorAll('[data-abrigo-tab]')];
const panels = [...main.querySelectorAll('[data-abrigo-panel]')];
const cena = main.querySelector('.abrigo-cena');
const retrato = cena.querySelector('.abrigo-retrato');
const gradeEquipamento = main.querySelector('#abrigo-equipamento .equip-grid');
const radioTab = tabs.find(tab => tab.dataset.abrigoTab === 'radio');
const led = document.querySelector('#walkie-led');
const light = document.createElement('span');
light.className = 'abrigo-aviso';
light.hidden = true;
light.setAttribute('aria-hidden', 'true');
radioTab.append(light);

function atualizarAviso() {
    const chamando = led.hasAttribute('data-mensagem-pendente') || led.classList.contains('ativo');
    light.hidden = !chamando;
    radioTab.setAttribute('aria-label', chamando ? 'Walk Talk, chamada recebida' : 'Walk Talk');
}

function abrirVista(tab, moverPagina = true) {
    const vista = tab.dataset.abrigoTab;
    main.dataset.abrigoView = vista;
    if (vista === 'equipamento') {
        if (retrato.parentElement !== gradeEquipamento) gradeEquipamento.append(retrato);
    } else if (retrato.parentElement !== cena) {
        cena.prepend(retrato);
    }
    for (const item of tabs) item.setAttribute('aria-pressed', String(item === tab));
    for (const painel of panels) {
        painel.hidden = painel.id !== 'abrigo-' + vista;
        if (!painel.hidden) {
            const detalhes = painel.querySelector('[data-abrigo-open]');
            if (detalhes) detalhes.open = true;
        }
    }
    if (moverPagina) window.scrollTo({ top: 0, behavior: 'instant' });
}

function selecionarVista(tab) {
    const url = new URL(window.location.href);
    const vista = tab.dataset.abrigoTab;
    if (vista === 'ficha') url.searchParams.delete('aba');
    else url.searchParams.set('aba', vista);
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url);
    abrirVista(tab);
}

for (const tab of tabs) tab.addEventListener('click', () => selecionarVista(tab));
new MutationObserver(atualizarAviso).observe(led, { attributes: true, attributeFilter: ['class', 'data-mensagem-pendente'] });
atualizarAviso();
const vistaSalva = new URLSearchParams(window.location.search).get('aba');
const vistaInicial = tabs.find(tab => tab.dataset.abrigoTab === vistaSalva)
    || tabs.find(tab => tab.dataset.abrigoTab === 'ficha');
abrirVista(vistaInicial, false);
