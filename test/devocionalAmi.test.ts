// Devocional AMI (31/12/2026) · a régua do que a tela oferece. A trava de verdade
// é do servidor (ami_marcar_capitulo); aqui o teste garante que o app não oferece
// leitura de dia que ainda não abriu e que capítulo lido não some com a internet.
import { describe, expect, it } from "vitest";
import {
  capitulosDoDia, conjuntoDeLidos, destinoNaFila, diaDaIgreja, entrarNaFila, marcadosHojeNoDia, partesDaData,
  modulosDaRodada, precisaDaPaginaDoLivro, proximaLeitura, rotuloDoDia, sairDaFila, segundaDaSemana, semanasDoModulo,
  type DiaAmi, type LidoAmi,
} from "../lib/devocionalAmi";
import { chromeDaTela } from "../lib/appNavigation";
import { rotaPai } from "../lib/hierarquia";

const dia = (data: string, livro: number, ini: number, fim: number): DiaAmi => ({ data, modulo: 1, trechos: [{ livro, ini, fim }] });
// A primeira semana e o começo da segunda, como no plano do AMI.
const DIAS: DiaAmi[] = [
  dia("2027-01-04", 40, 1, 7), dia("2027-01-05", 40, 8, 14), dia("2027-01-06", 40, 15, 21), dia("2027-01-07", 40, 22, 28),
  dia("2027-01-08", 41, 1, 5), dia("2027-01-11", 41, 6, 10), dia("2027-01-12", 41, 11, 16),
];
const nome = (l: number) => ({ 40: "Mateus", 41: "Marcos", 42: "Lucas" } as Record<number, string>)[l] ?? "";
const lidos = (livro: number, ini: number, fim: number, forma = "a", quando = "2027-01-05"): LidoAmi[] =>
  Array.from({ length: fim - ini + 1 }, (_, i) => [livro, ini + i, forma, quando] as LidoAmi);

describe("próxima leitura", () => {
  it("antes de 04/01 não há leitura aberta: mostra a primeira que vem", () => {
    const r = proximaLeitura(DIAS, new Set(), "2027-01-03");
    expect(r).toEqual({ tipo: "antes_do_inicio", primeiroDia: DIAS[0] });
  });
  it("no primeiro dia a leitura é Mateus 1 a 7, começando no capítulo 1", () => {
    const r = proximaLeitura(DIAS, new Set(), "2027-01-04");
    expect(r).toMatchObject({ tipo: "ler", dia: DIAS[0], capitulo: { livro: 40, capitulo: 1 }, lidosNoDia: 0, totalDoDia: 7 });
  });
  it("quem não leu os dias anteriores continua do primeiro que falta, não do dia da igreja", () => {
    const r = proximaLeitura(DIAS, conjuntoDeLidos(lidos(40, 1, 3)), "2027-01-06");
    expect(r).toMatchObject({ tipo: "ler", dia: DIAS[0], capitulo: { livro: 40, capitulo: 4 }, lidosNoDia: 3 });
  });
  it("ninguém recebe leitura de dia que ainda não abriu", () => {
    const r = proximaLeitura(DIAS, conjuntoDeLidos(lidos(40, 1, 7)), "2027-01-04");
    expect(r).toEqual({ tipo: "em_dia", proximoDia: DIAS[1] });
  });
  it("capítulo que está na fila do aparelho já conta como lido", () => {
    const r = proximaLeitura(DIAS, conjuntoDeLidos([], [{ livro: 40, capitulo: 1 }]), "2027-01-04");
    expect(r).toMatchObject({ tipo: "ler", capitulo: { livro: 40, capitulo: 2 }, lidosNoDia: 1 });
  });
  it("fim do calendário carregado: em dia, sem próxima", () => {
    const tudo = conjuntoDeLidos([...lidos(40, 1, 28), ...lidos(41, 1, 16)]);
    expect(proximaLeitura(DIAS, tudo, "2027-01-12")).toEqual({ tipo: "em_dia", proximoDia: null });
  });
});

describe("a igreja está em", () => {
  it("sai do calendário: o último dia que abriu", () => {
    expect(diaDaIgreja(DIAS, "2027-01-06")).toBe(DIAS[2]);
  });
  it("no fim de semana continua na leitura de sexta", () => {
    expect(diaDaIgreja(DIAS, "2027-01-10")).toBe(DIAS[4]);
  });
  it("antes do início não há", () => {
    expect(diaDaIgreja(DIAS, "2027-01-01")).toBeNull();
  });
});

describe("rótulo e capítulos do dia", () => {
  it("um trecho", () => {
    expect(rotuloDoDia(DIAS[0], nome)).toBe("Mateus 1 a 7");
  });
  it("dia que fecha um livro e abre outro", () => {
    const d: DiaAmi = { data: "2027-02-01", modulo: 1, trechos: [{ livro: 41, ini: 16, fim: 16 }, { livro: 42, ini: 1, fim: 3 }] };
    expect(rotuloDoDia(d, nome)).toBe("Marcos 16 e Lucas 1 a 3");
    expect(capitulosDoDia(d)).toEqual([{ livro: 41, capitulo: 16 }, { livro: 42, capitulo: 1 }, { livro: 42, capitulo: 2 }, { livro: 42, capitulo: 3 }]);
  });
});

describe("semanas do módulo", () => {
  it("segunda-feira da semana, sem depender do fuso da máquina", () => {
    expect(segundaDaSemana("2027-01-04")).toBe("2027-01-04");
    expect(segundaDaSemana("2027-01-08")).toBe("2027-01-04");
    expect(segundaDaSemana("2027-01-10")).toBe("2027-01-04");
    expect(segundaDaSemana("2027-01-11")).toBe("2027-01-11");
  });
  it("agrupa por semana e marca onde está a pessoa e onde está a igreja", () => {
    const s = semanasDoModulo(DIAS, 1, conjuntoDeLidos(lidos(40, 1, 7)), "2027-01-11");
    expect(s.map((x) => x.dias.length)).toEqual([5, 2]);
    expect(s[0].daPessoa).toBe(true);
    expect(s[0].daIgreja).toBe(false);
    expect(s[1].daIgreja).toBe(true);
    expect(s[0].dias[0]).toMatchObject({ completo: true, lidos: 7, total: 7, aberto: true });
    expect(s[0].dias[1]).toMatchObject({ completo: false, lidos: 0, aberto: true });
    expect(s[1].dias[1]).toMatchObject({ aberto: false });
  });
  it("outro módulo não entra", () => {
    expect(semanasDoModulo(DIAS, 2, new Set(), "2027-01-11")).toEqual([]);
  });
});

describe("página do livro", () => {
  const estado = { livros_com_pagina: [40, 41], paginas_vistas: [40] };
  it("livro com página ainda não vista: aparece antes da leitura", () => {
    expect(precisaDaPaginaDoLivro(41, estado)).toBe(true);
  });
  it("já vista, ou aberta agora nesta leitura: não repete", () => {
    expect(precisaDaPaginaDoLivro(40, estado)).toBe(false);
    expect(precisaDaPaginaDoLivro(41, estado, [41])).toBe(false);
  });
  it("livro sem página não segura a leitura", () => {
    expect(precisaDaPaginaDoLivro(42, estado)).toBe(false);
  });
});

describe("desfazer só o que foi marcado hoje", () => {
  it("conta os capítulos do dia marcados no dia real", () => {
    const l = [...lidos(40, 1, 3, "a", "2027-01-04"), ...lidos(40, 4, 7, "p", "2027-01-05")];
    expect(marcadosHojeNoDia(DIAS[0], l, "2027-01-05")).toBe(4);
    expect(marcadosHojeNoDia(DIAS[0], l, "2027-01-06")).toBe(0);
    expect(marcadosHojeNoDia(DIAS[1], l, "2027-01-05")).toBe(0);
    expect(marcadosHojeNoDia(DIAS[0], l, undefined)).toBe(0);
  });
});

describe("fila do aparelho", () => {
  it("o mesmo capítulo não entra duas vezes", () => {
    const f1 = entrarNaFila([], { livro: 40, capitulo: 1 }, 10);
    const f2 = entrarNaFila(f1, { livro: 40, capitulo: 1 }, 20);
    expect(f2).toEqual([{ livro: 40, capitulo: 1, em: 10 }]);
    expect(entrarNaFila(f2, { livro: 40, capitulo: 2 }, 30)).toHaveLength(2);
  });
  it("sair tira só aquele capítulo", () => {
    const f = [{ livro: 40, capitulo: 1, em: 1 }, { livro: 40, capitulo: 2, em: 2 }];
    expect(sairDaFila(f, { livro: 40, capitulo: 1 })).toEqual([{ livro: 40, capitulo: 2, em: 2 }]);
  });
  it("servidor guardou: sai da fila", () => {
    expect(destinoNaFila({ ok: true })).toBe("feito");
  });
  it("recusa de regra: sai da fila, reenviar não muda a resposta", () => {
    expect(destinoNaFila({ ok: false, motivo: "alem_do_dia" })).toBe("recusado");
    expect(destinoNaFila({ ok: false, motivo: "fora_do_plano" })).toBe("recusado");
  });
  it("sem resposta que se entenda (rede, servidor fora): FICA na fila", () => {
    expect(destinoNaFila(null)).toBe("tentar_depois");
    expect(destinoNaFila(undefined)).toBe("tentar_depois");
    expect(destinoNaFila({})).toBe("tentar_depois");
    expect(destinoNaFila({ ok: false })).toBe("tentar_depois");
  });
});

describe("data por extenso", () => {
  it("04/01/2027 é segunda", () => {
    expect(partesDaData("2027-01-04")).toEqual({ diaSemana: "segunda", dia: 4, mes: "janeiro" });
  });
});

describe("navegação das telas novas", () => {
  it("o leitor não tem casca, como a Bíblia; a entrada e a página do livro têm", () => {
    expect(chromeDaTela("/devocional-ami-leitura")).toMatchObject({ dock: false, header: false });
    expect(chromeDaTela("/devocional-ami")).toMatchObject({ dock: true, header: true });
    expect(chromeDaTela("/devocional-ami-livro")).toMatchObject({ dock: true, header: true });
  });
  it("a seta sobe para a entrada do devocional, e dela para a casa do Devocional", () => {
    expect(rotaPai("/devocional-ami-leitura")).toBe("/devocional-ami");
    expect(rotaPai("/devocional-ami-livro")).toBe("/devocional-ami");
    expect(rotaPai("/devocional-ami")).toBe("/devocional");
  });
});

describe("escolha do módulo", () => {
  const MODULOS = [{ id: 1, nome: "Evangelhos e Atos" }, { id: 2, nome: "Cartas" }, { id: 3, nome: "Pentateuco" }];
  const FEV: DiaAmi[] = [{ data: "2027-02-01", modulo: 2, trechos: [{ livro: 45, ini: 1, fim: 4 }] }];
  it("no lançamento só o módulo da igreja abre; os outros ficam em breve", () => {
    const r = modulosDaRodada(MODULOS, DIAS, new Set(), "2027-01-05");
    expect(r.map((m) => [m.situacao, m.aberto])).toEqual([["atual", true], ["em_breve", false], ["em_breve", false]]);
  });
  it("antes de 04/01 o primeiro módulo já abre, para a pessoa ver o que vem", () => {
    expect(modulosDaRodada(MODULOS, DIAS, new Set(), "2027-01-02")[0]).toMatchObject({ situacao: "atual", aberto: true });
  });
  it("módulo com calendário que a igreja ainda não alcançou não abre", () => {
    const r = modulosDaRodada(MODULOS, [...DIAS, ...FEV], new Set(), "2027-01-20");
    expect(r[1]).toMatchObject({ situacao: "em_breve", aberto: false });
  });
  it("quando a igreja passa para o módulo 2, o 1 fica encerrado e continua aberto", () => {
    const r = modulosDaRodada(MODULOS, [...DIAS, ...FEV], new Set(), "2027-02-02");
    expect(r.map((m) => [m.situacao, m.aberto])).toEqual([["encerrado", true], ["atual", true], ["em_breve", false]]);
  });
  it("concluído é da pessoa: só com todos os capítulos do módulo lidos", () => {
    const quase = conjuntoDeLidos([...lidos(40, 1, 28), ...lidos(41, 1, 15)]);
    const tudo = conjuntoDeLidos([...lidos(40, 1, 28), ...lidos(41, 1, 16)]);
    expect(modulosDaRodada(MODULOS, DIAS, quase, "2027-01-12")[0].concluido).toBe(false);
    expect(modulosDaRodada(MODULOS, DIAS, tudo, "2027-01-12")[0].concluido).toBe(true);
    expect(modulosDaRodada(MODULOS, DIAS, tudo, "2027-01-12")[1].concluido).toBe(false);
  });
});
