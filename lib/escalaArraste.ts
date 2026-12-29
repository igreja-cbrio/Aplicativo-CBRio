// ============================================================================
// MONTAR ESCALA · a conta do arrastar e soltar com UMA rolagem só (29/12/2026)
//
// Até aqui o topo da tela (tipo de culto, datas, resumo, horários, barra de
// times, dica) era fixo e cada time tinha a sua rolagem. Com letra grande num
// Android pequeno sobrava UMA linha de escala, coberta pelo botão "Adicionar"
// (vídeo de uma voluntária do Kids, 28/12). Pedido do Marcos: o topo rola junto
// e só a barra de times fica presa.
//
// Com uma rolagem só, "onde o dedo está" deixa de ser medido na tela e passa a
// ser CALCULADO: a barra presa é movida por animação nativa, e medir a posição
// dela na janela devolve o lugar de antes de prender. As quatro medidas que a
// conta usa não dependem disso:
//   · `rolagemTopo`: Y, na janela, de onde a rolagem começa (ela não se mexe);
//   · `scrollY`: quanto já rolou;
//   · `barraY`/`barraH`: a barra DENTRO do conteúdo (= altura do que vem antes);
//   · `paginaY`: o carrossel dentro do conteúdo.
// A rolagem fica travada durante o arraste, então nada disso muda no meio.
//
// Régua PURA (regra do repo: conta nova vive em `lib/`, com teste e mutante).
// ============================================================================

export type AlvoArraste = { tipo: "time"; chave: string } | { tipo: "posicao"; time: string; chave: string };

export const mesmoAlvo = (a: AlvoArraste | null, b: AlvoArraste | null): boolean =>
  a === b || (!!a && !!b && a.tipo === b.tipo && a.chave === b.chave
    && (a.tipo !== "posicao" || b.tipo !== "posicao" || a.time === b.time));

export type GeometriaArraste = {
  /** X, na janela, da borda esquerda da rolagem (0, fora área segura lateral). */
  rolagemX: number;
  /** Y, na janela, do topo da rolagem vertical. */
  rolagemTopo: number;
  /** Quanto a rolagem vertical já desceu. */
  scrollY: number;
  /** Y da barra de times dentro do conteúdo (a altura de tudo que vem antes dela). */
  barraY: number;
  /** Altura da barra de times. 0 = ainda não medida (não é alvo). */
  barraH: number;
  /** Quanto a barra de times já rolou para o lado. */
  barraScrollX: number;
  /** Y do carrossel dentro do conteúdo. */
  paginaY: number;
};

type Faixa = { x: number; w: number };
type Bloco = { y: number; h: number };

/**
 * Y da barra de times na janela. Enquanto não chegou ao topo ela anda com o
 * conteúdo; depois fica presa no topo da rolagem e não sobe mais.
 */
export function topoDaBarra(g: Pick<GeometriaArraste, "rolagemTopo" | "scrollY" | "barraY">): number {
  return g.rolagemTopo + Math.max(0, g.barraY - g.scrollY);
}

/** Y do carrossel na janela (pode ficar acima da barra presa: ela cobre esse pedaço). */
export function topoDaPagina(g: Pick<GeometriaArraste, "rolagemTopo" | "scrollY" | "paginaY">): number {
  return g.rolagemTopo + g.paginaY - g.scrollY;
}

/**
 * O que está embaixo do dedo: um time da barra, uma função do time aberto ou nada.
 *
 * ⚠️ A barra vem PRIMEIRO: presa no topo, ela fica por cima das funções que
 * rolaram para baixo dela. Sem isso soltar o nome na barra gravaria a pessoa
 * numa função que nem aparece.
 *
 * @param chips     posição de cada chip dentro da barra (x no conteúdo dela)
 * @param posicoes  blocos de função do time aberto, com y a partir do cartão
 * @param cartaoY   y do cartão do time dentro da página do carrossel
 */
export function alvoNoPonto(
  absX: number, absY: number, g: GeometriaArraste,
  chips: Record<string, Faixa>, timeAberto: string | null,
  posicoes: Record<string, Bloco> | undefined, cartaoY = 0,
): AlvoArraste | null {
  if (absY < g.rolagemTopo) return null;   // em cima do cabeçalho da tela
  const barraTopo = topoDaBarra(g);
  if (g.barraH > 0 && absY >= barraTopo && absY <= barraTopo + g.barraH) {
    const contentX = absX - g.rolagemX + g.barraScrollX;
    for (const [chave, z] of Object.entries(chips)) {
      if (contentX >= z.x && contentX <= z.x + z.w) return { tipo: "time", chave };
    }
    return null;
  }
  if (!timeAberto) return null;
  const contentY = absY - topoDaPagina(g) - cartaoY;
  for (const [chave, z] of Object.entries(posicoes || {})) {
    if (contentY >= z.y && contentY <= z.y + z.h) return { tipo: "posicao", time: timeAberto, chave };
  }
  return null;
}

/**
 * Altura do carrossel = a do time ABERTO. Um carrossel horizontal fica da altura
 * da página mais alta: sem isto, o time de 3 pessoas rolaria um vazio do tamanho
 * do time de 40. `undefined` = ainda não medido (deixa a altura natural).
 * O mínimo garante área para deslizar de um time ao outro mesmo num time vazio.
 */
export function alturaDoCarrossel(alturas: Record<string, number>, timeAberto: string | null | undefined, minimo: number): number | undefined {
  const h = timeAberto ? alturas[timeAberto] : undefined;
  if (!(typeof h === "number" && h > 0)) return undefined;
  return Math.max(Math.ceil(h), minimo);
}

/**
 * Ao trocar de time com a barra já presa, a lista volta ao começo do time novo
 * (logo abaixo da barra). Antes de prender não mexe em nada: `null`.
 */
export function rolagemAoTrocarDeTime(scrollY: number, barraY: number): number | null {
  return scrollY > barraY ? Math.max(0, Math.round(barraY)) : null;
}
