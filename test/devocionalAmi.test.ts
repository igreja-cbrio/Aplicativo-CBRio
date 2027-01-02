// Devocional AMI (31/12/2026) · a régua do que a tela oferece. A trava de verdade
// é do servidor (ami_marcar_capitulo); aqui o teste garante que o app não oferece
// leitura de dia que ainda não abriu e que capítulo lido não some com a internet.
import { describe, expect, it } from "vitest";
import {
  capitulosDoDia, conjuntoDeLidos, destinoNaFila, diaDaIgreja, entrarNaFila, marcadosHojeNoDia, partesDaData,
  modulosDaRodada, precisaDaPaginaDoLivro, proximaLeitura, rotuloDoDia, sairDaFila, segundaDaSemana, semanasDoModulo,
  type DiaAmi, type LidoAmi,
  acoesDoComentario, autorNoMural, avisoDoMural, diaDoComentario, juntarPaginas, type ComentarioAmi,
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

// ── Fase 2 (02/01/2027) · Minha jornada, Biblioteca, caderno e cópia da Bíblia ──
import {
  alternarVersiculo, bibliotecaDoModulo, coresDoCapitulo, dataCurta, estadoNaJornada, faixasDeVersiculos, familiaPoppins, larguraDaBarra,
  livroDaResposta, livrosDoModulo, livrosParaGuardar, marcosDaJornada, moduloDoLivro, quadradosDoModulo, referenciaDaNota, versiculosAnotados,
  type ItemBiblioteca, type JornadaAmi, type NotaAmi,
} from "../lib/devocionalAmi";

const CAPS: Record<number, number> = { 40: 28, 41: 16, 42: 24, 43: 21, 44: 28 };
const capitulosDe = (l: number) => CAPS[l] ?? 10;
const JORNADA: JornadaAmi = {
  ok: true, capitulos_lidos: 33, capitulos_total: 1189, livros: [[40, 28], [41, 5]], livros_concluidos: 1, livros_em_andamento: 1,
  comecou_em: "2027-01-04", dias_de_leitura: 5, anotacoes: 2, versiculos_marcados: 3, comentarios: 0,
  primeiro_livro: { livro: 40, em: "2027-01-07" }, modulos_concluidos: [], novo_testamento: { concluido: false, em: null }, biblia: { concluido: false, em: null }, ultima_nota: null,
};

describe("mapa dos 66 livros", () => {
  it("os seis módulos somam os 66 livros, sem repetir, e cada livro sabe o seu módulo", () => {
    const todos = [1, 2, 3, 4, 5, 6].flatMap(livrosDoModulo);
    expect(todos.length).toBe(66);
    expect(new Set(todos).size).toBe(66);
    for (const m of [1, 2, 3, 4, 5, 6]) for (const l of livrosDoModulo(m)) expect(moduloDoLivro(l)).toBe(m);
    expect(livrosDoModulo(1)).toEqual([40, 41, 42, 43, 44]);
    expect(livrosDoModulo(9)).toEqual([]);
  });
  it("quadradinho cheio só com o livro inteiro; começado fica pela metade", () => {
    expect(quadradosDoModulo(1, JORNADA.livros, capitulosDe).map((q) => q.estado)).toEqual(["lido", "andamento", "vazio", "vazio", "vazio"]);
  });
  it("a barra começa a aparecer no primeiro capítulo e nunca passa de 100", () => {
    expect(larguraDaBarra(0, 1189)).toBe(0);
    expect(larguraDaBarra(1, 1189)).toBe(3);
    expect(larguraDaBarra(600, 1189)).toBeCloseTo(50.5, 1);
    expect(larguraDaBarra(2000, 1189)).toBe(100);
    expect(larguraDaBarra(5, 0)).toBe(0);
  });
  it("o estado do módulo mostra a semana em que a pessoa está", () => {
    const m = { id: 1, nome: "Evangelhos e Atos", situacao: "atual" as const, aberto: true, concluido: false };
    expect(estadoNaJornada(m, DIAS, conjuntoDeLidos(lidos(40, 1, 28)), "2027-01-12")).toEqual({ tipo: "andamento", semana: 1 });
    expect(estadoNaJornada({ ...m, concluido: true }, DIAS, new Set(), "2027-01-12")).toEqual({ tipo: "concluido" });
    expect(estadoNaJornada({ ...m, situacao: "em_breve", aberto: false }, DIAS, new Set(), "2027-01-12")).toEqual({ tipo: "em_breve" });
  });
});

describe("marcos", () => {
  it("primeiro livro feito, módulo com os livros que faltam, e o resto em aberto", () => {
    const m = marcosDaJornada(JORNADA, 1, capitulosDe);
    expect(m.map((x) => [x.tipo, x.feito])).toEqual([["primeiro_livro", true], ["modulo", false], ["novo_testamento", false], ["biblia", false]]);
    expect(m[1]).toMatchObject({ modulo: 1, faltam: 4 });
  });
  it("módulo concluído traz a data e não falta nada", () => {
    const j = { ...JORNADA, livros: [[40, 28], [41, 16], [42, 24], [43, 21], [44, 28]] as [number, number][], modulos_concluidos: [{ modulo: 1, em: "2027-01-29" }] };
    expect(marcosDaJornada(j, 1, capitulosDe)[1]).toMatchObject({ feito: true, em: "2027-01-29", faltam: 0 });
  });
  it("sem nenhuma leitura nada está feito", () => {
    const j = { ...JORNADA, livros: [], primeiro_livro: null, novo_testamento: null, biblia: null };
    expect(marcosDaJornada(j, 1, capitulosDe).some((x) => x.feito)).toBe(false);
  });
});

describe("caderno", () => {
  const nota = (id: string, versiculos: number[], cor: string | null, texto: string | null, capitulo = 6): NotaAmi =>
    ({ id, livro: 40, capitulo, versiculos, cor, texto, texto_biblico: null, dia: "2027-01-05" });
  it("a referência junta versículos seguidos e arruma a ordem", () => {
    expect(faixasDeVersiculos([7, 3, 4, 5, 5])).toBe("3-5,7");
    expect(referenciaDaNota("Mateus", 6, [34])).toBe("Mateus 6:34");
    expect(referenciaDaNota("Mateus", 5, [3, 4, 5, 7])).toBe("Mateus 5:3-5,7");
    expect(referenciaDaNota("Mateus", 5, [])).toBe("Mateus 5");
  });
  it("a cor mais nova vence e só vale a do capítulo aberto", () => {
    const notas = [nota("b", [3], "azul", null), nota("a", [3], "amarelo", null), nota("c", [9], "rosa", null, 7), nota("d", [4], null, "oi")];
    expect(coresDoCapitulo(notas, 40, 6)).toEqual({ 3: "azul" });
    expect([...versiculosAnotados(notas, 40, 6)]).toEqual([4]);
  });
  it("tocar no versículo seleciona e tocar de novo solta", () => {
    expect(alternarVersiculo([3], 1)).toEqual([1, 3]);
    expect(alternarVersiculo([1, 3], 3)).toEqual([1]);
  });
  it("data curta não depende do idioma do aparelho", () => {
    expect(dataCurta("2027-01-07")).toEqual({ dia: 7, mes: "janeiro" });
    expect(dataCurta(null)).toBeNull();
    expect(dataCurta("ontem")).toBeNull();
  });
});

describe("biblioteca", () => {
  const item = (id: string, livro: number | null, tipo: ItemBiblioteca["tipo"], modulo = 1): ItemBiblioteca => ({ id, modulo, livro, tipo, titulo: id, url: null });
  it("abertura do módulo no topo e os livros na ordem da Bíblia, só os que têm material", () => {
    const itens = [item("v41", 41, "video"), item("ab", null, "texto"), item("t40", 40, "texto"), item("l40", 40, "link"), item("p40", 40, "pregacao"), item("x", 45, "texto", 2)];
    const r = bibliotecaDoModulo(itens, 1);
    expect(r.abertura.map((i) => i.id)).toEqual(["ab"]);
    expect(r.livros).toEqual([{ livro: 40, temVideo: false, temTexto: true, links: 2 }, { livro: 41, temVideo: true, temTexto: false, links: 0 }]);
    expect(bibliotecaDoModulo(itens, 3)).toEqual({ abertura: [], livros: [] });
  });
});

describe("cópia do texto bíblico no aparelho", () => {
  it("guarda número e texto de cada versículo e deixa de fora o capítulo vazio", () => {
    const r = livroDaResposta({ chapters: [
      { chapter: 1, verses: [{ verse: 1, text: " No princípio  era o Verbo.  " }, { verse: 2, text: "" }] },
      { chapter: 2, verses: [] }, { chapter: "x", verses: [{ verse: 1, text: "a" }] },
    ] });
    expect(r).toEqual({ 1: [[1, "No princípio era o Verbo."]] });
    expect(livroDaResposta(null)).toEqual({});
    expect(livroDaResposta({ chapters: "não" })).toEqual({});
  });
  it("guarda o livro da próxima leitura e o do livro que vem logo depois", () => {
    expect(livrosParaGuardar(DIAS, 1, new Set(), "2027-01-04")).toEqual([40]);
    expect(livrosParaGuardar(DIAS, 1, conjuntoDeLidos(lidos(40, 1, 14)), "2027-01-06")).toEqual([40, 41]);
    expect(livrosParaGuardar(DIAS, 1, new Set(), "2027-01-02")).toEqual([40]);
    expect(livrosParaGuardar(DIAS, 2, new Set(), "2027-01-04")).toEqual([]);
  });
  it("com tudo lido até hoje, já guarda o do próximo dia", () => {
    expect(livrosParaGuardar(DIAS, 1, conjuntoDeLidos(lidos(40, 1, 28)), "2027-01-07")).toEqual([41]);
  });
});

describe("fonte e volta", () => {
  it("o peso do estilo escolhe o arquivo da Poppins", () => {
    expect([undefined, "400", "500", "600", "700", "800", "bold"].map(familiaPoppins)).toEqual(
      ["Poppins-Regular", "Poppins-Regular", "Poppins-Medium", "Poppins-SemiBold", "Poppins-Bold", "Poppins-Bold", "Poppins-Bold"]);
  });
  it("as telas novas voltam para o devocional, e o livro aberto pela Biblioteca volta para ela", () => {
    for (const r of ["/devocional-ami-jornada", "/devocional-ami-biblioteca", "/devocional-ami-caderno"]) expect(rotaPai(r)).toBe("/devocional-ami");
    expect(rotaPai("/devocional-ami-livro", { origem: "biblioteca" })).toBe("/devocional-ami-biblioteca");
    expect(rotaPai("/devocional-ami-livro")).toBe("/devocional-ami");
  });
});

describe("mural do devocional (Fase 3)", () => {
  const c = (id: string, extra: Partial<ComentarioAmi> = {}): ComentarioAmi =>
    ({ id, texto: "oi", anonimo: false, quando: "2027-01-05T12:00:00Z", meu: false, autor: "Ana Souza", reacoes: {}, minhas: [], respostas: [], ...extra });
  it("anônimo nunca mostra nome, nem se o servidor mandasse um por engano", () => {
    expect(autorNoMural(c("1"))).toBe("Ana Souza");
    expect(autorNoMural(c("1", { anonimo: true, autor: null }))).toBe("Anônimo");
    expect(autorNoMural(c("1", { anonimo: true, autor: "Ana Souza" }))).toBe("Anônimo");
    expect(autorNoMural({ autor: "  " })).toBe("Anônimo");
  });
  it("só moderador responde e esconde; o autor apaga o próprio", () => {
    expect(acoesDoComentario(c("1"), false)).toEqual({ responder: false, remover: null });
    expect(acoesDoComentario(c("1", { meu: true }), false)).toEqual({ responder: false, remover: "apagar" });
    expect(acoesDoComentario(c("1"), true)).toEqual({ responder: true, remover: "esconder" });
    expect(acoesDoComentario(c("1", { meu: true }), true)).toEqual({ responder: true, remover: "apagar" });
  });
  it("cada recusa do servidor tem a sua frase, e nenhuma fala de quem ficou para trás", () => {
    const motivos = ["palavra", "rapido", "limite", "texto_longo", "texto_vazio", "modulo_fechado", "nao_inscrito", "indisponivel", undefined, "qualquer"];
    const frases = motivos.map(avisoDoMural);
    expect(new Set(frases.slice(0, 9)).size).toBe(9);
    expect(avisoDoMural("qualquer")).toBe(avisoDoMural(undefined));
    expect(avisoDoMural("palavra")).toBe("Seu comentário tem uma palavra que não pode ser publicada. Ajuste o texto e envie de novo.");
    for (const f of frases) expect(f.toLowerCase()).not.toContain("atras");
  });
  it("o dia do comentário é o do Rio, não o de Londres", () => {
    expect(diaDoComentario("2027-01-05T01:30:00Z")).toBe("2027-01-04");
    expect(diaDoComentario("2027-01-05T03:00:00+00:00")).toBe("2027-01-05");
    expect(diaDoComentario("isso não é data")).toBeNull();
  });
  it("carregar mais não repete comentário que já está na tela", () => {
    expect(juntarPaginas([c("1"), c("2")], [c("2"), c("3")]).map((x) => x.id)).toEqual(["1", "2", "3"]);
  });
  it("o mural volta para o devocional", () => {
    expect(rotaPai("/devocional-ami-mural")).toBe("/devocional-ami");
  });
});
