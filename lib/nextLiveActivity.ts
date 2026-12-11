import type { NextMe } from "./api";

const DURACAO_VISUAL_MS = 30 * 60_000;
const FUSO_CBRIO = "-03:00"; // Mesmo relógio de agenda que lib/dataBRT.ts.

export type LiveActivityPlano =
  | { acao: "nada" | "encerrar" }
  | { acao: "confirmar"; encontroId: string }
  | { acao: "sincronizar"; encontroId: string; horarioTexto: string; inicioTs: number; fimTs: number };

export function parseHorarioNext(horario?: string | null) {
  const m = horario?.trim().match(/^(\d{1,2})(?:h(\d{2})?|:(\d{2})(?::[0-5]\d)?)$/i);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2] ?? m[3] ?? 0);
  return h <= 23 && min <= 59 ? { h, min } : null;
}

/** Janela da apresentação, não da autorização de check-in (controlada pelo servidor). */
export function decidirLiveActivityNext(me: NextMe | null, agora: Date, hoje: string): LiveActivityPlano {
  if (!me || !Array.isArray(me.encontros)) return { acao: "nada" };
  const candidatos = me.encontros.flatMap(enc => {
    if (!enc.inscrito || enc.data !== hoje) return [];
    const hora = parseHorarioNext(enc.horario);
    if (!hora) return [];
    const dois = (n: number) => String(n).padStart(2, "0");
    const inicio = Date.parse(`${enc.data}T${dois(hora.h)}:${dois(hora.min)}:00${FUSO_CBRIO}`);
    const fim = inicio + DURACAO_VISUAL_MS;
    if (!Number.isFinite(inicio) || agora.getTime() < inicio || agora.getTime() >= fim) return [];
    return [{ enc, hora, inicio, fim }];
  });
  if (candidatos.length !== 1) return { acao: "encerrar" };
  const { enc, hora, inicio, fim } = candidatos[0];
  if (enc.check_in_at) return { acao: "confirmar", encontroId: enc.id };
  if (!enc.pode_checkin_hoje) return { acao: "encerrar" };
  return {
    acao: "sincronizar", encontroId: enc.id,
    horarioTexto: hora.min ? `${hora.h}h${String(hora.min).padStart(2, "0")}` : `${hora.h}h`,
    inicioTs: inicio / 1000, fimTs: fim / 1000,
  };
}
