/* Entrada breve do hub, foco por rolagem nativa e inclinação sob o ponteiro.
   O modo estático mantém os atalhos e desliga todo o movimento desta camada. */
const body = document.body;
const sheet = document.querySelector('#area-ficha');
const master = document.querySelector('#dashboard-mestre');
const atmosphere = document.querySelector('.cin-atmosphere');
const carousel = document.querySelector('.cin-carousel');
const cards = [...carousel.querySelectorAll('.cin-card')];
const modules = cards.map(card => ({ card, section: document.querySelector(card.hash) }));
const previous = document.querySelector('[data-cin-prev]');
const next = document.querySelector('[data-cin-next]');
const audioButtons = document.querySelectorAll('[data-cin-audio]');
const motionButtons = document.querySelectorAll('[data-cin-motion]');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const pointer = matchMedia('(hover: hover) and (pointer: fine)');
const surfaces = '#foto-personagem, #area-ficha .slot-vazio:not(.slot-bloqueado), .cin-card, .gm-overview-link';
const panels = '#area-ficha .painel-papel, #dashboard-mestre .gm-radio';
let selected = modules[0];
let focusUntil = 0;
let effects = read('efeitos') !== 'off';
let sound = read('som') !== 'off';
let audio;
let tilt;
let frame = 0;
let scrollEndTimer;
let sheetVisible = false;


let libraries;
let intro;

function read(key) {
    try { return localStorage.getItem('cin-' + key); } catch { return null; }
}
function write(key, value) {
    try { localStorage.setItem('cin-' + key, value); } catch { /* armazenamento opcional */ }
}

const dust = document.querySelector('.cin-dust');
const tile = document.createElement('canvas');
tile.width = 480;
tile.height = 320;
const paint = tile.getContext('2d');
if (paint) {
    const tones = ['#deebf4', '#ffd4ad', '#e5ad83'];
    for (let i = 0; i < 10; i++) {
        paint.fillStyle = tones[i % tones.length];
        paint.globalAlpha = .35 + (i % 4) * .12;
        paint.beginPath();
        paint.arc((i * 97 + 49) % tile.width, (i * 181 + 28) % tile.height, .6 + i % 3 * .32, 0, Math.PI * 2);
        paint.fill();
    }
    dust.style.backgroundImage = 'url("' + tile.toDataURL('image/png') + '")';
}

function isVisible(element) {
    return element && !element.hidden && !element.classList.contains('hidden') && element.getClientRects().length > 0;
}

function setAtmosphere() {
    const showMaster = isVisible(master);
    sheetVisible = isVisible(sheet);
    const visible = showMaster || sheetVisible;
    body.classList.toggle('cin-active', visible);
    atmosphere.hidden = !visible;
    const activePanel = showMaster && master.querySelector('.gm-tab-panel:not([hidden])');
    body.dataset.cinTone = showMaster
        ? (activePanel?.id === 'gm-painel-loot' ? 'ambar' : 'verde')
        : selected.card.dataset.cinTone;
}

function mark(module) {
    if (selected === module) return;
    selected.card.removeAttribute('aria-current');
    selected.section.removeAttribute('data-cin-current');
    module.card.setAttribute('aria-current', 'location');
    module.section.dataset.cinCurrent = module.card.dataset.cinTone;
    selected = module;
    setAtmosphere();
}

function syncScroll() {
    if (!sheetVisible || performance.now() < focusUntil) return;
    const line = scrollY + Math.min(innerHeight * .34, 260);
    // Uma leitura de geometria por seção quando a rolagem termina.
    const offsets = modules.map(module => ({ module, top: module.section.getBoundingClientRect().top + scrollY }))
        .sort((a, b) => b.top - a.top);
    const current = offsets.find(({ module }) => module === selected);
    const passed = offsets.find(({ top }) => top <= line);
    if (passed && !(current.top <= line && Math.abs(passed.top - current.top) < 20)) {
        mark(passed.module);
    } else if (!passed) {
        mark(modules[0]);
    }
}

// GSAP é opcional em caso de falha na rede. Os atalhos e a rolagem continuam nativos.
function load(url) {
    return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = url;
        script.onload = resolve;
        script.onerror = reject;
        document.head.append(script);
    });
}

async function configureScrollMotion() {
    if (!effects || reduced.matches || !sheetVisible || intro) return;
    libraries ??= load('https://cdn.jsdelivr.net/npm/gsap@3.15.1/dist/gsap.min.js')
        .then(() => load('https://cdn.jsdelivr.net/npm/gsap@3.15.1/dist/ScrollTrigger.min.js'))
        .then(() => {
            window.gsap.registerPlugin(window.ScrollTrigger);
            return true;
        }).catch(() => false);
    if (!await libraries || !effects || reduced.matches || !sheetVisible || intro) return;
    intro = window.gsap.from(carousel, {
        opacity: .68, y: 6, duration: .34, ease: 'power2.out', clearProps: 'opacity,transform',
        scrollTrigger: { trigger: carousel, start: 'top bottom', once: true }
    });
}

function applyOptions() {
    const moving = effects && !reduced.matches;
    body.dataset.cinEffects = moving ? 'on' : 'off';
    document.documentElement.dataset.motion = reduced.matches ? 'reduced' : moving ? 'ready' : 'static';
    for (const button of motionButtons) {
        button.setAttribute('aria-pressed', String(moving));
        button.disabled = reduced.matches;
    }
    for (const button of audioButtons) {
        button.setAttribute('aria-pressed', String(sound));
        button.title = sound ? 'Silenciar som da interface' : 'Ativar som da interface';
    }
    if (!moving || !sheetVisible) {
        intro?.scrollTrigger?.kill();
        intro?.progress(1);
        clearTilt();
    } else {
        void configureScrollMotion();
    }
}

function updateArrows() {
    previous.disabled = carousel.scrollLeft <= 2;
    next.disabled = carousel.scrollLeft + carousel.clientWidth >= carousel.scrollWidth - 2;
}
function browse(direction) {
    carousel.scrollBy({ left: carousel.clientWidth * direction * .8, behavior: effects && !reduced.matches ? 'smooth' : 'auto' });
}
previous.addEventListener('click', () => browse(-1));
next.addEventListener('click', () => browse(1));
carousel.addEventListener('scroll', updateArrows, { passive: true });
new ResizeObserver(updateArrows).observe(carousel);

for (const module of modules) {
    module.card.addEventListener('click', event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        focusUntil = performance.now() + 950;
        const target = module.section;
        if (target instanceof HTMLDetailsElement) target.open = true;
        mark(module);
        const focusTarget = target.querySelector(':scope > summary') || target;
        if (focusTarget === target) target.tabIndex = -1;
        focusTarget.focus({ preventScroll: true });
        target.scrollIntoView({ block: 'start', behavior: effects && !reduced.matches ? 'smooth' : 'instant' });
    });
}
function finishScrolling() {
    body.removeAttribute('data-cin-scrolling');
    syncScroll();
}

const hasScrollEnd = 'onscrollend' in document;
window.addEventListener('scroll', () => {
    if (!body.classList.contains('cin-active')) return;
    if (!body.hasAttribute('data-cin-scrolling')) {
        body.setAttribute('data-cin-scrolling', '');
        clearTilt();
    }
    if (!hasScrollEnd) {
        clearTimeout(scrollEndTimer);
        scrollEndTimer = setTimeout(finishScrolling, 140);
    }
}, { passive: true });
if (hasScrollEnd) document.addEventListener('scrollend', finishScrolling);
window.addEventListener('resize', syncScroll, { passive: true });


function clearTilt() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (!tilt) return;
    tilt.removeAttribute('data-cin-over');
    tilt.style.removeProperty('--cin-rx');
    tilt.style.removeProperty('--cin-ry');
    tilt = null;
}

body.addEventListener('pointermove', event => {
    if (!effects || reduced.matches || !pointer.matches || event.pointerType !== 'mouse'
        || body.hasAttribute('data-cin-scrolling')) return;
    const surface = event.target.closest(surfaces);
    const panel = event.target.closest(panels);
    const target = surface || panel;
    if (target !== tilt) clearTilt();
    if (!target || frame) return;
    tilt = target;
    const { clientX, clientY } = event;
    frame = requestAnimationFrame(() => {
        frame = 0;
        if (tilt !== target) return;
        const box = target.getBoundingClientRect();
        if (!box.width || !box.height) return;
        if (!surface) target.classList.add('cin-panel-depth');
        const rotation = surface ? 5 : 2;
        target.style.setProperty('--cin-rx', ((.5 - (clientY - box.top) / box.height) * rotation).toFixed(2) + 'deg');
        target.style.setProperty('--cin-ry', (((clientX - box.left) / box.width - .5) * rotation).toFixed(2) + 'deg');
        target.setAttribute('data-cin-over', '');
    });
}, { passive: true });
body.addEventListener('pointerleave', clearTilt);
pointer.addEventListener('change', clearTilt);

async function playSound(type) {
    if (!sound) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    try {
        audio ??= new Audio();
        if (audio.state !== 'running') await audio.resume();
        if (!sound || audio.state !== 'running') return;
        const start = audio.currentTime;
        const radio = type === 'radio';
        const duration = radio ? .12 : .075;
        const volume = audio.createGain();
        volume.gain.setValueAtTime(.001, start);
        volume.gain.linearRampToValueAtTime(radio ? .045 : .025, start + .009);
        volume.gain.exponentialRampToValueAtTime(.001, start + duration);
        const filter = audio.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = radio ? 1670 : 650;
        filter.connect(volume).connect(audio.destination);
        const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * duration), audio.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        const click = audio.createBufferSource();
        click.buffer = buffer;
        click.connect(filter);
        click.start(start);
        if (!radio) {
            const tone = audio.createOscillator();
            tone.type = 'triangle';
            tone.frequency.setValueAtTime(type === 'confirm' ? 320 : 210, start);
            tone.frequency.exponentialRampToValueAtTime(110, start + duration);
            tone.connect(volume);
            tone.start(start);
            tone.stop(start + duration);
        }
    } catch { /* A navegação independe de áudio. */ }
}

for (const button of audioButtons) button.addEventListener('click', () => {
    sound = !sound;
    write('som', sound ? 'on' : 'off');
    applyOptions();
    if (sound) void playSound('switch');
});
for (const button of motionButtons) button.addEventListener('click', () => {
    effects = !effects;
    write('efeitos', effects ? 'on' : 'off');
    applyOptions();
});
body.addEventListener('click', event => {
    if (!event.isTrusted) return;
    const control = event.target.closest('.cin-card, .cin-arrows button, [data-gm-open], #gm-voltar-visao, #adicionar-arma-ficha, #arma-modal-salvar, #btn-salvar-item');
    if (!control || control.disabled) return;
    const radio = control.hash === '#walkie-area' || control.dataset.gmOpen === 'comunicacao';
    if (control.id === 'arma-modal-salvar' || control.id === 'btn-salvar-item') {
        const dialog = control.closest('#modal-arma-ficha, #modal-item');
        // Aguarda a validação do editor existente antes de tocar a confirmação.
        setTimeout(() => {
            if (dialog?.classList.contains('hidden')) void playSound('confirm');
        }, 0);
        return;
    }
    void playSound(radio ? 'radio' : 'switch');
}, { capture: true });

const visibility = new MutationObserver(() => {
    setAtmosphere();
    applyOptions();
    syncScroll();
});
for (const root of [sheet, master]) visibility.observe(root, { attributes: true, attributeFilter: ['class', 'hidden'] });
const masterPanels = new MutationObserver(setAtmosphere);
for (const panel of master.querySelectorAll('.gm-tab-panel')) masterPanels.observe(panel, { attributes: true, attributeFilter: ['hidden'] });
reduced.addEventListener('change', applyOptions);
setAtmosphere();
applyOptions();
updateArrows();
