// Convite de Natal · ordem dos cards da Home (Fase 3). TEMPORÁRIA: apagar depois de 25/12/2026.
import { describe, expect, it } from "vitest";
import { avisosComConviteNatal } from "../lib/conviteNatalCarrossel";
import { CONVITE_NATAL_ULTIMO_DIA } from "../lib/conviteNatal";

const convite = "convite";
const live = ["live"];
const resto = ["batismo", "sugestoes", "devocional", "comunicado"];

describe("avisosComConviteNatal", () => {
  it("com culto ao vivo: convite em 1º, live em 2º, o resto na ordem de antes", () => {
    expect(avisosComConviteNatal("2026-12-20", convite, live, resto))
      .toEqual(["convite", "live", "batismo", "sugestoes", "devocional", "comunicado"]);
  });

  it("sem culto ao vivo: convite em 1º", () => {
    expect(avisosComConviteNatal("2026-12-04", convite, [], resto))
      .toEqual(["convite", "batismo", "sugestoes", "devocional", "comunicado"]);
  });

  it("no último dia (25/12) o convite ainda aparece", () => {
    expect(avisosComConviteNatal(CONVITE_NATAL_ULTIMO_DIA, convite, [], resto)[0]).toBe("convite");
  });

  it("depois de 25/12 o convite some e a live volta a ser a 1ª", () => {
    expect(avisosComConviteNatal("2026-12-26", convite, live, resto))
      .toEqual(["live", "batismo", "sugestoes", "devocional", "comunicado"]);
    expect(avisosComConviteNatal("2027-01-10", convite, [], resto)).toEqual(resto);
  });

  it("dia ilegível não mostra o convite (mesma régua da tela)", () => {
    expect(avisosComConviteNatal("", convite, [], resto)).toEqual(resto);
  });

  it("não altera as listas recebidas", () => {
    const l = [...live], r = [...resto];
    avisosComConviteNatal("2026-12-04", convite, l, r);
    expect(l).toEqual(live);
    expect(r).toEqual(resto);
  });
});
