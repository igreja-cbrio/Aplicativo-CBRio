// "Escalar de novo" quem recusou (Servir · Fase 5 · 03/12/2026) · lib/escalaReescalar.ts
import { describe, expect, it } from "vitest";
import { aposEscalarDeNovo, podeEscalarDeNovo } from "@/lib/escalaReescalar";

describe("podeEscalarDeNovo", () => {
  it("só quem recusou", () => {
    expect(podeEscalarDeNovo({ confirmation_status: "declined" })).toBe(true);
    expect(podeEscalarDeNovo({ confirmation_status: "pending" })).toBe(false);
    expect(podeEscalarDeNovo({ confirmation_status: "confirmed" })).toBe(false);
    expect(podeEscalarDeNovo(null)).toBe(false);
  });
});

describe("aposEscalarDeNovo", () => {
  const lista = [
    { id: "a", confirmation_status: "declined", recusa_motivo: "Viagem", volunteer_name: "Ana" },
    { id: "b", confirmation_status: "declined", recusa_motivo: "Prova", volunteer_name: "Bia" },
  ];
  it("a mesma linha volta para pendente, sem o motivo; não cria outra", () => {
    const r = aposEscalarDeNovo(lista, "a");
    expect(r).toHaveLength(2);
    expect(r[0]).toEqual({ id: "a", confirmation_status: "pending", recusa_motivo: null, volunteer_name: "Ana" });
  });
  it("não mexe em quem não foi tocado", () => {
    expect(aposEscalarDeNovo(lista, "a")[1]).toEqual(lista[1]);
  });
});
