export type AgendaItem = {
  id: string; tipo: "evento" | "calendario"; titulo: string; descricao: string;
  inicio: string; fim: string; hora: string | null; local: string;
  tem_arquivo: boolean; arquivo_mime: string | null; arquivo_nome: string | null;
  /** Só nos eventos com inscrição (Batismo, retiro…): o card mostra o botão. */
  inscricao?: { evento_id: string; inscrito: boolean; pendente: boolean };
};
/** Evento com inscrição como a agenda precisa dele (subconjunto de `EventoAberto`). */
export type EventoComInscricao = {
  id: string; nome: string; descricao: string | null; data: string | null; data_fim?: string | null;
  hora: string | null; local: string | null; inscrito: boolean; pagamento_pendente?: boolean;
};
const DATA = /^\d{4}-\d{2}-\d{2}$/;
/** Pedido do Marcos (03/12/2026): a agenda mostra os eventos com inscrição aberta
 *  junto dos cadastrados pelo marketing. O que está aberto quem decide é o ERP
 *  (`GET /app/eventos`); aqui só se encaixa no mês. Sem data = sem dia pra marcar. */
export function eventosInscricaoNaAgenda(eventos: EventoComInscricao[], mes: string): AgendaItem[] {
  const inicioMes = `${mes}-01`, fimMes = `${mes}-31`;
  return eventos.flatMap(e => {
    const inicio = (e.data || "").slice(0, 10);
    if (!DATA.test(inicio)) return [];
    const f = (e.data_fim || "").slice(0, 10);
    const fim = DATA.test(f) && f >= inicio ? f : inicio;
    if (inicio > fimMes || fim < inicioMes) return [];
    return [{
      id: `insc-${e.id}`, tipo: "evento" as const, titulo: e.nome, descricao: e.descricao || "",
      inicio, fim, hora: e.hora ? e.hora.slice(0, 5) : null, local: e.local || "",
      tem_arquivo: false, arquivo_mime: null, arquivo_nome: null,
      // ⚠️ Vaga reservada sem pagamento NÃO é "Inscrito" (mesma régua do /inscricoes).
      inscricao: { evento_id: e.id, inscrito: !!e.inscrito && !e.pagamento_pendente, pendente: !!e.pagamento_pendente },
    }];
  });
}
/** Junta as duas fontes em ordem de data e hora (sem hora primeiro). */
export function juntarAgenda(a: AgendaItem[], b: AgendaItem[]): AgendaItem[] {
  return [...a, ...b].sort((x, y) => x.inicio.localeCompare(y.inicio)
    || (x.hora || "").localeCompare(y.hora || "") || x.titulo.localeCompare(y.titulo));
}
export function mudarMes(mes: string, delta: number): string {
  const [ano, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(ano, m - 1 + delta, 1)).toISOString().slice(0, 7);
}
export function diasDoMes(mes: string): (string | null)[] {
  const [ano, m] = mes.split("-").map(Number);
  const inicio = new Date(Date.UTC(ano, m - 1, 1)).getUTCDay();
  const total = new Date(Date.UTC(ano, m, 0)).getUTCDate();
  const dias: (string | null)[] = Array(inicio).fill(null);
  for (let d = 1; d <= total; d++) dias.push(`${mes}-${String(d).padStart(2, "0")}`);
  while (dias.length % 7) dias.push(null);
  return dias;
}
export function eventosDoDia(itens: AgendaItem[], dia: string | null): AgendaItem[] {
  return itens.filter(i => i.tipo === "evento" && (!dia || (i.inicio <= dia && i.fim >= dia)));
}
export function formatarDataAgenda(data: string, lang: string): string {
  return new Intl.DateTimeFormat(lang, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${data}T12:00:00Z`));
}
