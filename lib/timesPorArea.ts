/**
 * Vincular pessoa a time SEM a lista explodir (Servir · Fase 5 · 03/12/2026).
 *
 * A ficha de Pessoas do Servir mostrava todos os times numa fila só (20 times,
 * 89 funções em 03/12). Agora os times aparecem POR ÁREA, com busca. A busca
 * olha o nome do time, da área e das funções, sem ligar para acento nem caixa.
 * Régua pura: a lista de times vem pronta do servidor (só os que a pessoa
 * logada supervisiona).
 */

export type TimeParaVincular = {
  id: string;
  name: string;
  area?: string | null;
  posicoes: { id: string; name: string }[];
};

export type GrupoDeArea<T extends TimeParaVincular> = { area: string | null; times: T[] };

function semAcento(v: unknown): string {
  return String(v ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
}

/** O time casa com a busca pelo nome dele, da área ou de alguma função. Busca vazia casa com todos. */
export function timeCasaComBusca(time: TimeParaVincular, busca: string): boolean {
  const q = semAcento(busca);
  if (!q) return true;
  if (semAcento(time.name).includes(q) || semAcento(time.area).includes(q)) return true;
  return (time.posicoes || []).some((p) => semAcento(p.name).includes(q));
}

/**
 * Times agrupados por área, em ordem alfabética; os sem área vão por último
 * (`area: null`). Área sem time que case com a busca não aparece.
 */
export function agruparTimesPorArea<T extends TimeParaVincular>(times: T[], busca = ""): GrupoDeArea<T>[] {
  const porArea = new Map<string, GrupoDeArea<T>>();
  for (const tm of Array.isArray(times) ? times : []) {
    if (!tm || !timeCasaComBusca(tm, busca)) continue;
    const nome = String(tm.area ?? "").trim();
    const chave = semAcento(nome);
    if (!porArea.has(chave)) porArea.set(chave, { area: nome || null, times: [] });
    porArea.get(chave)!.times.push(tm);
  }
  const grupos = [...porArea.values()];
  for (const g of grupos) g.times.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  return grupos.sort((a, b) => {
    if (!a.area) return 1;
    if (!b.area) return -1;
    return a.area.localeCompare(b.area, "pt-BR");
  });
}

/**
 * Quais áreas nascem abertas: com busca, todas as que sobraram; sem busca, só
 * quando há UMA área (quem supervisiona um time só não precisa de um toque a mais).
 */
export function areaComecaAberta(grupos: { area: string | null }[], busca: string): boolean {
  return semAcento(busca).length > 0 || grupos.length <= 1;
}
