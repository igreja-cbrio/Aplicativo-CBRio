import { describe, expect, it } from "vitest";
import { decidirLiveActivityNext, parseHorarioNext } from "../lib/nextLiveActivity";
import type { NextEncontro, NextMe } from "../lib/api";

const HOJE = "2026-12-13";
const as = (hora: string) => new Date(`${HOJE}T${hora}:00-03:00`);
function encontro(extra: Partial<NextEncontro> = {}): NextEncontro {
  return { id: "e1", data: HOJE, titulo: "NEXT", inscrito: true, check_in_at: null,
    pode_checkin_hoje: true, horario: "9h30", ...extra };
}
const dados = (...encontros: NextEncontro[]): NextMe => ({ inscrito_next: true, encontros, igreja: null });
const plano = (hora: string, ...enc: NextEncontro[]) => decidirLiveActivityNext(dados(...enc), as(hora), HOJE);
const encerrar = { acao: "encerrar" };

describe("Live Activity local do NEXT", () => {
  it("lê o horário de agenda, não o fuso do aparelho", () => {
    expect(plano("09:32", encontro())).toEqual({ acao: "sincronizar", encontroId: "e1", horarioTexto: "9h30",
      inicioTs: Date.parse("2026-12-13T12:30:00Z") / 1000, fimTs: Date.parse("2026-12-13T13:00:00Z") / 1000 });
  });
  it("começa no início do encontro, não antes, e fecha no fim da régua visual", () => {
    expect(plano("09:29", encontro())).toEqual(encerrar);
    expect(plano("09:30", encontro()).acao).toBe("sincronizar");
    expect(plano("09:59", encontro()).acao).toBe("sincronizar");
    expect(plano("10:00", encontro())).toEqual(encerrar);
    expect(plano("18:05", encontro({ horario: "18:00:00" })).acao).toBe("sincronizar");
  });
  it("nega cedo, fora do dia, sem matrícula ou sem liberação pelo servidor", () => {
    expect(plano("09:40")).toEqual(encerrar);
    expect(plano("09:40", encontro({ data: "2026-12-20" }))).toEqual(encerrar);
    expect(plano("09:40", encontro({ inscrito: false }))).toEqual(encerrar);
    expect(plano("09:40", encontro({ pode_checkin_hoje: false }))).toEqual(encerrar);
  });
  it("preserva a atividade durante carregamento/falha sem dados", () => {
    expect(decidirLiveActivityNext(null, as("09:40"), HOJE)).toEqual({ acao: "nada" });
  });
  it("confirma apenas o encontro que o servidor marcou como presente", () => {
    expect(plano("09:40", encontro({ check_in_at: "2026-12-13T12:40:00Z", pode_checkin_hoje: false })))
      .toEqual({ acao: "confirmar", encontroId: "e1" });
  });
  it("não escolhe uma turma ao acaso quando duas janelas se sobrepõem", () => {
    expect(plano("09:40", encontro(), encontro({ id: "e2" }))).toEqual(encerrar);
    expect(plano("09:40", encontro({ horario: "08h" }), encontro({ id: "e2" })))
      .toMatchObject({ acao: "sincronizar", encontroId: "e2" });
  });
  it("não inventa horário para um encontro incompleto", () => {
    expect(parseHorarioNext("9h")).toEqual({ h: 9, min: 0 });
    expect(parseHorarioNext("09:05")).toEqual({ h: 9, min: 5 });
    for (const horario of [null, "", "manhã", "99h99", "09:30:85", "9h30 - 10h"]) {
      expect(parseHorarioNext(horario)).toBeNull();
      expect(plano("09:32", encontro({ horario }))).toEqual(encerrar);
    }
  });
});
