// ============================================================================
// O QUE A TELA DIZ QUANDO O SERVIDOR RECUSA ESCALAR (Servir · Fase 4 · 02/12/2026)
//
// O servidor recusa com 409 `{ codigo: "indisponivel", pulados: [{ nome, motivo }] }`
// em dois casos: a pessoa tem ausência registrada, ou já serve em outro culto no
// mesmo horário. Nos dois o supervisor pode insistir: o mesmo pedido de novo com
// `forcar: true` ("Escalar mesmo assim"). Qualquer outra recusa (fora do time,
// sem função, já está nessa função) não é caso de insistir.
//
// Espelho de `src/lib/erroEscalar.ts` do ERP. Régua pura: recebe o `corpo` que o
// `ErroApi` carrega.
// ============================================================================

export type Pulado = { nome?: string | null; motivo?: string | null; codigo?: string | null };
export type CorpoErroEscalar = { error?: string; codigo?: string; pulados?: Pulado[] } | null | undefined;

/**
 * A recusa é das que o supervisor pode passar por cima?
 * ⚠️ Background check em triagem (Kids, Bridge · 07/12/2026) NUNCA cede: o
 * servidor responde `codigo: "antecedentes"` ou marca o pulado com esse código.
 */
export function podeEscalarMesmoAssim(corpo: CorpoErroEscalar): boolean {
  return !!corpo && corpo.codigo === "indisponivel" && Array.isArray(corpo.pulados)
    && corpo.pulados.some((p) => p?.codigo !== "antecedentes");
}

/** A pessoa da lista está travada pelo background check (não há como insistir). */
export function travadoPorAntecedentes(v: { escalavel?: boolean; indisponivel_codigo?: string | null } | null | undefined): boolean {
  return !!v && (v.escalavel === false || v.indisponivel_codigo === "antecedentes");
}

/** "Fulana marcou que não pode neste culto". Vazio quando não há o que dizer. */
export function motivoDaRecusa(corpo: CorpoErroEscalar): string {
  if (!podeEscalarMesmoAssim(corpo)) return "";
  const p = corpo!.pulados![0] || {};
  const nome = String(p.nome || "").trim();
  const motivo = String(p.motivo || "").trim();
  return [nome, motivo].filter(Boolean).join(" ");
}

/**
 * A linha do "Adicionar" já vem marcada pelo servidor (`indisponivel` +
 * `indisponivel_motivo`): o aviso aparece ANTES do toque, e o primeiro toque
 * pede a confirmação em vez de ir ao servidor para ser recusado.
 */
/**
 * O que aparece AO LADO do nome na lista de escalar (03/12/2026 · Marcos):
 * "data bloqueada" e, logo depois, o motivo curto que a pessoa escreveu. O
 * servidor manda o rótulo pronto; servidor antigo (sem o rótulo) cai na frase
 * de antes. A frase longa (`avisoDoCandidato`) continua na confirmação.
 */
export function rotuloDoCandidato(v: {
  indisponivel?: boolean; indisponivel_motivo?: string | null;
  indisponivel_rotulo?: string | null; indisponivel_motivo_pessoa?: string | null;
} | null | undefined, t: (s: string) => string = (s) => s): string {
  if (!v || v.indisponivel !== true) return "";
  const cru = String(v.indisponivel_rotulo || "").trim();
  const rotulo = cru ? t(cru) : "";
  if (!rotulo) return String(v.indisponivel_motivo || "").trim();
  const motivo = String(v.indisponivel_motivo_pessoa || "").trim();
  return motivo ? `${rotulo} · ${motivo}` : rotulo;
}

export function avisoDoCandidato(v: { full_name?: string | null; indisponivel?: boolean; indisponivel_motivo?: string | null } | null | undefined): string {
  if (!v || v.indisponivel !== true) return "";
  const motivo = String(v.indisponivel_motivo || "").trim();
  return motivo;
}
