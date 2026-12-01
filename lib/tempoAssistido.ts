/**
 * Investir · "assistiu" (01/12/2026). Régua PURA.
 *
 * ⚠️ ESPELHO de `fn_investir_video_concluido` no banco do ERP (migration
 * `20261201170000_investir_atividades.sql`): conta quando o tempo REALMENTE
 * tocado chega ao menor entre 80% da duração e 20 minutos. Quem decide é o
 * servidor (a RPC confere de novo); o app usa a mesma conta só para saber
 * QUANDO mandar. A tabela de casos de `test/tempoAssistido.test.ts` é a MESMA
 * que a migration confere — mudou aqui, muda lá.
 *
 * Por que tempo tocado e não o evento de fim: arrastar a barra até o fim
 * dispara o fim sem ninguém ter visto, e quem fecha nos avisos finais de uma
 * pregação nunca chega ao fim (conselho de 01/12).
 */
export const FRACAO_ASSISTIDA = 0.8;
export const TETO_SEGUNDOS = 1200;
/** Maior avanço entre duas leituras do relógio do player que ainda conta como tocado (s). */
export const SALTO_MAXIMO = 2.5;
/** Depois de uma recusa ou falha de rede, o player tenta de novo só depois disto (ms). */
export const INTERVALO_NOVA_TENTATIVA_MS = 15000;

export function videoConcluido(segundos: number, duracao: number): boolean {
  if (!(duracao > 0) || !(segundos > 0)) return false;
  return segundos >= Math.min(duracao * FRACAO_ASSISTIDA, TETO_SEGUNDOS);
}

export type Progresso = { segundos: number; ultimo: number | null };
export const PROGRESSO_INICIAL: Progresso = { segundos: 0, ultimo: null };

/**
 * Soma só o tempo tocado: avanço de até `SALTO_MAXIMO` entre duas leituras.
 * Pular para a frente, voltar e ficar pausado não somam.
 */
export function avancar(p: Progresso, t: number): Progresso {
  if (typeof t !== "number" || !isFinite(t) || t < 0) return p;
  const delta = p.ultimo == null ? 0 : t - p.ultimo;
  const soma = delta > 0 && delta <= SALTO_MAXIMO ? delta : 0;
  return { segundos: p.segundos + soma, ultimo: t };
}
