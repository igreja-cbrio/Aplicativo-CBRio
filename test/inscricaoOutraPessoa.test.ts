import { beforeEach, describe, expect, it, vi } from "vitest";
import { router } from "expo-router";
import { destinoInscricaoOutraPessoa } from "../lib/eventoDestino";
vi.mock("expo-web-browser", () => ({ openBrowserAsync: vi.fn() }));
vi.mock("../lib/telemetria", () => ({ trackEvento: vi.fn() }));
import { inscreverOutraPessoa } from "../lib/eventos";
import { openBrowserAsync } from "expo-web-browser";

describe("inscrever outra pessoa sem usar a identidade do titular", () => {
  beforeEach(() => vi.clearAllMocks());
  it.each(["/inscricao-outra-coisa"])("mantém %s dentro do app sem sessão ou dados pessoais", path => {
    const url = `https://www.cbrio.org${path}`;
    expect(destinoInscricaoOutraPessoa(url)).toEqual({ pathname: "/inscricao-formulario", params: { url, para: "outra-pessoa" } });
    const push = vi.spyOn(router, "push");
    expect(inscreverOutraPessoa(url)).toBe(true);
    expect(push).toHaveBeenCalledWith(destinoInscricaoOutraPessoa(url));
    expect(openBrowserAsync).not.toHaveBeenCalled();
  });
  it("batismo de outra pessoa abre a tela nativa, sem WebView nem dados do titular", () => {
    expect(destinoInscricaoOutraPessoa("https://www.cbrio.org/inscricao-batismo")).toEqual({ pathname: "/inscricao-batismo-outra", params: {} });
    expect(destinoInscricaoOutraPessoa("https://www.cbrio.org/inscricao-batismo?qr=x")).toEqual({ pathname: "/inscricao-batismo-outra", params: {} });
  });
  it("NEXT de outra pessoa abre a tela nativa, sem WebView nem dados do titular", () => {
    for (const u of ["https://www.cbrio.org/next", "https://www.cbrio.org/next/inscrever"])
      expect(destinoInscricaoOutraPessoa(u)).toEqual({ pathname: "/inscricao-next-outra", params: {} });
  });
  it("Quero servir de outra pessoa abre a tela nativa, sem WebView nem dados do titular", () => {
    for (const u of ["https://www.cbrio.org/quero-servir", "https://www.cbrio.org/inscricao-voluntariado"])
      expect(destinoInscricaoOutraPessoa(u)).toEqual({ pathname: "/inscricao-servir-outra", params: {} });
  });
  it("Grupos de outra pessoa abre a tela nativa e pré-seleciona o grupo do link", () => {
    expect(destinoInscricaoOutraPessoa("https://www.cbrio.org/inscricao-grupos")).toEqual({ pathname: "/inscricao-grupos-outra", params: {} });
    const id = "123e4567-e89b-12d3-a456-426614174000";
    expect(destinoInscricaoOutraPessoa(`https://www.cbrio.org/inscricao-grupos?grupo=${id}`)).toEqual({ pathname: "/inscricao-grupos-outra", params: { grupo: id } });
    expect(destinoInscricaoOutraPessoa("https://www.cbrio.org/inscricao-grupos?grupo=x")).toEqual({ pathname: "/inscricao-grupos-outra", params: {} });
  });
  it("Apresentação de criança de outra família abre a tela nativa, sem WebView nem filhos do titular", () => {
    expect(destinoInscricaoOutraPessoa("https://www.cbrio.org/apresentacao-criancas")).toEqual({ pathname: "/inscricao-apresentacao-outra", params: {} });
  });
  it("abre os campos nativos de outro participante na Classe de Batismo", () => {
    expect(destinoInscricaoOutraPessoa("https://www.cbrio.org/evento/classe-batismo")).toEqual({
      pathname: "/inscricao-participante", params: { slug: "classe-batismo" },
    });
  });
  it("abre uma nova instância a cada participante, mesmo no mesmo evento", () => {
    const push = vi.spyOn(router, "push");
    const navigate = vi.spyOn(router, "navigate");
    inscreverOutraPessoa("https://cbrio.org/evento/familias");
    inscreverOutraPessoa("https://cbrio.org/evento/familias");
    expect(push).toHaveBeenCalledTimes(2);
    expect(navigate).not.toHaveBeenCalled();
  });
  it.each([undefined, null, "", "http://cbrio.org/next", "https://cbrio.org.falso.test/next", "https://usuario@cbrio.org/next"])("não volta para inscrição do titular quando o catálogo não tem link seguro: %s", url => {
    const push = vi.spyOn(router, "push");
    const navigate = vi.spyOn(router, "navigate");
    expect(inscreverOutraPessoa(url)).toBe(false);
    expect(push).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    expect(openBrowserAsync).not.toHaveBeenCalled();
  });
});
