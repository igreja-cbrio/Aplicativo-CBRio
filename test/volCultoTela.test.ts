// Inscrição do voluntário no app por ÁREA (16/12/2026): até 2 áreas, na ordem
// de interesse, e os cultos em que a pessoa pode servir, do catálogo do ERP
// (`/public/voluntariado/cultos-funcoes` → `areas`). Sem time nem função.
// Kids/Bridge pedem CPF, nome da mãe e autorização. Também cobre a entrada da
// Inclusão Kids na aba Servir. Molde de `servirAbasTela.test.ts`.
import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const CATALOGO = {
  max_areas: 2,
  areas: [
    { chave: "integracao", rotulo: "Integração", exige_antecedentes: false },
    { chave: "producao", rotulo: "Produção", exige_antecedentes: false },
    { chave: "louvor", rotulo: "Louvor", exige_antecedentes: false },
    { chave: "kids", rotulo: "Kids", exige_antecedentes: true },
  ],
  cultos: [
    { chave: "domingo:manha", rotulo: "Domingo de manhã", exige_antecedentes: false },
    { chave: "quarta", rotulo: "Quarta", exige_antecedentes: false },
    { chave: "bridge", rotulo: "Bridge", exige_antecedentes: true },
  ],
};

const m = vi.hoisted(() => ({
  get: vi.fn(),
  criar: vi.fn(),
  textos: {} as Record<string, unknown>,
  t: (texto: string) => texto,
  membro: { membroId: "membro-teste", nome: "Pessoa Teste", telefone: "21999990000", email: "", cpf: "", whatsappOptin: true },
  me: { inscricao: null, voluntario_ativo: false } as Record<string, unknown>,
  colors: { surface: "white", border: "gray", text: "black" },
}));

vi.mock("@/components/voluntariado/EscolhaAreas", async () => {
  const real = await vi.importActual<typeof import("../lib/volAreas")>("../lib/volAreas");
  const react = await import("react");
  // Versão crua do seletor: os mesmos botões, sem estilo nem tema.
  return {
    EscolhaAreasSeletor: ({ catalogo, value, onChange }: any) => react.createElement("View", null, [
      ...catalogo.areas.map((a: any) => react.createElement("Pressable", { key: a.chave, accessibilityLabel: a.rotulo,
        onPress: () => onChange({ ...value, areas: real.alternarArea(value.areas, a.chave, catalogo.max_areas) }) })),
      ...catalogo.cultos.map((c: any) => react.createElement("Pressable", { key: c.chave, accessibilityLabel: c.rotulo,
        onPress: () => onChange({ ...value, cultos: real.alternarCulto(value.cultos, c.chave) }) })),
    ]),
  };
});
vi.mock("react-native", () => ({
  View: "View", Pressable: "Pressable", Alert: { alert: vi.fn() },
  StyleSheet: { create: (styles: unknown) => styles },
}));
vi.mock("@/components/ui/Typography", () => ({ Text: "Text" }));
vi.mock("@/components/navigation/DockContent", () => ({ ScrollView: "ScrollView", Modal: "Modal" }));
vi.mock("@/components/ui/ValorHeader", () => ({ ValorHeader: () => null }));
vi.mock("@/components/ui/TecladoSeguro", () => ({ TecladoSeguro: "TecladoSeguro" }));
vi.mock("@/components/ui/Button", () => ({ Button: "Button" }));
vi.mock("@/components/ui/Input", () => ({ Input: "Input" }));
vi.mock("@/components/ui/Checkbox", () => ({ Checkbox: "Checkbox" }));
vi.mock("@/components/ui/Icone", () => ({ Icone: "Icone", ICONE_SERVIR: "servir" }));
vi.mock("@/components/anim/Skeleton", () => ({ SkeletonLista: "SkeletonLista" }));
vi.mock("@/components/inscricoes/SeusDados", () => ({ SeusDados: "SeusDados", fichaCompleta: () => true }));
vi.mock("@/components/voluntariado/ConvitesSupervisor", () => ({ ConvitesSupervisor: () => null }));
vi.mock("@/components/voluntariado/Disponibilidade", () => ({ Disponibilidade: "Disponibilidade" }));
vi.mock("@/components/voluntariado/MeusTimes", () => ({ MeusTimes: "MeusTimes" }));
vi.mock("@expo/vector-icons", () => ({ Ionicons: "Ionicons" }));
vi.mock("react-native-safe-area-context", () => ({ SafeAreaView: "SafeAreaView" }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "conta-teste" } }) }));
vi.mock("@/contexts/ThemeContext", () => ({ useColors: () => m.colors }));
vi.mock("@/lib/i18n", () => ({ useT: () => m.t }));
vi.mock("@/lib/useMembro", () => ({ useMembro: () => ({ membro: m.membro, loading: false }) }));
vi.mock("@/lib/useVoluntariadoSync", () => ({ useVoluntariadoSync: () => ({ me: m.me }) }));
vi.mock("@/lib/usePendenciasLiturgia", () => ({ usePendenciasLiturgia: () => ({}) }));
vi.mock("expo-router", async () => {
  const react = await import("react");
  return { useRouter: () => ({ push: vi.fn() }), useFocusEffect: (callback: () => void) => react.useEffect(callback, [callback]) };
});
vi.mock("@/lib/api", () => ({
  apiGet: m.get, apiPost: vi.fn(), salvarDisponibilidade: vi.fn(),
  criarInscricaoApi: m.criar,
  getAreasServir: () => Promise.resolve(CATALOGO),
  getSupervisorInfo: () => Promise.resolve({ supervisor: false }), getEscalaServicos: vi.fn(),
}));

import Tela from "../app/(app)/(principal)/voluntariado";
import { cachePapelInclusao } from "../lib/cachePapelInclusao";

let tree: ReactTestRenderer | undefined;

beforeEach(() => {
  vi.stubGlobal("React", React);
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  m.textos = {};
  cachePapelInclusao.limpar();
  m.criar.mockReset().mockResolvedValue({ ok: true });
  m.get.mockReset().mockImplementation((path: string) => Promise.resolve(
    path === "/public/voluntariado/textos" ? m.textos : {},
  ));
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
const radios = () => tree!.root.findAllByProps({ accessibilityRole: "radio" }).filter((n) => typeof n.type === "string");
const chip = (label: string) => tree!.root.findAllByType("Pressable" as any)
  .find((n) => n.findAllByType("Text" as any).some((tx) => [].concat(tx.props.children).join("").endsWith(label)));
const enviar = async () => {
  const botao = tree!.root.findAllByType("Button" as any).find((b) => b.props.title === "Quero ser voluntário");
  await act(async () => { await botao!.props.onPress(); });
};

const botao = (rotulo: string) => tree!.root.findAllByProps({ accessibilityLabel: rotulo }).find((n) => typeof n.type === "string");

it("área e culto: sem escolha não envia; a 3ª área não entra; o corpo leva áreas na ordem e os cultos", async () => {
  await montar();
  expect(botao("Integração")).toBeDefined();

  await enviar();
  expect(temTexto("Escolha ao menos uma área em que você quer servir.")).toBe(true);
  expect(m.criar).not.toHaveBeenCalled();

  await act(async () => botao("Produção")!.props.onPress());
  await enviar();
  expect(temTexto("Marque ao menos um culto em que você pode servir.")).toBe(true);
  expect(m.criar).not.toHaveBeenCalled();

  await act(async () => botao("Integração")!.props.onPress());
  await act(async () => botao("Louvor")!.props.onPress());
  await act(async () => botao("Quarta")!.props.onPress());
  await act(async () => botao("Domingo de manhã")!.props.onPress());
  await enviar();
  expect(m.criar).toHaveBeenCalledTimes(1);
  const corpo = m.criar.mock.calls[0][0];
  expect(corpo).toMatchObject({ tipo: "voluntariado", areas: ["producao", "integracao"], cultos: ["quarta", "domingo:manha"] });
  for (const chave of ["culto", "horarios", "funcoes", "turno_preferencia", "consentimento_antecedentes"]) expect(corpo).not.toHaveProperty(chave);
});

it("Kids (área) ou Bridge (culto) pedem CPF, nome da mãe e a autorização de antecedentes antes de enviar", async () => {
  await montar();
  const inputs = () => tree!.root.findAllByType("Input" as any);
  await act(async () => botao("Integração")!.props.onPress());
  await act(async () => botao("Quarta")!.props.onPress());
  expect(inputs().map((x) => x.props.label)).not.toContain("Nome da mãe");
  await act(async () => botao("Kids")!.props.onPress());
  expect(inputs().map((x) => x.props.label)).toEqual(expect.arrayContaining(["CPF", "Nome da mãe"]));
  await act(async () => botao("Kids")!.props.onPress());
  expect(inputs().map((x) => x.props.label)).not.toContain("Nome da mãe");

  await act(async () => botao("Bridge")!.props.onPress());
  await act(async () => inputs().find((x) => x.props.label === "CPF")!.props.onChangeText("52998224725"));
  await act(async () => inputs().find((x) => x.props.label === "Nome da mãe")!.props.onChangeText("Maria da Silva"));
  await enviar();
  expect(temTexto("Autorize a consulta de antecedentes criminais para servir no Kids/Bridge.")).toBe(true);
  expect(m.criar).not.toHaveBeenCalled();

  const aceite = tree!.root.findAllByType("Checkbox" as any).find((c) => String(c.props.label).includes("antecedentes"));
  await act(async () => aceite!.props.onChange(true));
  await enviar();
  expect(m.criar.mock.calls[0][0]).toMatchObject({ areas: ["integracao"], cultos: ["quarta", "bridge"], nome_mae: "Maria da Silva", consentimento_antecedentes: true, cpf: "52998224725" });
});

it("a entrada da Inclusão Kids na aba Servir só aparece com `equipe: true` do servidor", async () => {
  const entrada = () => tree!.root.findAllByProps({ accessibilityLabel: "Inclusão Kids" }).filter((n) => typeof n.type === "string");
  // Sem papel (resposta vazia, 403 ou servidor antigo): sem entrada.
  await montar();
  expect(m.get).toHaveBeenCalledWith("/app/kids/inclusao/papel", { expectedUserId: "conta-teste" });
  expect(entrada()).toHaveLength(0);
  await act(async () => tree!.unmount());
  // O papel fica 5 minutos em memória: aqui o "servidor mudou de ideia", então
  // o teste esquece o que estava guardado (equivale a passar o prazo).
  cachePapelInclusao.limpar();

  m.get.mockImplementation((path: string) => Promise.resolve(
    path === "/app/kids/inclusao/papel" ? { equipe: true, lista: false } : path === "/public/voluntariado/textos" ? m.textos : {},
  ));
  await montar();
  expect(entrada()).toHaveLength(1);
  await act(async () => tree!.unmount());
  cachePapelInclusao.limpar();

  m.get.mockImplementation((path: string) => (path === "/app/kids/inclusao/papel"
    ? Promise.reject(Object.assign(new Error("Erro 500"), { status: 500 }))
    : Promise.resolve(path === "/public/voluntariado/textos" ? m.textos : {})));
  await montar();
  expect(entrada()).toHaveLength(0);
});

it("o papel da equipe fica 5 minutos em memória: voltar à aba não pergunta de novo", async () => {
  const chamadasPapel = () => m.get.mock.calls.filter(([path]) => path === "/app/kids/inclusao/papel").length;
  m.get.mockImplementation((path: string) => Promise.resolve(
    path === "/app/kids/inclusao/papel" ? { equipe: true, lista: false } : path === "/public/voluntariado/textos" ? m.textos : {},
  ));
  await montar();
  await act(async () => tree!.unmount());
  await montar();
  expect(chamadasPapel()).toBe(1);
  expect(tree!.root.findAllByProps({ accessibilityLabel: "Inclusão Kids" }).filter((n) => typeof n.type === "string")).toHaveLength(1);
});
