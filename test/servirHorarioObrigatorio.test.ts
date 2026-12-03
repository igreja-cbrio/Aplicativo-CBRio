// Servir · ninguém entra sem horário num culto de dois horários (03/12/2026 ·
// pedido do Marcos). Par do `servirHorarioObrigatorio.test.ts` do ERP.
import { describe, expect, it } from "vitest";
import { faltaEscolherHorario, cultoIdDoPedido, HORARIO_TODOS, type Celebracao } from "../lib/escalaHorario";
import { quandoDaEscala } from "../lib/escalaQuando";

const CEL: Celebracao[] = [
  { culto_id: "c0930", hora: "09:30" },
  { culto_id: "c1130", hora: "11:30" },
];
const UMA: Celebracao[] = [{ culto_id: "c1900", hora: "19:00" }];

describe("faltaEscolherHorario · a tela pergunta antes de enviar", () => {
  it("culto de dois horários sem escolha: falta", () => {
    expect(faltaEscolherHorario("", CEL)).toBe(true);
    expect(faltaEscolherHorario(null, CEL)).toBe(true);
    expect(faltaEscolherHorario(undefined, CEL)).toBe(true);
  });
  it("um horário ou os dois: não falta, e os dois é UM pedido (culto_id null)", () => {
    expect(faltaEscolherHorario("c1130", CEL)).toBe(false);
    expect(faltaEscolherHorario(HORARIO_TODOS, CEL)).toBe(false);
    expect(cultoIdDoPedido(HORARIO_TODOS, CEL)).toBeNull();
    expect(cultoIdDoPedido("c1130", CEL)).toBe("c1130");
  });
  it("culto de um horário só nunca pergunta", () => {
    expect(faltaEscolherHorario("", UMA)).toBe(false);
    expect(faltaEscolherHorario("", [])).toBe(false);
  });
});

describe("quandoDaEscala · o cartão de quem serve nos dois horários", () => {
  it("mostra os dois horários numa escala só", () => {
    expect(quandoDaEscala({ data_brt: "2026-12-06", hora_brt: "09:30", horas_brt: ["09:30", "11:30"] })).toBe("06/12/2026 09:30 e 11:30");
  });
  it("um horário só, ou servidor antigo: como antes", () => {
    expect(quandoDaEscala({ data_brt: "2026-12-06", hora_brt: "11:30", horas_brt: null })).toBe("06/12/2026 11:30");
    expect(quandoDaEscala({ data_brt: "2026-12-06", hora_brt: "11:30" })).toBe("06/12/2026 11:30");
    expect(quandoDaEscala({ data_brt: "2026-12-06", hora_brt: "09:30", horas_brt: ["09:30"] })).toBe("06/12/2026 09:30");
  });
});
