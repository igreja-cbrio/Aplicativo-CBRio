import { apiGet, apiPost, apiDelete } from './api';
import type { EntregaDoDia } from './visitantesCulto';
export type AcessoVisitantes = { nome: string; gerenciar: boolean };
export type VoucherVisitante = { id: string; nome: string; voucher_codigo: string; voucher_status: string; voucher_resgatado_em?: string | null; voucher_resgatado_por_nome?: string | null };
export type CandidatoVisitante = VoucherVisitante & { telefone_final: string | null; culto_data: string | null; culto_nome: string | null; local: string | null; created_at: string };
export type BuscaVisitantes = { resultados: CandidatoVisitante[]; refinar: boolean };
export type ContaEntrega = { id: string; name: string; email: string };
export type PessoaEntrega = { id: string; papel: 'operador' | 'gestor'; perfil: { name: string; email: string } | null };
const BASE = '/voluntarios/visitantes';
// Inclui a recuperação da sessão no prazo. Uma escrita incerta nunca é repetida.
export async function comPrazoVisitantes<T>(pedido: Promise<T>, ms=15000): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  try { return await Promise.race([pedido,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error('A conexão demorou. Tente novamente.')),ms);})]); }
  finally { clearTimeout(timer!); }
}
export const codigoVisitante = (texto: string) => texto.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);
export const visitantes = {
  acesso: async (): Promise<AcessoVisitantes> => {
    const r=await comPrazoVisitantes(apiGet<AcessoVisitantes>(BASE+'/me'));
    if(!r || typeof r.gerenciar!=='boolean')throw new Error('Não foi possível verificar seu acesso.');
    return r;
  },
  consultar:(codigo:string)=>comPrazoVisitantes(apiGet<VoucherVisitante>(BASE+'/voucher/'+encodeURIComponent(codigo))),
  pesquisar:(tipo:'nome'|'telefone',valor:string)=>comPrazoVisitantes(apiPost<BuscaVisitantes>(BASE+'/buscar',{tipo,valor:valor.trim()})),
  entregar:(codigo:string)=>comPrazoVisitantes(apiPost<{resgatado_agora:boolean;visita:VoucherVisitante}>(BASE+'/voucher/'+encodeURIComponent(codigo)+'/resgatar',{})),
  porCulto:(dia:string)=>comPrazoVisitantes(apiGet<EntregaDoDia>(BASE+'/culto?dia='+encodeURIComponent(dia))),
  equipe:()=>comPrazoVisitantes(apiGet<PessoaEntrega[]>(BASE+'/equipe')),
  buscar:(email:string)=>comPrazoVisitantes(apiGet<ContaEntrega>(BASE+'/equipe/conta?email='+encodeURIComponent(email.trim().toLowerCase()))),
  autorizar:(profileId:string)=>comPrazoVisitantes(apiPost(BASE+'/equipe',{profile_id:profileId,papel:'operador'})),
  revogar:(id:string)=>comPrazoVisitantes(apiDelete(BASE+'/equipe/'+encodeURIComponent(id))),
};
