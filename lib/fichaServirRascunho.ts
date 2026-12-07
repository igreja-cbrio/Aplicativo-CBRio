// Ficha da pessoa em "Pessoas do Servir": salvar AO FECHAR (07/12/2026 · Marcos).
//
// Antes, cada toque (culto do time, semana, supervisor) gravava na hora e
// recarregava a ficha inteira. Quem serve só no domingo 9h30 precisava de 4
// toques e 4 recargas, e no iPhone o "Tornar supervisor" dava erro (diálogo de
// confirmação por cima da ficha + recarga). Agora os toques mudam um RASCUNHO e,
// ao fechar a ficha, as mudanças vão uma por vez, sem confirmação.
//
// Aqui mora só a conta (o que mudou e em que ordem gravar), testável sem React.
// Vincular a um time e tirar do time continuam na hora: mudam a estrutura.

import { corpoDoToque, SEMANAS_DO_MES } from "@/lib/disponibilidadeSemanas";

/** O que foi mexido e ainda não foi salvo. Ausente = igual ao servidor. */
export type RascunhoFicha = {
  semanas?: number[];
  /** team_id → cultos (service_type_ids) em que a pessoa serve no time. */
  cultos: Record<string, string[]>;
  /** team_id → chaves de culto em que ela supervisiona o time ("todos" ou avulsos). */
  lideranca: Record<string, string[]>;
  /** Supervisor de culto: chaves de culto. */
  editor?: string[];
};

export const RASCUNHO_VAZIO: RascunhoFicha = { cultos: {}, lideranca: {} };

/**
 * Toque num chip de supervisão. "Todos" cobre os avulsos: marcá-lo deixa só ele;
 * desmarcá-lo volta a nada. Com "todos" marcado, os avulsos ficam travados.
 */
export function alternarChaveSupervisao(atual: string[], chave: string): string[] {
  if (chave === "todos") return atual.includes("todos") ? [] : ["todos"];
  if (atual.includes("todos")) return atual;
  return atual.includes(chave) ? atual.filter((c) => c !== chave) : [...atual, chave];
}

const mesmoConjunto = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((x) => b.includes(x));

/**
 * O que gravar para ir de `original` a `desejado`. Tirar vem antes de pôr.
 * Pôr "todos" basta: o servidor apaga os avulsos (supervisor do time) ou os
 * cobre (supervisor de culto), então eles não são tirados um a um.
 */
export function diferencaSupervisao(original: string[], desejado: string[]): { tirar: string[]; por: string[] } {
  if (desejado.includes("todos")) return { tirar: [], por: original.includes("todos") ? [] : ["todos"] };
  return {
    tirar: original.filter((c) => !desejado.includes(c)),
    por: desejado.filter((c) => !original.includes(c)),
  };
}

export type OperacaoFicha =
  | { tipo: "culto"; vinculoId: string; service_type_ids: string[] }
  | { tipo: "semana"; corpo: ReturnType<typeof corpoDoToque> }
  | { tipo: "lider"; teamId: string; chave: string; por: boolean }
  | { tipo: "editor"; chave: string; por: boolean };

/** O que a ficha mostra hoje (vindo do servidor), só o que o rascunho compara. */
export type FichaAtual = {
  semanas: number[];
  /** team_id → id do vínculo que recebe o PATCH e os cultos atuais (null = todos os permitidos). */
  times: { teamId: string; vinculoId: string; cultos: string[] | null; permitidos: string[] }[];
  lideranca: Record<string, string[]>;
  editor: string[];
};

/** Todas as gravações que o rascunho pede, na ordem em que vão ao servidor. */
export function operacoesDoRascunho(atual: FichaAtual, r: RascunhoFicha): OperacaoFicha[] {
  const ops: OperacaoFicha[] = [];

  if (r.semanas) {
    // Uma semana por pedido, no formato de toque que o servidor aplica sobre o gravado.
    let naTela = atual.semanas;
    for (const n of SEMANAS_DO_MES) {
      if (naTela.includes(n) === r.semanas.includes(n)) continue;
      const corpo = corpoDoToque(naTela, n);
      ops.push({ tipo: "semana", corpo });
      naTela = corpo.semanas;
    }
  }

  for (const tm of atual.times) {
    const desejado = r.cultos[tm.teamId];
    if (!desejado || desejado.length === 0) continue;   // vazio nunca vai: no servidor seria "todos"
    if (mesmoConjunto(tm.cultos ?? tm.permitidos, desejado)) continue;
    ops.push({ tipo: "culto", vinculoId: tm.vinculoId, service_type_ids: desejado });
  }

  for (const [teamId, desejado] of Object.entries(r.lideranca)) {
    const { tirar, por } = diferencaSupervisao(atual.lideranca[teamId] ?? [], desejado);
    for (const chave of tirar) ops.push({ tipo: "lider", teamId, chave, por: false });
    for (const chave of por) ops.push({ tipo: "lider", teamId, chave, por: true });
  }

  if (r.editor) {
    const { tirar, por } = diferencaSupervisao(atual.editor, r.editor);
    for (const chave of tirar) ops.push({ tipo: "editor", chave, por: false });
    for (const chave of por) ops.push({ tipo: "editor", chave, por: true });
  }

  return ops;
}
