// Dica de senha do cadastro (30/11/2026). Ver lib/dicaSenha.ts.
import { describe, expect, it } from "vitest";
import { itensDicaSenha } from "../lib/dicaSenha";

const ok = (senha: string, id: string) => itensDicaSenha(senha, 6).find((i) => i.id === id)!.ok;

describe("dica de senha", () => {
  it("campo vazio: nada marcado", () => {
    expect(itensDicaSenha("", 6).every((i) => !i.ok)).toBe(true);
  });
  it("tamanho usa o mínimo que a tela cobra", () => {
    expect(ok("abc12", "tamanho")).toBe(false);
    expect(ok("abc123", "tamanho")).toBe(true);
  });
  it("mistura exige letra e número", () => {
    expect(ok("abcdefgh", "mistura")).toBe(false);
    expect(ok("12345678", "mistura")).toBe(false);
    expect(ok("praia7verde", "mistura")).toBe(true);
  });
  it("sequências fáceis não ganham o terceiro item", () => {
    for (const s of ["123456", "12345678", "senha123", "qwerty1", "Password1"]) expect(ok(s, "sequencia")).toBe(false);
    expect(ok("praia7verde", "sequencia")).toBe(true);
  });
});
