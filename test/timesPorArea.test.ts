// Vincular por área, com busca (Servir · Fase 5 · 03/12/2026) · lib/timesPorArea.ts
import { describe, expect, it } from "vitest";
import { agruparTimesPorArea, areaComecaAberta, timeCasaComBusca } from "@/lib/timesPorArea";

const times = [
  { id: "1", name: "Recepção Kids", area: "KIDS", posicoes: [{ id: "a", name: "Recepção" }] },
  { id: "2", name: "Produção", area: "Produção", posicoes: [{ id: "b", name: "Câmeras" }, { id: "c", name: "Projeção LED" }] },
  { id: "3", name: "Baby Kids", area: "KIDS", posicoes: [{ id: "d", name: "Maternal 2-3 anos" }] },
  { id: "4", name: "Avulso", area: null, posicoes: [] },
  { id: "5", name: "Banda", area: "Louvor", posicoes: [{ id: "e", name: "Violão" }] },
];
const ids = (busca: string) => agruparTimesPorArea(times, busca).flatMap((g) => g.times.map((x) => x.id));

describe("agruparTimesPorArea", () => {
  it("uma seção por área, em ordem, com os sem área por último", () => {
    const g = agruparTimesPorArea(times);
    expect(g.map((x) => x.area)).toEqual(["KIDS", "Louvor", "Produção", null]);
    expect(g[0].times.map((x) => x.name)).toEqual(["Baby Kids", "Recepção Kids"]);
  });
  it("nenhum time some nem aparece duas vezes", () => {
    expect(ids("").sort()).toEqual(["1", "2", "3", "4", "5"]);
  });
  it("a busca acha pelo time, pela área e pela função, sem acento", () => {
    expect(ids("producao")).toEqual(["2"]);
    expect(ids("kids")).toEqual(["3", "1"]);
    expect(ids("violao")).toEqual(["5"]);
    expect(ids("CAMERAS")).toEqual(["2"]);
  });
  it("área sem resultado não aparece", () => {
    expect(agruparTimesPorArea(times, "violão").map((g) => g.area)).toEqual(["Louvor"]);
    expect(agruparTimesPorArea(times, "nada disso")).toEqual([]);
  });
  it("áreas que só diferem em caixa ou acento ficam juntas", () => {
    const g = agruparTimesPorArea([
      { id: "1", name: "A", area: "Produção", posicoes: [] },
      { id: "2", name: "B", area: "producao", posicoes: [] },
    ]);
    expect(g).toHaveLength(1);
    expect(g[0].times).toHaveLength(2);
  });
});

describe("timeCasaComBusca", () => {
  it("busca vazia casa com todos", () => {
    expect(timeCasaComBusca(times[0], "  ")).toBe(true);
  });
});

describe("areaComecaAberta", () => {
  it("sem busca, várias áreas nascem fechadas (a lista não explode)", () => {
    expect(areaComecaAberta([{ area: "KIDS" }, { area: "Louvor" }], "")).toBe(false);
  });
  it("uma área só, ou com busca, nasce aberta", () => {
    expect(areaComecaAberta([{ area: "KIDS" }], "")).toBe(true);
    expect(areaComecaAberta([{ area: "KIDS" }, { area: "Louvor" }], "ki")).toBe(true);
  });
});
