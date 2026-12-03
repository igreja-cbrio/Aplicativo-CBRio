// Servir · data bloqueada ao lado do nome, motivo curto e horário marcado
// (03/12/2026 · pedidos do Marcos). Par do `servirManhaUmCulto.test.ts` do ERP.
import { describe, it, expect } from "vitest";
import { rotuloDoCandidato } from "../lib/erroEscalar";
import { horarioMarcado, type Celebracao } from "../lib/escalaHorario";
import {
  aoDigitarMotivo, propPodeSerVelha, JANELA_PROP_VELHA_MS, MOTIVO_MAX_LETRAS, MOTIVO_MAX_PALAVRAS,
} from "../lib/disponibilidadeSemanas";

describe("rotuloDoCandidato · o que aparece ao lado do nome", () => {
  it("data bloqueada com o motivo da pessoa logo ao lado", () => {
    expect(rotuloDoCandidato({ indisponivel: true, indisponivel_rotulo: "data bloqueada", indisponivel_motivo_pessoa: "viagem" }))
      .toBe("data bloqueada · viagem");
  });
  it("sem motivo, só o rótulo", () => {
    expect(rotuloDoCandidato({ indisponivel: true, indisponivel_rotulo: "data bloqueada", indisponivel_motivo_pessoa: null }))
      .toBe("data bloqueada");
  });
  it("servidor antigo (sem rótulo) cai na frase de antes", () => {
    expect(rotuloDoCandidato({ indisponivel: true, indisponivel_motivo: "Indisponível nesta data" })).toBe("Indisponível nesta data");
  });
  it("quem está disponível não ganha rótulo, mesmo com sobra de campo", () => {
    expect(rotuloDoCandidato({ indisponivel: false, indisponivel_rotulo: "data bloqueada" })).toBe("");
    expect(rotuloDoCandidato(null)).toBe("");
  });
});

describe("aoDigitarMotivo · cabe ao lado do nome", () => {
  it("o limite é o mesmo do servidor", () => {
    expect(MOTIVO_MAX_PALAVRAS).toBe(3);
    expect(MOTIVO_MAX_LETRAS).toBe(30);
  });
  it("deixa escrever até a 3ª palavra e não começa a 4ª", () => {
    expect(aoDigitarMotivo("vou viajar ")).toBe("vou viajar ");
    expect(aoDigitarMotivo("vou viajar com")).toBe("vou viajar com");
    expect(aoDigitarMotivo("vou viajar com ")).toBe("vou viajar com");
    expect(aoDigitarMotivo("vou viajar com a família")).toBe("vou viajar com");
  });
  it("corta em 30 letras e arruma espaços", () => {
    expect(aoDigitarMotivo("a".repeat(50)).length).toBe(30);
    expect(aoDigitarMotivo("  prova   final")).toBe("prova final");
    expect(aoDigitarMotivo("")).toBe("");
  });
});

describe("horarioMarcado · respeitar o horário que a pessoa marcou", () => {
  const cel: Celebracao[] = [
    { culto_id: "c0930", hora: "09:30", tipo_id: "t0930" },
    { culto_id: "c1130", hora: "11:30", tipo_id: "t1130" },
  ];
  it("marcou só 11:30 e a tela está nas 9:30: fora", () => {
    expect(horarioMarcado("t1130", cel, "c0930")).toEqual({ hora: "11:30", culto_id: "c1130", fora: true });
  });
  it("na visão do horário dela, ou na manhã toda, não está fora", () => {
    expect(horarioMarcado("t1130", cel, "c1130")?.fora).toBe(false);
    expect(horarioMarcado("t1130", cel, null)?.fora).toBe(false);
    expect(horarioMarcado("t1130", cel, "")?.fora).toBe(false);
  });
  it("não restringe, culto de um horário só ou servidor antigo: nada", () => {
    expect(horarioMarcado(null, cel, "c0930")).toBeNull();
    expect(horarioMarcado("t1130", [cel[1]], "c1130")).toBeNull();
    expect(horarioMarcado("t1130", [{ culto_id: "c0930", hora: "09:30" }, { culto_id: "c1130", hora: "11:30" }], "c0930")).toBeNull();
  });
});

describe("propPodeSerVelha · a leitura que saiu antes do toque não apaga o que foi salvo", () => {
  it("logo depois de salvar, a prop é suspeita; depois da janela, vale de novo", () => {
    expect(propPodeSerVelha(1000, 1000 + 200)).toBe(true);
    expect(propPodeSerVelha(1000, 1000 + JANELA_PROP_VELHA_MS)).toBe(false);
  });
  it("nunca salvou nesta tela: a prop sempre vale", () => {
    expect(propPodeSerVelha(null, 5000)).toBe(false);
  });
});
