// ============================================================================
// CONVITE DE NATAL · ordem dos cards da faixa de avisos da Home (Fase 3, 04/12/2026)
//
// TEMPORÁRIA: apagar depois de 25/12/2026 (Fase 5 do convite). Ao apagar, a
// Home volta a montar `[...live, ...resto]` direto, sem esta função.
//
// Regra decidida pelo Marcos: o card do convite vem em 1º, "Culto ao vivo
// agora" em 2º enquanto estiver no ar, e o resto segue a ordem de antes.
// O convite só aparece enquanto `conviteNatalNoAr(hoje)` for verdadeiro: a
// mesma data da tela, sem uma segunda data aqui.
// ============================================================================

import { conviteNatalNoAr } from "@/lib/conviteNatal";

/**
 * Monta a faixa de avisos da Home com o convite na frente.
 * `hojeBRT` é `AAAA-MM-DD` (de `hojeBRT()`); `live` vem vazio fora do culto.
 * TEMPORÁRIA: apagar depois de 25/12/2026.
 */
export function avisosComConviteNatal<T>(hojeBRT: string, convite: T, live: T[], resto: T[]): T[] {
  return [...(conviteNatalNoAr(hojeBRT) ? [convite] : []), ...live, ...resto];
}
