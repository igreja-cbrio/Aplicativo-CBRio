import React from "react";
import { act, create, type ReactTestInstance, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({
  t: (texto: string) => texto,
  colors: { surface: "#fff", text: "#111", textMuted: "#777", primary: "#137", brandMid: "#246", glassBorder: "#ddd" },
}));

vi.mock("react-native", () => ({
  View: "View", Pressable: "Pressable", StyleSheet: { create: (styles: unknown) => styles },
}));
vi.mock("@/components/navigation/DockContent", () => ({ Modal: "Modal" }));
vi.mock("@/components/ui/Typography", () => ({ Text: "Text" }));
vi.mock("@expo/vector-icons", () => ({ Ionicons: "Ionicons" }));
vi.mock("@/contexts/ThemeContext", () => ({ useColors: () => mock.colors }));
vi.mock("@/lib/i18n", () => ({ useT: () => mock.t }));

import { CalendarioBR } from "../components/ui/CalendarioBR";

let tree: ReactTestRenderer | undefined;
const escolher = vi.fn();
const fechar = vi.fn();
const pad = (n: number) => String(n).padStart(2, "0");

beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  escolher.mockReset();
  fechar.mockReset();
});

afterEach(async () => {
  if (tree) await act(async () => tree!.unmount());
  tree = undefined;
  vi.unstubAllGlobals();
});

async function montar(props: Partial<React.ComponentProps<typeof CalendarioBR>> = {}) {
  if (tree) await act(async () => tree!.unmount());
  await act(async () => {
    tree = create(React.createElement(CalendarioBR, {
      visivel: true, embutido: true, titulo: "Data de teste", hojeISO: "2026-12-02",
      onEscolher: escolher, onFechar: fechar, ...props,
    }));
  });
}

const porRotulo = (rotulo: string) => tree!.root.findByProps({ accessibilityLabel: rotulo });
async function tocar(rotulo: string) {
  const botao = porRotulo(rotulo);
  expect(botao.props.disabled).not.toBe(true);
  await act(async () => botao.props.onPress());
}

function linhasDosDias(): ReactTestInstance[] {
  return tree!.root.findAllByType("View" as any).filter((node) =>
    node.children.length === 7 && node.children.every((child) =>
      typeof child !== "string" && ["View", "Pressable"].includes(child.type as string),
    ) && node.children.some((child) =>
      typeof child !== "string" && /^\d{1,2} \S+ \d{4}$/.test(child.props.accessibilityLabel || ""),
    ),
  );
}

it.each([
  [2026, 1], [2026, 2], [2026, 5], [2026, 8], [2026, 12], [2024, 2],
])("mantém sete colunas e cada dia sob seu dia da semana em %i/%i", async (ano, mes) => {
  await montar({ hojeISO: `${ano}-${pad(mes)}-01` });
  const linhas = linhasDosDias();
  const diasNoMes = new Date(ano, mes, 0).getDate();
  const primeiroDia = new Date(ano, mes - 1, 1).getDay();
  expect(linhas).toHaveLength(Math.ceil((primeiroDia + diasNoMes) / 7));
  const vistos: number[] = [];
  for (const linha of linhas) {
    expect(linha.props.style.flexDirection).toBe("row");
    expect(linha.props.style.flexWrap).not.toBe("wrap");
    linha.children.forEach((child, coluna) => {
      if (typeof child === "string") throw new Error("Semana deve conter células");
      expect(child.props.style.flex).toBe(1);
      const match = /^(\d{1,2}) \S+ \d{4}$/.exec(child.props.accessibilityLabel || "");
      if (!match) return;
      const dia = Number(match[1]);
      vistos.push(dia);
      expect(new Date(ano, mes - 1, dia).getDay()).toBe(coluna);
    });
  }
  expect(vistos).toEqual(Array.from({ length: diasNoMes }, (_, i) => i + 1));
});

it("preserva seleção, limites inclusivos e dias bloqueados", async () => {
  await montar({ valor: "15/12/2026", minimoISO: "2026-12-10", maximoISO: "2026-12-20", bloqueadasISO: ["2026-12-12"] });
  for (const dia of [1, 9, 12, 21, 31]) {
    expect(porRotulo(`${dia} Dezembro 2026`).props.disabled).toBe(true);
    expect(porRotulo(`${dia} Dezembro 2026`).props.accessibilityState.disabled).toBe(true);
  }
  expect(porRotulo("15 Dezembro 2026").props.accessibilityState.selected).toBe(true);
  await tocar("10 Dezembro 2026");
  expect(escolher).toHaveBeenLastCalledWith("10/12/2026");
  await tocar("20 Dezembro 2026");
  expect(escolher).toHaveBeenLastCalledWith("20/12/2026");
  expect(fechar).not.toHaveBeenCalled();
});

it("navega pelos anos limitados e mantém fevereiro bissexto", async () => {
  await montar({ valor: "29/02/2024", minimoISO: "2023-01-01", maximoISO: "2025-12-31" });
  await tocar("Escolher o ano");
  const anos = tree!.root.findAllByProps({ accessibilityRole: "button" })
    .map((node) => node.props.accessibilityLabel).filter((label) => /^\d{4}$/.test(label));
  expect(anos).toEqual(["2023", "2024", "2025"]);
  await tocar("2023");
  expect(tree!.root.findAllByProps({ accessibilityLabel: "29 Fevereiro 2023" })).toHaveLength(0);
  await tocar("Escolher o ano");
  await tocar("2024");
  await tocar("29 Fevereiro 2024");
  expect(escolher).toHaveBeenLastCalledWith("29/02/2024");
});

it("atravessa dezembro e janeiro sem escolher uma data durante a navegação", async () => {
  await montar();
  await tocar("Próximo mês");
  expect(porRotulo("1 Janeiro 2027")).toBeDefined();
  await tocar("Mês anterior");
  expect(porRotulo("1 Dezembro 2026")).toBeDefined();
  expect(escolher).not.toHaveBeenCalled();
});

it("expõe dias separados na acessibilidade sem deixar o cartão fechar o modal", async () => {
  await montar({ embutido: false });
  const dia = porRotulo("2 Dezembro 2026");
  expect(dia.props.accessibilityRole).toBe("button");
  const containers = tree!.root.findAllByType("Pressable" as any).filter((node) =>
    !node.props.accessibilityLabel && node.findAllByProps({ accessibilityLabel: "2 Dezembro 2026" }).length > 0,
  );
  expect(containers).toHaveLength(2);
  for (const container of containers) expect(container.props.accessible).toBe(false);
  expect(dia.props.accessible).toBe(true);
  const cartao = containers.find((node) => node.props.style.maxWidth === 360)!;
  await act(async () => cartao.props.onPress());
  expect(fechar).not.toHaveBeenCalled();
  const fundo = containers.find((node) => node !== cartao)!;
  await act(async () => fundo.props.onPress());
  expect(fechar).toHaveBeenCalledOnce();
});

it("modo embutido não abre outro modal e desaparece quando fechado", async () => {
  await montar({ embutido: true, visivel: false });
  expect(tree!.toJSON()).toBeNull();
  await montar({ embutido: true });
  expect(tree!.root.findAllByType("Modal" as any)).toHaveLength(0);
  await tocar("Fechar");
  expect(fechar).toHaveBeenCalledOnce();
});
