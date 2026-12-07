import { describe, expect, it } from "vitest";
import {
  alternarChaveSupervisao,
  diferencaSupervisao,
  operacoesDoRascunho,
  RASCUNHO_VAZIO,
  type FichaAtual,
} from "@/lib/fichaServirRascunho";

const CULTOS = ["ami", "bridge", "dom930", "dom1130", "dom19"];
const atual = (extra: Partial<FichaAtual> = {}): FichaAtual => ({
  semanas: [],
  times: [{ teamId: "T1", vinculoId: "V1", cultos: null, permitidos: CULTOS }],
  lideranca: {},
  editor: [],
  ...extra,
});

describe("rascunho da ficha do Servir · salvar ao fechar", () => {
  it("sem mexer em nada, nada vai ao servidor", () => {
    expect(operacoesDoRascunho(atual(), RASCUNHO_VAZIO)).toEqual([]);
  });

  it("caso do Marcos: só domingo 9h30 vira UM pedido, não quatro", () => {
    const ops = operacoesDoRascunho(atual(), { ...RASCUNHO_VAZIO, cultos: { T1: ["dom930"] } });
    expect(ops).toEqual([{ tipo: "culto", vinculoId: "V1", service_type_ids: ["dom930"] }]);
  });

  it("voltar ao que estava gravado não grava nada (mesmo em outra ordem)", () => {
    const a = atual({ times: [{ teamId: "T1", vinculoId: "V1", cultos: ["dom19", "dom930"], permitidos: CULTOS }] });
    expect(operacoesDoRascunho(a, { ...RASCUNHO_VAZIO, cultos: { T1: ["dom930", "dom19"] } })).toEqual([]);
    expect(operacoesDoRascunho(atual(), { ...RASCUNHO_VAZIO, cultos: { T1: [...CULTOS] } })).toEqual([]);
  });

  it("lista vazia de cultos nunca vai (no servidor viraria 'todos')", () => {
    expect(operacoesDoRascunho(atual(), { ...RASCUNHO_VAZIO, cultos: { T1: [] } })).toEqual([]);
  });

  it("semanas: um toque por semana que mudou, encadeado sobre o anterior", () => {
    const ops = operacoesDoRascunho(atual({ semanas: [1] }), { ...RASCUNHO_VAZIO, semanas: [2, 3] });
    expect(ops.map((o) => o.tipo === "semana" && o.corpo.alternar)).toEqual([
      { semana: 1, marcada: false },
      { semana: 2, marcada: true },
      { semana: 3, marcada: true },
    ]);
    const ultima = ops[ops.length - 1];
    expect(ultima.tipo === "semana" && ultima.corpo.semanas).toEqual([2, 3]);
  });

  it("supervisão: tirar vem antes de pôr", () => {
    const ops = operacoesDoRascunho(atual({ lideranca: { T1: ["todos"] } }), { ...RASCUNHO_VAZIO, lideranca: { T1: ["dom_manha"] } });
    expect(ops).toEqual([
      { tipo: "lider", teamId: "T1", chave: "todos", por: false },
      { tipo: "lider", teamId: "T1", chave: "dom_manha", por: true },
    ]);
  });

  it("pôr 'todos' não tira os avulsos um a um (o servidor cobre)", () => {
    expect(diferencaSupervisao(["dom_manha", "quarta"], ["todos"])).toEqual({ tirar: [], por: ["todos"] });
    expect(diferencaSupervisao(["todos"], ["todos"])).toEqual({ tirar: [], por: [] });
  });

  it("supervisor de culto entra na mesma conta", () => {
    const ops = operacoesDoRascunho(atual({ editor: ["quarta"] }), { ...RASCUNHO_VAZIO, editor: [] });
    expect(ops).toEqual([{ tipo: "editor", chave: "quarta", por: false }]);
  });

  it("chip 'todos' liga sozinho e trava os avulsos", () => {
    expect(alternarChaveSupervisao(["quarta"], "todos")).toEqual(["todos"]);
    expect(alternarChaveSupervisao(["todos"], "quarta")).toEqual(["todos"]);
    expect(alternarChaveSupervisao(["todos"], "todos")).toEqual([]);
    expect(alternarChaveSupervisao(["quarta"], "quarta")).toEqual([]);
    expect(alternarChaveSupervisao([], "quarta")).toEqual(["quarta"]);
  });
});
