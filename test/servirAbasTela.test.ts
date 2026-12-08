import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const ME_INTEGRADO = { inscricao: null, voluntario_ativo: true, rodizio_semanas: [1] };
const m = vi.hoisted(() => ({
  salvar: vi.fn(),
  get: vi.fn(),
  post: vi.fn(),
  push: vi.fn(),
  track: vi.fn(),
  escalas: [] as Record<string, unknown>[],
  t: (texto: string) => texto,
  membro: { membroId: "membro-teste", nome: "Teste", telefone: "", email: "", cpf: "", whatsappOptin: true },
  me: { inscricao: null, voluntario_ativo: true, rodizio_semanas: [1] } as Record<string, unknown>,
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
vi.mock("expo-router", async () => {
  const react = await import("react");
  return { useRouter: () => ({ push: m.push }), useFocusEffect: (callback: () => void) => react.useEffect(callback, [callback]) };
});
vi.mock("@/lib/telemetria", () => ({ trackEvento: m.track }));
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
  m.post.mockReset().mockResolvedValue({ ok: true });
  m.push.mockReset();
  m.track.mockReset();
  m.me = { ...ME_INTEGRADO };
  m.escalas = [];
  m.get.mockReset().mockImplementation((path: string) => Promise.resolve(
    path === "/app/voluntariado/escalas"
      ? { escalas: m.escalas, historico: [], vol_profile_id: "perfil-teste" }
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
  expect(m.salvar).toHaveBeenLastCalledWith(expect.objectContaining({ semanas: [1, 2] }));
  expect(m.salvar).toHaveBeenLastCalledWith(expect.objectContaining({ alternar: { semana: 2, marcada: true } }));

  await aba("Escalas");
  await aba("Disponibilidade");
  expect(marcada(2)).toBe(true);
  await marcar(3);
  expect(m.salvar).toHaveBeenLastCalledWith(expect.objectContaining({ semanas: [1, 2, 3] }));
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
  expect(m.salvar).toHaveBeenLastCalledWith(expect.objectContaining({ semanas: [1, 2, 3] }));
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
  expect(m.salvar).toHaveBeenLastCalledWith(expect.objectContaining({ semanas: [1, 2, 4] }));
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

function escalasPendentes(quantidade: number) {
  return Array.from({ length: quantidade }, (_, i) => ({
    id: `escala-${i + 1}`, team_name: "Recepção", position_name: "Acolher",
    confirmation_status: "pending",
    service: { name: `Culto futuro ${i + 1}`, scheduled_at: `2099-12-${String(i + 1).padStart(2, "0")}T12:00:00Z` },
  }));
}
const resumoPendencias = (quantidade: number) => tree!.root.findByProps({
  accessibilityLabel: `${quantidade === 1 ? "Aguarda você" : "Aguardam você"} — ${quantidade}`,
});
async function alternarPendencias(quantidade: number) {
  await act(async () => resumoPendencias(quantidade).props.onPress());
}
const botoesComTexto = (texto: string) => tree!.root.findAllByType("Pressable" as any)
  .filter((node) => node.findAllByType("Text" as any).some((text) => text.props.children === texto));
const cartaoCulto = (nome: string) => tree!.root.findByProps({ children: nome }).parent!.parent!;
const acaoDoCulto = (nome: string, texto: string) => cartaoCulto(nome).findAllByType("Pressable" as any)
  .find((node) => node.findAllByType("Text" as any).some((text) => text.props.children === texto))!;

it("agrupa muitas pendências recolhidas, conta somente as que esperam resposta e abre todas com um toque", async () => {
  m.escalas = [
    ...escalasPendentes(12),
    { ...escalasPendentes(1)[0], id: "confirmada", confirmation_status: "confirmed" },
    { ...escalasPendentes(1)[0], id: "passada", service: { name: "Culto passado", scheduled_at: "2000-01-01T12:00:00Z" } },
  ];
  await montar();
  expect(resumoPendencias(12).props.accessibilityState.expanded).toBe(false);
  expect(botoesComTexto("Confirmar")).toHaveLength(0);
  expect(tree!.root.findAllByProps({ accessibilityRole: "tab" })).toHaveLength(3);
  await alternarPendencias(12);
  expect(resumoPendencias(12).props.accessibilityState.expanded).toBe(true);
  expect(botoesComTexto("Confirmar")).toHaveLength(12);
  await alternarPendencias(12);
  expect(botoesComTexto("Confirmar")).toHaveLength(0);
  await aba("Meus times");
  expect(resumoPendencias(12).props.accessibilityState.expanded).toBe(false);
});

it("atualiza a contagem ao confirmar ou recusar e mantém as ações individuais na aba Escalas", async () => {
  m.escalas = escalasPendentes(2);
  await montar();
  await alternarPendencias(2);
  await act(async () => { await acaoDoCulto("Culto futuro 1", "Confirmar").props.onPress(); });
  expect(m.post).toHaveBeenLastCalledWith("/app/voluntariado/escalas/escala-1/responder", { status: "confirmed" });
  expect(resumoPendencias(1).props.accessibilityState.expanded).toBe(true);
  expect(botoesComTexto("Confirmar")).toHaveLength(1);
  expect(acaoDoCulto("Culto futuro 1", "Recusar")).toBeDefined();

  await act(async () => acaoDoCulto("Culto futuro 2", "Recusar").props.onPress());
  expect(tree!.root.findByType("Modal" as any).props.visible).toBe(true);
  await act(async () => { await botoesComTexto("Viagem")[0].props.onPress(); });
  expect(m.post).toHaveBeenLastCalledWith("/app/voluntariado/escalas/escala-2/responder", { status: "declined", motivo: "Viagem" });
  expect(tree!.root.findByType("Modal" as any).props.visible).toBe(false);
  expect(tree!.root.findAllByType("Pressable" as any).filter((node) => /^Aguard(a|am) você —/.test(node.props.accessibilityLabel || ""))).toHaveLength(0);
  expect(botoesComTexto("Confirmar")).toHaveLength(0);
  expect(acaoDoCulto("Culto futuro 2", "Recusada")).toBeDefined();
  await act(async () => { await acaoDoCulto("Culto futuro 2", "Recusada").props.onPress(); });
  expect(m.post).toHaveBeenLastCalledWith("/app/voluntariado/escalas/escala-2/responder", { status: "confirmed" });
});

it("mantém envio e contagem corretos quando as pendências são recolhidas durante a confirmação", async () => {
  m.escalas = escalasPendentes(2);
  let concluir!: () => void;
  m.post.mockReturnValueOnce(new Promise<void>((resolve) => { concluir = resolve; }));
  await montar();
  await alternarPendencias(2);
  await act(async () => { void acaoDoCulto("Culto futuro 1", "Confirmar").props.onPress(); });
  await alternarPendencias(2);
  expect(resumoPendencias(2).props.accessibilityState.expanded).toBe(false);
  await alternarPendencias(2);
  expect(acaoDoCulto("Culto futuro 1", "...").props.disabled).toBe(true);
  await act(async () => concluir());
  expect(resumoPendencias(1).props.accessibilityState.expanded).toBe(true);
  expect(acaoDoCulto("Culto futuro 2", "Confirmar").props.disabled).toBe(false);
});

it("falha ao confirmar mantém a pendência contada e disponível para tentar de novo", async () => {
  m.escalas = escalasPendentes(1);
  m.post.mockRejectedValueOnce(new Error("Falha simulada"));
  await montar();
  await alternarPendencias(1);
  await act(async () => { await acaoDoCulto("Culto futuro 1", "Confirmar").props.onPress(); });
  expect(resumoPendencias(1).props.accessibilityState.expanded).toBe(true);
  expect(acaoDoCulto("Culto futuro 1", "Confirmar").props.disabled).toBe(false);
  await alternarPendencias(1);
  await alternarPendencias(1);
  expect(acaoDoCulto("Culto futuro 1", "Recusar")).toBeDefined();
});

// Atalho "Mostrar meu QR" (08/12/2026): o QR do cartão de membro já vale no
// check-in dos voluntários; o atalho encurta menu → nome → perfil → cartão.
const atalhoQr = () => tree!.root.findAllByProps({ accessibilityLabel: "Mostrar meu QR" })
  .filter((node) => node.type === ("Pressable" as any));

it("quem serve vê o atalho para o QR, e ele abre o cartão com origem no Servir", async () => {
  await montar();
  expect(atalhoQr()).toHaveLength(1);
  await act(async () => atalhoQr()[0].props.onPress());
  // Sem `origem: "servir"` a seta do cartão subiria para o Meu perfil.
  expect(m.push).toHaveBeenCalledWith({ pathname: "/cartoes", params: { origem: "servir" } });
  expect(m.track).toHaveBeenCalledWith("servir_qr_atalho");
});

it("o que pede resposta continua no topo: o atalho vem depois de \"Aguarda você\" e antes das abas", async () => {
  m.escalas = escalasPendentes(1);
  await montar();
  const ordem = tree!.root.findAll((node) => typeof node.type === "string" && typeof node.props.accessibilityLabel === "string")
    .map((node) => node.props.accessibilityLabel as string);
  const pendencias = ordem.indexOf("Aguarda você — 1");
  const atalho = ordem.indexOf("Mostrar meu QR");
  const primeiraAba = ordem.indexOf("Escalas");
  expect(pendencias).toBeGreaterThanOrEqual(0);
  expect(atalho).toBeGreaterThan(pendencias);
  expect(primeiraAba).toBeGreaterThan(atalho);
});

it("quem ainda não serve não vê o atalho (o leitor da equipe recusa o QR de quem não é voluntário ativo)", async () => {
  for (const me of [
    { inscricao: { status: "inscrito" }, voluntario_ativo: false },
    { inscricao: { status: "enviado_ministerio", area: "Recepção" }, voluntario_ativo: false },
    { inscricao: null, voluntario_ativo: false },
  ]) {
    m.me = me;
    await montar();
    expect(atalhoQr(), JSON.stringify(me)).toHaveLength(0);
    await act(async () => tree!.unmount());
    tree = undefined;
  }
});
