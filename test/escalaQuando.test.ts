// ============================================================================
// MINHAS ESCALAS · data e hora em Brasília (01/12/2026)
//
// Print do Berto: escala do CBKIDS da manhã de 06/12 aparecia às 12:30. O app
// recortava o HH:MM do `scheduled_at` em UTC (o banco devolve "+00:00"), então
// TODO card mostrava +3h. E quem serve só no 11:30 via 09:30.
// ============================================================================
import { describe, expect, it } from "vitest";
import { fmtDataHoraBRT, quandoDaEscala } from "../lib/escalaQuando";

describe("fmtDataHoraBRT", () => {
  it("converte o UTC do banco para Brasília", () => {
    expect(fmtDataHoraBRT("2026-12-06T12:30:00+00:00")).toBe("06/12/2026 09:30");
    expect(fmtDataHoraBRT("2026-12-06T22:00:00+00:00")).toBe("06/12/2026 19:00");
  });
  it("culto à noite em Brasília não pula para o dia seguinte", () => {
    expect(fmtDataHoraBRT("2026-12-07T00:30:00+00:00")).toBe("06/12/2026 21:30");
  });
  it("data sem hora fica como está (não vira o dia anterior)", () => {
    expect(fmtDataHoraBRT("2026-12-06")).toBe("06/12/2026");
  });
  it("vazio e lixo não quebram", () => {
    expect(fmtDataHoraBRT(null)).toBe("");
    expect(fmtDataHoraBRT("lixo")).toBe("lixo");
  });
});

describe("quandoDaEscala", () => {
  it("servidor novo: usa data e hora já em Brasília (inclusive o 11:30)", () => {
    expect(quandoDaEscala({ data_brt: "2026-12-06", hora_brt: "11:30", scheduled_at: "2026-12-06T12:30:00+00:00" })).toBe("06/12/2026 11:30");
  });
  it("servidor antigo: converte o scheduled_at", () => {
    expect(quandoDaEscala({ scheduled_at: "2026-12-06T12:30:00+00:00" })).toBe("06/12/2026 09:30");
  });
  it("sem nada, null", () => {
    expect(quandoDaEscala({})).toBeNull();
  });
});
