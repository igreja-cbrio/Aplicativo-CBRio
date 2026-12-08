// Tela da equipe de inclusão do Kids (07/12/2026): 403 e erro viram MENSAGEM,
// nunca lista vazia; o culto do aviso vem primeiro; a ficha abre ao tocar.
import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  get: vi.fn(),
  params: {} as Record<string, string>,
  t: (texto: string) => texto,
  colors: { text: "black", textMuted: "gray", brandMid: "blue", primary: "blue", success: "green", warning: "orange", danger: "red", background: "white", surface: "white", surfaceAlt: "white", border: "gray", glassBorder: "gray" },
}));

vi.mock("react-native", () => ({
  View: "View", Pressable: "Pressable", Image: "Image", ActivityIndicator: "ActivityIndicator",
  StyleSheet: { create: (s: unknown) => s },
}));
vi.mock("@/components/ui/Typography", () => ({ Text: "Text" }));
vi.mock("@/components/navigation/DockContent", () => ({ ScrollView: "ScrollView", Modal: "Modal" }));
vi.mock("@/components/anim/Skeleton", () => ({ SkeletonLista: "SkeletonLista" }));
vi.mock("@expo/vector-icons", () => ({ Ionicons: "Ionicons" }));
vi.mock("react-native-safe-area-context", () => ({ SafeAreaView: "SafeAreaView" }));
vi.mock("@/contexts/ThemeContext", () => ({ useColors: () => m.colors }));
vi.mock("@/lib/i18n", () => ({ useT: () => m.t }));
vi.mock("@/lib/hierarquia", () => ({ subirUmNivel: vi.fn() }));
vi.mock("@/lib/api", () => ({ apiGet: m.get }));
vi.mock("expo-router", async () => {
  const react = await import("react");
  return {
    Stack: { Screen: () => null },
    useLocalSearchParams: () => m.params,
    useFocusEffect: (callback: () => void) => react.useEffect(callback, [callback]),
  };
});

import Tela from "../app/(app)/(principal)/kids-inclusao";

const C1 = "00000000-0000-4000-8000-0000000000c1";
const C2 = "00000000-0000-4000-8000-0000000000c2";
const erro = (status: number, message: string) => Object.assign(new Error(message), { status });

let tree: ReactTestRenderer | undefined;

beforeEach(() => {
  vi.stubGlobal("React", React);
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  m.params = {};
  m.get.mockReset();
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

it("403 mostra a mensagem do servidor, nunca 'ninguém confirmou'", async () => {
  m.get.mockRejectedValue(erro(403, "Esta área é da equipe de inclusão do Kids."));
  await montar();
  expect(textos()).toContain("Esta área é da equipe de inclusão do Kids.");
  expect(textos()).not.toContain("Nenhuma família confirmou ainda para os próximos cultos.");
});

it("403 sem mensagem e resposta sem `cultos` também viram mensagem", async () => {
  m.get.mockRejectedValue(erro(403, "Erro 403"));
  await montar();
  expect(textos()).toContain("Esta área é da equipe de inclusão do Kids.");
  await act(async () => tree!.unmount());

  m.get.mockResolvedValue({ base: {} });
  await montar();
  expect(textos()).toContain("Resposta inesperada do servidor.");
  expect(textos()).not.toContain("Nenhuma família confirmou ainda para os próximos cultos.");
});

it("lista por culto com o do aviso primeiro, e a ficha abre ao tocar", async () => {
  m.params = { culto_id: C2 };
  m.get.mockImplementation((path: string) => {
    if (path === "/app/kids/inclusao") {
      return Promise.resolve({
        cultos: [
          { id: C1, nome: "Culto da manhã", data: "2026-12-13", hora: "09:30", rotulo: "Dom 13/12, 9h30", confirmacoes: [] },
          { id: C2, nome: "Culto da noite", data: "2026-12-13", hora: "19:00", rotulo: "Dom 13/12, 19h", confirmacoes: [
            { aviso_id: "a1", crianca_id: "k1", nome: "Laura Souza", primeiro_nome: "Laura", condicoes: { tem_espectro: true } },
          ] },
        ],
        base: { criancas_inclusao_ativas: 4 },
      });
    }
    return Promise.resolve({ item: { aviso_id: "a1", crianca_id: "k1", nome: "Laura Souza", necessidades_especiais: "Fone abafador", condicoes: { tem_espectro: true }, responsavel_primeiro_nome: "Ana", parentesco: "mae" } });
  });
  await montar();
  const todos = textos();
  expect(todos.indexOf("Culto da noite")).toBeLessThan(todos.indexOf("Culto da manhã"));
  expect(todos).toContain("Nenhuma família confirmou ainda para este culto.");
  expect(todos).toContain("Espectro autista");

  const item = tree!.root.findAllByProps({ accessibilityLabel: "Ver ficha de Laura" }).find((n) => typeof n.type === "string");
  await act(async () => { await item!.props.onPress(); });
  expect(m.get).toHaveBeenLastCalledWith(`/app/kids/inclusao/crianca/k1?culto_id=${C2}`);
  expect(textos()).toContain("Fone abafador");
  // O servidor manda o slug cru (`mae`); a ficha mostra o rótulo, como a tela do ERP.
  expect(textos()).toContain("Ana (mãe)");
});

it("⚠️ resposta atrasada de uma ficha anterior nunca aparece na ficha de outra criança", async () => {
  let soltarLaura: (v: unknown) => void = () => {};
  m.get.mockImplementation((path: string) => {
    if (path === "/app/kids/inclusao") {
      return Promise.resolve({
        cultos: [{ id: C1, nome: "Culto da manhã", data: "2026-12-13", hora: "09:30", confirmacoes: [
          { aviso_id: "a1", crianca_id: "k1", nome: "Laura Souza", primeiro_nome: "Laura", condicoes: { tem_espectro: true } },
          { aviso_id: "a2", crianca_id: "k2", nome: "Bruno Lima", primeiro_nome: "Bruno", condicoes: { tem_limitacao_fisica: true } },
        ] }],
        base: { criancas_inclusao_ativas: 2 },
      });
    }
    if (path.startsWith("/app/kids/inclusao/crianca/k1")) return new Promise((r) => { soltarLaura = r; });
    return Promise.resolve({ item: { aviso_id: "a2", crianca_id: "k2", nome: "Bruno Lima", necessidades_especiais: "Cadeira de rodas", condicoes: { tem_limitacao_fisica: true } } });
  });
  await montar();
  const tocar = async (nome: string) => {
    const alvo = tree!.root.findAllByProps({ accessibilityLabel: `Ver ficha de ${nome}` }).find((n) => typeof n.type === "string");
    await act(async () => { alvo!.props.onPress(); });
  };
  await tocar("Laura");          // rede lenta: a ficha da Laura ainda não voltou
  await tocar("Bruno");          // tocou em outra criança
  expect(textos()).toContain("Cadeira de rodas");
  await act(async () => {
    soltarLaura({ item: { aviso_id: "a1", crianca_id: "k1", nome: "Laura Souza", necessidades_especiais: "Fone abafador", condicoes: { tem_espectro: true } } });
  });
  expect(textos()).toContain("Cadeira de rodas");
  expect(textos()).not.toContain("Fone abafador");
});
