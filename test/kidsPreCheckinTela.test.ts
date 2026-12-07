// Pré-check-in do Kids por culto (07/12/2026): escolha do culto, autorização
// de inclusão NUNCA pré-marcada (sem ela o pré-check-in vale igual), nota do
// dia só com a autorização, resultado com a instrução do totem, mais de um
// código, e servidor antigo degradando sem quebrar.
import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  navigate: vi.fn(),
  meusFilhos: {} as Record<string, unknown>,
  papel: { equipe: false } as Record<string, unknown>,
  t: (texto: string) => texto,
  colors: { text: "black", textMuted: "gray", brandMid: "blue", primary: "blue", success: "green", warning: "orange", danger: "red", background: "white", surface: "white", border: "gray", glassBorder: "gray" },
}));

vi.mock("react-native", () => ({ View: "View", Pressable: "Pressable", StyleSheet: { create: (s: unknown) => s } }));
vi.mock("@/components/ui/Typography", () => ({ Text: "Text", TextInput: "TextInput" }));
vi.mock("@/components/navigation/DockContent", () => ({ ScrollView: "ScrollView" }));
vi.mock("@/components/kids/KidsSerieAnual", () => ({ KidsSerieAnual: () => null }));
vi.mock("@/components/ui/Button", () => ({ Button: "Button" }));
vi.mock("@/components/ui/Checkbox", () => ({ Checkbox: "Checkbox" }));
vi.mock("@/components/ui/GlassCard", () => ({ GlassCard: "GlassCard" }));
vi.mock("@/components/ui/TecladoSeguro", () => ({ TecladoSeguro: "TecladoSeguro" }));
vi.mock("@/components/anim/Skeleton", () => ({ SkeletonLista: "SkeletonLista" }));
vi.mock("@expo/vector-icons", () => ({ Ionicons: "Ionicons" }));
vi.mock("react-native-qrcode-svg", () => ({ default: "QRCode" }));
vi.mock("react-native-safe-area-context", () => ({ SafeAreaView: "SafeAreaView" }));
vi.mock("@/contexts/ThemeContext", () => ({ useColors: () => m.colors }));
vi.mock("@/lib/i18n", () => ({ useT: () => m.t }));
vi.mock("@/lib/hierarquia", () => ({ subirUmNivel: vi.fn() }));
vi.mock("@/lib/api", () => ({ apiGet: m.get, apiPost: m.post }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "conta-teste" } }) }));
vi.mock("expo-router", async () => {
  const react = await import("react");
  return {
    Stack: { Screen: () => null },
    router: { navigate: m.navigate },
    useFocusEffect: (callback: () => void) => react.useEffect(callback, [callback]),
  };
});

import Tela from "../app/(app)/(principal)/kids";
import { cachePapelInclusao } from "../lib/cachePapelInclusao";

const LAURA = "00000000-0000-4000-8000-00000000000a";
const MIGUEL = "00000000-0000-4000-8000-00000000000b";
const CULTO_1 = "00000000-0000-4000-8000-0000000000c1";
const CULTO_2 = "00000000-0000-4000-8000-0000000000c2";
const futuro = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();

const filhos = [
  { id: LAURA, nome: "Laura Souza", data_nascimento: null, observacoes_medicas: null, inclusao: true },
  { id: MIGUEL, nome: "Miguel Souza", data_nascimento: null, observacoes_medicas: null, inclusao: false },
];
const cultosKids = [
  { id: CULTO_1, nome: "Culto da manhã", data: "2026-12-13", hora: "09:30", rotulo: "Dom 13/12, 9h30" },
  { id: CULTO_2, nome: "Culto da noite", data: "2026-12-13", hora: "19:00", rotulo: "Dom 13/12, 19h" },
];
// Formato do servidor: `texto` já preenchido (todas as crianças de inclusão da
// família) + `modelo` com o marcador, para o app usar só as marcadas.
const consentimento = {
  versao: "kids-precheckin-inclusao-v1",
  texto: "Autorizo que a equipe de inclusão do Kids veja a ficha de cuidados de Laura antes do culto, para se preparar para recebê-lo(a).",
  modelo: "Autorizo que a equipe de inclusão do Kids veja a ficha de cuidados de {primeiro_nome} antes do culto, para se preparar para recebê-lo(a).",
};

let tree: ReactTestRenderer | undefined;

beforeEach(() => {
  vi.stubGlobal("React", React);
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  m.navigate.mockReset();
  cachePapelInclusao.limpar();
  m.papel = { equipe: false };
  m.meusFilhos = { membro: null, filhos, preCheckin: null, preCheckins: [], cultosKids, consentimento_inclusao: consentimento };
  m.post.mockReset().mockResolvedValue({ id: "p1", codigo: "482913", crianca_ids: [LAURA, MIGUEL], expira_em: futuro(10), avisos_equipe: 0 });
  m.get.mockReset().mockImplementation((path: string) => {
    if (path === "/app/kids/meus-filhos") return Promise.resolve(m.meusFilhos);
    if (path === "/app/kids/inclusao/papel") return Promise.resolve(m.papel);
    return Promise.resolve({ solicitacoes: [] });
  });
});

afterEach(async () => {
  if (tree) await act(async () => tree!.unmount());
  tree = undefined;
  vi.unstubAllGlobals();
});

async function montar() {
  await act(async () => { tree = create(React.createElement(Tela)); });
}

const textos = () => tree!.root.findAllByType("Text" as any).map((n) => [].concat(n.props.children).join(""));
const temTexto = (s: string) => textos().some((x) => x === s);
const botao = (titulo: string) => tree!.root.findAllByType("Button" as any).find((b) => b.props.title === titulo);
const caixa = () => tree!.root.findAllByType("Checkbox" as any)[0];
const radios = () => tree!.root.findAllByProps({ accessibilityRole: "radio" }).filter((n) => typeof n.type === "string");
const gerar = async () => { await act(async () => { await botao("Gerar código de pré-check-in")!.props.onPress(); }); };

it("a autorização de inclusão NUNCA nasce marcada e, sem ela, o pré-check-in vale e não avisa a equipe", async () => {
  await montar();
  // Dois cultos: nenhum pré-escolhido, e gerar fica travado até escolher.
  expect(radios()).toHaveLength(2);
  expect(radios().every((r) => r.props.accessibilityState.checked === false)).toBe(true);
  expect(botao("Gerar código de pré-check-in")!.props.disabled).toBe(true);

  const cx = caixa();
  expect(cx).toBeDefined();
  expect(cx.props.checked).toBe(false);
  expect(cx.props.label).toContain("ficha de cuidados de Laura antes do culto");
  expect(cx.props.label).not.toContain("Miguel");
  expect(temTexto("Sem esta autorização, o pré-check-in vale do mesmo jeito; só a equipe de inclusão não é avisada antes do culto.")).toBe(true);
  // A nota do dia só aparece com a autorização.
  expect(tree!.root.findAllByType("TextInput" as any)).toHaveLength(0);

  await act(async () => radios()[1].props.onPress());
  expect(botao("Gerar código de pré-check-in")!.props.disabled).toBe(false);
  await gerar();
  expect(m.post).toHaveBeenCalledWith("/app/kids/pre-checkin", {
    crianca_ids: [LAURA, MIGUEL],
    culto_id: CULTO_2,
    consentimento_inclusao: false,
  });
});

it("com a autorização marcada, envia versão e a nota do dia", async () => {
  await montar();
  await act(async () => radios()[0].props.onPress());
  await act(async () => caixa().props.onChange(true));
  const nota = tree!.root.findAllByType("TextInput" as any)[0];
  expect(nota).toBeDefined();
  await act(async () => nota.props.onChangeText("  Chega com sono.  "));
  await gerar();
  expect(m.post).toHaveBeenCalledWith("/app/kids/pre-checkin", {
    crianca_ids: [LAURA, MIGUEL],
    culto_id: CULTO_1,
    consentimento_inclusao: true,
    consentimento_versao: "kids-precheckin-inclusao-v1",
    nota_do_dia: "Chega com sono.",
  });
});

it("desmarcar a criança de inclusão some com a caixa; um culto só já vem escolhido", async () => {
  m.meusFilhos = { ...m.meusFilhos, cultosKids: [cultosKids[0]] };
  await montar();
  expect(radios()[0].props.accessibilityState.checked).toBe(true);
  const laura = tree!.root.findAllByProps({ accessibilityRole: "checkbox", accessibilityLabel: "Laura Souza" })
    .find((n) => typeof n.type === "string");
  await act(async () => laura!.props.onPress());
  expect(tree!.root.findAllByType("Checkbox" as any)).toHaveLength(0);
  await gerar();
  expect(m.post).toHaveBeenCalledWith("/app/kids/pre-checkin", { crianca_ids: [MIGUEL], culto_id: CULTO_1 });
});

it("sem culto com Kids nos próximos dias: diz isso e não deixa gerar", async () => {
  m.meusFilhos = { ...m.meusFilhos, cultosKids: [] };
  await montar();
  expect(temTexto("Não há culto com Kids nos próximos dias.")).toBe(true);
  expect(botao("Gerar código de pré-check-in")!.props.disabled).toBe(true);
});

it("servidor antigo (sem cultos nem autorização): fluxo de antes, sem quebrar", async () => {
  m.meusFilhos = { membro: null, filhos: filhos.map(({ inclusao: _i, ...f }) => f), preCheckin: null };
  await montar();
  expect(radios()).toHaveLength(0);
  expect(tree!.root.findAllByType("Checkbox" as any)).toHaveLength(0);
  await gerar();
  expect(m.post).toHaveBeenCalledWith("/app/kids/pre-checkin", { crianca_ids: [LAURA, MIGUEL] });
});

it("mostra cada código com o culto e a instrução do totem (sem 'a equipe escaneia')", async () => {
  m.meusFilhos = {
    ...m.meusFilhos,
    preCheckin: null,
    preCheckins: [
      { id: "p1", codigo: "482913", crianca_ids: [LAURA], expira_em: futuro(5), criado_em: futuro(-1), culto: cultosKids[0], equipe_avisada: true },
      { id: "p2", codigo: "771204", crianca_ids: [MIGUEL], expira_em: futuro(30), criado_em: futuro(-1), culto: { ...cultosKids[1], data: "2026-12-20", rotulo: "Dom 20/12, 19h" }, equipe_avisada: false },
    ],
  };
  await montar();
  const todos = textos();
  expect(todos.filter((x) => x === "No totem do Kids, toque em “Tenho um código” e digite:")).toHaveLength(2);
  expect(todos).toContain("482913");
  expect(todos).toContain("771204");
  expect(todos).toContain("Dom 13/12, 9h30");
  expect(todos).toContain("Dom 20/12, 19h");
  expect(todos.filter((x) => x === "A equipe de inclusão do Kids foi avisada.")).toHaveLength(1);
  expect(todos.some((x) => /escaneia/i.test(x))).toBe(false);
});

it("a entrada da equipe de inclusão só aparece com `equipe: true` do servidor", async () => {
  await montar();
  expect(tree!.root.findAllByProps({ accessibilityLabel: "Inclusão Kids" })).toHaveLength(0);
  await act(async () => tree!.unmount());
  // O papel fica 5 minutos em memória: o teste esquece para o servidor "mudar".
  cachePapelInclusao.limpar();
  m.papel = { equipe: true };
  await montar();
  const entrada = tree!.root.findAllByProps({ accessibilityLabel: "Inclusão Kids" }).find((n) => typeof n.type === "string");
  expect(entrada).toBeDefined();
  await act(async () => entrada!.props.onPress());
  expect(m.navigate).toHaveBeenCalledWith({ pathname: "/kids-inclusao", params: { origem: "kids" } });
});

it("⚠️ autorização marcada para uma criança NÃO passa a valer para a irmã de inclusão marcada depois", async () => {
  // Duas crianças de inclusão: a caixa foi marcada só com a Laura no texto.
  const ANA = "00000000-0000-4000-8000-00000000000c";
  m.meusFilhos = {
    ...m.meusFilhos,
    cultosKids: [cultosKids[0]],
    filhos: [...filhos, { id: ANA, nome: "Ana Souza", data_nascimento: null, observacoes_medicas: null, inclusao: true }],
  };
  await montar();
  const crianca = (nome: string) => tree!.root.findAllByProps({ accessibilityRole: "checkbox", accessibilityLabel: nome })
    .find((n) => typeof n.type === "string")!;
  await act(async () => crianca("Ana Souza").props.onPress());
  expect(caixa().props.label).toContain("de Laura antes");
  await act(async () => caixa().props.onChange(true));
  expect(caixa().props.checked).toBe(true);

  // A Ana entra na seleção: o texto passa a nomear as duas e a caixa volta desmarcada.
  await act(async () => crianca("Ana Souza").props.onPress());
  expect(caixa().props.label).toContain("Laura e Ana");
  expect(caixa().props.checked).toBe(false);
  await gerar();
  expect(m.post).toHaveBeenCalledWith("/app/kids/pre-checkin", {
    crianca_ids: [LAURA, MIGUEL, ANA],
    culto_id: CULTO_1,
    consentimento_inclusao: false,
  });
});

it("trocar só a criança que NÃO é de inclusão mantém a autorização marcada", async () => {
  m.meusFilhos = { ...m.meusFilhos, cultosKids: [cultosKids[0]] };
  await montar();
  await act(async () => caixa().props.onChange(true));
  const miguel = tree!.root.findAllByProps({ accessibilityRole: "checkbox", accessibilityLabel: "Miguel Souza" })
    .find((n) => typeof n.type === "string")!;
  await act(async () => miguel.props.onPress());
  expect(caixa().props.checked).toBe(true);
});

it("trocar as crianças de um código que já avisou a equipe: caixa desmarcada e a tela diz que sem ela o aviso sai", async () => {
  const AVISO = "A equipe de inclusão já tinha sido avisada. Para ela continuar avisada, marque a autorização de novo; sem ela, o aviso é retirado.";
  m.meusFilhos = {
    ...m.meusFilhos,
    preCheckins: [{ id: "p1", codigo: "482913", crianca_ids: [LAURA], expira_em: futuro(5), criado_em: futuro(-1), culto: cultosKids[0], equipe_avisada: true }],
  };
  await montar();
  await act(async () => botao("Trocar crianças")!.props.onPress());
  expect(radios().find((r) => r.props.accessibilityState.checked)?.props.accessibilityLabel).toBe("Dom 13/12, 9h30");
  expect(caixa().props.checked).toBe(false);
  expect(temTexto(AVISO)).toBe(true);
  await act(async () => caixa().props.onChange(true));
  expect(temTexto(AVISO)).toBe(false);
});

// ── "Fazer pré-check-in para outro culto" (07/12/2026) ──
// O servidor guarda UM código por responsável por dia: escolher um dia que já
// tem código sobrescreveria aquele código (e podia retirar o aviso da equipe)
// sem dizer nada. A lista só oferece dias SEM código; o dia com código se mexe
// pelo "Trocar crianças" do próprio código.
const CULTO_3 = "00000000-0000-4000-8000-0000000000c3";
const CULTO_4 = "00000000-0000-4000-8000-0000000000c4";
const cultosVariosDias = [
  ...cultosKids,
  { id: CULTO_3, nome: "Culto da manhã", data: "2026-12-20", hora: "09:30", rotulo: "Dom 20/12, 9h30" },
  { id: CULTO_4, nome: "Culto da manhã", data: "2026-12-27", hora: "09:30", rotulo: "Dom 27/12, 9h30" },
];
const codigoDia = (id: string, codigo: string, culto: (typeof cultosVariosDias)[number]) => ({
  id, codigo, crianca_ids: [MIGUEL], expira_em: futuro(48), criado_em: futuro(-1), culto, equipe_avisada: false,
});
const rotulosRadios = () => radios().map((r) => r.props.accessibilityLabel);

it("'para outro culto' só lista cultos de dias SEM código e gera para o escolhido", async () => {
  m.meusFilhos = {
    ...m.meusFilhos,
    cultosKids: cultosVariosDias.slice(0, 3),
    preCheckins: [codigoDia("p1", "482913", cultosVariosDias[0])],
  };
  await montar();
  const outro = botao("Fazer pré-check-in para outro culto");
  expect(outro).toBeDefined();
  await act(async () => outro!.props.onPress());
  // Os dois cultos do dia 13 (que já tem código) somem; sobra só o dia 20, já marcado.
  expect(rotulosRadios()).toEqual(["Dom 20/12, 9h30"]);
  expect(radios()[0].props.accessibilityState.checked).toBe(true);
  await gerar();
  expect(m.post.mock.calls[0][1]).toMatchObject({ culto_id: CULTO_3 });
});

it("sem culto em dia livre, o botão 'para outro culto' some", async () => {
  m.meusFilhos = {
    ...m.meusFilhos,
    cultosKids: cultosVariosDias.slice(0, 3),
    preCheckins: [codigoDia("p1", "482913", cultosVariosDias[1]), codigoDia("p2", "771204", cultosVariosDias[2])],
  };
  await montar();
  expect(temTexto("482913")).toBe(true);
  expect(temTexto("771204")).toBe(true);
  expect(botao("Fazer pré-check-in para outro culto")).toBeUndefined();
});

it("'Trocar crianças' oferece o dia do próprio código e os dias livres, nunca o dia de outro código", async () => {
  m.meusFilhos = {
    ...m.meusFilhos,
    cultosKids: cultosVariosDias,
    preCheckins: [codigoDia("p1", "482913", cultosVariosDias[0]), codigoDia("p2", "771204", cultosVariosDias[2])],
  };
  await montar();
  const trocar = tree!.root.findAllByType("Button" as any).filter((b) => b.props.title === "Trocar crianças");
  expect(trocar).toHaveLength(2);
  await act(async () => trocar[0].props.onPress());
  expect(rotulosRadios()).toEqual(["Dom 13/12, 9h30", "Dom 13/12, 19h", "Dom 27/12, 9h30"]);
  expect(radios()[0].props.accessibilityState.checked).toBe(true);
  // Voltar e abrir "outro culto": só o dia 27 (13 e 20 têm código).
  await act(async () => botao("Cancelar")!.props.onPress());
  await act(async () => botao("Fazer pré-check-in para outro culto")!.props.onPress());
  expect(rotulosRadios()).toEqual(["Dom 27/12, 9h30"]);
});

it("'Tentar de novo' ignora a memória do papel da equipe", async () => {
  const chamadasPapel = () => m.get.mock.calls.filter(([path]) => path === "/app/kids/inclusao/papel").length;
  m.get.mockImplementation((path: string) => {
    if (path === "/app/kids/meus-filhos") return Promise.reject(new Error("Não foi possível carregar."));
    if (path === "/app/kids/inclusao/papel") return Promise.resolve(m.papel);
    return Promise.resolve({ solicitacoes: [] });
  });
  await montar();
  expect(chamadasPapel()).toBe(1);
  await act(async () => { await botao("Tentar de novo")!.props.onPress(); });
  expect(chamadasPapel()).toBe(2);
});
