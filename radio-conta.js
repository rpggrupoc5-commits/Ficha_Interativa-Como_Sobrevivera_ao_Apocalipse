// Uma sessão por UID. Cada preferência e cada UUID têm seu próprio documento.
// A remoção também tem data para não ressuscitar um favorito de um aparelho offline.
export function criarContaRadio(eventos = globalThis, armazenamento = () => globalThis.localStorage) {
    const ouvintes = new Set();
    let atual;

    function notificar(chave, valor) {
        for (const ouvir of ouvintes) ouvir(chave, valor);
    }

    function entrar(usuario, api) {
        if ((usuario?.uid || null) === (atual?.uid || null)) return;
        atual?.fechar();
        atual = null;
        notificar('sair');
        if (!usuario) return;
        const { uid, email } = usuario;
        const { db, collection, doc, onSnapshot, runTransaction } = api;
        const pasta = collection(db, 'usuarios', uid, 'radio');
        const prefixo = 'radio-conta-v1:' + uid + ':';
        const dados = new Map();
        const pendentes = new Map();
        let parar, timer, enviando = false, atraso = 1000;
        const sessao = atual = { uid, email, mestre: api.mestre, prefixo, dados, alterar, iniciar, fechar };

        function fechar() {
            parar?.();
            clearTimeout(timer);
            eventos.removeEventListener('online', agendar);
        }
        function guardar(k, registro, pendente) {
            try {
                armazenamento().setItem(prefixo + k, JSON.stringify({ ...registro, pendente }));
            } catch { /* Sem armazenamento local, ainda sincroniza nesta sessão. */ }
        }
        function receber(k, registro) {
            if (atual !== sessao || !registro) return;
            const local = dados.get(k);
            if (local && (local.em > registro.em || (pendentes.has(k) && local.em === registro.em))) return;
            dados.set(k, registro);
            pendentes.delete(k);
            guardar(k, registro, false);
            if (JSON.stringify(local?.valor) !== JSON.stringify(registro.valor)) notificar(k, registro.valor);
        }
        function agendar() {
            if (enviando || !pendentes.size || atual !== sessao) return;
            clearTimeout(timer);
            timer = setTimeout(enviar, 300);
        }
        async function enviar() {
            if (atual !== sessao || enviando || !pendentes.size) return;
            enviando = true;
            const lote = [...pendentes].slice(0, 40);
            try {
                const finais = await runTransaction(db, async tx => {
                    const refs = lote.map(([k]) => doc(pasta, k));
                    const anteriores = await Promise.all(refs.map(ref => tx.get(ref)));
                    if (atual !== sessao) throw new Error('Conta desconectada');
                    return lote.map(([, novo], i) => {
                        const anterior = anteriores[i].data();
                        // Data zero identifica legado. Só preenche se ainda não houver dado.
                        if (anterior && anterior.em >= novo.em) return anterior;
                        tx.set(refs[i], novo);
                        return novo;
                    });
                });
                if (atual !== sessao) return;
                lote.forEach(([k, registro], i) => {
                    if (pendentes.get(k) !== registro) return;
                    pendentes.delete(k);
                    receber(k, finais[i]);
                });
                atraso = 1000;
            } catch (erro) {
                if (atual !== sessao) return;
                // Duas migrações podem criar o mesmo favorito ao mesmo tempo.
                // Releia uma vez se a regra já encontrou o documento do outro aparelho.
                if (erro.code === 'permission-denied' && atraso > 1000) {
                    console.warn('Rádio sem permissão para sincronizar. Preferências mantidas neste aparelho.');
                    return;
                }
                atraso = Math.min(60000, atraso * 2);
            } finally {
                enviando = false;
            }
            if (atual === sessao && pendentes.size) timer = setTimeout(enviar, atraso === 1000 ? 0 : atraso);
        }
        function alterar(k, valor, legado = false) {
            if (atual !== sessao || (legado && dados.has(k))) return;
            const antes = dados.get(k);
            if (antes && JSON.stringify(antes.valor) === JSON.stringify(valor)) return;
            const registro = { valor, em: legado ? 0 : Math.max(Date.now(), (antes?.em || 0) + 1) };
            dados.set(k, registro);
            pendentes.set(k, registro);
            guardar(k, registro, true);
            notificar(k, valor);
            agendar();
        }
        function iniciar() {
            if (parar) return;
            try {
                for (const chave of Object.keys(armazenamento())) {
                    if (!chave.startsWith(prefixo)) continue;
                    const k = chave.slice(prefixo.length);
                    if (!/^(volume|mudo|animacao|ultima|fav-[a-f0-9-]{36})$/.test(k)) continue;
                    try {
                        const { valor, em, pendente } = JSON.parse(armazenamento().getItem(chave));
                        if (!Number.isSafeInteger(em)) continue;
                        const registro = { valor, em };
                        dados.set(k, registro);
                        if (pendente) pendentes.set(k, registro);
                        notificar(k, valor);
                    } catch { /* Uma entrada inválida não descarta as demais. */ }
                }
            } catch {}
            eventos.addEventListener('online', agendar);
            parar = onSnapshot(pasta, snap => {
                if (atual !== sessao) return;
                for (const { doc } of snap.docChanges()) {
                    if (!doc.metadata.hasPendingWrites) receber(doc.id, doc.data());
                }
            }, () => console.warn('Rádio usando a cópia local da conta.'));
            agendar();
        }
        notificar('conta', uid);
        if (ouvintes.size) iniciar();
    }
    function observar(fn) {
        atual?.iniciar();
        ouvintes.add(fn);
        if (atual) {
            fn('conta', atual.uid);
            for (const [k, registro] of atual.dados) fn(k, registro.valor);
        }
        return () => ouvintes.delete(fn);
    }
    return { entrar, observar, get sessao() { return atual; } };
}

export const contaRadio = criarContaRadio();
