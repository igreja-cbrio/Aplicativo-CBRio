// Turno de preferência na inscrição do voluntário (07/12/2026): o turno vem
// ANTES das áreas, as áreas só aparecem depois dele, o aviso de "é só
// preferência" aparece ao escolher, e o envio leva `turno_preferencia`.
// Servidor antigo (sem `turnos`) cai no fallback local idêntico.
// Molde de `servirAbasTela.test.ts`.
import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  get: vi.fn(),
  criar: vi.fn(),
  textos: {} as Record<string, unknown>,
  t: (texto: string) => texto,
  membro: { membroId: "membro-teste", nome: "Pessoa Teste", telefone: "21999990000", email: "", cpf: "", whatsappOptin: true },
  me: { inscricao: null, voluntario_ativo: false } as Record<string, unknown>,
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
// A tela registra o toque no atalho do QR; o módulo real puxa o expo-modules-core.
vi.mock("@/lib/telemetria", () => ({ trackEvento: vi.fn() }));
vi.mock("expo-router", async () => {
  const react = await import("react");
  return { useRouter: () => ({ push: vi.fn() }), useFocusEffect: (callback: () => void) => react.useEffect(callback, [callback]) };
});
vi.mock("@/lib/api", () => ({
  apiGet: m.get, apiPost: vi.fn(), salvarDisponibilidade: vi.fn(),
  criarInscricaoApi: m.criar,
  getVoluntariadoOpcoes: () => Promise.resolve([
    { label: "Louvor", area_canonica: "louvor", exige_dados_menor: false, aviso_titulo: null, aviso_texto: null, ministerio: "louvor" },
    { label: "Recepção", area_canonica: "recepcao", exige_dados_menor: false, aviso_titulo: null, aviso_texto: null, ministerio: "integracao" },
  ]),
  getSupervisorInfo: () => Promise.resolve({ supervisor: false }), getEscalaServicos: vi.fn(),
}));

import Tela from "../app/(app)/(principal)/voluntariado";
import { AVISO_TURNO } from "../lib/volTurno";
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

it("o turno vem antes: sem turno não há área; ao escolher aparece o aviso e as áreas", async () => {
  await montar();
  expect(radios().map((r) => r.props.accessibilityLabel)).toEqual(["Manhã", "Noite"]);
  expect(temTexto("Escolha primeiro o turno de preferência para ver as áreas.")).toBe(true);
  expect(chip("Louvor")).toBeUndefined();
  expect(temTexto(AVISO_TURNO)).toBe(false);

  // Enviar sem turno: recusa com a mensagem do turno, sem chamar o servidor.
  await enviar();
  expect(temTexto("Escolha o turno de preferência aos domingos.")).toBe(true);
  expect(m.criar).not.toHaveBeenCalled();

  await act(async () => radios()[1].props.onPress());
  expect(radios()[1].props.accessibilityState.checked).toBe(true);
  expect(temTexto(AVISO_TURNO)).toBe(true);
  expect(chip("Louvor")).toBeDefined();
  expect(temTexto("Escolha primeiro o turno de preferência para ver as áreas.")).toBe(false);

  await act(async () => chip("Louvor")!.props.onPress());
  await enviar();
  expect(m.criar).toHaveBeenCalledTimes(1);
  expect(m.criar.mock.calls[0][0]).toMatchObject({ areas: ["Louvor"], turno_preferencia: "noite" });
});

it("catálogo e aviso do servidor mandam; entrada fora do vocabulário é descartada", async () => {
  m.textos = {
    turnos: [
      { valor: "manha", rotulo: "Manhã (servidor)", detalhe: "9h30 e 11h30" },
      { valor: "tarde", rotulo: "Tarde", detalhe: "não existe" },
    ],
    aviso_turno: "Aviso vindo do servidor.",
  };
  await montar();
  expect(radios().map((r) => r.props.accessibilityLabel)).toEqual(["Manhã (servidor)"]);
  await act(async () => radios()[0].props.onPress());
  expect(temTexto("Aviso vindo do servidor.")).toBe(true);
  await act(async () => chip("Recepção")!.props.onPress());
  await enviar();
  expect(m.criar.mock.calls[0][0]).toMatchObject({ areas: ["Recepção"], turno_preferencia: "manha" });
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
