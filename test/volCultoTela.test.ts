// Inscrição do voluntário no app · Fase 2 do Servir (08/12/2026): 1 culto →
// horários (Kids e Domingo) → até 2 funções, do catálogo do ERP
// (`/public/voluntariado/cultos-funcoes`). Kids/Bridge pedem CPF, nome da mãe e
// autorização. Também cobre a entrada da Inclusão Kids na aba Servir.
// (Arquivo nasceu com o turno de preferência, 07/12, que a Fase 2 substituiu.)
// Molde de `servirAbasTela.test.ts`.
import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const CATALOGO = {
  max_funcoes: 2,
  cultos: [
    { chave: "domingo", rotulo: "Domingo", pede_horario: true, exige_antecedentes: false,
      horarios: [{ id: "d930", rotulo: "9:30" }, { id: "d19", rotulo: "19:00" }],
      funcoes: [
        { id: "recep", time: "Integração", funcao: "Recepção", rotulo: "Recepção (Integração)", horarios: ["d930", "d19"] },
        { id: "coz", time: "Voluntariado", funcao: "Cozinha", rotulo: "Cozinha (Voluntariado)", horarios: ["d930"] },
      ] },
    { chave: "bridge", rotulo: "Bridge", pede_horario: false, exige_antecedentes: true, horarios: [],
      funcoes: [{ id: "baixo", time: "Banda", funcao: "Baixo", rotulo: "Baixo (Banda)", horarios: [] }] },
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

vi.mock("@/components/voluntariado/EscolhaCulto", async () => {
  const real = await vi.importActual<typeof import("../lib/volCulto")>("../lib/volCulto");
  const react = await import("react");
  // Versão crua do seletor: os mesmos botões, sem estilo nem tema.
  return {
    EscolhaCultoSeletor: ({ catalogo, value, onChange }: any) => {
      const culto = catalogo.cultos.find((c: any) => c.chave === value.culto);
      const botoes = [
        ...catalogo.cultos.map((c: any) => react.createElement("Pressable", { key: c.chave, accessibilityLabel: c.rotulo, onPress: () => onChange(real.escolherCulto(value, c.chave)) })),
        ...(culto?.pede_horario ? culto.horarios : []).map((h: any) => react.createElement("Pressable", { key: h.id, accessibilityLabel: h.rotulo, onPress: () => onChange(real.alternarHorario(culto, value, h.id)) })),
        ...real.funcoesVisiveis(culto, value.horarios).map((f: any) => react.createElement("Pressable", { key: f.id, accessibilityLabel: f.rotulo, onPress: () => onChange({ ...value, funcoes: real.alternarFuncao(value.funcoes, f.id, 2) }) })),
      ];
      return react.createElement("View", null, botoes);
    },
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
  getCultosFuncoes: () => Promise.resolve(CATALOGO),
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

it("culto → horário → função: sem escolha não envia; o corpo leva culto, horários e funções", async () => {
  await montar();
  expect(botao("Domingo")).toBeDefined();
  expect(botao("Recepção (Integração)")).toBeUndefined();

  await enviar();
  expect(temTexto("Escolha o culto em que você quer servir.")).toBe(true);
  expect(m.criar).not.toHaveBeenCalled();

  await act(async () => botao("Domingo")!.props.onPress());
  expect(botao("Recepção (Integração)")).toBeUndefined();
  await enviar();
  expect(temTexto("Escolha em qual horário você pode servir.")).toBe(true);

  await act(async () => botao("19:00")!.props.onPress());
  expect(botao("Cozinha (Voluntariado)")).toBeUndefined();
  await act(async () => botao("Recepção (Integração)")!.props.onPress());
  await enviar();
  expect(m.criar).toHaveBeenCalledTimes(1);
  const corpo = m.criar.mock.calls[0][0];
  expect(corpo).toMatchObject({ tipo: "voluntariado", culto: "domingo", horarios: ["d19"], funcoes: ["recep"] });
  expect(corpo).not.toHaveProperty("areas");
  expect(corpo).not.toHaveProperty("turno_preferencia");
  expect(corpo).not.toHaveProperty("consentimento_antecedentes");
});

it("Bridge pede CPF, nome da mãe e a autorização de antecedentes antes de enviar", async () => {
  await montar();
  await act(async () => botao("Bridge")!.props.onPress());
  await act(async () => botao("Baixo (Banda)")!.props.onPress());
  const inputs = () => tree!.root.findAllByType("Input" as any);
  expect(inputs().map((x) => x.props.label)).toEqual(expect.arrayContaining(["CPF", "Nome da mãe"]));
  await act(async () => inputs().find((x) => x.props.label === "CPF")!.props.onChangeText("52998224725"));
  await act(async () => inputs().find((x) => x.props.label === "Nome da mãe")!.props.onChangeText("Maria da Silva"));
  await enviar();
  expect(temTexto("Autorize a consulta de antecedentes criminais para servir no Kids/Bridge.")).toBe(true);
  expect(m.criar).not.toHaveBeenCalled();

  const aceite = tree!.root.findAllByType("Checkbox" as any).find((c) => String(c.props.label).includes("antecedentes"));
  await act(async () => aceite!.props.onChange(true));
  await enviar();
  expect(m.criar.mock.calls[0][0]).toMatchObject({ culto: "bridge", funcoes: ["baixo"], nome_mae: "Maria da Silva", consentimento_antecedentes: true, cpf: "52998224725" });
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
