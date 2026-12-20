import { sons } from './ambiente/catalogo.js?v=244';
import { criarMixer } from './mixer-ambiente.js?v=244';

export const GRUPO_AMBIENTE = 'ambiente_v1';
export const ehAmbiente = m => m.senderUid === 'MESTRE' && m.grupoId === GRUPO_AMBIENTE;
export const RECIBO = 'ambiente_recibo_v1';
export const registroAmbiente = m => ehAmbiente(m) || m.grupoId === RECIBO;

export function recebimentos(comandos, registros, estados = new Map()) {
    const recebidas = new Set(), simuladas = new Set();
    for (const m of registros) {
        if (m.grupoId !== RECIBO) continue;
        let dados;
        try { dados = JSON.parse(m.texto); } catch { continue; }
        const ficha = comandos.get(dados?.comando);
        if (!ficha || dados.ficha !== ficha.id) continue;
        if ((m.senderUid === ficha.uid && m.recipientUid === 'MESTRE') ||
            (m.senderUid === 'MESTRE' && m.recipientUid === ficha.uid)) {
            recebidas.add(ficha.id);
            if (!estados.has(ficha.id)) estados.set(ficha.id, new Set());
            estados.get(ficha.id).add(dados.estado);
        } else if (m.senderUid === 'MESTRE') {
            simuladas.add(ficha.id);
        }
    }
    const lista = [...comandos.values()];
    return {
        nomes: lista.filter(f => recebidas.has(f.id)).map(f => f.nome),
        simulacoes: lista.filter(f => simuladas.has(f.id)).map(f => f.nome),
        pendentes: lista.filter(f => !recebidas.has(f.id)).map(f => f.nome)
    };
}

const catalogo = new Map(sons.map(s => [s.id, s]));
const normalizar = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const obter = id => document.getElementById('sp-' + id);

function cenaValida(cena) {
    return typeof cena?.nome === 'string' && cena.nome.length <= 60
        && Array.isArray(cena.mix) && cena.mix.length > 0 && cena.mix.length <= 32
        && cena.mix.every(p => Array.isArray(p) && catalogo.has(p[0])
            && Number.isInteger(p[1]) && p[1] >= 0 && p[1] <= 100);
}

function ler(chave, padrao) {
    try { return JSON.parse(localStorage.getItem(chave)) ?? padrao; }
    catch { return padrao; }
}

export function criarSoundPads(publicar, confirmar, recarregar) {
    const grade = obter('grade'), cat = obter('cat'), busca = obter('busca');
    const nome = obter('nome'), salvas = obter('salvas'), previa = obter('previa');
    const alvo = obter('alvo'), fichas = obter('fichas'), enviar = obter('enviar'), parar = obter('parar');
    const volume = obter('volume'), mudo = obter('mudo'), aviso = obter('aviso');
    let destinos = [], chave, cenas = [], ultimo, timer, validade, ocupado = false;
    const ativar = obter('ativar'), retorno = obter('recibos');
    let comandos = new Map(), registrosAtuais = [], carregando = false;
    function recibos(registros) {
        registrosAtuais = registros.filter(r => r.grupoId === RECIBO);
        retorno.hidden = !comandos.size;
        if (retorno.hidden) return;
        const estados = new Map();
        const { nomes, pendentes, simulacoes } = recebimentos(comandos, registrosAtuais, estados);
        const detalhes = [];
        for (const f of comandos.values()) {
            const e = estados.get(f.id);
            if (!e) continue;
            const situacao = e.has('iniciou') ? 'Reprodução iniciada' : e.has('falhou') ? 'Falha no áudio'
                : e.has('mudo') ? 'Sem volume' : e.has('toque') ? 'Aguardando toque' : 'Carregando';
            detalhes.push(situacao + ' · ' + f.nome);
            if (e.has('falhou') && e.has('iniciou')) detalhes.push('Falha em parte da cena · ' + f.nome);
        }
        retorno.textContent = [
            'Receberam ' + nomes.length + ' de ' + comandos.size + (nomes.length ? ' · ' + nomes.join(', ') : ''),
            ...detalhes,
            simulacoes.length ? 'Simulação do Mestre · ' + simulacoes.join(', ') : '',
            pendentes.length ? 'Aguardando · ' + pendentes.join(', ') : ''
        ].filter(Boolean).join('\n');
    }
    const mix = new Map(), niveis = new Map();
    const status = texto => { obter('estado').textContent = texto; };
    function avisar(texto) {
        aviso.textContent = texto;
        aviso.hidden = false;
        clearTimeout(timer);
        timer = setTimeout(() => { aviso.hidden = true; }, 4600);
    }
    let relatar = () => {};
    const mixer = criarMixer(catalogo, atualizar, texto => chave ? status(texto) : avisar(texto), bloqueado => {
        ativar.hidden = !bloqueado;
        if (bloqueado) {
            aviso.hidden = true;
            document.querySelector('.wt-painel').close();
        }
    }, estado => relatar(estado));
    ativar.onclick = mixer.liberar;
    document.addEventListener('pointerup', () => { if (ultimo) mixer.liberar(); });
    const preferencias = ler('volume-ambiente-v1', {});
    volume.value = preferencias.volume ?? 65;
    let silenciado = preferencias.mudo === true;
    function ajustar() {
        mixer.volume(silenciado ? 0 : volume.valueAsNumber / 100);
        volume.previousElementSibling.textContent = volume.value + '%';
        mudo.textContent = silenciado ? 'Ativar' : 'Silenciar';
        mudo.setAttribute('aria-pressed', String(silenciado));
        try {
            localStorage.setItem('volume-ambiente-v1', JSON.stringify({ volume: volume.value, mudo: silenciado }));
        } catch {}
    }
    ajustar();
    volume.oninput = ajustar;
    mudo.onclick = () => { silenciado = !silenciado; ajustar(); };

    function atualizar() {
        const tocando = mixer.ativos.size > 0;
        previa.textContent = tocando ? '■ Fim da prévia' : '▶ Prévia';
        previa.setAttribute('aria-pressed', String(tocando));
        for (const linha of grade.children) {
            const id = linha.dataset.id;
            if (!id || catalogo.get(id).faltando) continue;
            const play = linha.querySelector('.sp-play'), add = linha.querySelector('.sp-add');
            const ativo = mixer.ativos.has(id), incluido = mix.has(id);
            play.textContent = ativo ? '■' : '▶';
            add.textContent = incluido ? '✓' : '+';
            for (const [botao, estado, acao] of [[play, ativo, ativo ? 'Parar' : 'Ouvir'], [add, incluido, incluido ? 'Remover' : 'Incluir']]) {
                botao.setAttribute('aria-pressed', String(estado));
                botao.setAttribute('aria-label', acao + ' ' + catalogo.get(id).nome);
                botao.title = botao.getAttribute('aria-label');
            }
        }
    }

    function selecionar(id) {
        if (mix.has(id)) {
            mix.delete(id);
            mixer.remover(id);
        } else {
            if (mix.size >= mixer.limite()) return status('Limite de ' + mixer.limite() + ' sons na cena.');
            mix.set(id, niveis.get(id) ?? 70);
        }
        mostrarMix();
    }
    function mostrarMix() {
        const lista = obter('mix');
        lista.replaceChildren();
        for (const [id, valor] of mix) {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.dataset.som = id;
            chip.textContent = catalogo.get(id).nome + ' · ' + valor + '% ×';
            chip.setAttribute('aria-label', 'Retirar ' + catalogo.get(id).nome);
            chip.onclick = () => selecionar(id);
            lista.append(chip);
        }
        atualizar();
    }
    function desenhar() {
        grade.replaceChildren();
        for (const som of sons) {
            if (som.categoria !== cat.value || !normalizar(som.nome).includes(normalizar(busca.value.trim()))) continue;
            const id = som.id;
            const linha = document.createElement('div');
            linha.dataset.id = id;
            linha.innerHTML = `<button type="button" class="sp-play"></button>
                <div><strong><i aria-hidden="true" class="fa-solid fa-${som.icone}"></i> ${som.nome}</strong>
                <small>${som.tipo === 'Evento' ? '1 toque' : '↻ ' + som.tipo}</small>
                <input type="range" min="0" max="100" aria-label="Volume de ${som.nome}"></div>
                <button type="button" class="sp-add"></button>`;
            if (som.faltando) {
                linha.querySelector('small').textContent = 'Faltando · gravação indisponível';
                linha.querySelector('input').hidden = true;
                for (const botao of linha.querySelectorAll('button')) {
                    botao.disabled = true;
                    botao.textContent = '–';
                }
                grade.append(linha);
                continue;
            }
            const nivel = linha.querySelector('input');
            nivel.value = niveis.get(id) ?? 70;
            nivel.oninput = () => {
                niveis.set(id, nivel.valueAsNumber);
                mixer.ajustarFaixa(id, nivel.valueAsNumber);
                if (mix.has(id)) {
                    mix.set(id, nivel.valueAsNumber);
                    mostrarMix();
                }
            };
            linha.querySelector('.sp-play').onclick = () => {
                if (mixer.ativos.has(id)) mixer.remover(id, true);
                else mixer.tocar(id, nivel.valueAsNumber);
            };
            linha.querySelector('.sp-add').onclick = () => selecionar(id);
            grade.append(linha);
        }
        if (!grade.childElementCount) grade.textContent = 'Nenhum som encontrado nesta categoria.';
        grade.scrollTop = 0;
        atualizar();
    }
    for (const categoria of new Set(sons.map(s => s.categoria))) cat.add(new Option(categoria, categoria));
    cat.onchange = () => { busca.value = ''; desenhar(); };
    busca.oninput = desenhar;
    document.querySelector('[data-trilha-categoria="ambiente"]').addEventListener('click', async () => {
        desenhar();
        if (carregando) return;
        carregando = enviar.disabled = true;
        try { await recarregar(); }
        catch {
            destinos = [];
            fichas.replaceChildren();
            status('Falha ao atualizar fichas. Abra os SoundPads de novo.');
        } finally {
            carregando = false;
            enviar.disabled = ocupado;
        }
    });
    function listar() {
        salvas.replaceChildren(new Option('Cenas salvas', ''), new Option('Nova cena', 'nova'));
        cenas.forEach((c, i) => salvas.add(new Option(c.nome, i)));
    }
    salvas.onchange = () => {
        if (!salvas.value) return;
        mixer.parar();
        mix.clear();
        niveis.clear();
        const cena = cenas[salvas.value];
        nome.value = cena?.nome || '';
        for (const [id, valor] of cena?.mix || []) {
            if (catalogo.get(id).faltando) continue;
            niveis.set(id, valor);
            mix.set(id, valor);
        }
        mostrarMix();
        desenhar();
        const faltando = cena?.mix.filter(([id]) => catalogo.get(id).faltando).map(([id]) => catalogo.get(id).nome);
        status(faltando?.length ? 'Faixas indisponíveis · ' + faltando.join(', ') : 'Use Prévia para ouvir só neste aparelho.');
    };
    obter('salvar').onclick = () => {
        if (!chave) return status('Aguarde a conexão com a Central.');
        if (!mix.size || !nome.value.trim()) return status('Inclua sons com + e dê um nome à cena.');
        const cena = { nome: nome.value.trim(), mix: [...mix] };
        const novas = [cena, ...cenas.filter(c => c.nome !== cena.nome)];
        try { localStorage.setItem(chave, JSON.stringify(novas)); }
        catch { return status('Não foi possível salvar neste navegador.'); }
        cenas = novas;
        listar();
        salvas.value = '0';
        status('Cena salva neste navegador · ' + cena.nome);
    };
    previa.onclick = () => {
        if (mixer.ativos.size) {
            mixer.parar();
            return status('Prévia encerrada.');
        }
        if (!mix.size) return status('Use + para incluir sons na cena.');
        mixer.reproduzir([...mix]);
        const quantidade = Math.min(mix.size, mixer.limite());
        status('Prévia local · ' + quantidade + (quantidade === 1 ? ' som' : ' sons'));
    };
    alvo.onchange = () => { fichas.hidden = alvo.value === 'todas'; };
    async function transmitir(fim) {
        if (fim) mixer.parar();
        if (ocupado) return;
        const selecionadas = new Set([...fichas.querySelectorAll(':checked')].map(el => el.value));
        const lista = alvo.value === 'todas' ? destinos : destinos.filter(f => selecionadas.has(f.id));
        if (!fim && !lista.length) return status('Selecione ao menos uma ficha vinculada.');
        if (!fim && !mix.size) return status('Adicione sons com + antes de transmitir.');
        if (!fim && mix.size > mixer.limite()) return status('No modo leve, selecione até quatro sons.');
        const cena = { nome: nome.value.trim() || 'Ambiente da mesa', mix: [...mix] };
        ocupado = enviar.disabled = parar.disabled = true;
        status(fim ? 'Encerrando…' : 'Transmitindo…');
        try {
            comandos = await publicar(fim ? [] : lista, cena);
            recibos(registrosAtuais);
            status(fim ? 'Ambiente encerrado.' : cena.nome + ' · Enviado para ' + lista.length + (lista.length === 1 ? ' ficha.' : ' fichas.'));
        } catch (erro) { status('Falha no envio. ' + erro.message); }
        finally { ocupado = parar.disabled = false; enviar.disabled = carregando; }
    }
    enviar.onclick = () => transmitir(false);
    parar.onclick = () => transmitir(true);

    function encerrar() {
        clearTimeout(validade);
        ultimo = null;
        relatar = () => {};
        mixer.parar();
        aviso.hidden = true;
        obter('cena').textContent = '';
    }
    return {
        recibos,
        destinos(lista, uid) {
            const mudou = chave !== 'cenas-ambiente-v1:' + uid;
            chave = 'cenas-ambiente-v1:' + uid;
            const locais = ler(chave, []);
            cenas = Array.isArray(locais) ? locais.filter(cenaValida) : [];
            if (mudou) listar();
            destinos = lista.sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
            const marcadas = new Set([...fichas.querySelectorAll(':checked')].map(el => el.value));
            fichas.replaceChildren();
            for (const f of destinos) {
                const label = document.createElement('label'), input = document.createElement('input');
                input.type = 'checkbox';
                input.value = f.id;
                input.checked = marcadas.has(f.id);
                label.append(input, ' ' + f.nome);
                fichas.append(label);
            }
        },
        receber(registros, ficha, aoVivo = false) {
            for (const msg of registros.filter(ehAmbiente).sort((a, b) => b.criadoEmMs - a.criadoEmMs)) {
                let cena;
                try { cena = JSON.parse(msg.texto); } catch { continue; }
                if (!cenaValida(cena) || cena.ficha !== ficha) continue;
                if (ultimo === msg.id) return;
                const idade = Date.now() - (msg.criadoEm?.toMillis?.() ?? msg.criadoEmMs);
                if (idade > 28800000) continue;
                const faixas = cena.mix.filter(([id]) => !catalogo.get(id).faltando).filter(([id]) => aoVivo || idade < 15000 || catalogo.get(id).tipo !== 'Evento');
                if (!faixas.length) continue;
                clearTimeout(validade);
                ultimo = msg.id;
                validade = setTimeout(encerrar, 28800000 - Math.max(idade, 0));
                obter('cena').textContent = cena.nome;
                avisar('Ambiente · ' + cena.nome);
                relatar = () => {};
                mixer.parar(false);
                const enviados = new Set();
                relatar = estado => {
                    if (enviados.has(estado)) return;
                    enviados.add(estado);
                    confirmar(msg, ficha, estado).catch(() => {
                        enviados.delete(estado);
                        avisar('Falha ao confirmar o recebimento.');
                    });
                };
                relatar('recebido');
                mixer.reproduzir(faixas);
                return;
            }
            if (ultimo) encerrar();
        },
        limpar() {
            encerrar();
            comandos.clear();
            recibos([]);
            chave = null;
            destinos = [];
            cenas = [];
            mix.clear();
            niveis.clear();
            nome.value = '';
            fichas.replaceChildren();
            listar();
            mostrarMix();
        }
    };
}
