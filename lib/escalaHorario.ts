// ============================================================================
// HORÁRIO DENTRO DO CULTO · 9:30 / 11:30 na Montar escala (Servir · Fase 4 ·
// 02/12/2026 · pedido do Marcos: "ver quem está em um, no outro e nos dois,
// como a web já faz")
//
// A manhã de domingo é UM culto com duas celebrações. O horário mora em cada
// linha da escala, e o SERVIDOR é quem diz quais celebrações o culto tem
// (`celebracoes` no `GET /escala/:serviceId`):
//   · `culto_id` preenchido             → só aquela celebração
//   · `culto_id` vazio + `horario_fonte` → as duas
//   · os dois vazios                    → ninguém informou ("sem horário")
//   · `culto_id` que não é deste culto  → "a conferir"
//
// ⚠️ Espelho de `backend/utils/escalaHorario.js` e de
// `src/pages/ministerial/voluntariado/lib/horarioEscala.ts` do ERP. Régua pura,
// no portão, com mutantes. A tela só desenha o que ela devolve.
// ============================================================================

export type Celebracao = { culto_id: string; hora: string; nome?: string | null; tipo_id?: string | null };

/**
 * O horário que a pessoa marcou em "Meus times", quando marcou UM só (só 9:30
 * ou só 11:30). `fora` = a tela está na visão do OUTRO horário. `null` quando
 * ela não restringe, o culto tem um horário só ou o servidor é antigo.
 */
export function horarioMarcado(
  tipoMarcado: string | null | undefined,
  celebracoes: Celebracao[],
  horarioDaTela: string | null | undefined,
): { hora: string; culto_id: string; fora: boolean } | null {
  if (!tipoMarcado || !Array.isArray(celebracoes) || celebracoes.length < 2) return null;
  const c = celebracoes.find((x) => x.tipo_id && String(x.tipo_id) === String(tipoMarcado));
  if (!c) return null;
  const naTela = horarioDaTela && celebracoes.some((x) => x.culto_id === horarioDaTela) ? horarioDaTela : null;
  return { hora: horaCurta(c.hora), culto_id: c.culto_id, fora: !!naTela && naTela !== c.culto_id };
}
export type LinhaComHorario = {
  culto_id?: string | null;
  horario_fonte?: string | null;
  confirmation_status?: string | null;
};
export type EstadoHorario = "unico" | "todos" | "sem_horario" | "a_conferir" | "nao_se_aplica";

const FONTES = ["sistema", "services"];
const ids = (celebracoes: Celebracao[] | null | undefined) => (celebracoes || []).map((c) => String(c.culto_id));

/** O culto tem mais de um horário? Só aí o seletor aparece. */
export function temHorarios(celebracoes: Celebracao[] | null | undefined): boolean {
  return ids(celebracoes).length >= 2;
}

/** Em que estado de horário a linha está. */
export function estadoDoHorario(linha: LinhaComHorario | null | undefined, celebracoes: Celebracao[] | null | undefined): EstadoHorario {
  const lista = ids(celebracoes);
  const culto = linha && linha.culto_id != null ? String(linha.culto_id) : null;
  // Decidido ANTES de contar as celebrações: horário de outro culto é sempre resto a conferir.
  if (culto && !lista.includes(culto)) return "a_conferir";
  if (lista.length < 2) return "nao_se_aplica";
  if (culto) return "unico";
  return linha && FONTES.includes(String(linha.horario_fonte || "")) ? "todos" : "sem_horario";
}

/**
 * A linha aparece na visão do horário `sel`? (`null` = manhã toda.)
 * Na visão de um horário só some quem é SÓ da outra celebração. Quem serve nos
 * dois, quem está sem horário e quem está a conferir aparece sempre: esconder
 * esses faria a pessoa sumir da tela sem ninguém ter dito que ela não vai.
 */
export function apareceNoHorario(linha: LinhaComHorario, celebracoes: Celebracao[] | null | undefined, sel: string | null): boolean {
  if (!sel) return true;
  if (estadoDoHorario(linha, celebracoes) !== "unico") return true;
  return String(linha.culto_id) === String(sel);
}

/**
 * Quantas pessoas servem em cada horário. Quem serve nos dois conta nos dois;
 * quem recusou não conta (mesma régua da vaga). `semHorario` e `aConferir` vão
 * à parte, para o aviso da tela.
 */
export function contarPorHorario(linhas: LinhaComHorario[] | null | undefined, celebracoes: Celebracao[] | null | undefined) {
  const porHorario: Record<string, number> = {};
  for (const id of ids(celebracoes)) porHorario[id] = 0;
  let semHorario = 0;
  let aConferir = 0;
  for (const l of linhas || []) {
    if (!l || l.confirmation_status === "declined") continue;
    const estado = estadoDoHorario(l, celebracoes);
    if (estado === "unico") porHorario[String(l.culto_id)] += 1;
    else if (estado === "todos") for (const id of Object.keys(porHorario)) porHorario[id] += 1;
    else if (estado === "sem_horario") semHorario += 1;
    else if (estado === "a_conferir") aConferir += 1;
  }
  return { porHorario, semHorario, aConferir };
}

/** "09:30" → "9:30" (como se fala). */
export function horaCurta(hora: string | null | undefined): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hora || ""));
  return m ? `${Number(m[1])}:${m[2]}` : String(hora || "");
}

/**
 * O que o selo da pessoa mostra. `null` = culto de um horário só (sem selo).
 * Os textos fixos vêm de quem chama, para passarem pela tradução da tela.
 */
export function rotuloDoHorario(
  linha: LinhaComHorario,
  celebracoes: Celebracao[] | null | undefined,
  textos: { todos: string; semHorario: string; aConferir: string },
): string | null {
  const estado = estadoDoHorario(linha, celebracoes);
  if (estado === "nao_se_aplica") return null;
  if (estado === "todos") return textos.todos;
  if (estado === "sem_horario") return textos.semHorario;
  if (estado === "a_conferir") return textos.aConferir;
  const c = (celebracoes || []).find((x) => String(x.culto_id) === String(linha.culto_id));
  return c ? horaCurta(c.hora) : textos.aConferir;
}

/**
 * O que vai no corpo ao escalar. `undefined` = não afirma nada (a pessoa entra
 * "sem horário"); `null` = os dois; id = só aquele. A escolha vazia NUNCA vira
 * "os dois": seria afirmar o que ninguém disse.
 */
export const HORARIO_TODOS = "todos";

/**
 * Ninguém entra sem horário num culto de dois horários (03/12/2026 · Marcos):
 * sem escolha, a tela pergunta "Selecione o horário dessa pessoa" antes de
 * enviar. "Os dois" (`HORARIO_TODOS`) é escolha e passa. O servidor recusa o
 * mesmo caso (`horario_obrigatorio`).
 */
export function faltaEscolherHorario(escolha: string | null | undefined, celebracoes: Celebracao[]): boolean {
  return temHorarios(celebracoes) && !escolha;
}
export function cultoIdDoPedido(escolha: string | null | undefined, celebracoes: Celebracao[] | null | undefined): string | null | undefined {
  if (!temHorarios(celebracoes) || !escolha) return undefined;
  if (escolha === HORARIO_TODOS) return null;
  return ids(celebracoes).includes(String(escolha)) ? String(escolha) : undefined;
}

// ============================================================================
// BLOQUEIO POR HORÁRIO (07/12/2026 · pedido do Matheus)
//
// O voluntário pode bloquear UM horário do dia (ex.: "nesse domingo não posso
// às 9:30"). Quando o bloqueio deixa outro horário do culto livre, o servidor
// NÃO marca `indisponivel` na lista de escalar: manda `bloqueio_horario`
// (`horarios` bloqueados + `livres`) e a tela decide pelo horário escolhido.
// A régua do servidor é `backend/utils/volDisponibilidade.js` (ERP); aqui só
// se cruza o bloqueio com o horário da tela. O servidor recusa de qualquer
// jeito (409 `indisponivel`), com "Escalar mesmo assim".
// ============================================================================

export type BloqueioHorario = {
  horarios?: string[] | null;
  livres?: string[] | null;
  rotulo?: string | null;
  motivo_pessoa?: string | null;
  motivo?: string | null;
};

/** '9:30' | '09:30:00' → '09:30' (o formato do bloqueio). */
function hhmm(hora: string | null | undefined): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hora || ""));
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : "";
}

/**
 * O bloqueio por horário diante do horário escolhido na tela (`culto_id` de uma
 * celebração, `HORARIO_TODOS` ou nada):
 *  · `bloqueado` — o horário escolhido (ou "os dois") inclui um que ela bloqueou;
 *  · `aviso`     — ainda não há horário escolhido: diz qual ela não pode;
 *  · `null`      — sem bloqueio parcial, ou o horário escolhido está livre.
 * Bloqueio de TODOS os horários do culto não passa por aqui: o servidor já
 * marca `indisponivel`.
 */
export function bloqueioNoHorario(
  b: BloqueioHorario | null | undefined,
  celebracoes: Celebracao[] | null | undefined,
  escolha: string | null | undefined,
): { estado: "bloqueado" | "aviso"; horas: string; varios: boolean } | null {
  if (!b || !Array.isArray(b.horarios) || !b.horarios.length) return null;
  if (!Array.isArray(b.livres) || !b.livres.length) return null;
  const bloq = [...new Set(b.horarios.map(hhmm).filter(Boolean))];
  if (!bloq.length) return null;
  const horas = bloq.map((h) => horaCurta(h)).join(" e ");
  const varios = bloq.length > 1;
  if (escolha === HORARIO_TODOS) return { estado: "bloqueado", horas, varios };
  const c = escolha ? (celebracoes || []).find((x) => String(x.culto_id) === String(escolha)) : null;
  if (c) return bloq.includes(hhmm(c.hora)) ? { estado: "bloqueado", horas, varios } : null;
  return { estado: "aviso", horas, varios };
}
