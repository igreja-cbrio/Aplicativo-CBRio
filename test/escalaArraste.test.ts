// ============================================================================
// MONTAR ESCALA · topo que rola junto, barra de times presa (29/12/2026)
//
// O que guarda: com letra grande num Android pequeno o topo fixo deixava UMA
// linha de escala na tela, coberta pelo botão "Adicionar". A tela passou a ter
// uma rolagem só, e a conta do arrastar e soltar (onde o dedo está) foi refeita
// em `lib/escalaArraste`. A tela não roda no portão: a estrutura se confere
// pelo fonte, sem os comentários.
// ============================================================================
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  alvoNoPonto, alturaDoCarrossel, mesmoAlvo, rolagemAoTrocarDeTime, topoDaBarra, topoDaPagina,
  type GeometriaArraste,
} from "@/lib/escalaArraste";

// A rolagem começa em y=120 da janela (abaixo da faixa do app e do título).
// No conteúdo: 300 de topo (tipo, datas, resumo, horários), barra de 50,
// dica de 24 e o carrossel em 374.
const G: GeometriaArraste = { rolagemX: 0, rolagemTopo: 120, scrollY: 0, barraY: 300, barraH: 50, barraScrollX: 0, paginaY: 374 };
const CHIPS = { kids: { x: 16, w: 100 }, banda: { x: 124, w: 90 }, producao: { x: 500, w: 120 } };
const POS = { vocal: { y: 60, h: 100 }, baixo: { y: 160, h: 80 } };
const CARTAO_Y = 4;
const alvo = (x: number, y: number, g: GeometriaArraste = G) => alvoNoPonto(x, y, g, CHIPS, "banda", POS, CARTAO_Y);

describe("onde a barra de times está", () => {
  it("antes de prender, anda com o conteúdo", () => {
    expect(topoDaBarra(G)).toBe(420);
    expect(topoDaBarra({ ...G, scrollY: 100 })).toBe(320);
  });
  it("ao chegar no topo fica presa e não sobe mais", () => {
    expect(topoDaBarra({ ...G, scrollY: 300 })).toBe(120);
    expect(topoDaBarra({ ...G, scrollY: 900 })).toBe(120);
  });
  it("o carrossel continua subindo por baixo dela", () => {
    expect(topoDaPagina(G)).toBe(494);
    expect(topoDaPagina({ ...G, scrollY: 900 })).toBe(-406);
  });
});

describe("o que está embaixo do dedo", () => {
  it("sem rolar: chip da barra e função do time aberto", () => {
    expect(alvo(50, 440)).toEqual({ tipo: "time", chave: "kids" });
    expect(alvo(150, 440)).toEqual({ tipo: "time", chave: "banda" });
    // vocal: 494 (página) + 4 (cartão) + 60 = 558 até 658
    expect(alvo(200, 560)).toEqual({ tipo: "posicao", time: "banda", chave: "vocal" });
    expect(alvo(200, 700)).toEqual({ tipo: "posicao", time: "banda", chave: "baixo" });
  });
  it("entre os chips, na dica e fora de qualquer função: nada", () => {
    expect(alvo(120, 440)).toBeNull();   // vão entre dois chips
    expect(alvo(200, 480)).toBeNull();   // a dica
    expect(alvo(200, 800)).toBeNull();   // abaixo da última função
  });
  it("⚠️ rolado: a MESMA posição do dedo cai em outra função", () => {
    // desceu 100: vocal agora vai de 458 a 558; baixo de 558 a 638
    const g = { ...G, scrollY: 100 };
    expect(alvo(200, 460, g)).toEqual({ tipo: "posicao", time: "banda", chave: "vocal" });
    expect(alvo(200, 560, g)).toEqual({ tipo: "posicao", time: "banda", chave: "baixo" });
  });
  it("⚠️ barra presa: ela vence a função que rolou para baixo dela", () => {
    // desceu 500: a barra está em 120..170; "vocal" estaria em 58..158, por baixo dela
    const g = { ...G, scrollY: 500 };
    expect(alvo(150, 140, g)).toEqual({ tipo: "time", chave: "banda" });
    expect(alvo(120, 140, g)).toBeNull();
    // logo abaixo da barra já é a lista: baixo vai de 158 a 238
    expect(alvo(200, 180, g)).toEqual({ tipo: "posicao", time: "banda", chave: "baixo" });
  });
  it("em cima do cabeçalho da tela não é alvo, mesmo com função rolada até lá", () => {
    expect(alvo(200, 100, { ...G, scrollY: 500 })).toBeNull();
  });
  it("a barra rolada para o lado acha o chip certo", () => {
    expect(alvo(100, 440, { ...G, barraScrollX: 450 })).toEqual({ tipo: "time", chave: "producao" });
  });
  it("barra ainda não medida não vira alvo; sem time aberto não há função", () => {
    expect(alvo(50, 440, { ...G, barraH: 0 })).toBeNull();
    expect(alvoNoPonto(200, 560, G, CHIPS, null, POS, CARTAO_Y)).toBeNull();
    expect(alvoNoPonto(200, 560, G, CHIPS, "banda", undefined)).toBeNull();
  });
  it("mesmo alvo: time pelo nome, função pelo time e pelo nome", () => {
    expect(mesmoAlvo(null, null)).toBe(true);
    expect(mesmoAlvo({ tipo: "time", chave: "a" }, { tipo: "time", chave: "a" })).toBe(true);
    expect(mesmoAlvo({ tipo: "time", chave: "a" }, null)).toBe(false);
    expect(mesmoAlvo({ tipo: "time", chave: "a" }, { tipo: "posicao", time: "t", chave: "a" })).toBe(false);
    expect(mesmoAlvo({ tipo: "posicao", time: "t", chave: "a" }, { tipo: "posicao", time: "t", chave: "a" })).toBe(true);
    expect(mesmoAlvo({ tipo: "posicao", time: "t", chave: "a" }, { tipo: "posicao", time: "u", chave: "a" })).toBe(false);
  });
});

describe("altura do carrossel e troca de time", () => {
  it("a altura é a do time ABERTO, não a do mais alto", () => {
    const alturas = { kids: 1800.4, banda: 420 };
    expect(alturaDoCarrossel(alturas, "banda", 300)).toBe(420);
    expect(alturaDoCarrossel(alturas, "kids", 300)).toBe(1801);
  });
  it("time curto mantém o mínimo, para dar onde deslizar", () => {
    expect(alturaDoCarrossel({ vazio: 90 }, "vazio", 300)).toBe(300);
  });
  it("sem medida ainda, deixa a altura natural", () => {
    expect(alturaDoCarrossel({}, "banda", 300)).toBeUndefined();
    expect(alturaDoCarrossel({ banda: 0 }, "banda", 300)).toBeUndefined();
    expect(alturaDoCarrossel({ banda: 400 }, null, 300)).toBeUndefined();
  });
  it("trocar de time com a barra presa volta ao começo do time; antes disso não mexe", () => {
    expect(rolagemAoTrocarDeTime(900, 300)).toBe(300);
    expect(rolagemAoTrocarDeTime(300, 300)).toBeNull();
    expect(rolagemAoTrocarDeTime(0, 300)).toBeNull();
  });
});

const semComentarios = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/[^\n]*/g, "$1");
const tela = semComentarios(readFileSync("app/(app)/(principal)/escala-supervisor.tsx", "utf8")).replace(/\r\n/g, "\n");
const pedaco = (de: string, ate: string) => {
  const i = tela.indexOf(de); const j = tela.indexOf(ate, i + de.length);
  expect(i, `não achei "${de}"`).toBeGreaterThan(-1);
  expect(j, `não achei "${ate}"`).toBeGreaterThan(i);
  return tela.slice(i, j);
};

describe("a tela Montar escala tem uma rolagem só", () => {
  const pagina = pedaco("function renderTime(", "\n  return (\n    <SafeAreaView");
  const rolagem = pedaco("ref={rolagemRef}", "</ScrollView>\n          </View>\n");

  it("a página do time não tem rolagem nem puxar-para-atualizar próprios", () => {
    expect(pagina).not.toContain("<ScrollView");
    expect(pagina).not.toContain("RefreshControl");
  });
  it("puxar para atualizar existe uma vez, na rolagem de fora", () => {
    expect(tela.match(/<RefreshControl /g)).toHaveLength(1);
    expect(rolagem).toContain("<RefreshControl ");
  });
  it("só a barra de times fica presa: é o 2º dos três blocos da rolagem", () => {
    expect(tela.match(/stickyHeaderIndices/g)).toHaveLength(1);
    expect(rolagem).toContain("stickyHeaderIndices={[1]}");
    const ordem = [
      "topoAltura.current = e.nativeEvent.layout.height",   // [0] tipo, datas, resumo, horários
      "styles.tipoChip",
      "styles.dataChip",
      "styles.resumo",
      "barraAltura.current = e.nativeEvent.layout.height",  // [1] a barra presa
      "styles.timeChip",
      "styles.dica",                                        // [2] dica + carrossel
      "{times.map(renderTime)}",
    ].map(x => rolagem.indexOf(x));
    expect(ordem.every(i => i > -1)).toBe(true);
    expect([...ordem].sort((a, b) => a - b)).toEqual(ordem);
  });
  it("a barra presa tem fundo opaco (a lista passa por baixo dela)", () => {
    expect(rolagem).toContain("<View style={{ backgroundColor: colors.background }} onLayout={e => { barraAltura.current");
  });
  it("o arraste trava a rolagem de fora, a barra e o carrossel", () => {
    expect(tela.match(/scrollEnabled=\{!dragItem\}/g)).toHaveLength(3);
  });
  it("a lista deixa espaço no fim para o botão Adicionar não cobrir a última linha", () => {
    expect(rolagem).toContain("contentContainerStyle={{ paddingBottom: dockInset + 110 }}");
    expect(tela).toContain("styles.fab, { bottom: dockInset + spacing.lg }");
  });
  it("a conta do dedo vem da régua, com a rolagem única", () => {
    expect(tela).toContain('from "@/lib/escalaArraste"');
    expect(tela).not.toContain("paginaScrollY");
    expect(tela).not.toContain("barraJanela");
    expect(tela).toContain("scrollY: rolagemY.current");
    expect(tela).toContain("paginaY: topoAltura.current + barraAltura.current + paginaYNoResto.current");
  });
  it("o carrossel fica da altura do time aberto e volta ao começo ao trocar de time", () => {
    expect(tela).toContain("alturaDoCarrossel(alturas, timeAberto?.chave,");
    expect(pagina).toContain('height: alturaPagina, overflow: "hidden"');
    expect(tela).toContain("rolagemAoTrocarDeTime(rolagemY.current, topoAltura.current)");
  });
});
