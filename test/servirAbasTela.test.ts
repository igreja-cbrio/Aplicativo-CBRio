import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  salvar: vi.fn(),
  get: vi.fn(),
  post: vi.fn(),
  t: (texto: string) => texto,
  membro: { membroId: "membro-teste", nome: "Teste", telefone: "", email: "", cpf: "", whatsappOptin: true },
  me: { inscricao: null, voluntario_ativo: true, rodizio_semanas: [1] },
  colors: { surface: "white", border: "gray", text: "black" },
}));

vi.mock("react-native", () => ({
  View: "View", Pressable: "Pressable", Alert: { alert: vi.fn() },
  StyleSheet: { create: (styles: unknown) => styles },
}));
vi.mock("@/components/ui/Typography", () => ({ Text: "Text" }));
vi.mock("@/components/navigation/DockContent", () => ({ ScrollView: "ScrollView", Modal: "Modal" }));
vi.mock("@/components/ui/ValorHeader", () => ({ ValorHeader: () => null }));
vi.mock("@/components/ui/TecladoSeguro", () => ({ TecladoSeguro: "TecladoSeguro" }));
vi.mock("@/components/ui/SecaoRecolhivel", () => ({ SecaoRecolhivel: "SecaoRecolhivel" }));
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
  apiGet: m.get, apiPost: m.post, salvarDisponibilidade: m.salvar,
  criarInscricaoApi: vi.fn(), getVoluntariadoOpcoes: () => Promise.resolve([]),
  getSupervisorInfo: () => Promise.resolve({ supervisor: false }), getEscalaServicos: vi.fn(),
}));

import Tela from "../app/(app)/(principal)/voluntariado";

let tree: ReactTestRenderer | undefined;

beforeEach(() => {
  vi.stubGlobal("React", React);
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  m.salvar.mockReset().mockResolvedValue(undefined);
  m.get.mockReset().mockImplementation((path: string) => Promise.resolve(
    path === "/app/voluntariado/escalas"
      ? { escalas: [], historico: [], vol_profile_id: "perfil-teste" }
      : { termos_lgpd: "", aviso_optin: "" },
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

async function aba(rotulo: string) {
  const tab = tree!.root.findAllByProps({ accessibilityRole: "tab" })
    .find((node) => node.findAllByType("Text" as any).some((text) => text.props.children === rotulo));
  expect(tab, `aba ${rotulo}`).toBeDefined();
  await act(async () => tab!.props.onPress());
}

const semana = (numero: number) => tree!.root.findByProps({ accessibilityLabel: `${numero}ª semana` });
const marcada = (numero: number) => semana(numero).props.accessibilityState.checked;
async function marcar(numero: number) {
  await act(async () => { await semana(numero).props.onPress(); });
}

it("preserva semanas salvas entre sub-abas e inclui a seleção anterior no próximo envio", async () => {
  await montar();
  await aba("Disponibilidade");
  await marcar(2);
  expect(m.salvar).toHaveBeenLastCalledWith({ semanas: [1, 2] });

  await aba("Escalas");
  await aba("Disponibilidade");
  expect(marcada(2)).toBe(true);
  await marcar(3);
  expect(m.salvar).toHaveBeenLastCalledWith({ semanas: [1, 2, 3] });
});

it("preserva seleção e bloqueio enquanto o salvamento atravessa uma troca de sub-aba", async () => {
  let concluir!: () => void;
  m.salvar.mockReturnValue(new Promise<void>((resolve) => { concluir = resolve; }));
  await montar();
  await aba("Disponibilidade");
  await act(async () => { void semana(2).props.onPress(); });
  await aba("Meus times");
  await aba("Disponibilidade");
  expect(marcada(2)).toBe(true);
  expect(semana(3).props.disabled).toBe(true);

  await act(async () => concluir());
  expect(semana(3).props.disabled).toBe(false);
  m.salvar.mockResolvedValue(undefined);
  await marcar(3);
  expect(m.salvar).toHaveBeenLastCalledWith({ semanas: [1, 2, 3] });
});

it("erro recebido fora da sub-aba restaura a última seleção salva e continua visível ao voltar", async () => {
  await montar();
  await aba("Disponibilidade");
  await marcar(2);
  let rejeitar!: (error: Error) => void;
  m.salvar.mockReturnValueOnce(new Promise<void>((_resolve, reject) => { rejeitar = reject; }));
  await act(async () => { void semana(3).props.onPress(); });
  await aba("Escalas");
  await act(async () => rejeitar(new Error("Falha simulada ao salvar")));
  await aba("Disponibilidade");

  expect(marcada(2)).toBe(true);
  expect(marcada(3)).toBe(false);
  expect(tree!.root.findAllByType("Text" as any).some((text) => text.props.children === "Falha simulada ao salvar")).toBe(true);
  await marcar(4);
  expect(m.salvar).toHaveBeenLastCalledWith({ semanas: [1, 2, 4] });
});

it("oculta as semanas da acessibilidade e desmonta o formulário de datas ao sair da sub-aba", async () => {
  await montar();
  await aba("Disponibilidade");
  expect(tree!.root.findAllByType("Disponibilidade" as any)).toHaveLength(1);
  await aba("Escalas");
  expect(tree!.root.findAllByType("Disponibilidade" as any)).toHaveLength(0);
  const painelOculto = tree!.root.findAllByProps({ importantForAccessibility: "no-hide-descendants" })
    .find((node) => node.findAllByProps({ accessibilityLabel: "1ª semana" }).length > 0);
  expect(painelOculto).toBeDefined();
  expect(painelOculto!.props.accessibilityElementsHidden).toBe(true);
  expect(painelOculto!.props.style).toMatchObject({ display: "none" });
  await aba("Disponibilidade");
  expect(semana(1).props.accessibilityState.checked).toBe(true);
});
