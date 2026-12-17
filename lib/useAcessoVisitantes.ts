import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { visitantes, type AcessoVisitantes } from './visitantes';
type Snapshot = { userId: string; acesso: AcessoVisitantes | null; erro: string; carregando: boolean };
export function useAcessoVisitantes(userId: string | undefined, ativo: boolean) {
  const [estado,setEstado]=useState<Snapshot | null>(null); const geracao=useRef(0);
  // `manter`: reconfere sem apagar o acesso já verificado desta conta (volta do segundo plano).
  const atualizar=useCallback(async(manter=false)=>{
    const atual=++geracao.current;
    if(!userId||!ativo){setEstado(null);return;}
    setEstado(e=>manter&&e?.userId===userId&&e.acesso?e:{userId,acesso:null,erro:'',carregando:true});
    try{const acesso=await visitantes.acesso();if(atual===geracao.current)setEstado({userId,acesso,erro:'',carregando:false});}
    catch(e){if(atual===geracao.current)setEstado({userId,acesso:null,erro:e instanceof Error?e.message:'Não foi possível verificar seu acesso.',carregando:false});}
  },[userId,ativo]);
  // ⚠️ Sair do primeiro plano NÃO apaga o acesso (17/12/2026). A pergunta de permissão da câmera
  // (Android e iOS), uma ligação ou a barra de notificações tiram o app do primeiro plano por um
  // instante; apagar aqui desmontava a tela de Visitantes e fechava o leitor de QR sozinho.
  // Na volta o acesso é reconferido em silêncio; se o servidor negar ou falhar, aí sim ele cai.
  useEffect(()=>{void atualizar();const sub=AppState.addEventListener('change',s=>{if(s==='active')void atualizar(true);else geracao.current++;});return()=>{geracao.current++;sub.remove();};},[atualizar]);
  const atual=ativo&&estado?.userId===userId?estado:null;
  return {acesso:atual?.acesso||null,erro:atual?.erro||'',carregando:ativo&&!!userId&&(!atual||atual.carregando),atualizar:useCallback(()=>atualizar(),[atualizar])};
}
