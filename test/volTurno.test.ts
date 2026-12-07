// Turno de preferência aos domingos (07/12/2026): fallback IDÊNTICO ao do ERP
// (`backend/utils/volTurnoPreferencia.js`) e o servidor mandando quando manda.
import { describe, expect, it } from "vitest";
import { AVISO_TURNO, TURNOS_DOMINGO, avisoTurnoDoServidor, normalizarTurno, rotuloPreferenciaTurno, turnosDoServidor } from "../lib/volTurno";
import { TRANSLATIONS } from "../lib/translations";

describe("volTurno", () => {
  it("fallback idêntico ao contrato: só Manhã e Noite, nesta ordem", () => {
    expect(TURNOS_DOMINGO).toEqual([
      { valor: "manha", rotulo: "Manhã", detalhe: "Cultos das 9h30 e 11h30" },
      { valor: "noite", rotulo: "Noite", detalhe: "Culto das 19h" },
    ]);
    expect(AVISO_TURNO).toBe(
      "Isso é só uma preferência. Você não fica restrito(a) a esse turno: quando for preciso, a coordenação pode te escalar no outro.",
    );
  });

  it("normalizarTurno aceita só os dois slugs sem acento", () => {
    expect(normalizarTurno(" Manha ")).toBe("manha");
    expect(normalizarTurno("noite")).toBe("noite");
    expect(normalizarTurno("manhã")).toBeNull();
    expect(normalizarTurno("tarde")).toBeNull();
    expect(normalizarTurno(null)).toBeNull();
  });

  it("servidor antigo (sem turnos) ou lista inválida cai no fallback, em cópia", () => {
    const a = turnosDoServidor(undefined);
    expect(a).toEqual(TURNOS_DOMINGO);
    expect(a).not.toBe(TURNOS_DOMINGO);
    expect(turnosDoServidor([{ valor: "tarde", rotulo: "Tarde" }, null, { valor: "manha", rotulo: "  " }])).toEqual(TURNOS_DOMINGO);
  });

  it("lista do servidor manda: descarta slug desconhecido e repetido", () => {
    expect(turnosDoServidor([
      { valor: "noite", rotulo: "Noite", detalhe: "19h" },
      { valor: "noite", rotulo: "Noite de novo" },
      { valor: "tarde", rotulo: "Tarde" },
    ])).toEqual([{ valor: "noite", rotulo: "Noite", detalhe: "19h" }]);
  });

  it("Pessoas do Servir: 'Prefere manhã'/'Prefere noite' do catálogo; sem turno, nada", () => {
    expect(rotuloPreferenciaTurno("manha")).toBe("Prefere manhã");
    expect(rotuloPreferenciaTurno(" NOITE ")).toBe("Prefere noite");
    expect(rotuloPreferenciaTurno(null)).toBeNull();
    expect(rotuloPreferenciaTurno(undefined)).toBeNull();
    expect(rotuloPreferenciaTurno("tarde")).toBeNull();
    expect(rotuloPreferenciaTurno("")).toBeNull();
    // A frase é chave de tradução montada em código: o portão de i18n não a vê.
    for (const o of TURNOS_DOMINGO) {
      const chave = rotuloPreferenciaTurno(o.valor)!;
      expect(TRANSLATIONS[chave]?.en).toBeTruthy();
      expect(TRANSLATIONS[chave]?.es).toBeTruthy();
    }
  });

  it("aviso do servidor vence; vazio cai no fallback", () => {
    expect(avisoTurnoDoServidor("  Outro aviso. ")).toBe("Outro aviso.");
    expect(avisoTurnoDoServidor("")).toBe(AVISO_TURNO);
    expect(avisoTurnoDoServidor(undefined)).toBe(AVISO_TURNO);
  });
});
