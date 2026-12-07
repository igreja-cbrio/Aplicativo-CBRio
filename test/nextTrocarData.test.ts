import { describe, it, expect } from "vitest";
import { opcoesTrocaNext } from "../lib/nextInscricao";
import type { NextMe } from "../lib/api";

const enc = (id: string, turma_id: string, data: string, extra: object = {}) =>
  ({ id, turma_id, data, titulo: "x", inscrito: false, check_in_at: null, pode_checkin_hoje: false, ...extra });

describe("troca de data do NEXT", () => {
  const me = {
    escolha_encontro: true, inscrito_next: true, igreja: null,
    encontros: [
      enc("e0", "t0", "2026-11-29", { inscrito: true, pode_trocar_turma: true }),
      enc("e1", "t1", "2026-12-13", { disponivel_inscricao: true }),
      enc("e2", "t2", "2026-12-20", { disponivel_inscricao: true }),
    ],
  } as NextMe;

  it("oferece as datas disponíveis e nunca a turma atual", () => {
    expect(opcoesTrocaNext(me, { turma_id: "t0" }).map(e => e.id)).toEqual(["e1", "e2"]);
    expect(opcoesTrocaNext(me, { turma_id: "t1" }).map(e => e.id)).toEqual(["e2"]);
  });
  it("API antiga (sem escolha_encontro) não mostra seletor enganoso", () => {
    expect(opcoesTrocaNext({ ...me, escolha_encontro: false } as NextMe, { turma_id: "t0" })).toEqual([]);
  });
});
