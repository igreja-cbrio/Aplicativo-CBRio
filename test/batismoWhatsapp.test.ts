import { describe, expect, it } from "vitest";
import { linkWhatsappBatismo } from "../lib/batismoWhatsapp";

const base = { nome: "Ana", telefone: "(21) 99876-5432", data_batismo: "2026-12-27", horario_culto: "10:00:00" };

describe("linkWhatsappBatismo", () => {
  it("põe o 55 em número sem DDI e leva a data e o horário da pessoa", () => {
    const link = linkWhatsappBatismo(base)!;
    expect(link.startsWith("https://wa.me/5521998765432?text=")).toBe(true);
    const texto = decodeURIComponent(link.split("?text=")[1]);
    expect(texto).toContain("Oi, Ana!");
    expect(texto).toContain("no dia 27/12");
    expect(texto).toContain("no culto das 10:00");
  });

  it("não duplica o 55 de quem já veio com DDI", () => {
    expect(linkWhatsappBatismo({ ...base, telefone: "+55 21 99876-5432" })).toContain("wa.me/5521998765432?");
  });

  it("sem telefone utilizável não há link", () => {
    expect(linkWhatsappBatismo({ ...base, telefone: null })).toBeNull();
    expect(linkWhatsappBatismo({ ...base, telefone: "9987-5432" })).toBeNull();
  });

  it("sem data nem horário a mensagem não inventa nenhum dos dois", () => {
    const texto = decodeURIComponent(linkWhatsappBatismo({ ...base, data_batismo: null, horario_culto: null })!.split("?text=")[1]);
    expect(texto).not.toContain("no dia");
    expect(texto).not.toContain("culto das");
  });
});
