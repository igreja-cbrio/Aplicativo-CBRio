// Bloqueio por HORÁRIO (07/12/2026): a tela de escalar cruza o bloqueio que o
// servidor manda (`bloqueio_horario`) com o horário escolhido.
import { describe, expect, it } from "vitest";
import { bloqueioNoHorario, HORARIO_TODOS, type Celebracao } from "@/lib/escalaHorario";
import { readFileSync } from "node:fs";

const CEL: Celebracao[] = [
  { culto_id: "c930", hora: "09:30:00" },
  { culto_id: "c1130", hora: "11:30:00" },
];
const B930 = { horarios: ["09:30"], livres: ["11:30"], motivo_pessoa: "9:30 · aula" };

describe("bloqueioNoHorario", () => {
  it("vaga do horário bloqueado → bloqueado", () => {
    expect(bloqueioNoHorario(B930, CEL, "c930")).toEqual({ estado: "bloqueado", horas: "9:30", varios: false });
  });
  it("vaga do horário livre → nada a dizer", () => {
    expect(bloqueioNoHorario(B930, CEL, "c1130")).toBeNull();
  });
  it('"os dois" inclui o bloqueado → bloqueado', () => {
    expect(bloqueioNoHorario(B930, CEL, HORARIO_TODOS)?.estado).toBe("bloqueado");
  });
  it("sem horário escolhido → só avisa qual ela não pode", () => {
    expect(bloqueioNoHorario(B930, CEL, null)).toEqual({ estado: "aviso", horas: "9:30", varios: false });
    expect(bloqueioNoHorario(B930, CEL, "")).toEqual({ estado: "aviso", horas: "9:30", varios: false });
  });
  it("bloqueio total (sem horário livre) não passa por aqui: o servidor já marca indisponível", () => {
    expect(bloqueioNoHorario({ horarios: ["09:30", "11:30"], livres: [] }, CEL, "c1130")).toBeNull();
  });
  it("sem bloqueio, ou servidor antigo → null", () => {
    expect(bloqueioNoHorario(null, CEL, "c930")).toBeNull();
    expect(bloqueioNoHorario(undefined, CEL, "c930")).toBeNull();
    expect(bloqueioNoHorario({ horarios: [], livres: ["11:30"] }, CEL, "c930")).toBeNull();
  });
  it("compara a hora normalizada (9:30 = 09:30 = 09:30:00)", () => {
    expect(bloqueioNoHorario({ horarios: ["9:30"], livres: ["11:30"] }, CEL, "c930")?.estado).toBe("bloqueado");
  });
  it("vários horários bloqueados (dia de três cultos) → plural", () => {
    const cel3 = [...CEL, { culto_id: "c19", hora: "19:00:00" }];
    expect(bloqueioNoHorario({ horarios: ["11:30", "09:30"], livres: ["19:00"] }, cel3, null))
      .toEqual({ estado: "aviso", horas: "11:30 e 9:30", varios: true });
  });
});

describe("telas usam a régua", () => {
  const sup = readFileSync("app/(app)/(principal)/escala-supervisor.tsx", "utf8");
  const disp = readFileSync("components/voluntariado/Disponibilidade.tsx", "utf8");
  it("a lista de escalar e o seletor de horário consultam o bloqueio por horário", () => {
    expect(sup).toContain("bloqueioNoHorario(v.bloqueio_horario, celebracoes, addHorario || horarioSel)");
    expect(sup).toContain("bloqueioNoHorario(v.bloqueio_horario, celebracoes, op.chave)");
  });
  it("o bloqueio no app manda os horários escolhidos e avisa a escala já feita", () => {
    expect(disp).toContain("adicionarIndisponibilidade(volProfileId, janela.de, janela.ate, motivo, horas)");
    expect(disp).toContain("escalas_no_bloqueio");
    expect(disp).toContain('t("Bloquear não tira você de escala já feita.")');
  });
});
