// ════════════════════════════════════════════════════════════════════════════
//  Equipe de inclusão do Kids · régua PURA da tela `/kids-inclusao` (07/12/2026)
//
//  Quem é da equipe (decisão do Matheus): a lista do admin (Regras de
//  notificação, tipo `kids_aviso_necessidade`) + as escaladas do time Inclusão
//  Kids naquele culto. Quem decide é o SERVIDOR, a cada chamada
//  (`GET /app/kids/inclusao/papel`, `/inclusao`, `/inclusao/crianca/:id`): o app
//  só mostra. Nada daqui libera acesso.
//
//  ⚠️ Dado de saúde de menor: a ficha só ao vivo, atrás de login, e cada
//  abertura é registrada pelo servidor. O push NÃO leva nome nem condição — só
//  `culto_id`/`aviso_id`, e o destino aceita só UUID.
//  ⚠️ Erro nunca vira lista vazia: resposta sem `cultos` é ERRO, não "ninguém".
// ════════════════════════════════════════════════════════════════════════════

export type CondicoesInclusao = {
  tem_espectro: boolean | null;
  espectro_qual: string | null;
  tem_limitacao_fisica: boolean | null;
  limitacao_fisica_qual: string | null;
  tem_alergia: boolean | null;
  alergia_qual: string | null;
};

export type ItemConfirmacao = {
  aviso_id: string;
  crianca_id: string;
  nome: string;
  primeiro_nome: string;
  idade_texto: string | null;
  foto_url: string | null;
  sala_prevista: string | null;
  condicoes: CondicoesInclusao;
  necessidades_especiais: string | null;
  nota_do_dia: string | null;
  responsavel_primeiro_nome: string | null;
  parentesco: string | null;
  pre_checkin: { status: string | null; codigo_usado: boolean } | null;
  chegou: { checkin_at: string | null; sala_nome: string | null } | null;
  confirmado_em: string | null;
};

export type CultoInclusao = {
  id: string;
  nome: string | null;
  data: string;
  hora: string | null;
  periodo: string | null;
  /** "Dom 14/12, 9h30" do servidor; ausente → o app monta. */
  rotulo: string | null;
  confirmacoes: ItemConfirmacao[];
};

export type InclusaoLista = { cultos: CultoInclusao[]; base: { criancas_inclusao_ativas: number | null } };
export type PapelInclusao = { equipe: boolean; lista: boolean };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MS_BRT = 3 * 60 * 60 * 1000;

function texto(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}
function bool(v: unknown): boolean | null {
  return v === true ? true : v === false ? false : null;
}

/** FAIL-CLOSED: só `equipe === true` mostra a entrada. */
export function normalizarPapel(raw: unknown): PapelInclusao {
  const r = (raw && typeof raw === "object" ? raw : {}) as { equipe?: unknown; lista?: unknown };
  return { equipe: r.equipe === true, lista: r.lista === true };
}

export function normalizarItem(raw: unknown): ItemConfirmacao | null {
  if (!raw || typeof raw !== "object") return null;
  const i = raw as Record<string, unknown>;
  const criancaId = texto(i.crianca_id);
  if (!criancaId) return null;
  const c = (i.condicoes && typeof i.condicoes === "object" ? i.condicoes : {}) as Record<string, unknown>;
  const pre = i.pre_checkin && typeof i.pre_checkin === "object" ? (i.pre_checkin as Record<string, unknown>) : null;
  const chegou = i.chegou && typeof i.chegou === "object" ? (i.chegou as Record<string, unknown>) : null;
  const nome = texto(i.nome) || "";
  return {
    aviso_id: texto(i.aviso_id) || "",
    crianca_id: criancaId,
    nome,
    primeiro_nome: texto(i.primeiro_nome) || nome.split(/\s+/)[0] || "",
    idade_texto: texto(i.idade_texto),
    foto_url: texto(i.foto_url),
    sala_prevista: texto(i.sala_prevista),
    condicoes: {
      tem_espectro: bool(c.tem_espectro),
      espectro_qual: texto(c.espectro_qual),
      tem_limitacao_fisica: bool(c.tem_limitacao_fisica),
      limitacao_fisica_qual: texto(c.limitacao_fisica_qual),
      tem_alergia: bool(c.tem_alergia),
      alergia_qual: texto(c.alergia_qual),
    },
    necessidades_especiais: texto(i.necessidades_especiais),
    nota_do_dia: texto(i.nota_do_dia),
    responsavel_primeiro_nome: texto(i.responsavel_primeiro_nome),
    parentesco: texto(i.parentesco),
    pre_checkin: pre ? { status: texto(pre.status), codigo_usado: pre.codigo_usado === true } : null,
    chegou: chegou ? { checkin_at: texto(chegou.checkin_at), sala_nome: texto(chegou.sala_nome) } : null,
    confirmado_em: texto(i.confirmado_em),
  };
}

/**
 * Lê `GET /app/kids/inclusao`. ⚠️ Sem `cultos` em array é ERRO (lança): a tela
 * mostra a falha em vez de "ninguém confirmou".
 */
export function normalizarLista(raw: unknown): InclusaoLista {
  const r = (raw && typeof raw === "object" ? raw : null) as Record<string, unknown> | null;
  if (!r || !Array.isArray(r.cultos)) throw new Error("Resposta inesperada do servidor.");
  const cultos: CultoInclusao[] = [];
  for (const bruto of r.cultos) {
    if (!bruto || typeof bruto !== "object") continue;
    const c = bruto as Record<string, unknown>;
    const id = texto(c.id);
    const data = texto(c.data);
    if (!id || !data) continue;
    cultos.push({
      id,
      nome: texto(c.nome),
      data: data.slice(0, 10),
      hora: texto(c.hora),
      periodo: texto(c.periodo),
      rotulo: texto(c.rotulo),
      confirmacoes: (Array.isArray(c.confirmacoes) ? c.confirmacoes : [])
        .map(normalizarItem)
        .filter((x): x is ItemConfirmacao => !!x),
    });
  }
  const base = (r.base && typeof r.base === "object" ? r.base : {}) as { criancas_inclusao_ativas?: unknown };
  const n = base.criancas_inclusao_ativas;
  return { cultos, base: { criancas_inclusao_ativas: typeof n === "number" && Number.isFinite(n) ? n : null } };
}

/** O culto do aviso (vindo do push) primeiro; o resto na ordem do servidor. */
export function ordenarCultos(cultos: CultoInclusao[], destaqueId?: string | null): CultoInclusao[] {
  if (!destaqueId) return cultos;
  const i = cultos.findIndex((c) => c.id === destaqueId);
  if (i <= 0) return cultos;
  return [cultos[i], ...cultos.slice(0, i), ...cultos.slice(i + 1)];
}

export type Selo = { chave: "espectro" | "limitacao" | "alergia"; qual: string | null };

/** Só condição marcada como `true` vira selo (nulo nunca conta). */
export function selosCondicoes(c: CondicoesInclusao): Selo[] {
  const selos: Selo[] = [];
  if (c.tem_espectro === true) selos.push({ chave: "espectro", qual: c.espectro_qual });
  if (c.tem_limitacao_fisica === true) selos.push({ chave: "limitacao", qual: c.limitacao_fisica_qual });
  if (c.tem_alergia === true) selos.push({ chave: "alergia", qual: c.alergia_qual });
  return selos;
}

/** "9h12" no relógio da igreja (BRT). ISO ilegível → null. */
export function horaBRT(iso: string | null | undefined): string | null {
  const ms = Date.parse(iso || "");
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms - MS_BRT);
  return `${d.getUTCHours()}h${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

/** "14/12" no relógio da igreja (BRT). ISO ilegível → null. */
export function diaMesBRT(iso: string | null | undefined): string | null {
  const ms = Date.parse(iso || "");
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms - MS_BRT);
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export type StatusChegada =
  | { tipo: "chegou"; hora: string | null; sala: string | null }
  | { tipo: "pre_checkin" }
  | { tipo: "confirmado" };

/** Chegou (check-in no totem) > pré-check-in feito > só a confirmação. */
export function statusChegada(item: Pick<ItemConfirmacao, "chegou" | "pre_checkin">): StatusChegada {
  if (item.chegou) return { tipo: "chegou", hora: horaBRT(item.chegou.checkin_at), sala: item.chegou.sala_nome };
  if (item.pre_checkin) return { tipo: "pre_checkin" };
  return { tipo: "confirmado" };
}

/**
 * Destino do toque em `kids_inclusao_confirmacao` (push e lista). Só aceita o
 * `culto_id` como UUID; sem ele, abre a lista inteira.
 */
export function destinoInclusaoKids(data: Record<string, unknown>) {
  const culto = data?.culto_id;
  return typeof culto === "string" && UUID.test(culto)
    ? { pathname: "/kids-inclusao" as const, params: { culto_id: culto } }
    : { pathname: "/kids-inclusao" as const };
}

/** Destino do toque em `kids_precheckin_vespera`: a tela do pré-check-in. */
export const DESTINO_VESPERA_KIDS = "/kids" as const;

// O servidor manda o parentesco CRU de `kids_responsaveis.parentesco` (slug:
// `mae`, `tio_a`…). Mesmo rótulo da tela da equipe no ERP
// (`KidsInclusao.tsx`, mapa `PARENTESCO`): os dois lados andam juntos.
const PARENTESCO: Record<string, string> = {
  mae: "mãe",
  pai: "pai",
  avo_a: "avó/avô",
  tio_a: "tio/tia",
  irmao_a: "irmão/irmã",
  tutor: "tutor(a)",
  padrasto: "padrasto",
  madrasta: "madrasta",
  outro: "outro",
};

/** "mae" → "mãe". Slug desconhecido aparece como veio; vazio → null. */
export function rotuloParentesco(slug: string | null | undefined): string | null {
  const s = (slug || "").trim();
  if (!s) return null;
  return PARENTESCO[s.toLowerCase()] ?? s;
}
