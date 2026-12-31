/**
 * Confirmação de escala por WhatsApp · régua da Montar escala (31/12/2026).
 *
 * O botão verde "Enviar confirmação" aparece no resumo do culto (todos os times)
 * e no box de cada time. Quem recebe, a trava (uma mensagem por pessoa por
 * culto) e a permissão são do SERVIDOR; aqui ficam só duas coisas:
 *  · ONDE o botão aparece, a partir do que o servidor devolveu na escala;
 *  · o TEXTO da prévia e do resultado, para o diálogo da casa.
 *
 * ⚠️ O envio só acontece depois da prévia e do toque em "Enviar". A tela nunca
 * chama o POST sem a pessoa ter visto os números.
 */

export type OndeConfirmar = { culto: boolean; times: string[] };

export type PreviaConfirmacao = {
  vai: number;
  ja_receberam: number;
  sem_telefone: number;
  sairam: number;
  sem_resposta: number;
  pode_enviar: boolean;
  motivo_bloqueio: string | null;
  sem_telefone_lista?: { nome: string }[];
};

export type ResultadoConfirmacao = {
  enfileirados: number;
  falharam: number;
  app_avisados: number;
  mensagem?: string | null;
};

type T = (pt: string) => string;
type TimeDoBotao = { team_id: string | null; pendentes: number };

/** Botão no box do time: o servidor liberou o time, ninguém é só leitor e há gente sem resposta. */
export function botaoNoTime(onde: OndeConfirmar | null | undefined, time: TimeDoBotao, somenteLeitura: boolean): boolean {
  if (somenteLeitura || !onde || !time.team_id || time.pendentes <= 0) return false;
  return (onde.times || []).includes(time.team_id);
}

/** Botão no resumo do culto: só para quem supervisiona o culto inteiro. */
export function botaoNoCulto(onde: OndeConfirmar | null | undefined, times: TimeDoBotao[], somenteLeitura: boolean): boolean {
  if (somenteLeitura || !onde || onde.culto !== true) return false;
  return times.some((tm) => tm.pendentes > 0);
}

const plural = (n: number, um: string, varios: string) => (n === 1 ? um : varios);

/** As linhas da prévia: só entram os números que dizem alguma coisa. */
export function textoDaPrevia(p: PreviaConfirmacao, t: T): string {
  const linhas: string[] = [];
  if (p.sem_resposta === 0) linhas.push(t("Ninguém está sem resposta aqui."));
  if (p.vai > 0) linhas.push(`${p.vai} ${t(plural(p.vai, "pessoa vai receber agora", "pessoas vão receber agora"))}`);
  if (p.ja_receberam > 0) linhas.push(`${p.ja_receberam} ${t(plural(p.ja_receberam, "já recebeu a confirmação deste culto", "já receberam a confirmação deste culto"))}`);
  if (p.sem_telefone > 0) {
    const nomes = (p.sem_telefone_lista || []).map((x) => x.nome).filter(Boolean).slice(0, 8).join(", ");
    linhas.push(`${p.sem_telefone} ${t("sem telefone no cadastro")}${nomes ? `: ${nomes}` : ""}`);
  }
  if (p.sairam > 0) linhas.push(`${p.sairam} ${t(plural(p.sairam, "pediu para não receber mensagens", "pediram para não receber mensagens"))}`);
  if (p.motivo_bloqueio) linhas.push("", p.motivo_bloqueio);
  else if (p.vai > 0) linhas.push("", t("Cada pessoa recebe no WhatsApp o culto, o horário e a função, com o pedido de confirmar pelo app."));
  return linhas.join("\n");
}

export function textoDoResultado(r: ResultadoConfirmacao, t: T): string {
  if (r.mensagem) return r.mensagem;
  const n = Number(r.enfileirados) || 0;
  const partes = [`${t("Confirmação enviada para")} ${n} ${t(plural(n, "pessoa", "pessoas"))}.`];
  if (r.app_avisados > 0) partes.push(`${r.app_avisados} ${t(plural(r.app_avisados, "também recebeu o aviso no app", "também receberam o aviso no app"))}.`);
  if (r.falharam > 0) partes.push(`${r.falharam} ${t(plural(r.falharam, "não entrou na fila e pode receber em um novo envio", "não entraram na fila e podem receber em um novo envio"))}.`);
  return partes.join(" ");
}

/** O envio deu certo para alguém? Decide o título do aviso final. */
export function enviouParaAlguem(r: ResultadoConfirmacao): boolean {
  return (Number(r.enfileirados) || 0) > 0;
}
