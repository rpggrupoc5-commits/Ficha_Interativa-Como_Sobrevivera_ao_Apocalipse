import {igual} from './sobrevivencia.js?v=historia-vidro-1';
import {relogio} from './historia.js?v=historia-vidro-1';

// A lista é conferida no servidor. A transação relê as fichas afetadas,
// o relógio e o recibo antes da primeira gravação. Nunca reaplica uma prévia antiga.
const mensagem=evento=>[evento.texto,...(evento.avisos||[])].join(' · ');
export async function confirmarHistoria({db,doc,runTransaction,getDocsFromServer,serverTimestamp,
    deleteField,cfg,pasta,historico,gravar,uid,config,turma,confirmado},id,plano){
    const evento=doc(historico,'tempo-'+id);
    const grupo=plano.batidas!=null&&(plano.avanco||plano.todos);
    const mudou=()=>{throw Error('A mesa mudou. Feche e confira uma nova prévia.')};
    if(grupo){
        const ids=new Set((await getDocsFromServer(pasta)).docs.map(x=>x.id));
        if(ids.size!==turma.length||turma.some(x=>!ids.has(x.id)))mudou();
    }
    const resultado=await runTransaction(db,async tx=>{
        // A lista já foi conferida. As leituras da transação não dependem entre si.
        const [recibo,relogioAtual,...docs]=await Promise.all([
            tx.get(evento),tx.get(cfg),...plano.copias.map(x=>tx.get(doc(pasta,x.id)))
        ]);
        if(recibo.exists()){
            if(recibo.data().autor!==uid)mudou();
            return {texto:mensagem(recibo.data())};
        }
        const atual=relogioAtual.data();
        if((!atual?.ativa&&!atual?.perigosAtivos)||!igual({ativa:false,hora:0,ciclo:'',ultimo:null,...atual},config))mudou();
        docs.forEach((snapshot,i)=>{
            const f=snapshot.data(),base=turma.find(x=>x.id===snapshot.id);
            if(!f||!base||['nome','sobrevivencia','perigos','pontosVidaAtual'].some(k=>!igual(f[k],base[k])))mudou();
            for(const [k,v] of Object.entries(plano.copias[i].antes))if(!igual(f[k]??null,v))mudou();
        });
        docs.forEach((snapshot,i)=>{
            const patch={...plano.copias[i].depois};
            for(const k in patch)if(patch[k]===null)patch[k]=deleteField();
            gravar(tx,snapshot.ref,snapshot.data(),patch);
        });
        tx.set(evento,{...plano,cenasAntes:atual.contagens||[],autor:uid,quando:serverTimestamp()});
        const tempo={...relogio(plano.fim),contagens:plano.contagens,
            ultimo:plano.avanco?evento.id:null,ultimaAcaoId:evento.id,versaoTempo:(atual.versaoTempo||0)+1};
        tx.update(cfg,tempo);
        return {texto:mensagem(plano),tempo};
    });
    // Somente após o commit. Repetições com recibo antigo não reaplicam o plano.
    if(resultado.tempo)confirmado?.(resultado.tempo,plano.copias);
    return resultado.texto;
}
