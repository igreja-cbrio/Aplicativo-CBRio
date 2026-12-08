// ════════════════════════════════════════════════════════════════════════════
//  Turno de preferência aos domingos · inscrição do voluntário (07/12/2026)
//
//  Decisão do Matheus: só **Manhã** e **Noite**; obrigatório na inscrição nova;
//  a escolha da área só abre DEPOIS do turno; ao escolher, aparece o aviso de
//  que é só preferência.
//
//  ⚠️ Régua GÊMEA de `backend/utils/volTurnoPreferencia.js` (ERP): os dois lados
//  andam juntos. Quem manda é o SERVIDOR — catálogo e aviso vêm de
//  `GET /api/public/voluntariado/textos` (`turnos`, `aviso_turno`). O que está
//  aqui é só o fallback IDÊNTICO para servidor antigo ou falha de rede.
//
//  ⚠️ É PREFERÊNCIA, não disponibilidade: não restringe escala nenhuma. O slug
//  gravado é sem acento (`manha`/`noite`); o rótulo acentuado é só exibição.
// ════════════════════════════════════════════════════════════════════════════

export type TurnoValor = "manha" | "noite";
export type TurnoOpcao = { valor: TurnoValor; rotulo: string; detalhe: string };

/** Fallback idêntico ao `TURNOS_DOMINGO` do ERP. */
export const TURNOS_DOMINGO: readonly TurnoOpcao[] = [
  { valor: "manha", rotulo: "Manhã", detalhe: "Cultos das 9h30 e 11h30" },
  { valor: "noite", rotulo: "Noite", detalhe: "Culto das 19h" },
];

/** Fallback idêntico ao `AVISO_TURNO` do ERP. */
export const AVISO_TURNO =
  "Isso é só uma preferência. Você não fica restrito(a) a esse turno: quando for preciso, a coordenação pode te escalar no outro.";

/** Aceita só os dois slugs (trim/lower). Qualquer outra coisa vira `null`. */
export function normalizarTurno(v: unknown): TurnoValor | null {
  if (typeof v !== "string") return null;
  const s = v.trim().toLowerCase();
  return s === "manha" || s === "noite" ? s : null;
}

/**
 * O catálogo que a tela mostra. Usa o do servidor quando ele manda pelo menos um
 * turno válido; servidor antigo (sem `turnos`) ou resposta estranha cai no
 * fallback local. Entrada com slug fora do vocabulário é descartada (a coluna
 * do banco só aceita `manha`/`noite`).
 */
export function turnosDoServidor(raw: unknown): TurnoOpcao[] {
  if (!Array.isArray(raw)) return TURNOS_DOMINGO.map((o) => ({ ...o }));
  const vistos = new Set<TurnoValor>();
  const lista: TurnoOpcao[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as { valor?: unknown; rotulo?: unknown; detalhe?: unknown };
    const valor = normalizarTurno(obj.valor);
    const rotulo = typeof obj.rotulo === "string" ? obj.rotulo.trim() : "";
    if (!valor || !rotulo || vistos.has(valor)) continue;
    vistos.add(valor);
    lista.push({ valor, rotulo, detalhe: typeof obj.detalhe === "string" ? obj.detalhe.trim() : "" });
  }
  return lista.length > 0 ? lista : TURNOS_DOMINGO.map((o) => ({ ...o }));
}

/** O aviso exibido ao escolher o turno (servidor, com fallback idêntico). */
export function avisoTurnoDoServidor(raw: unknown): string {
  return typeof raw === "string" && raw.trim() ? raw.trim() : AVISO_TURNO;
}

/**
 * "Prefere manhã" / "Prefere noite" para quem lê a inscrição (Pessoas do Servir,
 * telas do supervisor). Sai do rótulo do catálogo (`TURNOS_DOMINGO`). Sem turno
 * válido (inscrição antiga, servidor antigo, valor estranho) → `null`: a tela
 * não mostra nada. A frase inteira é a chave de tradução (`lib/translations.ts`).
 */
export function rotuloPreferenciaTurno(v: unknown): string | null {
  const valor = normalizarTurno(v);
  const opcao = valor ? TURNOS_DOMINGO.find((o) => o.valor === valor) : undefined;
  return opcao ? `Prefere ${opcao.rotulo.toLowerCase()}` : null;
}
