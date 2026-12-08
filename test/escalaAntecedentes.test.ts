// Trava de antecedentes na escala (Kids e Bridge · 07/12/2026). Espelho do
// `src/test/servirCultoFase1.test.ts` do ERP: o "Escalar mesmo assim" nunca
// aparece para quem está com o background check em triagem.
import { describe, it, expect } from "vitest";
import { podeEscalarMesmoAssim, travadoPorAntecedentes } from "@/lib/erroEscalar";

describe("trava de antecedentes", () => {
  it("recusa só de antecedentes não oferece insistir", () => {
    expect(podeEscalarMesmoAssim({ codigo: "antecedentes", pulados: [{ nome: "Ana", codigo: "antecedentes" }] })).toBe(false);
    expect(podeEscalarMesmoAssim({ codigo: "indisponivel", pulados: [{ nome: "Ana", codigo: "antecedentes" }] })).toBe(false);
  });
  it("ausência junto com antecedentes ainda deixa insistir pela ausência", () => {
    expect(podeEscalarMesmoAssim({ codigo: "indisponivel", pulados: [{ nome: "Ana", codigo: "antecedentes" }, { nome: "Bia", motivo: "bloqueou a data" }] })).toBe(true);
  });
  it("linha do pool travada pelo servidor", () => {
    expect(travadoPorAntecedentes({ escalavel: false })).toBe(true);
    expect(travadoPorAntecedentes({ indisponivel_codigo: "antecedentes" })).toBe(true);
    expect(travadoPorAntecedentes({ escalavel: true, indisponivel_codigo: "indisponivel" })).toBe(false);
    expect(travadoPorAntecedentes({})).toBe(false);
    expect(travadoPorAntecedentes(null)).toBe(false);
  });
});
