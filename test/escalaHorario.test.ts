// ============================================================================
// HORÁRIO 9:30 / 11:30 NA MONTAR ESCALA + RECUSA QUE DÁ PARA INSISTIR
// (Servir · Fase 4 · 02/12/2026)
//
// O que cada bloco guarda: a manhã de domingo tem duas celebrações e o app não
// mostrava quem estava em qual; e o app escalava quem tinha avisado ausência
// sem aviso nenhum (o servidor agora recusa com nome e motivo).
// ============================================================================
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  temHorarios, estadoDoHorario, apareceNoHorario, contarPorHorario, horaCurta,
  rotuloDoHorario, cultoIdDoPedido, HORARIO_TODOS, type Celebracao,
} from "@/lib/escalaHorario";
import { podeEscalarMesmoAssim, motivoDaRecusa, avisoDoCandidato } from "@/lib/erroEscalar";

const C0930 = "c-0930";
const C1130 = "c-1130";
const MANHA: Celebracao[] = [
  { culto_id: C0930, hora: "09:30", nome: "Domingo 09:30" },
  { culto_id: C1130, hora: "11:30", nome: "Domingo 11:30" },
];
const NOITE: Celebracao[] = [{ culto_id: "c-1900", hora: "19:00" }];
const TEXTOS = { todos: "os dois", semHorario: "sem horário", aConferir: "a conferir" };

const so0930 = { culto_id: C0930, horario_fonte: "sistema", confirmation_status: "pending" };
const so1130 = { culto_id: C1130, horario_fonte: "sistema", confirmation_status: "confirmed" };
const osDois = { culto_id: null, horario_fonte: "sistema", confirmation_status: "pending" };
const semHorario = { culto_id: null, horario_fonte: null, confirmation_status: "pending" };
const deOutro = { culto_id: "c-apagado", horario_fonte: "sistema", confirmation_status: "pending" };

describe("o culto tem horários?", () => {
  it("só com duas celebrações ou mais", () => {
    expect(temHorarios(MANHA)).toBe(true);
    expect(temHorarios(NOITE)).toBe(false);
    expect(temHorarios([])).toBe(false);
    expect(temHorarios(undefined)).toBe(false);
  });
});

describe("estado do horário de cada linha", () => {
  it("os quatro estados da manhã", () => {
    expect(estadoDoHorario(so0930, MANHA)).toBe("unico");
    expect(estadoDoHorario(osDois, MANHA)).toBe("todos");
    expect(estadoDoHorario(semHorario, MANHA)).toBe("sem_horario");
    expect(estadoDoHorario(deOutro, MANHA)).toBe("a_conferir");
  });
  it("culto de um horário só não tem horário para mostrar", () => {
    expect(estadoDoHorario(semHorario, NOITE)).toBe("nao_se_aplica");
    expect(estadoDoHorario(osDois, NOITE)).toBe("nao_se_aplica");
  });
  it("horário de outro culto é resto a conferir, mesmo em culto de um horário só", () => {
    expect(estadoDoHorario(deOutro, NOITE)).toBe("a_conferir");
  });
  it("veio do Services também conta como informado", () => {
    expect(estadoDoHorario({ culto_id: null, horario_fonte: "services" }, MANHA)).toBe("todos");
  });
});

describe("quem aparece em cada visão", () => {
  it("manhã toda mostra todo mundo", () => {
    for (const l of [so0930, so1130, osDois, semHorario, deOutro]) expect(apareceNoHorario(l, MANHA, null)).toBe(true);
  });
  it("na visão do 9:30 só some quem é só do 11:30", () => {
    expect(apareceNoHorario(so0930, MANHA, C0930)).toBe(true);
    expect(apareceNoHorario(so1130, MANHA, C0930)).toBe(false);
    expect(apareceNoHorario(osDois, MANHA, C0930)).toBe(true);
    expect(apareceNoHorario(semHorario, MANHA, C0930)).toBe(true);
    expect(apareceNoHorario(deOutro, MANHA, C0930)).toBe(true);
  });
});

describe("contagem por horário", () => {
  it("quem serve nos dois conta nos dois; sem horário e a conferir vão à parte", () => {
    const r = contarPorHorario([so0930, so1130, osDois, semHorario, deOutro], MANHA);
    expect(r.porHorario).toEqual({ [C0930]: 2, [C1130]: 2 });
    expect(r.semHorario).toBe(1);
    expect(r.aConferir).toBe(1);
  });
  it("quem recusou não conta em horário nenhum", () => {
    const r = contarPorHorario([{ ...so0930, confirmation_status: "declined" }, { ...semHorario, confirmation_status: "declined" }], MANHA);
    expect(r.porHorario).toEqual({ [C0930]: 0, [C1130]: 0 });
    expect(r.semHorario).toBe(0);
  });
  it("lista vazia ou nula não quebra", () => {
    expect(contarPorHorario(null, MANHA).porHorario).toEqual({ [C0930]: 0, [C1130]: 0 });
  });
});

describe("o selo da pessoa", () => {
  it("fala a hora como se fala", () => {
    expect(horaCurta("09:30")).toBe("9:30");
    expect(horaCurta("11:30:00")).toBe("11:30");
    expect(horaCurta(null)).toBe("");
  });
  it("um rótulo por estado, e nenhum em culto de um horário só", () => {
    expect(rotuloDoHorario(so0930, MANHA, TEXTOS)).toBe("9:30");
    expect(rotuloDoHorario(so1130, MANHA, TEXTOS)).toBe("11:30");
    expect(rotuloDoHorario(osDois, MANHA, TEXTOS)).toBe("os dois");
    expect(rotuloDoHorario(semHorario, MANHA, TEXTOS)).toBe("sem horário");
    expect(rotuloDoHorario(deOutro, MANHA, TEXTOS)).toBe("a conferir");
    expect(rotuloDoHorario(semHorario, NOITE, TEXTOS)).toBeNull();
  });
});

describe("o que vai no corpo ao escalar", () => {
  it("nada escolhido não afirma nada (nunca vira 'os dois')", () => {
    expect(cultoIdDoPedido(null, MANHA)).toBeUndefined();
    expect(cultoIdDoPedido("", MANHA)).toBeUndefined();
  });
  it("os dois vai como null; um horário vai com o id dele", () => {
    expect(cultoIdDoPedido(HORARIO_TODOS, MANHA)).toBeNull();
    expect(cultoIdDoPedido(C1130, MANHA)).toBe(C1130);
  });
  it("culto de um horário só, ou horário que não é do culto, não manda nada", () => {
    expect(cultoIdDoPedido(HORARIO_TODOS, NOITE)).toBeUndefined();
    expect(cultoIdDoPedido("c-de-outro", MANHA)).toBeUndefined();
  });
});

describe("recusa que o supervisor pode passar por cima", () => {
  const ausencia = { error: "x", codigo: "indisponivel", pulados: [{ nome: "Emanuela Moreira", motivo: "está com ausência registrada nesta data" }] };
  const outroCulto = { error: "x", codigo: "indisponivel", pulados: [{ nome: "Renata", motivo: "já serve em outro culto neste horário (CBKIDS - Noite Domingo)" }] };
  it("ausência registrada e outro culto no mesmo horário: pode insistir", () => {
    expect(podeEscalarMesmoAssim(ausencia)).toBe(true);
    expect(podeEscalarMesmoAssim(outroCulto)).toBe(true);
    expect(motivoDaRecusa(ausencia)).toBe("Emanuela Moreira está com ausência registrada nesta data");
    expect(motivoDaRecusa(outroCulto)).toBe("Renata já serve em outro culto neste horário (CBKIDS - Noite Domingo)");
  });
  it("fora do time, sem função, já escalado ou erro sem corpo: não é caso de insistir", () => {
    expect(podeEscalarMesmoAssim({ error: "x", codigo: "ja_escalados" })).toBe(false);
    expect(podeEscalarMesmoAssim({ error: "Essa pessoa já está nessa função neste culto." })).toBe(false);
    expect(podeEscalarMesmoAssim({ error: "x", codigo: "indisponivel", pulados: [] })).toBe(false);
    expect(podeEscalarMesmoAssim(null)).toBe(false);
    expect(motivoDaRecusa(null)).toBe("");
  });
  it("a linha do Adicionar só avisa quando o servidor marcou", () => {
    expect(avisoDoCandidato({ full_name: "Ana", indisponivel: true, indisponivel_motivo: "marcou que não pode neste culto" })).toBe("marcou que não pode neste culto");
    expect(avisoDoCandidato({ full_name: "Ana", indisponivel: false, indisponivel_motivo: "resto" })).toBe("");
    expect(avisoDoCandidato({ full_name: "Ana" })).toBe("");
  });
});

// A tela não roda no portão: confere-se pelo fonte, sem os comentários.
const semComentarios = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/[^\n]*/g, "$1");
const tela = semComentarios(readFileSync("app/(app)/(principal)/escala-supervisor.tsx", "utf8"));

describe("a tela Montar escala usa as réguas", () => {
  it("o filtro de horário entra antes de montar os times", () => {
    expect(tela).toContain("escala.filter(e => apareceNoHorario(e, celebracoes, horarioSel))");
    expect(tela).toContain("montarTimes(composicao, escalaVisivel)");
  });
  it("o seletor só aparece em culto com dois horários e zera ao trocar de culto", () => {
    expect(tela).toContain("temHorarios(celebracoes) && (");
    expect(tela).toMatch(/function selecionar\(s: EscalaServico\) \{[^}]*setHorarioSel\(null\)/);
  });
  it("escalar manda o horário escolhido e só insiste quando o servidor deixa", () => {
    expect(tela).toContain("culto_id: cultoIdDoPedido(horarioEscolhido, celebracoes)");
    // Ninguém entra sem horário: sem escolha, a tela pergunta na linha e NÃO envia.
    expect(tela).toContain("if (faltaEscolherHorario(horarioEscolhido, celebracoes)) { setPedeHorario({ id: vol.id, forcar }); return; }");
    expect(tela).toContain('t("Selecione o horário dessa pessoa")');
    expect(tela).toContain("podeEscalarMesmoAssim(e?.corpo)");
    // "Escalar mesmo assim" repete o MESMO horário que o servidor recusou
    // (07/12/2026): sem ele, a tela perguntava de novo e forçava em qualquer um.
    expect(tela).toContain("horario: horarioEscolhido });");
    expect(tela).toContain("void adicionar(v, true, horarioRecusado)");
  });
  it("o relógio da liturgia some quando o servidor diz que o culto não tem liturgia", () => {
    expect(tela).toContain("servicoSel.tem_liturgia !== false");
  });
});
