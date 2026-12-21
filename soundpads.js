import { sons } from './ambiente/catalogo.js?v=244';
import { criarMixer, padrao, periodos } from './mixer-ambiente.js?v=245';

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

export function cenaValida(cena) {
    return typeof cena?.nome === 'string' && cena.nome.length <= 60
        && Array.isArray(cena.mix) && cena.mix.length > 0 && cena.mix.length <= 32
        && cena.mix.every(p => Array.isArray(p) && catalogo.has(p[0])
            && (p.length === 2 || (p.length === 3 && (p[2] === -1 || periodos.includes(p[2]))))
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
    const mix = new Map(), niveis = new Map(), tempos = new Map();
    const tempo = id => tempos.get(id) ?? padrao(catalogo.get(id));
    const faixasDaCena = () => [...mix].map(([id, valor]) => [id, valor, tempo(id)]);
    const curto = t => t === -1 ? 'Contínua' : !t ? '1 vez' : t < 60 ? t + ' s' : t / 60 + ' min';
    const janela = document.createElement('dialog');
    janela.id = 'sp-tempos';
    janela.setAttribute('aria-labelledby', 'sp-titulo-tempos');
    janela.innerHTML = '<header><strong id="sp-titulo-tempos"></strong><button type="button" aria-label="Fechar programação">×</button></header><p>Pausa após o fim do som</p><div></div>';
    document.body.append(janela);
    janela.querySelector('button').onclick = () => janela.close();
    function programar(id, t) {
        tempos.set(id, t);
        mixer.programar(id, t);
        mostrarMix();
    }
    function abrirTempos(som) {
        janela.querySelector('strong').textContent = som.nome;
        const lista = janela.querySelector('div');
        lista.replaceChildren();
        for (const t of [0, -1, ...periodos.slice(1)]) {
            const botao = document.createElement('button');
            botao.type = 'button';
            botao.dataset.tempo = t;
            botao.textContent = t === 0 ? 'Sem repetição' : t === -1 ? 'Contínua'
                : 'A cada ' + (t < 60 ? t + ' segundos' : t === 60 ? '1 minuto' : t / 60 + ' minutos');
            botao.setAttribute('aria-pressed', String(tempo(som.id) === t));
            botao.onclick = () => {
                programar(som.id, t);
                janela.close();
            };
            lista.append(botao);
        }
        janela.showModal();
        lista.querySelector('[aria-pressed=true]').focus();
    }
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
            const t = tempo(id), repetir = linha.querySelector('.sp-repetir');
            repetir.setAttribute('aria-pressed', String(t !== 0));
            repetir.title = t ? 'Desligar repetição' : 'Repetir continuamente';
            linha.querySelector('small').textContent = curto(t);
            linha.querySelector('.sp-tempo').setAttribute('aria-label', 'Programar ' + catalogo.get(id).nome + ' · ' + curto(t));
            play.textContent = ativo ? '■' : '▶';
            add.textContent = incluido ? '✓' : '+';
            for (const [botao, estado, acao] of [[play, ativo, ativo ? 'Parar' : 'Ouvir'], [add, incluido, incluido ? 'Remover' : 'Incluir']]) {
                botao.setAttribute('aria-pressed', String(estado));
                botao.setAttribute('aria-label', acao + ' ' + catalogo.get(id).nome);
                botao.title = botao.getAttribute('aria-label');
            }
        }
    }

    const biblioteca = document.createElement('dialog');
    biblioteca.id = 'sp-biblioteca';
    biblioteca.setAttribute('aria-labelledby', 'sp-titulo-lista');
    biblioteca.innerHTML = '<header><strong id="sp-titulo-lista">Cenas salvas</strong><button type="button" aria-label="Fechar">×</button></header><div></div><button type="button" id="sp-nova">+ Nova cena</button>';
    const pergunta = document.createElement('dialog');
    pergunta.id = 'sp-pergunta';
    pergunta.setAttribute('aria-labelledby', 'sp-titulo-excluir');
    pergunta.setAttribute('aria-describedby', 'sp-detalhe');
    pergunta.innerHTML = '<strong id="sp-titulo-excluir"></strong><p id="sp-detalhe"></p><div><button type="button" autofocus>Cancelar</button><button type="button" class="sp-excluir">Excluir</button></div>';
    document.body.append(biblioteca, pergunta);
    biblioteca.querySelector('header button').onclick = () => biblioteca.close();
    function lerCenas() {
        const locais = chave ? ler(chave, []) : [];
        return Array.isArray(locais) ? locais.filter(cenaValida) : [];
    }
    salvas.onclick = () => {
        cenas = lerCenas();
        listar();
        biblioteca.showModal();
    };
    obter('nova').onclick = () => abrirCena();
    function perguntar(titulo, detalhe, acao) {
        pergunta.querySelector('strong').textContent = titulo;
        obter('detalhe').textContent = detalhe;
        const [cancelar, excluir] = pergunta.querySelectorAll('button');
        cancelar.onclick = () => pergunta.close();
        excluir.onclick = () => {
            pergunta.close();
            acao();
        };
        pergunta.showModal();
    }
    function lixeira(rotulo, acao) {
        const botao = document.createElement('button');
        botao.type = 'button';
        botao.className = 'sp-excluir';
        botao.title = rotulo;
        botao.setAttribute('aria-label', rotulo);
        botao.innerHTML = '<i class="fa-solid fa-trash-can" aria-hidden="true"></i>';
        botao.onclick = acao;
        return botao;
    }
    function selecionar(id) {
        if (mix.has(id)) {
            return perguntar('Excluir som da cena?', 'Retirar “' + catalogo.get(id).nome + '” da montagem? O som continua no catálogo.', () => {
                mix.delete(id);
                mixer.remover(id);
                mostrarMix();
                status('Som retirado da montagem. Salve a cena para guardar a alteração.');
            });
        }
        if (mix.size >= mixer.limite()) return status('Limite de ' + mixer.limite() + ' sons na cena.');
        mix.set(id, niveis.get(id) ?? 70);
        mostrarMix();
    }
    function mostrarMix() {
        const lista = obter('mix');
        const topo = lista.scrollTop;
        lista.replaceChildren();
        for (const [id, valor] of mix) {
            const item = document.createElement('div');
            item.dataset.som = id;
            item.setAttribute('role', 'listitem');
            const nomeSom = catalogo.get(id).nome;
            for (const texto of [nomeSom, valor + '%']) {
                const campo = document.createElement('span');
                campo.textContent = texto;
                item.append(campo);
            }
            const periodo = tempo(id);
            const ciclo = document.createElement('abbr');
            ciclo.title = curto(periodo);
            ciclo.setAttribute('aria-label', ciclo.title);
            const breve = periodo === -1 ? '∞' : periodo === 0 ? '1×' : ciclo.title.replace(' min', 'm').replace(' s', 's');
            ciclo.innerHTML = '<span>' + ciclo.title + '</span><b>' + breve + '</b>';
            item.append(ciclo);
            item.append(lixeira('Excluir ' + nomeSom + ' da cena', () => selecionar(id)));
            lista.append(item);
        }
        lista.scrollTop = topo;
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
                <strong><i aria-hidden="true" class="fa-solid fa-${som.icone}"></i> ${som.nome}</strong>
                <label><i class="fa-solid fa-volume-high" aria-hidden="true"></i><input type="range" min="0" max="100" aria-label="Volume de ${som.nome}"><span></span></label>
                <button type="button" class="sp-repetir" aria-label="Repetir ${som.nome}">
                    <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M21 4v6h-6M3 20v-6h6M21 10A9 9 0 0 0 5 6M3 14a9 9 0 0 0 16 4"/></svg>
                </button>
                <button type="button" class="sp-tempo" aria-haspopup="dialog">
                    <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></svg><small></small>
                </button>
                <button type="button" class="sp-add"></button>`;
            if (som.faltando) {
                linha.querySelector('strong').append(' · Faltando');
                linha.querySelector('label').style.visibility = 'hidden';
                for (const botao of linha.querySelectorAll('button')) {
                    botao.disabled = true;
                    botao.textContent = '–';
                }
                grade.append(linha);
                continue;
            }
            const nivel = linha.querySelector('input');
            linha.querySelector('.sp-repetir').onclick = () => programar(id, tempo(id) ? 0 : -1);
            linha.querySelector('.sp-tempo').onclick = () => abrirTempos(som);
            nivel.value = niveis.get(id) ?? 70;
            const percentual = linha.querySelector('label span');
            percentual.textContent = nivel.value + '%';
            nivel.oninput = () => {
                percentual.textContent = nivel.value + '%';
                niveis.set(id, nivel.valueAsNumber);
                mixer.ajustarFaixa(id, nivel.valueAsNumber);
                if (mix.has(id)) {
                    mix.set(id, nivel.valueAsNumber);
                    mostrarMix();
                }
            };
            linha.querySelector('.sp-play').onclick = () => {
                if (mixer.ativos.has(id)) mixer.remover(id, true);
                else mixer.tocar(id, nivel.valueAsNumber, tempo(id));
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
        const lista = biblioteca.querySelector('div');
        lista.replaceChildren();
        if (!cenas.length) lista.textContent = 'Nenhuma cena salva neste navegador.';
        for (const cena of cenas) {
            const linha = document.createElement('div');
            const abrir = document.createElement('button');
            abrir.type = 'button';
            abrir.textContent = cena.nome;
            abrir.onclick = () => abrirCena(cena);
            linha.append(abrir, lixeira('Excluir cena ' + cena.nome, () => {
                perguntar('Excluir cena salva?', 'Excluir “' + cena.nome + '” deste navegador? A montagem atual será mantida.', () => {
                    if (!chave) return;
                    const atuais = lerCenas();
                    const indice = atuais.findIndex(c => c.nome === cena.nome && JSON.stringify(c.mix) === JSON.stringify(cena.mix));
                    if (indice < 0) {
                        biblioteca.close();
                        return status('A lista mudou. Abra as cenas salvas novamente.');
                    }
                    const novas = atuais.filter((_, i) => i !== indice);
                    try { localStorage.setItem(chave, JSON.stringify(novas)); }
                    catch {
                        biblioteca.close();
                        return status('Não foi possível excluir a cena neste navegador.');
                    }
                    cenas = novas;
                    listar();
                    status('Cena excluída · ' + cena.nome);
                });
            }));
            lista.append(linha);
        }
    }
    function abrirCena(cena) {
        biblioteca.close();
        mixer.parar();
        mix.clear();
        niveis.clear();
        tempos.clear();
        nome.value = cena?.nome || '';
        for (const [id, valor, t] of cena?.mix || []) {
            if (catalogo.get(id).faltando) continue;
            tempos.set(id, t ?? padrao(catalogo.get(id)));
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
        const cena = { nome: nome.value.trim(), mix: faixasDaCena() };
        const novas = [cena, ...lerCenas().filter(c => c.nome !== cena.nome)];
        try { localStorage.setItem(chave, JSON.stringify(novas)); }
        catch { return status('Não foi possível salvar neste navegador.'); }
        cenas = novas;
        listar();
        status('Cena salva neste navegador · ' + cena.nome);
    };
    previa.onclick = () => {
        if (mixer.ativos.size) {
            mixer.parar();
            return status('Prévia encerrada.');
        }
        if (!mix.size) return status('Use + para incluir sons na cena.');
        mixer.reproduzir(faixasDaCena());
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
        const cena = { nome: nome.value.trim() || 'Ambiente da mesa', mix: faixasDaCena() };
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
            chave = 'cenas-ambiente-v1:' + uid;
            cenas = lerCenas();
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
                const faixas = cena.mix.filter(([id]) => !catalogo.get(id).faltando).filter(([id, , t]) => aoVivo || idade < 15000 || (t ?? padrao(catalogo.get(id))) !== 0);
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
            pergunta.close();
            biblioteca.close();
            janela.close();
            encerrar();
            comandos.clear();
            recibos([]);
            chave = null;
            destinos = [];
            cenas = [];
            mix.clear();
            niveis.clear();
            tempos.clear();
            nome.value = '';
            fichas.replaceChildren();
            listar();
            mostrarMix();
        }
    };
}
