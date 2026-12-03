/**
 * "Escalar de novo" quem recusou (Servir · Fase 5 · 03/12/2026).
 *
 * Quem recusa continua na escala, em vermelho, e a vaga volta a ficar aberta.
 * Chamar a MESMA pessoa de volta reaproveita a linha: ela volta para pendente
 * (amarelo) e a pessoa recebe aviso novo. Quem decide é o servidor
 * (`POST /app/voluntariado/escala/:id/reescalar`); aqui só a régua da tela.
 */

type Linha = { id: string; confirmation_status?: string | null; recusa_motivo?: string | null };

/** O botão só aparece para quem recusou. */
export function podeEscalarDeNovo(item: { confirmation_status?: string | null } | null | undefined): boolean {
  return !!item && item.confirmation_status === "declined";
}

/** A lista da tela depois que o servidor aceitou: a MESMA linha, agora pendente e sem motivo. */
export function aposEscalarDeNovo<T extends Linha>(lista: T[], id: string): T[] {
  return lista.map((e) => (e.id === id ? { ...e, confirmation_status: "pending", recusa_motivo: null } : e));
}
