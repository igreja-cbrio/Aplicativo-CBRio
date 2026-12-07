// Disponibilidade declarada na aba Servir (09/11/2026) · lib/disponibilidadeSemanas.ts
// O que vale é o servidor; aqui garantimos que a tela lê e monta a escolha certo.
import { describe, expect, it } from "vitest";
import { alternar, corpoDoToque, normalizarCultosOpcoes, normalizarSemanas, rotuloDoBloqueio, semanasDaResposta } from "@/lib/disponibilidadeSemanas";

describe("normalizarSemanas", () => {
  it("aceita várias e a 5ª, em ordem e sem repetir", () => {
    expect(normalizarSemanas([3, 1, 5, 3])).toEqual([1, 3, 5]);
  });
  it("cai na coluna antiga (1 valor) quando a lista vem vazia", () => {
    expect(normalizarSemanas(null, 2)).toEqual([2]);
    expect(normalizarSemanas([], "4")).toEqual([4]);
  });
  it("a lista nova vence a antiga", () => {
    expect(normalizarSemanas([1, 3], 2)).toEqual([1, 3]);
  });
  it("lixo vira lista vazia (= disponível sempre)", () => {
    expect(normalizarSemanas([0, 6, "x", null], 9)).toEqual([]);
    expect(normalizarSemanas(undefined)).toEqual([]);
  });
});

describe("alternar", () => {
  it("liga e mantém em ordem", () => {
    expect(alternar([3], 1)).toEqual([1, 3]);
  });
  it("desliga", () => {
    expect(alternar([1, 3], 3)).toEqual([1]);
  });
  it("ids de culto como texto", () => {
    expect(alternar(["a"], "b")).toEqual(["a", "b"]);
  });
});

describe("cultos", () => {
  it("catálogo ausente = null", () => {
    expect(normalizarCultosOpcoes(undefined)).toBeNull();
    expect(normalizarCultosOpcoes(null)).toBeNull();
  });
  it("catálogo presente", () => {
    expect(normalizarCultosOpcoes([{ id: 1, name: "Domingo 9h", recurrence_day: 0, recurrence_time: "09:00:00" }, { name: "sem id" }]))
      .toEqual([{ id: "1", name: "Domingo 9h", recurrence_day: 0, recurrence_time: "09:00:00" }]);
  });
});

// 03/12/2026 · Servir Fase 5 · "marquei, saí e quando voltei não estava marcado".
describe("corpoDoToque · o toque vai sozinho", () => {
  it("marcar manda a semana tocada como marcada (e a lista só para servidor antigo)", () => {
    expect(corpoDoToque([1, 3], 2)).toEqual({ alternar: { semana: 2, marcada: true }, semanas: [1, 2, 3] });
  });
  it("tocar na que está acesa manda desmarcar", () => {
    expect(corpoDoToque([1, 3], 3)).toEqual({ alternar: { semana: 3, marcada: false }, semanas: [1] });
  });
});

describe("semanasDaResposta · a tela mostra o que o servidor gravou", () => {
  it("usa a lista gravada, não a que a tela calculou", () => {
    // A tela (velha) achava [2]; no servidor já havia 1 e 3.
    expect(semanasDaResposta({ rodizio_semana: 1, rodizio_semanas: [1, 2, 3] }, [2])).toEqual([1, 2, 3]);
  });
  it("as 5 gravadas voltam as 5 (antes voltava vazio)", () => {
    expect(semanasDaResposta({ rodizio_semana: null, rodizio_semanas: [1, 2, 3, 4, 5] }, [1, 2, 3, 4, 5])).toEqual([1, 2, 3, 4, 5]);
  });
  it("gravado vazio é vazio, mesmo que a tela achasse outra coisa", () => {
    expect(semanasDaResposta({ rodizio_semana: null, rodizio_semanas: null }, [4])).toEqual([]);
  });
  it("resposta sem o campo (servidor antigo, corpo estranho) fica com o calculado", () => {
    expect(semanasDaResposta({ ok: true }, [2, 4])).toEqual([2, 4]);
    expect(semanasDaResposta(null, [2])).toEqual([2]);
  });
});

describe("rotuloDoBloqueio", () => {
  it("período com motivo", () => {
    expect(rotuloDoBloqueio({ unavailable_from: "2026-12-06", unavailable_to: "2026-12-13", reason: " viagem " })).toBe("06/12 a 13/12 · viagem");
  });
  it("um dia só não repete a data; sem motivo, só a data", () => {
    expect(rotuloDoBloqueio({ unavailable_from: "2026-12-06", unavailable_to: "2026-12-06", reason: null })).toBe("06/12");
  });
  it("bloqueio de um horário mostra a hora (não é o dia inteiro)", () => {
    expect(rotuloDoBloqueio({ unavailable_from: "2026-12-13", unavailable_to: "2026-12-13", horario: "09:30", reason: "aula" })).toBe("13/12 · 9:30 · aula");
    expect(rotuloDoBloqueio({ unavailable_from: "2026-12-13", unavailable_to: "2026-12-13", horario: "19:00:00", reason: null })).toBe("13/12 · 19:00");
  });
});
