// Régua PURA (sem react-native, sem supabase): roda no CI (test/escalaQuando.test.ts).

const OFFSET_BRT_MS = 3 * 3600 * 1000; // UTC-3, sem horário de verão desde 2019

/**
 * Data (e hora) em Brasília a partir de um ISO do banco (01/12/2026).
 * ⚠️ Antes o app recortava o HH:MM do texto em UTC: 09:30 aparecia 12:30.
 * Data sem hora ("2026-12-06") não é convertida (viraria o dia anterior).
 */
export function fmtDataHoraBRT(iso: string | null | undefined): string {
  if (!iso) return "";
  const soData = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (soData) return `${soData[3]}/${soData[2]}/${soData[1]}`;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return iso;
  const b = new Date(t - OFFSET_BRT_MS).toISOString();
  return `${b.slice(8, 10)}/${b.slice(5, 7)}/${b.slice(0, 4)} ${b.slice(11, 16)}`;
}

/**
 * Rótulo do card de "Minhas escalas": o servidor novo manda `data_brt` +
 * `hora_brt` (a hora da celebração 11:30 quando a escala é só dela); servidor
 * antigo, só o `scheduled_at` — aí converte aqui.
 */
export function quandoDaEscala(e: { data_brt?: string | null; hora_brt?: string | null; horas_brt?: string[] | null; scheduled_at?: string | null }): string | null {
  if (e.data_brt) {
    const m = e.data_brt.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const data = m ? `${m[3]}/${m[2]}/${m[1]}` : e.data_brt;
    // Escala nos DOIS horários do culto (uma escala só): mostra os dois (03/12/2026).
    const horas = Array.isArray(e.horas_brt) ? e.horas_brt.filter(Boolean) : [];
    if (horas.length > 1) return `${data} ${horas.slice(0, -1).join(", ")} e ${horas[horas.length - 1]}`;
    return e.hora_brt ? `${data} ${e.hora_brt}` : data;
  }
  return e.scheduled_at ? fmtDataHoraBRT(e.scheduled_at) : null;
}
