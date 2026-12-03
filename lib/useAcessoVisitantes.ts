import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { visitantes, type AcessoVisitantes } from './visitantes';
type Snapshot = { userId: string; acesso: AcessoVisitantes | null; erro: string; carregando: boolean };
export function useAcessoVisitantes(userId: string | undefined, ativo: boolean) {
  const [estado,setEstado]=useState<Snapshot | null>(null); const geracao=useRef(0);
  const atualizar=useCallback(async()=>{
    const atual=++geracao.current;
    if(!userId||!ativo){setEstado(null);return;}
    setEstado({userId,acesso:null,erro:'',carregando:true});
    try{const acesso=await visitantes.acesso();if(atual===geracao.current)setEstado({userId,acesso,erro:'',carregando:false});}
    catch(e){if(atual===geracao.current)setEstado({userId,acesso:null,erro:e instanceof Error?e.message:'Não foi possível verificar seu acesso.',carregando:false});}
  },[userId,ativo]);
  useEffect(()=>{void atualizar();const sub=AppState.addEventListener('change',s=>{if(s==='active')void atualizar();else{geracao.current++;setEstado(null);}});return()=>{geracao.current++;sub.remove();};},[atualizar]);
  const atual=ativo&&estado?.userId===userId?estado:null;
  return {acesso:atual?.acesso||null,erro:atual?.erro||'',carregando:ativo&&!!userId&&(!atual||atual.carregando),atualizar};
}
