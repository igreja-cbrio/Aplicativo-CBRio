// Régua da inscrição de voluntário por área (16/12/2026). Mesmos casos de
// src/lib/volAreas.ts do ERP: o que a tela monta é o que o servidor valida.
import { describe, expect, it } from "vitest";
import {
  alternarArea, alternarCulto, areasDoServidor, exigeAntecedentesAreas, faltaNaEscolhaAreas, payloadDasAreas,
} from "../lib/volAreas";

const RESPOSTA = {
  cultos: [{ chave: "domingo" }],
  areas: {
    versao: 3, max_areas: 2,
    areas: [
      { chave: "integracao", rotulo: "Integração", exige_antecedentes: false },
      { chave: "kids", rotulo: "Kids", exige_antecedentes: true },
      { chave: "", rotulo: "sem chave" },
    ],
    cultos: [
      { chave: "domingo:manha", culto: "domingo", turno: "manha", rotulo: "Domingo de manhã", tipos: ["t1"], exige_antecedentes: false },
      { chave: "bridge", culto: "bridge", turno: null, rotulo: "Bridge", tipos: ["t2"], exige_antecedentes: true },
    ],
  },
};

describe("volAreas", () => {
  it("lê `areas` da resposta e descarta opção sem chave ou rótulo", () => {
    const c = areasDoServidor(RESPOSTA);
    expect(c.max_areas).toBe(2);
    expect(c.areas.map((a) => a.chave)).toEqual(["integracao", "kids"]);
    expect(c.cultos.map((x) => x.chave)).toEqual(["domingo:manha", "bridge"]);
  });

  it("servidor antigo (sem `areas`) ou formato inesperado vira catálogo vazio, e a tela mostra erro", () => {
    for (const raw of [null, "x", {}, { cultos: [{ chave: "domingo" }] }, { areas: [] }]) {
      const c = areasDoServidor(raw);
      expect(c.areas).toEqual([]);
      expect(c.cultos).toEqual([]);
      expect(c.max_areas).toBe(2);
    }
  });

  it("área: mantém a ordem de interesse, respeita o teto e desmarca", () => {
    let sel = alternarArea([], "producao", 2);
    sel = alternarArea(sel, "integracao", 2);
    expect(sel).toEqual(["producao", "integracao"]);
    expect(alternarArea(sel, "louvor", 2)).toEqual(["producao", "integracao"]);
    expect(alternarArea(sel, "producao", 2)).toEqual(["integracao"]);
  });

  it("culto: sem teto, liga e desliga", () => {
    const sel = ["quarta", "ami", "bridge"].reduce((acc, c) => alternarCulto(acc, c), [] as string[]);
    expect(sel).toEqual(["quarta", "ami", "bridge"]);
    expect(alternarCulto(sel, "ami")).toEqual(["quarta", "bridge"]);
  });

  it("antecedentes: Kids como área ou Bridge como culto; o resto não pede", () => {
    const c = areasDoServidor(RESPOSTA);
    expect(exigeAntecedentesAreas(c, { areas: ["integracao"], cultos: ["domingo:manha"] })).toBe(false);
    expect(exigeAntecedentesAreas(c, { areas: ["integracao", "kids"], cultos: ["domingo:manha"] })).toBe(true);
    expect(exigeAntecedentesAreas(c, { areas: ["integracao"], cultos: ["domingo:manha", "bridge"] })).toBe(true);
  });

  it("o que falta, na ordem em que a pessoa preenche; o corpo é cópia da escolha", () => {
    expect(faltaNaEscolhaAreas({ areas: [], cultos: ["quarta"] })).toBe("Escolha ao menos uma área em que você quer servir.");
    expect(faltaNaEscolhaAreas({ areas: ["kids"], cultos: [] })).toBe("Marque ao menos um culto em que você pode servir.");
    expect(faltaNaEscolhaAreas({ areas: ["kids"], cultos: ["quarta"] })).toBe("");
    const escolha = { areas: ["kids"], cultos: ["quarta"] };
    const corpo = payloadDasAreas(escolha);
    expect(corpo).toEqual(escolha);
    expect(corpo.areas).not.toBe(escolha.areas);
  });
});
