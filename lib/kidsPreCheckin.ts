// ════════════════════════════════════════════════════════════════════════════
//  Pré-check-in do Kids com culto · régua PURA da tela `/kids` e do card da Home
//  (07/12/2026)
//
//  Decisões do Matheus:
//  - o pré-check-in passa a ser de UM culto (o app escolhe entre os cultos com
//    Kids dos próximos dias; um culto só já vem marcado);
//  - no totem, o PRÓPRIO responsável toca em "Tenho um código" e digita: sai a
//    etiqueta igual a um check-in comum;
//  - criança de inclusão (espectro ou limitação física, régua do servidor) pode
//    avisar a equipe de inclusão, SÓ com a autorização explícita do responsável.
//
//  ⚠️ Quem decide o que é válido é o SERVIDOR (`GET /app/kids/meus-filhos`): a
//  lista de cultos, quem é de inclusão e o TEXTO do consentimento vêm de lá. O
//  app não tem cópia própria do consentimento.
//  ⚠️ Servidor antigo (sem `cultosKids`/`preCheckins`/`consentimento_inclusao`)
//  degrada sem quebrar: sem escolha de culto, sem consentimento, o código
//  continua funcionando como antes.
// ════════════════════════════════════════════════════════════════════════════

export type CultoKidsPre = {
  id: string;
  nome: string | null;
  /** `YYYY-MM-DD` em BRT. */
  data: string;
  hora: string | null;
  rotulo: string | null;
};

export type PreCheckinApp = {
  id: string;
  codigo: string;
  crianca_ids: string[];
  expira_em: string;
  criado_em: string | null;
  culto: CultoKidsPre | null;
  equipe_avisada: boolean;
};

export type FilhoKids = {
  id: string;
  nome: string;
  data_nascimento: string | null;
  observacoes_medicas: string | null;
  /** Régua do servidor (espectro OU limitação física). Ausente = false. */
  inclusao: boolean;
};

/**
 * `texto` vem preenchido pelo servidor com os primeiros nomes de TODAS as
 * crianças de inclusão da família; `modelo` traz o marcador `{primeiro_nome}`,
 * para o app personalizar só com as crianças MARCADAS. Um dos dois basta.
 */
export type ConsentimentoInclusao = { versao: string; texto: string | null; modelo: string | null };

export type MeusFilhosApp = {
  membro: { id: string; nome: string } | null;
  filhos: FilhoKids[];
  /** Todos os pré-check-ins pendentes e válidos (pode haver mais de um dia). */
  preCheckins: PreCheckinApp[];
  /** `null` = servidor antigo: o app não oferece escolha de culto. */
  cultosKids: CultoKidsPre[] | null;
  /** `null` = servidor antigo: sem consentimento, a equipe não é avisada. */
  consentimentoInclusao: ConsentimentoInclusao | null;
};

const MS_BRT = 3 * 60 * 60 * 1000;

function texto(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

function normalizarCulto(raw: unknown): CultoKidsPre | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Record<string, unknown>;
  const id = texto(c.id);
  const data = texto(c.data);
  if (!id || !data) return null;
  return { id, nome: texto(c.nome), data: data.slice(0, 10), hora: texto(c.hora), rotulo: texto(c.rotulo) };
}

function normalizarPre(raw: unknown): PreCheckinApp | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Record<string, unknown>;
  const id = texto(p.id);
  const codigo = texto(p.codigo);
  const expira = texto(p.expira_em);
  if (!id || !codigo || !expira) return null;
  return {
    id,
    codigo,
    crianca_ids: Array.isArray(p.crianca_ids) ? p.crianca_ids.filter((x): x is string => typeof x === "string") : [],
    expira_em: expira,
    criado_em: texto(p.criado_em),
    culto: normalizarCulto(p.culto),
    equipe_avisada: p.equipe_avisada === true,
  };
}

/**
 * O código ainda vale? FAIL-CLOSED: sem `expira_em` legível, trata como vencido
 * (mesma régua de `lib/kidsHoje.codigoValido`).
 */
function aindaVale(pre: PreCheckinApp, agoraMs: number): boolean {
  const fim = Date.parse(pre.expira_em);
  return Number.isFinite(fim) && fim > agoraMs;
}

/** Lê a resposta de `GET /app/kids/meus-filhos`, nova ou antiga. */
export function normalizarMeusFilhos(raw: unknown, agoraMs: number): MeusFilhosApp {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const m = r.membro as { id?: unknown; nome?: unknown } | null | undefined;
  const membro = m && typeof m.id === "string" ? { id: m.id, nome: typeof m.nome === "string" ? m.nome : "" } : null;

  const filhos: FilhoKids[] = (Array.isArray(r.filhos) ? r.filhos : [])
    .filter((f): f is Record<string, unknown> => !!f && typeof f === "object" && typeof (f as { id?: unknown }).id === "string")
    .map((f) => ({
      id: f.id as string,
      nome: typeof f.nome === "string" ? f.nome : "",
      data_nascimento: texto(f.data_nascimento),
      observacoes_medicas: texto(f.observacoes_medicas),
      inclusao: f.inclusao === true,
    }));

  // Servidor novo manda a lista; o antigo, só o mais recente em `preCheckin`.
  const brutos = Array.isArray(r.preCheckins) ? r.preCheckins : r.preCheckin ? [r.preCheckin] : [];
  const vistos = new Set<string>();
  const preCheckins: PreCheckinApp[] = [];
  for (const bruto of brutos) {
    const p = normalizarPre(bruto);
    if (!p || !aindaVale(p, agoraMs) || vistos.has(p.id)) continue;
    vistos.add(p.id);
    preCheckins.push(p);
  }
  preCheckins.sort((a, b) => Date.parse(a.expira_em) - Date.parse(b.expira_em));

  const cultosKids = Array.isArray(r.cultosKids)
    ? r.cultosKids.map(normalizarCulto).filter((c): c is CultoKidsPre => !!c)
    : null;

  const ci = r.consentimento_inclusao as { versao?: unknown; texto?: unknown; modelo?: unknown } | null | undefined;
  const versao = texto(ci?.versao);
  const textoConsent = texto(ci?.texto);
  const modelo = texto(ci?.modelo);
  const consentimentoInclusao = versao && (textoConsent || modelo) ? { versao, texto: textoConsent, modelo } : null;

  return { membro, filhos, preCheckins, cultosKids, consentimentoInclusao };
}

/**
 * O culto que já vem marcado: o preferido (ex.: o do pré-check-in que está sendo
 * trocado), se ele ainda estiver na lista; senão, só quando há UM culto.
 * Com vários cultos a pessoa escolhe (nunca adivinhar o horário da família).
 */
export function cultoInicial(cultos: CultoKidsPre[] | null, preferido?: string | null): string | null {
  if (!cultos || cultos.length === 0) return null;
  if (preferido && cultos.some((c) => c.id === preferido)) return preferido;
  return cultos.length === 1 ? cultos[0].id : null;
}

/** `YYYY-MM-DD` (BRT) de um instante ISO; ilegível → null. */
function diaBRTDoInstante(iso: string | null | undefined): string | null {
  const ms = Date.parse(iso || "");
  return Number.isFinite(ms) ? new Date(ms - MS_BRT).toISOString().slice(0, 10) : null;
}

/**
 * O dia (BRT) a que um código pertence. MESMA régua do servidor (`diaDoPendente`
 * no `POST /app/kids/pre-checkin`): o dia do culto; sem culto (código antigo), o
 * dia em que foi criado. Sem as duas datas, o dia da validade.
 */
export function diaDoPreCheckin(pre: Pick<PreCheckinApp, "culto" | "criado_em" | "expira_em">): string | null {
  return pre.culto?.data || diaBRTDoInstante(pre.criado_em) || diaBRTDoInstante(pre.expira_em);
}

/**
 * Os cultos que a seleção oferece.
 *
 * ⚠️ O servidor guarda UM código por responsável por dia: gerar para um dia que
 * já tem código ATUALIZA aquele código (troca as crianças e pode retirar o aviso
 * da equipe de inclusão) sem dizer nada. Por isso:
 * - código novo / "para outro culto" (`editando` nulo): só cultos de dias SEM código;
 * - "Trocar crianças" de um código: os cultos do dia DELE + os de dias sem código
 *   (nunca o dia de OUTRO código).
 * `null` (servidor antigo, sem lista de cultos) passa adiante como `null`.
 */
export function cultosParaSelecao(
  cultos: CultoKidsPre[] | null,
  pres: PreCheckinApp[],
  editando: PreCheckinApp | null,
): CultoKidsPre[] | null {
  if (!cultos) return null;
  const diaEditando = editando ? diaDoPreCheckin(editando) : null;
  const ocupados = new Set(
    (pres || [])
      .filter((p) => !editando || p.id !== editando.id)
      .map(diaDoPreCheckin)
      .filter((d): d is string => !!d),
  );
  return cultos.filter((c) => c.data === diaEditando || !ocupados.has(c.data));
}

const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

/** "09:30:00" → "9h30"; "19:00" → "19h". Hora ilegível → null. */
export function horaCurta(hora: string | null | undefined): string | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(hora || "");
  if (!m) return null;
  const h = Number(m[1]);
  return m[2] === "00" ? `${h}h` : `${h}h${m[2]}`;
}

/**
 * "Dom 14/12, 9h30" a partir da data (BRT) e da hora do culto. O dia da semana
 * sai de `Date.UTC` + `getUTCDay` (nunca `new Date("AAAA-MM-DD")`, que é meia-noite
 * UTC e em BRT vira o dia anterior).
 */
export function rotuloCultoLocal(data: string, hora: string | null): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(data || "");
  if (!m) return "";
  const dia = DIAS_SEMANA[new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay()];
  const h = horaCurta(hora);
  return `${dia} ${m[3]}/${m[2]}${h ? `, ${h}` : ""}`;
}

/** O rótulo do servidor vence; sem ele, o montado aqui. */
export function rotuloCulto(c: Pick<CultoKidsPre, "data" | "hora" | "rotulo">): string {
  return c.rotulo || rotuloCultoLocal(c.data, c.hora);
}

/** Primeiro nome ("Laura Souza" → "Laura"). */
export function primeiroNome(nome: string | null | undefined): string {
  return (nome || "").trim().split(/\s+/)[0] || "";
}

/** "Laura" · "Laura e Miguel" · "Ana, Laura e Miguel". */
export function juntarNomes(nomes: (string | null | undefined)[]): string {
  const limpos = (nomes || []).map((n) => (n || "").trim()).filter(Boolean);
  if (limpos.length <= 1) return limpos[0] || "";
  return `${limpos.slice(0, -1).join(", ")} e ${limpos[limpos.length - 1]}`;
}

/** Filhos marcados que são de inclusão (régua do servidor, nunca do app). */
export function filhosDeInclusao(filhos: FilhoKids[], selecionados: Iterable<string>): FilhoKids[] {
  const sel = new Set(selecionados);
  return filhos.filter((f) => f.inclusao && sel.has(f.id));
}

/**
 * O texto do consentimento exibido para as crianças MARCADAS. Usa o `modelo` do
 * servidor (com `{primeiro_nome}`; aceita também `{primeiro nome}` e `{nome}`)
 * e, sem ele, o `texto` já preenchido. Mais de uma criança: "recebê-los(as)",
 * igual ao servidor (`backend/utils/kidsInclusao.js`).
 */
export function textoConsentimento(c: Pick<ConsentimentoInclusao, "texto" | "modelo">, nomes: string[]): string {
  const quem = juntarNomes(nomes);
  if (!c.modelo || !quem) return c.texto || "";
  const preenchido = c.modelo.replace(/\{\{?\s*(primeiro[ _]nome|nome)\s*\}?\}/gi, quem);
  const qtd = nomes.map((n) => (n || "").trim()).filter(Boolean).length;
  return qtd > 1 ? preenchido.replace("recebê-lo(a)", "recebê-los(as)") : preenchido;
}

export type CorpoPreCheckin = {
  crianca_ids: string[];
  culto_id?: string;
  consentimento_inclusao?: boolean;
  consentimento_versao?: string;
  nota_do_dia?: string;
};

/**
 * O corpo do `POST /app/kids/pre-checkin`.
 *
 * ⚠️ O consentimento só vai `true` quando a pessoa MARCOU a caixa (nunca vem
 * marcada). Sem ele o pré-check-in vale igual; só a equipe não é avisada — por
 * isso a nota do dia também só vai junto da autorização (sem ela, a nota não
 * teria destino).
 */
export function montarCorpoPreCheckin(p: {
  criancaIds: string[];
  cultoId: string | null;
  temInclusao: boolean;
  consentimento: boolean;
  versao: string | null;
  nota: string;
}): CorpoPreCheckin {
  const corpo: CorpoPreCheckin = { crianca_ids: [...new Set(p.criancaIds)] };
  if (p.cultoId) corpo.culto_id = p.cultoId;
  if (p.temInclusao && p.versao) {
    corpo.consentimento_inclusao = p.consentimento === true;
    if (corpo.consentimento_inclusao) {
      corpo.consentimento_versao = p.versao;
      const nota = (p.nota || "").trim().slice(0, 500);
      if (nota) corpo.nota_do_dia = nota;
    }
  }
  return corpo;
}

/**
 * O pré-check-in que vale no dia `diaISO` (BRT): o do culto daquele dia; sem
 * culto (servidor antigo, código de 12h), o que ainda está válido.
 */
export function preCheckinDoDia(lista: PreCheckinApp[], diaISO: string, agoraMs: number): PreCheckinApp | null {
  const validos = (lista || []).filter((p) => aindaVale(p, agoraMs));
  return validos.find((p) => p.culto?.data === diaISO) ?? validos.find((p) => !p.culto) ?? null;
}

/**
 * Qual culto o card da Home usa ao "Adiantar".
 * - `undefined`: servidor antigo (sem lista) → não manda `culto_id`, como antes;
 * - `null`: não sobrou culto com Kids hoje → o card leva para a tela do Kids;
 * - id: o primeiro culto de hoje que ainda não terminou (o servidor só lista esses).
 */
export function cultoDeHojeParaCard(cultos: CultoKidsPre[] | null, hojeISO: string): string | null | undefined {
  if (cultos === null) return undefined;
  return cultos.find((c) => c.data === hojeISO)?.id ?? null;
}

/**
 * O card da Home gera o código direto, para todos os filhos — MENOS quando há
 * filho de inclusão e o servidor oferece o consentimento: aí a decisão de avisar
 * a equipe é do responsável, na tela do Kids (o card nunca autoriza por ele).
 */
export function cardPrecisaDaTela(dados: Pick<MeusFilhosApp, "filhos" | "consentimentoInclusao">): boolean {
  return !!dados.consentimentoInclusao && dados.filhos.some((f) => f.inclusao);
}

/** "14/12, 23:59" — validade do código no relógio da igreja (BRT). */
export function validadeBRT(expiraIso: string | null | undefined): string | null {
  const ms = Date.parse(expiraIso || "");
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms - MS_BRT);
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mi = String(d.getUTCMinutes()).padStart(2, "0");
  return `${dd}/${mm}, ${hh}:${mi}`;
}
