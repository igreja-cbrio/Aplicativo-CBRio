/**
 * Investir tempo com Deus · registro de conteúdo concluído (01/12/2026).
 *
 * Pedido do Matheus: "todos os conteúdos, devocionais, leitura da Bíblia
 * devem ser contabilizados como investir tempo com Deus". A régua (o que conta)
 * mora no SERVIDOR, na RPC `investir_registrar_atividade` do ERP: lista fechada
 * de origens, tempo mínimo, régua do vídeo, dia BRT e quem está logado. O app
 * só avisa o que a pessoa concluiu, com a evidência (segundos, duração).
 *
 * ⚠️ Abrir não conta: só se chama isto quando o texto foi lido até o fim, o
 * vídeo foi assistido pela régua de `lib/tempoAssistido.ts`, ou a família tocou
 * "Fizemos em família" no Devocional Kids.
 * ⚠️ Erro nunca some: falha de rede e recusa do servidor viram telemetria
 * (`investir_registro_erro` / `investir_nao_registrado`), sem dado da pessoa.
 */
import { supabase } from "./supabase";
import { trackEvento } from "./telemetria";

export type OrigemInvestir = "devocional_texto" | "video_devocional" | "conteudo_video" | "pense" | "pregacao" | "kids_familia";
export type Evidencia = { segundos?: number; duracao?: number };
export type ResultadoInvestir = { ok: boolean; motivo: string; novo_dia?: boolean };

/** Motivos de recusa que são o esperado (não é defeito): não viram alarme. */
const RECUSA_ESPERADA = new Set(["sem_cadastro", "limite_diario"]);

// ⚠️ A evidência NUNCA pode piorar no caminho (revisão de 01/12): arredondar para
// o inteiro mais próximo fazia o servidor recusar ~10% dos vídeos que o app já
// tinha visto passar da régua (50,45 s de 63 s virava "50 de 63" < 50,4). Segundos
// sobem e duração desce, em centésimos: o que o app aprovou, o servidor aprova.
function centesimosParaCima(v: number | undefined): number | undefined {
  return typeof v === "number" && isFinite(v) && v >= 0 ? Math.ceil(v * 100 - 1e-6) / 100 : undefined;
}
function centesimosParaBaixo(v: number | undefined): number | undefined {
  return typeof v === "number" && isFinite(v) && v >= 0 ? Math.floor(v * 100 + 1e-6) / 100 : undefined;
}

/**
 * `true` quando não adianta mandar de novo: registrou, ou a recusa é definitiva
 * (sem cadastro, teto do dia). Os players usam isto para decidir se tentam outra
 * vez (falha de rede, "pouco_tempo") mais adiante no mesmo vídeo.
 */
export function naoRepetir(r: ResultadoInvestir): boolean {
  return r.ok || RECUSA_ESPERADA.has(r.motivo);
}

export async function registrarAtividade(origem: OrigemInvestir, ref: string, evidencia: Evidencia = {}): Promise<ResultadoInvestir> {
  try {
    const { data, error } = await supabase.rpc("investir_registrar_atividade", {
      p_origem: origem,
      p_ref: ref,
      p_evidencia: { segundos: centesimosParaCima(evidencia.segundos), duracao: centesimosParaBaixo(evidencia.duracao) },
    });
    if (error) throw error;
    const r = (data ?? null) as ResultadoInvestir | null;
    if (!r || typeof r.ok !== "boolean") {
      trackEvento("investir_registro_erro", { label: origem, reason: "resposta_invalida" });
      return { ok: false, motivo: "resposta_invalida" };
    }
    if (!r.ok && !RECUSA_ESPERADA.has(r.motivo)) trackEvento("investir_nao_registrado", { label: origem, reason: r.motivo });
    return r;
  } catch (e) {
    const err = e as { code?: unknown; message?: unknown } | null;
    const motivo = [err?.code, err?.message].filter((x) => typeof x === "string" && x).join(" ").slice(0, 160) || "erro";
    trackEvento("investir_registro_erro", { label: origem, reason: motivo });
    return { ok: false, motivo: "erro" };
  }
}

/**
 * Tempo mínimo na tela para "leu o devocional até o fim" contar (s). ⚠️ Espelho
 * do servidor (`investir_registrar_atividade`, origem `devocional_texto`): sem
 * ele, texto curto "chega ao fim" no instante em que abre.
 */
export const TEMPO_MINIMO_TEXTO = 20;
