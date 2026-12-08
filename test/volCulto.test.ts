// Fase 2 do Servir (08/12/2026): a escolha culto → horários → funções. A régua
// que decide é do ERP; aqui fica o que a tela faz com o catálogo e o corpo que
// ela manda (gêmeo de src/lib/volCultoFuncoes.ts do ERP).
import { describe, expect, it } from "vitest";
import {
  ESCOLHA_VAZIA, alternarFuncao, alternarHorario, catalogoDoServidor, escolherCulto,
  faltaNaEscolha, funcoesVisiveis, payloadDaEscolha,
} from "../lib/volCulto";
import { TRANSLATIONS } from "../lib/translations";

const CAT = catalogoDoServidor({
  max_funcoes: 2,
  cultos: [
    {
      chave: "domingo", rotulo: "Domingo", pede_horario: true, exige_antecedentes: false,
      horarios: [{ id: "d930", rotulo: "9:30" }, { id: "d19", rotulo: "19:00" }],
      funcoes: [
        { id: "recep", time: "Integração", funcao: "Recepção", rotulo: "Recepção (Integração)", horarios: ["d930", "d19"] },
        { id: "coz", time: "Voluntariado", funcao: "Cozinha", rotulo: "Cozinha (Voluntariado)", horarios: ["d930"] },
      ],
    },
    {
      chave: "bridge", rotulo: "Bridge", pede_horario: false, exige_antecedentes: true,
      horarios: [], funcoes: [{ id: "baixo", time: "Banda", funcao: "Baixo", rotulo: "Baixo (Banda)", horarios: [] }],
    },
    { rotulo: "sem chave" },
  ],
});
const dom = CAT.cultos[0];
const bridge = CAT.cultos[1];

describe("volCulto", () => {
  it("catálogo do servidor: descarta item sem chave; formato estranho vira vazio", () => {
    expect(CAT.cultos.map((c) => c.chave)).toEqual(["domingo", "bridge"]);
    expect(catalogoDoServidor(null)).toEqual({ cultos: [], max_funcoes: 2 });
    expect(catalogoDoServidor({ cultos: "x", max_funcoes: -1 })).toEqual({ cultos: [], max_funcoes: 2 });
  });

  it("Domingo: sem horário não há função; às 19h a Cozinha (só 9:30) não aparece", () => {
    expect(funcoesVisiveis(dom, [])).toEqual([]);
    expect(funcoesVisiveis(dom, ["d19"]).map((f) => f.id)).toEqual(["recep"]);
    expect(funcoesVisiveis(dom, ["d930"]).map((f) => f.id)).toEqual(["recep", "coz"]);
    expect(funcoesVisiveis(bridge, []).map((f) => f.id)).toEqual(["baixo"]);
  });

  it("até 2 funções, em ordem de interesse", () => {
    let sel = alternarFuncao([], "a", 2);
    sel = alternarFuncao(sel, "b", 2);
    expect(alternarFuncao(sel, "c", 2)).toEqual(["a", "b"]);
    expect(alternarFuncao(sel, "a", 2)).toEqual(["b"]);
  });

  it("desmarcar o horário tira a função que só existia nele; trocar de culto zera tudo", () => {
    const e = { culto: "domingo", horarios: ["d930", "d19"], funcoes: ["coz", "recep"] };
    expect(alternarHorario(dom, e, "d930")).toEqual({ culto: "domingo", horarios: ["d19"], funcoes: ["recep"] });
    expect(escolherCulto(e, "bridge")).toEqual({ culto: "bridge", horarios: [], funcoes: [] });
    expect(escolherCulto({ ...ESCOLHA_VAZIA, culto: "bridge" }, "bridge")).toEqual(ESCOLHA_VAZIA);
  });

  it("o que falta, na ordem da tela, e o corpo enviado", () => {
    expect(faltaNaEscolha(undefined, ESCOLHA_VAZIA)).toBe("Escolha o culto em que você quer servir.");
    expect(faltaNaEscolha(dom, { culto: "domingo", horarios: [], funcoes: [] })).toBe("Escolha em qual horário você pode servir.");
    expect(faltaNaEscolha(bridge, { culto: "bridge", horarios: [], funcoes: [] })).toBe("Escolha ao menos uma função.");
    expect(faltaNaEscolha(bridge, { culto: "bridge", horarios: [], funcoes: ["baixo"] })).toBe("");
    expect(payloadDaEscolha({ culto: "domingo", horarios: ["d930"], funcoes: ["coz"] }))
      .toEqual({ culto: "domingo", horarios: ["d930"], funcoes: ["coz"] });
  });

  it("as mensagens de falta têm tradução", () => {
    for (const k of ["Escolha o culto em que você quer servir.", "Escolha em qual horário você pode servir.", "Escolha ao menos uma função."]) {
      expect(TRANSLATIONS[k]?.en, k).toBeTruthy();
      expect(TRANSLATIONS[k]?.es, k).toBeTruthy();
    }
  });
});
