import {aplicar,condicoes as filtrarSaude, efeitos as efeitosPerigos} from '../perigos.js';
import { estoque, operacoes } from './estoque-sobrevivencia.mjs';
import { identificar,inventario,referencia,disponivel } from '../itens-sobrevivencia.js';
import { randomInt } from 'node:crypto';
import catalogo from '../catalogo-armaduras-central.json' with { type: 'json' };
import { FieldValue } from 'firebase-admin/firestore';
import { opcoes, estado, dormir, testarAgua, penalidades } from '../sobrevivencia.js';
import { ajustarEstadoSaude, SAUDE_ID_DOENTE, calcularSaudeFicha } from '../regras-saude.js';
import { efeitosPermanentesTalentos, migrarTalentosProtecao } from '../regras-talentos.js';
import { efeitosDasProtecoes } from '../regras-defesa.js';
import { decodificarArmadura } from '../armaduras.js';
import { recalcularCorrida } from '../regras-corrida.js';

const oficiais = catalogo.itens;
const agora = () => FieldValue.serverTimestamp();
const negar = erro => ({ erro });
const automaticas = ['lanche','refeicao','gole','cantil','dormir','cochilo','acordar'];

async function autorizado(tx, user, ref, f, acesso) {
    if (user.email_verified === true && user.email === 'rpggrupoc5@gmail.com') return true;
    const dono = Object.hasOwn(f,'proprietarioUid') ? f.proprietarioUid : ref.id;
    if (dono !== user.uid || (Object.hasOwn(f,'edicaoBloqueada') && f.edicaoBloqueada !== false)) return false;
    if (!acesso.get('exigirAprovacao')) return true;
    const entrada = (await tx.get(ref.collection('entradas').doc(user.uid))).data();
    return entrada?.modo === 'sempre' ||
        (entrada?.modo === 'sessao' && entrada.liberadoEm?.toMillis() + 8*3600000 > Date.now());
}

async function atributos(tx, db, f, ligado) {
    const catalogo = [...oficiais];
    if (Object.values(f.protecoesEquipadas || {}).some(p => p.itemId >= 1000)) {
        const docs = await tx.get(db.collection('municoesMesa'));
        for (const doc of docs.docs) {
            const item = decodificarArmadura(doc.data());
            if (item && !item.excluida) catalogo.push(item);
        }
    }
    const registros = migrarTalentosProtecao(f.talentosAdquiridos);
    return calcularSaudeFicha({
        bases:f, pvAtual:f.pontosVidaAtual, pvMaximo:f.pontosVidaMaximo,
        condicoes:filtrarSaude(f.condicoesSaude,f.perigos,ligado),
        efeitosTalentos:[...efeitosPermanentesTalentos(registros), ...penalidades(f.sobrevivencia,true),...efeitosPerigos(f.perigos,ligado)],
        efeitosEquipados:efeitosDasProtecoes(f.protecoesEquipadas || {},catalogo,registros)
    }).atributos;
}

async function corrida(tx, db, ref, f, patch, autorUid, ligado) {
    if (!f.corrida?.ativa) return;
    const combate = (await tx.get(db.doc('configuracoes/combateArsenal'))).data();
    if (!combate?.ativo || f.corrida.combateId !== combate.id) return;
    const mov = (await atributos(tx,db,{...f,...patch},ligado)).movimentacao.final;
    if (!Number.isFinite(mov)) return;
    const nova = recalcularCorrida(f.corrida,f,mov);
    if (nova.total === f.corrida.total) return;
    patch.corrida = nova;
    if (Math.floor(mov) > f.movimentoGasto) {
        const audit = ref.collection('historicoEdicoes').doc();
        patch.movimentoGasto = Math.floor(mov);
        patch.movimentoAuditoriaId = audit.id;
        tx.set(audit,{campos:['Movimentação adicional convertida em quadrados da corrida.'],
            imagens:[], autorUid, quando:agora(), movimento:{antes:f.movimentoGasto,depois:patch.movimentoGasto}});
    }
}

// Uma confirmação tem um único recibo, inclusive se a resposta se perder após o commit.
export async function atender(db, user, p) {
    if (!p || !user?.uid || typeof p.ficha !== 'string' || !/^[\w-]{1,128}$/.test(p.ficha)
        || typeof p.id !== 'string' || !/^[a-f0-9-]{36}$/.test(p.id)
        || ![...automaticas,...operacoes,'limpar','cancelarAjuda','consultar'].includes(p.acao)) return negar('Ação inválida.');
    const ref = db.collection('fichas').doc(p.ficha);
    const cfg = db.doc('configuracoes/sobrevivencia');
    const fila = db.collection('pedidosSobrevivencia').doc(ref.id);
    const recibo = cfg.collection('historico').doc('acao-' + p.id);
    const d20 = randomInt(1,21);
    return db.runTransaction(async tx => {
        // Uma única leitura transacional para os caminhos conhecidos. A autorização
        // continua obrigatória antes de retornar até mesmo um recibo existente.
        const [docFicha,acesso,docRecibo,relogio,pendente]=await tx.getAll(
            ref,db.doc('configuracoes/acessoFichas'),recibo,cfg,fila);
        const f=docFicha.data();
        if (!f || !await autorizado(tx,user,ref,f,acesso)) return negar('Sem permissão para editar esta ficha.');
        const anterior = docRecibo.data();
        if (anterior) return anterior.autor === user.uid && anterior.ficha === ref.id
            ? { mensagem:anterior.mensagem } : negar('Confirmação inválida.');
        if (p.acao === 'consultar') return { semRecibo:true };
        const c = relogio.data();
        if (!c?.ativa || c.ciclo !== p.ciclo) return negar('O relógio mudou. Confira a mesa.');
        const antigo = pendente.data();
        const legado = antigo?.pendente && (automaticas.includes(antigo.acao) || antigo.ciclo !== c.ciclo);
        let mensagem, patch, gravar, suja;
        if (p.acao === 'limpar' || p.acao === 'cancelarAjuda') {
            if (!legado && !(p.acao === 'cancelarAjuda' && antigo?.pendente &&
                antigo.uid === user.uid && antigo.quando?.toMillis() === p.quando))
                return { mensagem:'Nenhum pedido antigo pendente.' };
            mensagem = 'Pedido cancelado sem gasto. Escolha a ação novamente.';
        } else if (['cochilo','dormir','acordar'].includes(p.acao)) {
            const duracao = {cochilo:2,dormir:8,acordar:0}[p.acao];
            const s = estado(f.sobrevivencia);
            if (!!duracao === s.dormindo) return negar('O estado do sono mudou. Confira a ficha.');
            patch = {sobrevivencia:dormir(s,duracao)};
            mensagem = duracao ? 'Dormindo • '+duracao+' h' : 'Descanso encerrado';
        } else if(operacoes.includes(p.acao)) {
            try {
                ({patch,mensagem,gravar,suja}=await estoque(db,tx,f,p,user.email_verified===true && user.email==='rpggrupoc5@gmail.com'));
            } catch(e) {
                if(e.code)throw e;
                return negar(e instanceof TypeError?'Pedido inválido.':e.message);
            }
        } else {
            // Nunca usar ganho, tipo de água, dificuldade ou rolagem enviados pelo navegador.
            const candidatos = opcoes(f).filter(o => o.campo === p.campo && o.posicao === p.posicao && o.acao === p.acao);
            if (candidatos.length !== 1) return negar('O item mudou ou acabou. Confira o inventário.');
            const o = candidatos[0];
            if (f[o.campo].filter(item => item.posicao === o.posicao).length !== 1 ||
                !Number.isInteger(o.goles) || o.goles < 0 || o.goles > 5) return negar('Confira o item no inventário.');
            if(!['nome','qtd','goles'].every(k=>o[k]===p[k]))return negar('O item mudou ou acabou. Confira a mochila e tente de novo.');
            const d=f[o.campo].find(x=>x.posicao===o.posicao).dados;
            const item=inventario(f).find(x=>x.d===d);
            const bebida=p.acao==='gole'||p.acao==='cantil';
            const familia=bebida?(o.suja?'suja':'agua'):p.acao;
            if(!item?.s||d.sv||d.reciboItem||d.frascos||d.familia||identificar(d.nome)!==familia)
                return negar('Atualize a ficha para conferir as porções.');
            if(bebida&&((p.acao==='gole'&&item.s.porcoes!==5)||item.s.capacidade!==1000))
                return negar('Atualize a ficha para conferir o volume.');
            // A interface antiga também deve versionar o saldo de comida e usar o mesmo cálculo.
            const pedido={ficha:p.ficha,origem:referencia(item),acao:'consumir',antes:estado(f.sobrevivencia),
                n:p.acao==='cantil'?disponivel(item):1};
            try {
                ({patch,mensagem,gravar,suja}=await estoque(db,tx,f,pedido,false));
            } catch(e) {
                if(e.code)throw e;
                return negar(e instanceof TypeError?'Pedido inválido.':e.message);
            }
        }
        if (suja) {
                const con = (await atributos(tx,db,f,c.perigosAtivos)).constituicao.final;
                let sucesso;
                try { sucesso = testarAgua(con,d20,c.dificuldade); } catch (e) { return negar(e.message); }
                mensagem += ' • CON '+con+' + D20 '+d20+' contra '+c.dificuldade;
                const lista = f.condicoesSaude || [];
                if (!sucesso && c.perigosAtivos) patch.perigos=aplicar(f.perigos,'agua');
                else if (!sucesso && !lista.some(e=>e.id===SAUDE_ID_DOENTE && e.ativo!==false))
                    patch.condicoesSaude = ajustarEstadoSaude(lista,{id:SAUDE_ID_DOENTE,nome:'Doente'},{ativo:true,configuracao:'leve'});
                mensagem += sucesso ? ' • Sucesso' : patch.perigos ? ' • Falha, Doente '+patch.perigos.v[3]+'%' : patch.condicoesSaude ? ' • Falha, Doente leve' : ' • Falha, já Doente';
        }
        if (patch) {
            await corrida(tx,db,ref,f,patch,user.uid,c.perigosAtivos);
            gravar?.();
            tx.update(ref,patch);
            if (patch.condicoesSaude) {
                const padrao = {proprietarioUid:null,nome:'',tipo:'jogador',nivel:'',exp:'',fotoPersonagem:'',pontosVidaAtual:'',pontosVidaMaximo:''};
                const previa = Object.fromEntries(Object.entries(padrao).map(([k,v])=>[k,f[k] ?? v]));
                tx.set(db.collection('previasFichas').doc(ref.id),{...previa,condicoesSaude:patch.condicoesSaude});
            }
        }
        if (legado || !patch) tx.update(fila,{pendente:false,resposta:'Pedido cancelado sem gasto.'});
        tx.create(recibo,{autor:user.uid,solicitante:user.uid,quando:agora(),ficha:ref.id,mensagem,
            texto:(f.nome || ref.id)+' • '+mensagem});
        return { mensagem };
    });
}
