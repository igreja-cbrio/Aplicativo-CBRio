// Régua pura do pré-check-in por culto (07/12/2026): leitura da resposta nova e
// antiga, culto inicial, texto do consentimento, corpo do POST e card da Home.
import { describe, expect, it } from "vitest";
import {
  cardPrecisaDaTela,
  cultoDeHojeParaCard,
  cultoInicial,
  cultosParaSelecao,
  diaDoPreCheckin,
  horaCurta,
  montarCorpoPreCheckin,
  normalizarMeusFilhos,
  preCheckinDoDia,
  rotuloCulto,
  rotuloCultoLocal,
  textoConsentimento,
  validadeBRT,
  type CultoKidsPre,
  type PreCheckinApp,
} from "../lib/kidsPreCheckin";

const AGORA = Date.parse("2026-12-13T12:00:00Z"); // domingo, 9h em BRT
const C1: CultoKidsPre = { id: "c1", nome: "Manhã", data: "2026-12-13", hora: "09:30", rotulo: null };
const C2: CultoKidsPre = { id: "c2", nome: "Noite", data: "2026-12-13", hora: "19:00", rotulo: null };
const MODELO = "Autorizo que a equipe de inclusão do Kids veja a ficha de cuidados de {primeiro_nome} antes do culto, para se preparar para recebê-lo(a).";

describe("normalizarMeusFilhos", () => {
  it("servidor antigo: só `preCheckin`, sem cultos nem consentimento", () => {
    const r = normalizarMeusFilhos({
      membro: { id: "m1", nome: "Ana" },
      filhos: [{ id: "f1", nome: "Laura" }],
      preCheckin: { id: "p1", codigo: "123456", crianca_ids: ["f1"], expira_em: "2026-12-13T20:00:00Z" },
    }, AGORA);
    expect(r.cultosKids).toBeNull();
    expect(r.consentimentoInclusao).toBeNull();
    expect(r.filhos[0].inclusao).toBe(false);
    expect(r.preCheckins.map((p) => p.codigo)).toEqual(["123456"]);
    expect(r.preCheckins[0].culto).toBeNull();
  });

  it("servidor novo: lista de códigos sem vencidos nem repetidos, ordenada pela validade", () => {
    const r = normalizarMeusFilhos({
      filhos: [{ id: "f1", nome: "Laura", inclusao: true }],
      preCheckin: { id: "p2", codigo: "222222", crianca_ids: [], expira_em: "2026-12-21T02:59:59Z" },
      preCheckins: [
        { id: "p2", codigo: "222222", crianca_ids: [], expira_em: "2026-12-21T02:59:59Z", culto: { id: "c9", data: "2026-12-20" } },
        { id: "p1", codigo: "111111", crianca_ids: [], expira_em: "2026-12-14T02:59:59Z", culto: C1, equipe_avisada: true },
        { id: "p1", codigo: "111111", crianca_ids: [], expira_em: "2026-12-14T02:59:59Z" },
        { id: "p0", codigo: "000000", crianca_ids: [], expira_em: "2026-12-12T02:59:59Z" },
        { id: "px", codigo: "999999", crianca_ids: [], expira_em: "ilegível" },
      ],
      cultosKids: [C1, { id: "", data: "2026-12-13" }, C2],
      consentimento_inclusao: { versao: "kids-precheckin-inclusao-v1", texto: null, modelo: MODELO },
    }, AGORA);
    expect(r.preCheckins.map((p) => p.id)).toEqual(["p1", "p2"]);
    expect(r.preCheckins[0].equipe_avisada).toBe(true);
    expect(r.cultosKids!.map((c) => c.id)).toEqual(["c1", "c2"]);
    expect(r.consentimentoInclusao).toEqual({ versao: "kids-precheckin-inclusao-v1", texto: null, modelo: MODELO });
    expect(r.filhos[0].inclusao).toBe(true);
  });

  it("consentimento sem versão ou sem texto nenhum é ignorado", () => {
    expect(normalizarMeusFilhos({ consentimento_inclusao: { texto: "x" } }, AGORA).consentimentoInclusao).toBeNull();
    expect(normalizarMeusFilhos({ consentimento_inclusao: { versao: "v1", texto: null, modelo: null } }, AGORA).consentimentoInclusao).toBeNull();
  });

  it("resposta estranha não quebra", () => {
    const r = normalizarMeusFilhos(null, AGORA);
    expect(r).toEqual({ membro: null, filhos: [], preCheckins: [], cultosKids: null, consentimentoInclusao: null });
  });
});

describe("culto", () => {
  it("um culto só já vem marcado; vários, ninguém; o preferido vence se ainda existir", () => {
    expect(cultoInicial([C1], null)).toBe("c1");
    expect(cultoInicial([C1, C2], null)).toBeNull();
    expect(cultoInicial([C1, C2], "c2")).toBe("c2");
    expect(cultoInicial([C1, C2], "sumiu")).toBeNull();
    expect(cultoInicial([], null)).toBeNull();
    expect(cultoInicial(null, "c1")).toBeNull();
  });

  it("rótulo do culto: dia da semana pela data BRT, hora curta; o do servidor vence", () => {
    expect(horaCurta("09:30:00")).toBe("9h30");
    expect(horaCurta("19:00")).toBe("19h");
    expect(horaCurta(null)).toBeNull();
    expect(rotuloCultoLocal("2026-12-13", "09:30")).toBe("Dom 13/12, 9h30");
    expect(rotuloCultoLocal("2026-12-16", null)).toBe("Qua 16/12");
    expect(rotuloCulto({ ...C2, rotulo: "Domingo à noite" })).toBe("Domingo à noite");
    expect(rotuloCulto(C2)).toBe("Dom 13/12, 19h");
  });
});

describe("consentimento de inclusão", () => {
  it("personaliza com as crianças MARCADAS, no plural quando são várias", () => {
    const c = { texto: "texto do servidor", modelo: MODELO };
    expect(textoConsentimento(c, ["Laura"])).toContain("de Laura antes do culto, para se preparar para recebê-lo(a).");
    expect(textoConsentimento(c, ["Laura", "Miguel"])).toContain("de Laura e Miguel antes do culto, para se preparar para recebê-los(as).");
    // Sem modelo, usa o texto pronto do servidor.
    expect(textoConsentimento({ texto: "Pronto.", modelo: null }, ["Laura"])).toBe("Pronto.");
  });

  it("o corpo só leva `true` quando a caixa foi marcada; a nota vai só com a autorização", () => {
    const base = { criancaIds: ["a", "b", "a"], cultoId: "c1", temInclusao: true, versao: "v1", nota: "  sono  " };
    expect(montarCorpoPreCheckin({ ...base, consentimento: false })).toEqual({ crianca_ids: ["a", "b"], culto_id: "c1", consentimento_inclusao: false });
    expect(montarCorpoPreCheckin({ ...base, consentimento: true })).toEqual({
      crianca_ids: ["a", "b"], culto_id: "c1", consentimento_inclusao: true, consentimento_versao: "v1", nota_do_dia: "sono",
    });
    // Sem criança de inclusão (ou servidor antigo, sem versão): nada de consentimento.
    expect(montarCorpoPreCheckin({ ...base, temInclusao: false, consentimento: true })).toEqual({ crianca_ids: ["a", "b"], culto_id: "c1" });
    expect(montarCorpoPreCheckin({ ...base, versao: null, consentimento: true, cultoId: null })).toEqual({ crianca_ids: ["a", "b"] });
    expect(montarCorpoPreCheckin({ ...base, consentimento: true, nota: "x".repeat(600) }).nota_do_dia).toHaveLength(500);
  });
});

describe("card da Home", () => {
  const pre = (id: string, data: string | null) => ({
    id, codigo: id, crianca_ids: [], expira_em: "2026-12-30T00:00:00Z", criado_em: null,
    culto: data ? { ...C1, data } : null, equipe_avisada: false,
  });

  it("código de hoje pelo culto; sem culto (servidor antigo), o que ainda vale", () => {
    expect(preCheckinDoDia([pre("p20", "2026-12-20"), pre("p13", "2026-12-13")], "2026-12-13", AGORA)!.id).toBe("p13");
    expect(preCheckinDoDia([pre("p20", "2026-12-20")], "2026-12-13", AGORA)).toBeNull();
    expect(preCheckinDoDia([pre("antigo", null)], "2026-12-13", AGORA)!.id).toBe("antigo");
  });

  it("culto do card: undefined no servidor antigo, null sem culto de hoje, o primeiro de hoje", () => {
    expect(cultoDeHojeParaCard(null, "2026-12-13")).toBeUndefined();
    expect(cultoDeHojeParaCard([{ ...C1, data: "2026-12-20" }], "2026-12-13")).toBeNull();
    expect(cultoDeHojeParaCard([C1, C2], "2026-12-13")).toBe("c1");
  });

  it("família de inclusão com consentimento oferecido vai para a tela (o card nunca autoriza)", () => {
    const filho = (inclusao: boolean) => ({ id: "f", nome: "F", data_nascimento: null, observacoes_medicas: null, inclusao });
    const cons = { versao: "v1", texto: "t", modelo: null };
    expect(cardPrecisaDaTela({ filhos: [filho(true)], consentimentoInclusao: cons })).toBe(true);
    expect(cardPrecisaDaTela({ filhos: [filho(false)], consentimentoInclusao: cons })).toBe(false);
    expect(cardPrecisaDaTela({ filhos: [filho(true)], consentimentoInclusao: null })).toBe(false);
  });

  it("validade no relógio da igreja (BRT)", () => {
    expect(validadeBRT("2026-12-14T02:59:00Z")).toBe("13/12, 23:59");
    expect(validadeBRT("nada")).toBeNull();
  });
});

describe("cultosParaSelecao (um código por responsável por dia)", () => {
  const C3: CultoKidsPre = { id: "c3", nome: "Manhã", data: "2026-12-20", hora: "09:30", rotulo: null };
  const C4: CultoKidsPre = { id: "c4", nome: "Manhã", data: "2026-12-27", hora: "09:30", rotulo: null };
  const pre = (id: string, culto: CultoKidsPre | null, criado: string | null = "2026-12-13T11:00:00Z"): PreCheckinApp => ({
    id, codigo: "ABC234", crianca_ids: ["f1"], expira_em: "2026-12-28T02:59:59Z", criado_em: criado, culto, equipe_avisada: false,
  });

  it("servidor antigo (sem lista de cultos) continua null", () => {
    expect(cultosParaSelecao(null, [pre("p1", C1)], null)).toBeNull();
  });

  it("sem código, todos os cultos", () => {
    expect(cultosParaSelecao([C1, C2, C3], [], null)?.map((c) => c.id)).toEqual(["c1", "c2", "c3"]);
  });

  it("código novo: some TODO culto de um dia que já tem código (inclusive o outro horário do mesmo dia)", () => {
    expect(cultosParaSelecao([C1, C2, C3, C4], [pre("p1", C1), pre("p2", C3)], null)?.map((c) => c.id)).toEqual(["c4"]);
  });

  it("todos os dias com código: lista vazia (o botão some)", () => {
    expect(cultosParaSelecao([C1, C2, C3], [pre("p1", C2), pre("p2", C3)], null)).toEqual([]);
  });

  it("trocando um código: o dia dele + os livres, nunca o dia de outro código", () => {
    const p1 = pre("p1", C1);
    expect(cultosParaSelecao([C1, C2, C3, C4], [p1, pre("p2", C3)], p1)?.map((c) => c.id)).toEqual(["c1", "c2", "c4"]);
  });

  it("código antigo sem culto ocupa o dia (BRT) em que foi criado", () => {
    // 01h UTC do dia 14 ainda é dia 13 em Brasília.
    const antigo = pre("p0", null, "2026-12-14T01:00:00Z");
    expect(diaDoPreCheckin(antigo)).toBe("2026-12-13");
    expect(cultosParaSelecao([C1, C2, C3], [antigo], null)?.map((c) => c.id)).toEqual(["c3"]);
  });

  it("dia do código: o do culto vence; sem culto nem criação, o da validade (BRT)", () => {
    expect(diaDoPreCheckin(pre("p1", C3, "2026-12-13T11:00:00Z"))).toBe("2026-12-20");
    expect(diaDoPreCheckin({ culto: null, criado_em: null, expira_em: "2026-12-28T02:59:59Z" })).toBe("2026-12-27");
    expect(diaDoPreCheckin({ culto: null, criado_em: "lixo", expira_em: "lixo" })).toBeNull();
  });
});
