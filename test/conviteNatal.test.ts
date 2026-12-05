// Convite de Natal · a ponte com a página (Fase 2). TEMPORÁRIA: apagar depois de 25/12/2026.
import { describe, expect, it } from "vitest";
import {
  CONVITE_NATAL_ULTIMO_DIA,
  conviteNatalNoAr,
  dadosDaImagem,
  ehArquivoDoConvite,
  lerMensagemConvite,
  mensagemDaPaginaDoConvite,
  nomeDoArquivoConvite,
} from "../lib/conviteNatal";
import { rotaPai } from "../lib/hierarquia";
import { chromeDaTela } from "../lib/appNavigation";

// Começos reais de arquivo em base64.
const JPEG = "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDA";
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4";
const WEBP = "UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=";

const msg = (o: Record<string, unknown>) =>
  JSON.stringify({ tipo: "convite-natal", acao: "baixar", png: `data:image/jpeg;base64,${JPEG}`, texto: "Vem comigo!", formato: "feed", ...o });

describe("lerMensagemConvite · só o contrato passa", () => {
  it("aceita baixar e enviar, feed e story", () => {
    expect(lerMensagemConvite(msg({}))).toEqual({ acao: "baixar", imagem: `data:image/jpeg;base64,${JPEG}`, texto: "Vem comigo!", formato: "feed" });
    expect(lerMensagemConvite(msg({ acao: "enviar", formato: "story" }))).toMatchObject({ acao: "enviar", formato: "story" });
  });

  it("ignora o que não é JSON do convite", () => {
    for (const bruto of [undefined, null, 42, "", "oi", "[]", "null", '"convite-natal"']) expect(lerMensagemConvite(bruto)).toBeNull();
    expect(lerMensagemConvite(msg({ tipo: "outro" }))).toBeNull();
    expect(lerMensagemConvite(msg({ tipo: undefined }))).toBeNull();
    expect(lerMensagemConvite(msg({ acao: "apagar" }))).toBeNull();
  });

  it("ignora imagem ausente, que não é dataURL de imagem ou grande demais", () => {
    expect(lerMensagemConvite(msg({ png: undefined }))).toBeNull();
    expect(lerMensagemConvite(msg({ png: "https://cbrio.org/x.jpg" }))).toBeNull();
    expect(lerMensagemConvite(msg({ png: `data:text/html;base64,${JPEG}` }))).toBeNull();
    expect(lerMensagemConvite(msg({ png: "data:image/jpeg;base64," }))).toBeNull();
    expect(lerMensagemConvite(msg({ png: `data:image/jpeg;base64,${"A".repeat(16 * 1024 * 1024)}` }))).toBeNull();
  });

  it("texto ausente vira vazio e formato desconhecido vira feed", () => {
    expect(lerMensagemConvite(msg({ texto: undefined, formato: "quadrado" }))).toMatchObject({ texto: "", formato: "feed" });
  });
});

describe("dadosDaImagem · tipo e extensão pelo dataURL, nunca .png cravado", () => {
  it("o campo se chama png, mas a imagem vem em JPEG", () => {
    expect(dadosDaImagem(`data:image/jpeg;base64,${JPEG}`)).toEqual({ mime: "image/jpeg", ext: "jpg", base64: JPEG });
  });
  it("PNG e WEBP também", () => {
    expect(dadosDaImagem(`data:image/png;base64,${PNG}`)).toMatchObject({ mime: "image/png", ext: "png" });
    expect(dadosDaImagem(`data:image/webp;base64,${WEBP}`)).toMatchObject({ mime: "image/webp", ext: "webp" });
  });
  it("os bytes mandam quando discordam do prefixo", () => {
    expect(dadosDaImagem(`data:image/png;base64,${JPEG}`)).toMatchObject({ mime: "image/jpeg", ext: "jpg" });
  });
  it("aceita parâmetros no prefixo e maiúsculas no tipo", () => {
    expect(dadosDaImagem(`data:IMAGE/JPEG;charset=utf-8;base64,${JPEG}`)).toMatchObject({ ext: "jpg" });
  });
  it("tipo desconhecido sem assinatura conhecida → null", () => {
    expect(dadosDaImagem(`data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcv`)).toBeNull();
    expect(dadosDaImagem(`data:image/jpeg;base64,<script>alert(1)</script>xxxxxx`)).toBeNull();
  });
});

describe("nome do arquivo", () => {
  it("formato, carimbo e a extensão real", () => {
    expect(nomeDoArquivoConvite("story", "jpg", 1765000000000)).toBe("convite-natal-cbrio-story-1765000000000.jpg");
    expect(nomeDoArquivoConvite("feed", "png", Number.NaN)).toBe("convite-natal-cbrio-feed-0.png");
  });
  it("a faxina só reconhece arquivo desta tela", () => {
    expect(ehArquivoDoConvite(nomeDoArquivoConvite("feed", "jpg", 1))).toBe(true);
    for (const n of ["convite-natal-cbrio-feed-1.jpg.bak", "foto.jpg", "convite-batismo-1.png", "../convite-natal-cbrio-feed-1.jpg"]) expect(ehArquivoDoConvite(n)).toBe(false);
  });
});

describe("data de corte · TEMPORÁRIA até 25/12/2026", () => {
  it("no ar até 25/12 (BRT), fora a partir de 26/12", () => {
    expect(CONVITE_NATAL_ULTIMO_DIA).toBe("2026-12-25");
    expect(conviteNatalNoAr("2026-12-04")).toBe(true);
    expect(conviteNatalNoAr("2026-12-25")).toBe(true);
    expect(conviteNatalNoAr("2026-12-26")).toBe(false);
    expect(conviteNatalNoAr("2027-01-01")).toBe(false);
  });
  it("dia ilegível não mostra a tela", () => {
    expect(conviteNatalNoAr("")).toBe(false);
    expect(conviteNatalNoAr("25/12/2026")).toBe(false);
  });
});

describe("rota /convite-natal", () => {
  it("a seta volta para a Home e a tela não leva a barra de baixo", () => {
    expect(rotaPai("/convite-natal")).toBe("/");
    expect(chromeDaTela("/convite-natal")).toMatchObject({ dock: false, header: false });
  });
});

describe("origem da mensagem · o Android manda só a origem", () => {
  it("aceita a origem pura (Android), a URL inteira (iPhone) e o vazio", () => {
    expect(mensagemDaPaginaDoConvite("https://www.cbrio.org")).toBe(true);
    expect(mensagemDaPaginaDoConvite("https://www.cbrio.org/convite-natal")).toBe(true);
    expect(mensagemDaPaginaDoConvite("https://www.cbrio.org/")).toBe(true);
    expect(mensagemDaPaginaDoConvite("")).toBe(true);
    expect(mensagemDaPaginaDoConvite(undefined)).toBe(true);
  });
  it("recusa outro site, inclusive o que só começa igual", () => {
    expect(mensagemDaPaginaDoConvite("https://www.cbrio.org.golpe.com")).toBe(false);
    expect(mensagemDaPaginaDoConvite("https://www.cbrio.orgx/convite-natal")).toBe(false);
    expect(mensagemDaPaginaDoConvite("http://www.cbrio.org")).toBe(false);
    expect(mensagemDaPaginaDoConvite("https://exemplo.com/https://www.cbrio.org")).toBe(false);
  });
});
