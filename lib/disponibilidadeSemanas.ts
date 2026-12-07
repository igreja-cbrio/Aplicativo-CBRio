/**
 * Disponibilidade DECLARADA na aba Servir · semanas × cultos (09/11/2026).
 *
 * Pedido do Marcos: o voluntário marca em QUAIS SEMANAS do mês pode ser escalado
 * — várias (1 e 3, 2 e 4…), incluindo a 5ª. "Semana N" é a N-ésima vez daquele
 * dia no mês: sábado + 2 = o 2º sábado. Os CULTOS são por time ("Meus times").
 *
 * ⚠️ Quem decide o que vale é o SERVIDOR (`utils/disponibilidadeDeclarada` no
 * ERP): fora do que a pessoa marcou o preenchimento automático não escala, e
 * na escala à mão ela aparece no fim, com aviso. Aqui só se normaliza o que
 * chega e se monta a escolha — régua pura, no portão.
 * ⚠️ Nada marcado = disponível pra tudo.
 * ⚠️ (03/12/2026 · Servir Fase 5) A tela mostra o que o SERVIDOR devolveu, não
 * a escolha local: marcar as 5 ficava aceso até fechar o app e voltava vazio
 * (o servidor guardava "tudo" como vazio; agora guarda as 5). E o toque vai
 * sozinho (`corpoDoToque`): mandar a lista inteira da memória da tela regravava
 * por cima do que a pessoa tinha acabado de marcar em outra tela.
 */

import { horaCurta } from "./escalaHorario";

export const SEMANAS_DO_MES = [1, 2, 3, 4, 5] as const;

/** Lista de semanas 1..5, sem repetição, em ordem. Cai na coluna antiga (1 valor). */
export function normalizarSemanas(lista: unknown, legado?: unknown): number[] {
  const nums = (Array.isArray(lista) ? lista : [])
    .map((x) => (typeof x === "number" ? x : typeof x === "string" && x.trim() ? Number(x) : NaN))
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 5);
  if (nums.length) return [...new Set(nums)].sort((a, b) => a - b);
  const n = typeof legado === "number" ? legado : typeof legado === "string" && legado.trim() ? Number(legado) : NaN;
  return Number.isInteger(n) && n >= 1 && n <= 5 ? [n] : [];
}

/** Liga/desliga um item, mantendo números em ordem. */
export function alternar<T extends number | string>(lista: T[], item: T): T[] {
  const tem = lista.includes(item);
  const nova = tem ? lista.filter((x) => x !== item) : [...lista, item];
  return typeof item === "number"
    ? ([...nova] as number[]).sort((a, b) => a - b) as T[]
    : nova;
}

/**
 * O corpo do PATCH de UM toque. `alternar` é o que vale no servidor novo (ele
 * aplica sobre o que está gravado); `semanas` vai junto só para o servidor
 * antigo, que não conhece `alternar`.
 */
export function corpoDoToque(naTela: number[], semana: number): {
  alternar: { semana: number; marcada: boolean };
  semanas: number[];
} {
  const marcada = !naTela.includes(semana);
  return { alternar: { semana, marcada }, semanas: alternar(naTela, semana) };
}

/**
 * As semanas que ficaram GRAVADAS, pela resposta do PATCH. Resposta sem o campo
 * (servidor antigo, corpo inesperado) cai no que a tela calculou.
 */
export function semanasDaResposta(resposta: unknown, calculado: number[]): number[] {
  if (!resposta || typeof resposta !== "object") return calculado;
  const r = resposta as { rodizio_semanas?: unknown; rodizio_semana?: unknown };
  if (!("rodizio_semanas" in r)) return calculado;
  return normalizarSemanas(r.rodizio_semanas, r.rodizio_semana);
}

function _diaMes(iso: unknown): string {
  const m = typeof iso === "string" ? iso.match(/^(\d{4})-(\d{2})-(\d{2})/) : null;
  return m ? `${m[3]}/${m[2]}` : "";
}

/**
 * "06/12 a 13/12 · viagem" · um dia só não repete a data; sem motivo, só as datas.
 * Bloqueio de UM horário (07/12/2026) leva a hora: "13/12 · 9:30 · aula" — sem
 * ela, o supervisor lia o dia inteiro.
 */
export function rotuloDoBloqueio(b: { unavailable_from?: unknown; unavailable_to?: unknown; reason?: unknown; horario?: unknown }): string {
  const de = _diaMes(b.unavailable_from);
  const ate = _diaMes(b.unavailable_to);
  const datas = de && ate && de !== ate ? `${de} a ${ate}` : de || ate;
  const hora = typeof b.horario === "string" && b.horario ? horaCurta(b.horario) : "";
  const base = hora ? `${datas} · ${hora}` : datas;
  const motivo = typeof b.reason === "string" ? b.reason.trim() : "";
  return motivo ? `${base} · ${motivo}` : base;
}

/**
 * A prop que chega do `GET /me` logo depois de um toque pode ser de uma leitura
 * que saiu ANTES do toque: adotá-la apagava na tela uma semana que estava
 * gravada (revisão de 03/12/2026). Por alguns segundos depois de salvar, quem
 * manda é a resposta do próprio salvar.
 */
export const JANELA_PROP_VELHA_MS = 15000;
export function propPodeSerVelha(salvoEmMs: number | null, agoraMs: number): boolean {
  return salvoEmMs !== null && agoraMs - salvoEmMs >= 0 && agoraMs - salvoEmMs < JANELA_PROP_VELHA_MS;
}

/** Motivo da data bloqueada: no máximo 3 palavras e 30 letras (espelho do servidor). */
export const MOTIVO_MAX_PALAVRAS = 3;
export const MOTIVO_MAX_LETRAS = 30;

/** Enquanto a pessoa digita: deixa terminar a 3ª palavra e não começa a 4ª. */
export function aoDigitarMotivo(texto: string): string {
  const limpo = String(texto ?? "").replace(/\s+/g, " ").replace(/^ /, "");
  const palavras = limpo.split(" ").filter(Boolean);
  const terminaEmEspaco = limpo.endsWith(" ");
  const corte = palavras.slice(0, MOTIVO_MAX_PALAVRAS).join(" ");
  const comEspaco = terminaEmEspaco && palavras.length < MOTIVO_MAX_PALAVRAS ? `${corte} ` : corte;
  return comEspaco.slice(0, MOTIVO_MAX_LETRAS);
}

export type CultoOpcao = { id: string; name: string; recurrence_day: number | null; recurrence_time: string | null };

/** Catálogo de cultos que o servidor mandou (usado em "Meus times"). Não-lista ⇒ `null`. */
export function normalizarCultosOpcoes(v: unknown): CultoOpcao[] | null {
  if (!Array.isArray(v)) return null;
  return v
    .filter((o) => o && typeof o === "object" && (o as { id?: unknown }).id)
    .map((o) => {
      const r = o as Record<string, unknown>;
      return {
        id: String(r.id),
        name: typeof r.name === "string" ? r.name : "",
        recurrence_day: typeof r.recurrence_day === "number" ? r.recurrence_day : null,
        recurrence_time: typeof r.recurrence_time === "string" ? r.recurrence_time : null,
      };
    });
}
