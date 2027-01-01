import { criarLocutor, escolherVoz, grave, idiomaDaPagina, preferencias, textoNome, titulos } from './voz-local.js';
import { ocupadoParaVoz, prioridade } from './prioridade-audio.js';

const chave = 'narracao-local-v1';
const porId = id => document.getElementById(id);
const idiomas = {'pt-BR':'Português do Brasil','en-US':'English','es-ES':'Español','fr-FR':'Français'};
const ler = k => { try { return localStorage.getItem(k); } catch { return null; } };
function carregar() {
    let salvo;
    try { salvo = JSON.parse(ler(chave)); } catch {}
    return preferencias(salvo, document.documentElement.lang);
}
let p = carregar();
let tocou = false, acesso = false, mestre = false, ficha, alvo, contexto, avisoTimer, turno;
const cartoes = new WeakMap();
const canais = {};
const ambientes = new Set();
const sintese = window.speechSynthesis;
// Também no cadeado, antes de carregar a fonte de ícones da ficha.
function icone(nome) {
    const desenhos = {
        'microphone-lines':'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0z M5 10v1a7 7 0 0 0 14 0v-1 M12 18v4 M9 22h6',
        'volume-high':'M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8 M19 5q6 7 0 14',
        sliders:'M3 7h4m4 0h10M3 17h10m4 0h4M7 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0M13 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
        fechar:'M5 5l14 14M5 19L19 5',
        parar:'M5 5h14v14H5z'
    };
    return '<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+desenhos[nome]+'"/></svg>';
}
const dialogo = document.createElement('dialog');
dialogo.id = 'nv-config';
dialogo.setAttribute('aria-labelledby','nv-titulo');
dialogo.innerHTML = `
    <header><h2 id="nv-titulo">Narração</h2><button type="button" aria-label="Fechar" class="nv-sair" data-fechar>${icone('fechar')}</button></header>
    <label class="nv-chave"><input type="checkbox" name="ativa"> Ativar neste aparelho</label>
    <section>
        <label>Idioma<select name="idioma"></select></label>
        <p data-voz role="status"></p>
        <label data-fonetica>Como se pronuncia<input name="pronuncia" maxlength="160" type="text" autocomplete="off" placeholder="Deixe vazio para usar o nome"></label>
        <small data-local>Salvo só neste aparelho, por personagem.</small>
        <label>Volume <output></output><input type="range" name="volume" min="0" max="100"></label>
        <label>Velocidade <output></output><input type="range" name="velocidade" min="55" max="115"></label>
        <label>Eco <output></output><input type="range" name="eco" min="0" max="35"></label>
        <small data-modo></small>
        <label class="nv-chave"><input type="checkbox" name="mudo"> Silenciar narração</label>
        <label class="nv-chave" data-turno><input type="checkbox" name="combate"> Chamar a vez na Central</label>
        <footer><button type="button" data-ouvir>${icone('volume-high')} Ouvir</button><button type="button" class="nv-sair" data-parar>${icone('parar')} Parar</button></footer>
    </section>
    <p role="status" data-informe></p>`;
const sel = q => dialogo.querySelector(q);
const campo = k => sel('[name="'+k+'"]');
for (const [id, nome] of Object.entries(idiomas)) campo('idioma').add(new Option(nome,id));
const aviso = document.createElement('div');
aviso.id = 'nv-aviso';
aviso.hidden = true;
aviso.innerHTML = '<span role="status"></span><button type="button" class="nv-sair">' + icone('parar') + ' Parar</button>';
document.body.append(dialogo,aviso);
function informar(texto) {
    sel('[data-informe]').textContent = texto;
    aviso.firstChild.textContent = texto;
    clearTimeout(avisoTimer);
    aviso.hidden = dialogo.open || !texto;
    if (texto) avisoTimer = setTimeout(() => { aviso.hidden = !locutor.ocupado(); }, 6000);
}
function salvar(k, valor) {
    try {
        if (valor) localStorage.setItem(k, valor);
        else localStorage.removeItem(k);
    } catch { informar('O navegador bloqueou o armazenamento local.'); }
}
const completo = () => document.documentElement.dataset.desempenho === 'completo';
const fonetica = id => chave + ':pronuncia:' + id;
function nome(personagem) {
    return textoNome(personagem.nome(), ler(fonetica(personagem.id)));
}
function canalAtual() { return ficha ? 'ficha' : 'painel'; }
const locutor = criarLocutor({
    sintese, criarFala: texto => new SpeechSynthesisUtterance(texto),
    fila:window.FilaSonsTransicao, informar,
    ocupado: () => ocupadoParaVoz() || ambientes.size > 0,
    config(canal) {
        const a = canais[canal];
        const ganho = !tocou || document.hidden || p.mudo || a?.muted ? 0 : p.volume/100 * (a?.volume ?? 1);
        return {...p, ganho, completo:completo()};
    },
    som:volume => grave(contexto, volume),
    andamento(ativo) {
        aviso.lastChild.hidden = !ativo;
        sel('[data-parar]').disabled = !ativo;
        if (ativo) {
            informar('');
            aviso.firstChild.textContent = 'Narração';
            aviso.hidden = dialogo.open;
        } else {
            if (aviso.firstChild.textContent === 'Narração') aviso.hidden = true;
            liberarAudio();
        }
    }
});
function liberarAudio() {
    contexto?.close().catch(()=>{});
    contexto = null;
}
function prepararAudio() {
    if (!tocou || !p.ativa || p.mudo || !p.volume || !completo() || !window.AudioContext) return;
    try {
        contexto ??= new AudioContext();
        if (contexto.state === 'suspended') contexto.resume().catch(()=>{});
    } catch { /* A voz local continua disponível sem Web Audio. */ }
}
function gesto(evento) {
    if (!evento.isTrusted) return;
    tocou = true;
    if (!p.ativa) return;
    if (evento.target.closest?.('#btn-entrar') || evento.key==='Enter' && evento.target.closest?.('#campos-login')) {
        vozDisponivel();
        prepararAudio();
        contexto?.suspend().catch(()=>{});
    }
}
function chamar(textos,canal=canalAtual()) {
    if (!tocou || !p.ativa || document.hidden) return;
    prepararAudio();
    locutor.falar(textos,canal);
    if (!locutor.ocupado()) liberarAudio();
}
function parar() {
    locutor.parar();
    liberarAudio();
    informar('');
}
function vozDisponivel() {
    let v;
    try { v = sintese && escolherVoz(sintese.getVoices(), p.idioma); } catch {}
    sel('[data-voz]').textContent = !v ? 'Instale ou ative uma voz local em ' + idiomas[p.idioma] + ' e tente novamente.'
        : (v.lang.replace('_','-').toLowerCase() !== p.idioma.toLowerCase() ? 'Variante disponível nesta língua · ' : '') + v.name + ' (' + v.lang + ')';
}
function atualizar() {
    for (const [k,valor] of Object.entries(p)) {
        const el = campo(k);
        if (el.type === 'checkbox') el.checked = valor;
        else el.value = valor;
        if (el.type === 'range') el.previousElementSibling.value = valor + '%';
    }
    sel('section').hidden = !p.ativa;
    sel('[data-turno]').hidden = !mestre;
    sel('[data-fonetica]').hidden = sel('[data-local]').hidden = !alvo;
    sel('[data-parar]').disabled = !locutor.ocupado();
    campo('eco').disabled = !completo();
    sel('[data-modo]').textContent = completo() ? 'Eco suave na última palavra. A voz varia conforme o aparelho.' : 'Modo LEVE · somente voz.';
    if (p.ativa) vozDisponivel();
}
function abrir(personagem) {
    alvo = personagem;
    campo('pronuncia').value = alvo ? ler(fonetica(alvo.id)) || '' : '';
    sel('[data-fonetica] input').placeholder = alvo?.nome() || 'Nome da ficha';
    atualizar();
    aviso.hidden = true;
    dialogo.showModal();
}
function botao(nomeIcone,titulo,acao,texto='') {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'nv-botao';
    b.setAttribute('aria-label',titulo);
    b.title = titulo;
    b.innerHTML = icone(nomeIcone);
    if (texto) b.append(' '+texto);
    b.onclick = acao;
    return b;
}
function controles(host, personagem) {
    host.querySelector(':scope > .nv-acoes')?.remove();
    if (!p.ativa && host.tagName==='H3') return;
    const grupo = document.createElement('span');
    grupo.className = 'nv-acoes';
    if (p.ativa) {
        const ouvir = botao('volume-high','Ouvir nome do personagem',()=>chamar([nome(personagem)]));
        ouvir.classList.add('nv-ouvir');
        grupo.append(ouvir);
    }
    grupo.append(botao('sliders','Narração e pronúncia',()=>abrir(personagem)));
    host.append(grupo);
}
function atualizarControles() {
    if (ficha) controles(document.querySelector('#area-ficha .abrigo-retrato'),ficha);
    for (const h of document.querySelectorAll('#cards-mestre h3')) {
        if (cartoes.has(h)) controles(h,cartoes.get(h));
    }
}
function sessao(ehMestre) {
    if (locutor.ocupado()) parar();
    mestre = ehMestre;
    ficha = alvo = turno = null;
    if (dialogo.open) dialogo.close();
    document.querySelector('#area-ficha .abrigo-retrato > .nv-acoes')?.remove();
}
dialogo.oninput = ({target:el}) => {
    if (el.name === 'pronuncia' && alvo) {
        salvar(fonetica(alvo.id),el.value.trim());
        return;
    }
    if (!(el.name in p)) return;
    parar();
    p[el.name] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? el.valueAsNumber : el.value;
    salvar(chave,JSON.stringify(p));
    atualizar();
    if (el.name === 'ativa') atualizarControles();
};
sel('[data-fechar]').onclick = () => dialogo.close();
dialogo.onclose = () => { aviso.hidden = !locutor.ocupado(); };
sel('[data-ouvir]').onclick = () => chamar([alvo ? nome(alvo) : titulos[p.idioma]]);
sel('[data-parar]').onclick = aviso.lastChild.onclick = parar;
sintese?.addEventListener('voiceschanged',()=>{ if (dialogo.open && p.ativa) vozDisponivel(); });
prioridade.addEventListener('fontes',locutor.rever);
document.addEventListener('visibilitychange',()=>{ if (document.hidden) parar(); });
window.addEventListener('pagehide',parar);
document.addEventListener('pointerdown',gesto,true);
document.addEventListener('keydown',gesto,true);
window.addEventListener('storage', e=>{
    if (e.key!==chave && e.key!==null) return;
    parar();
    p = carregar();
    atualizarControles();
    if (dialogo.open) atualizar();
});
new MutationObserver(()=>{
    parar();
    p.idioma = idiomaDaPagina(document.documentElement.lang);
    salvar(chave,JSON.stringify(p));
    if (dialogo.open) atualizar();
}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
for (const id of ['campos-login','painel-email-conta','personalizar-aparencia-titulo']) {
    porId(id)?.after(botao('microphone-lines','Configurar narração',()=>abrir(null),'Narração'));
}
window.narracao = {
    sessao, parar,
    canais(audios) {
        Object.assign(canais,audios);
        for (const audio of Object.values(canais)) audio.addEventListener('volumechange',locutor.rever);
    },
    login() { acesso = tocou && p.ativa; },
    sair() { acesso = false; sessao(false); },
    entrada() {
        if (!acesso) return;
        acesso = false;
        chamar([titulos[p.idioma], ficha && nome(ficha)]);
    },
    personagem(id) {
        ficha = {id,nome:()=>porId('nome').value};
        atualizarControles();
    },
    cartao(h,id,nome) {
        const personagem = {id,nome:()=>nome};
        cartoes.set(h,personagem);
        controles(h,personagem);
    },
    ambiente(mixer,ativo) {
        if (ativo) ambientes.add(mixer);
        else ambientes.delete(mixer);
        if (ativo) locutor.rever();
    },
    chamaVez() { return mestre && tocou && p.ativa && p.combate && !p.mudo && p.volume > 0; },
    vez(combate,estado,nomeAtual) {
        if (!mestre) return;
        const ids = estado?.fila[0];
        const nova = ids?.length ? JSON.stringify([combate,estado.rodada,ids]) : null;
        if (nova===turno) return;
        turno = nova;
        if (!nova || !p.ativa || !p.combate || !tocou) return;
        const nomes = ids.flatMap(id=>{
            const item = estado.entradas.find(i=>i.id===id);
            return item?.membros.map(m=>textoNome(nomeAtual(m) || item.nome,ler(fonetica(m)))) || [];
        });
        chamar(nomes,'vez');
    }
};
