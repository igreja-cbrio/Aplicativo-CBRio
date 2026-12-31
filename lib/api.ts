// Cliente HTTP da API CBRio (cbrio.org/api).
//
// Cuida de:
//  - base URL fixa
//  - JWT do Supabase no header Authorization (membro logado)
//  - parse de erro JSON em mensagem amigável
//
// Use api.get / api.post sempre que precisar falar com o backend.

import type { CultoOpcao } from "./disponibilidadeSemanas";
import { supabase } from "./supabase";
import type { Marcadores } from "./marcadoresJornada";
import type { TurnoValor } from "./volTurno";

// Usar `www.` direto: cbrio.org -> www.cbrio.org redireciona 307 e
// alguns clients dropam o header Authorization na hora de seguir.
const BASE = "https://www.cbrio.org/api";

async function authHeaders(expectedUserId?: string): Promise<Record<string, string>> {
  let {
    data: { session },
  } = await supabase.auth.getSession();
  const conferirPessoa = () => {
    if (expectedUserId !== undefined && session?.user?.id !== expectedUserId) {
      throw new Error("Sua sessão mudou. Abra novamente a conversa antes de enviar.");
    }
  };
  conferirPessoa();
  // Renova proativamente se o token expirou (ou expira em <60s). O backend
  // valida o JWT via getUser; um access_token vencido vira 401 "Token inválido"
  // (sintoma: telas que batem no backend — Kids, Avisos, Meu grupo — quebram,
  // enquanto as que usam o supabase direto seguem funcionando). O auto-refresh
  // pode não ter rodado se o app ficou em background, então forçamos aqui.
  const expMs = session?.expires_at ? session.expires_at * 1000 : 0;
  if (session && expMs && expMs < Date.now() + 60_000) {
    const { data, error } = await supabase.auth.refreshSession();
    if (!error && data.session) {
      session = data.session;
    } else if (expMs < Date.now()) {
      // Token JÁ vencido e o refresh falhou (sem rede / servidor fora): a
      // chamada morreria num 401 "Token inválido" enganoso. Erro honesto —
      // é conexão, não sessão; resolve sozinho quando a rede voltar.
      throw new Error("Não foi possível conectar. Verifique sua internet e tente novamente.");
    }
  }
  conferirPessoa();
  const token = session?.access_token;
  if (!token) throw new Error("Sessão expirada. Faça login novamente.");
  return { Authorization: `Bearer ${token}` };
}

// ── Versão mínima do app (Onda 3 · 07/08/2026) ──────────────────────────────
// ⚠️ Rota PÚBLICA (`auth:false`) de propósito: um app abaixo do piso pode nem
// ter conseguido logar (o login é Supabase Auth, fora do Express) — exigir
// sessão faria o aviso não alcançar quem mais precisa dele.
// ⚠️ FAIL-OPEN no chamador: qualquer falha aqui NÃO pode bloquear ninguém.
export type VersaoMinima = {
  bloqueia: boolean;
  minima_ios: string | null;
  minima_android: string | null;
  mensagem: string | null;
  url_loja_ios: string | null;
  url_loja_android: string | null;
};

export function versaoMinimaApp(): Promise<VersaoMinima> {
  return apiGet<VersaoMinima>("/app/versao", { auth: false });
}

/**
 * O erro da API com o CORPO junto.
 *
 * ⚠⚠ O helper antigo devolvia só a string e o resto do JSON era DESCARTADO —
 * então resposta de negócio que carrega dado ("este dia tem chamada com 3
 * presenças: confirma apagar?") chegava na tela como texto solto, e a tela não
 * tinha como fazer a pergunta nem reenviar a confirmação. Agora o corpo vem em
 * `err.corpo`, ao lado do `err.status` que já vinha.
 *
 * ⚠ `corpo` pode ser `null` (resposta sem JSON): quem usa checa antes.
 */
export type ErroApi = Error & { status?: number; corpo?: any };

async function erroDaResposta(resp: Response): Promise<ErroApi> {
  let corpo: any = null;
  try {
    corpo = await resp.json();
  } catch {
    corpo = null;
  }
  const msg = (corpo?.error || corpo?.message || `Erro ${resp.status}`) as string;
  const err = new Error(msg) as ErroApi;
  err.status = resp.status;
  err.corpo = corpo;
  return err;
}

export async function apiGet<T>(path: string, opts?: { auth?: boolean; expectedUserId?: string; headers?: Record<string, string> }): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json", ...opts?.headers };
  if (opts?.auth !== false) Object.assign(headers, await authHeaders(opts?.expectedUserId));
  const resp = await fetch(`${BASE}${path}`, { headers });
  if (!resp.ok) {
    // ⚠️ `apiGet` era o ÚNICO dos quatro verbos que lançava SEM o status
    // (post/patch/put/delete já anexavam) — quem quisesse distinguir 401 de 429
    // de 500 numa leitura só tinha a string da mensagem pra olhar.
    throw await erroDaResposta(resp);
  }
  return resp.json();
}

export async function apiPost<T>(
  path: string,
  body: unknown,
  opts?: { auth?: boolean; expectedUserId?: string; headers?: Record<string, string> }
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
    ...opts?.headers,
  };
  if (opts?.auth !== false) Object.assign(headers, await authHeaders(opts?.expectedUserId));
  const resp = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  if (!resp.ok) {
    throw await erroDaResposta(resp);
  }
  return resp.json().catch(() => ({}) as T);
}

export async function apiPatch<T>(path: string, body: unknown): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "application/json", ...(await authHeaders()) };
  const resp = await fetch(`${BASE}${path}`, { method: "PATCH", headers, body: JSON.stringify(body) });
  if (!resp.ok) {
    throw await erroDaResposta(resp);
  }
  return resp.json().catch(() => ({}) as T);
}

/** PUT — mesmo desenho do apiPatch (o app não tinha; a rota de função de
 *  participante de grupo é PUT no backend, espelhando a do web). */
export async function apiPut<T>(path: string, body: unknown): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "application/json", ...(await authHeaders()) };
  const resp = await fetch(`${BASE}${path}`, { method: "PUT", headers, body: JSON.stringify(body) });
  if (!resp.ok) {
    throw await erroDaResposta(resp);
  }
  return resp.json().catch(() => ({}) as T);
}

/**
 * POST multipart de UM arquivo (o app não tinha nenhum — todo upload até aqui
 * ia direto pro Storage, que é justamente o caminho que a capa do grupo não
 * consegue usar).
 *
 * ⚠️⚠️ NÃO SETAR `Content-Type` À MÃO. O React Native precisa gerar o
 * `multipart/form-data; boundary=…` sozinho; fixar o header sem o boundary faz
 * o multer não achar campo nenhum e o servidor responder "Nenhuma imagem foi
 * enviada" com o arquivo tendo subido inteiro. Por isso este helper monta os
 * headers do zero em vez de reusar os do `apiPost`.
 *
 * ⚠️ O `arquivo` é o formato de arquivo do RN (`{ uri, name, type }`), não um
 * `Blob`: no Android a URI é `content://…` e ler os bytes pra montar Blob
 * duplicaria a imagem na memória sem necessidade.
 */
export async function apiUpload<T>(
  path: string,
  campo: string,
  arquivo: { uri: string; name: string; type: string },
  campos?: Record<string, string>,
  opts?: { expectedUserId?: string },
): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json", ...(await authHeaders(opts?.expectedUserId)) };
  const form = new FormData();
  for (const [k, v] of Object.entries(campos || {})) form.append(k, v);
  form.append(campo, arquivo as unknown as Blob);
  const resp = await fetch(`${BASE}${path}`, { method: "POST", headers, body: form });
  if (!resp.ok) {
    throw await erroDaResposta(resp);
  }
  return resp.json().catch(() => ({}) as T);
}

export async function apiDelete<T>(path: string): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json", ...(await authHeaders()) };
  const resp = await fetch(`${BASE}${path}`, { method: "DELETE", headers });
  if (!resp.ok) {
    throw await erroDaResposta(resp);
  }
  return resp.json().catch(() => ({}) as T);
}

// ===== Supervisor de área · montar escala pelo app =====
/** leitor só lê · lider (= editor) altera · admin é o geral sem recorte. */
export type PapelServir = "leitor" | "lider" | "admin";
export type SupervisorInfo = {
  supervisor: boolean;
  areas: string[];
  /** Todas as concessões desta pessoa são de LEITOR: a tela esconde os botões de escrever (o servidor trava de todo jeito). */
  somente_leitura?: boolean;
  papel?: PapelServir | null;
  /** Gerencia a estrutura de algum time (admin ou líder de time/área sem recorte) — acende "Pessoas do Servir". */
  gere_pessoas?: boolean;
};
export type EscalaServico = {
  id: string; service_type_name: string | null; scheduled_at: string | null; escalados?: number;
  /** O servidor diz se o culto tem liturgia (CBKIDS não tem). Ausente = tem (servidor antigo). */
  tem_liturgia?: boolean;
};
export type EscalaItem = {
  id: string;
  volunteer_id: string | null;
  volunteer_name: string;
  team_name: string | null;
  position_name: string | null;
  confirmation_status: string | null;
  recusa_motivo?: string | null;
  // ⚠️ Vêm do SERVIDOR (PR #2733 do ERP), não são derivados aqui. `area` mora em
  // vol_teams.area, e remontar o mapa equipe→área no app criaria uma segunda
  // fonte pra divergir. `foto_url` só vem quando é FOTO de verdade: 352 dos 619
  // escalados têm em vol_profiles.avatar_url um placeholder de iniciais do
  // Planning Center, que o servidor já descarta.
  area?: string | null;
  foto_url?: string | null;
  // ⚠️⚠️ `team_id`/`position_id` são o que diz o TIME de verdade (23/09/2026).
  // Nas 1.000+ linhas importadas do Planning Center, `team_name` é o nome da
  // POSIÇÃO ("Vocal", "Chat 9:30") — agrupar por ele fazia a tela mostrar 21
  // "equipes" de uma pessoa. A régua que resolve isso é `lib/escalaTimes`.
  team_id?: string | null;
  position_id?: string | null;
  // Horário dentro do culto (Fase 4, 02/12/2026): a manhã de domingo tem 9:30 e
  // 11:30. A leitura é de `lib/escalaHorario` (só 9:30, só 11:30, os dois, sem horário).
  culto_id?: string | null;
  horario_fonte?: string | null;
};
/** Um item da composição do culto: o ALVO (equipe × posição × quantas). */
export type ComposicaoItem = {
  team_id: string | null;
  team_name: string;
  area: string | null;
  position_id: string | null;
  position_name: string | null;
  quantidade: number;
};
// ⚠️ O campo `equipes` que a tela lia até 23/09 NUNCA existiu na resposta — o
// servidor manda `composicao` (desde 25/08), e por isso "área vazia" nunca
// apareceu no app. Ver `GET /app/voluntariado/escala/:serviceId` no ERP.
export type EscalaResposta = {
  escalas: EscalaItem[];
  /** As celebrações do culto (9:30 e 11:30 na manhã de domingo). Vazio = um horário só. */
  celebracoes?: { culto_id: string; hora: string; nome?: string | null }[];
  composicao?: ComposicaoItem[];
  areas_supervisionadas?: string[];
  /** Itens da composição escondidos por não serem da área desta pessoa. */
  ocultos?: number;
  somente_leitura?: boolean;
  papel?: PapelServir | null;
  /** Onde o botão "Enviar confirmação" (WhatsApp) aparece. Ausente = servidor antigo, sem botão. */
  confirmacao_whatsapp?: import("./escalaConfirmacao").OndeConfirmar;
};
export type PoolVoluntario = {
  id: string;
  full_name: string;
  planning_center_id: string | null;
  /** Semana do mês (1..4) que a pessoa prefere servir · null = não declarou. */
  rodizio_semana?: number | null;
  /** Ela marcou cultos/semanas e ESTE culto está dentro — o servidor já ordenou por isso. */
  prefere_este_culto?: boolean;
  /** Ela marcou cultos/semanas e este culto está FORA (09/11/2026). Continua escalável à mão; vem no fim. */
  fora_da_disponibilidade?: boolean;
  /** Texto do servidor: "não marcou este culto" / "não marcou esta semana"… */
  fora_motivo?: string | null;
  /** Veio da lista do TIME (team_id), não da busca geral. */
  do_time?: boolean;
  /** As funções desta pessoa NESTE time (uma por vínculo). Só vem com `team_id`. */
  posicoes?: { id: string; name: string | null }[];
  /**
   * Só em quem NÃO é do time (`incluir_fora`, 16/11/2026): o servidor diz se
   * quem está buscando pode escalar a pessoa mesmo assim. Admin e editor do
   * culto, sim; líder de time, não (regra do Marcos de 30/10, mantida).
   */
  pode_escalar?: boolean;
  /** Times ativos em que a pessoa de fora serve (contexto do aviso). */
  times?: string[];
  /**
   * O servidor marcou que a pessoa tem ausência registrada neste culto ou já
   * serve em outro culto no mesmo horário (Fase 4, 02/12/2026). Continua
   * escalável: o toque pede a confirmação e vai com `forcar`.
   */
  indisponivel?: boolean;
  indisponivel_motivo?: string | null;
  /** "data bloqueada" e o motivo curto da pessoa (03/12/2026). Ausente = servidor antigo. */
  indisponivel_rotulo?: string | null;
  indisponivel_motivo_pessoa?: string | null;
  /** A pessoa marcou UM horário só do culto (só 9:30 ou só 11:30): o tipo dele. */
  horario_marcado_tipo?: string | null;
  /**
   * Bloqueou UM horário deste culto (07/12/2026): `horarios` bloqueados e
   * `livres`. Com horário livre, `indisponivel` vem false e a tela decide pelo
   * horário escolhido (`lib/escalaHorario.bloqueioNoHorario`). Ausente = servidor antigo.
   */
  bloqueio_horario?: import("./escalaHorario").BloqueioHorario | null;
};

export function getSupervisorInfo() {
  return apiGet<SupervisorInfo>("/app/voluntariado/supervisor");
}
export function getEscalaServicos() {
  return apiGet<{ areas: string[]; servicos: EscalaServico[]; somente_leitura?: boolean; papel?: PapelServir | null }>("/app/voluntariado/escala/servicos");
}
export function getEscala(serviceId: string) {
  return apiGet<EscalaResposta>(`/app/voluntariado/escala/${serviceId}`);
}
// ── Confirmação de escala por WhatsApp (31/12/2026) ───────────────────────
// A prévia só lê. O envio é o toque em "Enviar" depois dela (`confirmar: true`);
// o servidor trava uma mensagem por pessoa por culto. Sem `teamId`, o culto todo.
export function getPreviaConfirmacao(serviceId: string, teamId?: string | null) {
  const q = teamId ? `?team_id=${encodeURIComponent(teamId)}` : "";
  return apiGet<import("./escalaConfirmacao").PreviaConfirmacao>(`/app/voluntariado/escala/${serviceId}/confirmacao${q}`);
}
export function enviarConfirmacaoEscala(serviceId: string, teamId?: string | null) {
  return apiPost<import("./escalaConfirmacao").ResultadoConfirmacao>(
    `/app/voluntariado/escala/${serviceId}/confirmacao`, { confirmar: true, ...(teamId ? { team_id: teamId } : {}) });
}
// ── Check-in pelo supervisor (25/08/2026) ─────────────────────────────────
// ⚠️ O servidor decide a JANELA (dia do culto em BRT) e o ESCOPO (área+subárea)
// e responde 403. A régua do app (`lib/janelaCheckin`) existe pra o botão não
// APARECER fora da janela — não pra substituir a checagem do servidor. Se as
// duas discordarem, o toque falha, que é pior que o botão não existir.
export type CheckinItem = {
  id: string;
  schedule_id: string | null;
  volunteer_id: string | null;
  volunteer_name: string | null;
  checked_in_at: string;
  method: string;
  is_unscheduled?: boolean;
  equipe?: string | null;
  subarea?: string | null;
};
export function getCheckinsDoServico(serviceId: string) {
  return apiGet<CheckinItem[]>(`/app/voluntariado/escala/${serviceId}/checkins`);
}
export function registrarCheckin(body: { service_id: string; schedule_id?: string; volunteer_id?: string }) {
  return apiPost<CheckinItem>("/app/voluntariado/checkin", body);
}
export function desfazerCheckin(id: string) {
  return apiDelete<{ ok: true; id: string; volunteer_name: string | null }>(`/app/voluntariado/checkin/${id}`);
}

/**
 * Sem `team_id`: busca geral pelo nome (2+ letras). Com `team_id` + `service_id`
 * (24/09): as PESSOAS DO TIME, já ordenadas pelo servidor — quem prefere a
 * semana deste culto primeiro, depois quem não declarou, depois os outros.
 * A preferência ORDENA, nunca filtra.
 * Com `incluir_fora` (16/11/2026, precisa de `team_id` e 2+ letras): vêm também
 * as pessoas que NÃO são do time, depois das do time, com `do_time: false`.
 */
export function buscarEscalaPool(q: string, opts?: { service_id?: string; team_id?: string; incluir_fora?: boolean }) {
  const qs = new URLSearchParams();
  if (q) qs.set("q", q);
  if (opts?.service_id) qs.set("service_id", opts.service_id);
  if (opts?.team_id) qs.set("team_id", opts.team_id);
  if (opts?.incluir_fora) qs.set("incluir_fora", "1");
  return apiGet<PoolVoluntario[]>(`/app/voluntariado/escala-pool?${qs.toString()}`);
}
/**
 * `culto_id` (Fase 4): `undefined` não afirma horário, `null` = os dois, id = só
 * aquele. `forcar` = "Escalar mesmo assim" depois de o servidor recusar por
 * ausência registrada ou por outro culto no mesmo horário.
 */
export function adicionarNaEscala(body: { service_id: string; volunteer_id: string; team_name?: string; position_name?: string; culto_id?: string | null; forcar?: boolean }) {
  return apiPost<EscalaItem>("/app/voluntariado/escala", body);
}
/** Troca o horário da pessoa no culto: `null` = os dois, id = só aquela celebração. */
export function definirHorarioNaEscala(id: string, culto_id: string | null) {
  return apiPatch<EscalaItem>(`/app/voluntariado/escala/${id}`, { culto_id });
}
/** Chama de volta quem RECUSOU, na mesma linha: volta para pendente e a pessoa recebe aviso novo. */
export function escalarDeNovo(id: string) {
  return apiPost<EscalaItem>(`/app/voluntariado/escala/${id}/reescalar`, {});
}
export function removerDaEscala(id: string) {
  return apiDelete<{ ok: boolean }>(`/app/voluntariado/escala/${id}`);
}
/**
 * Move de equipe e/ou muda a função. `position_name` só vai no corpo quando
 * foi pedido: o servidor trata `undefined` como "não mexe" e `null` como
 * "apaga a função".
 */
export function moverNaEscala(id: string, team_name: string | null, position_name?: string | null) {
  const body: { team_name: string | null; position_name?: string | null } = { team_name };
  if (position_name !== undefined) body.position_name = position_name;
  return apiPatch<EscalaItem>(`/app/voluntariado/escala/${id}`, body);
}
export type VoluntarioDetalhe = {
  id: string;
  full_name: string;
  avatar_url: string | null;
  telefone: string | null;
  equipes: string[];
  total_checkins: number;
  total_escalas: number;
  checkins: { culto: string | null; data: string | null }[];
  escalas: { culto: string | null; data: string | null; equipe: string | null; posicao: string | null; status: string | null }[];
};
export function getVoluntarioDetalhe(volProfileId: string) {
  return apiGet<VoluntarioDetalhe>(`/app/voluntariado/voluntario/${volProfileId}/detalhe`);
}

// ===== Tipos do form de voluntariado =====
export type VoluntariadoOpcao = {
  ministerio?: string | null;
  label: string;
  area_canonica: string;
  exige_dados_menor: boolean;
  aviso_titulo: string | null;
  aviso_texto: string | null;
};

import { areasDoServidor, type CatalogoAreas } from "./volAreas";

export async function getVoluntariadoOpcoes(): Promise<VoluntariadoOpcao[]> {
  // Tolera diferentes formatos: array puro, { opcoes: [...] }, { data: [...] }.
  const raw = await apiGet<unknown>("/public/voluntariado/form-opcoes", { auth: false });
  if (Array.isArray(raw)) return raw as VoluntariadoOpcao[];
  if (raw && typeof raw === "object") {
    const obj = raw as { opcoes?: unknown; data?: unknown };
    if (Array.isArray(obj.opcoes)) return obj.opcoes as VoluntariadoOpcao[];
    if (Array.isArray(obj.data)) return obj.data as VoluntariadoOpcao[];
  }
  return [];
}

// ===== GET /public/voluntariado/cultos-funcoes → `areas` (16/12/2026) =====
// Áreas e cultos da inscrição de voluntário, dos modelos de escala do ERP. Erro
// de rede sobe (a tela mostra "tentar de novo"); formato inesperado vira catálogo vazio.
export async function getAreasServir(): Promise<CatalogoAreas> {
  const raw = await apiGet<unknown>("/public/voluntariado/cultos-funcoes", { auth: false });
  return areasDoServidor(raw);
}

// ===== POST /app/inscricoes (genérico, todos os tipos) =====
export type InscricaoVoluntariado = {
  tipo: "voluntariado";
  nome: string;
  sobrenome: string;
  nome_completo: string;
  email: string;
  telefone: string;
  cpf: string;
  nome_mae: string | null;
  // Inscrição por área (16/12/2026 · `lib/volAreas.ts`): chaves de até 2 áreas,
  // na ordem de interesse, e dos cultos em que a pessoa pode servir. O ERP
  // valida e põe na triagem da coordenação. Kids/Bridge exigem
  // `consentimento_antecedentes: true` e `nome_mae`.
  areas?: string[];
  cultos?: string[];
  consentimento_antecedentes?: boolean;
  membro_id: string | null;
  // Explícito: true grava o aceite (mem_membros + prova); false bloqueia o
  // reuso do aceite antigo pelo trigger; ausente = comportamento antigo.
  whatsapp_optin?: boolean;
  // Turno de PREFERÊNCIA aos domingos (07/12/2026 · `lib/volTurno.ts`). Não é
  // disponibilidade: não restringe escala. O servidor saneia (inválido vira
  // ausente) e o binário antigo simplesmente não manda.
  turno_preferencia?: TurnoValor;
};

export type InscricaoGrupo = {
  tipo: "grupos";
  grupo_id: string;
  membro_id: string;
  nome: string;
  telefone: string;
  email: string;
};

// ===== Descoberta pública de grupos (mesma fonte do formulário do site) =====
// Endpoint público /api/public/grupos/buscar — traz os campos ricos (código,
// recorrência, faixa etária, líder) que o Supabase direto não junta. Permite
// os mesmos filtros do formulário público.
export type GrupoPublico = {
  id: string;
  codigo: string | null;
  nome: string;
  categoria: string | null;
  faixa_etaria: string | null;
  dia_semana: number | null;
  horario: string | null;
  recorrencia: string | null;
  local: string | null;
  descricao: string | null;
  bairro: string | null;
  lat: number | null;
  lng: number | null;
  lider_id: string | null;
  lider_nome: string | null;
  lider_foto: string | null;
  status_temporada: string | null;
  temporada: string | null;
  foto_url: string | null;
  dist_km?: number;
};

export function buscarGruposPublico(): Promise<GrupoPublico[]> {
  return apiGet<GrupoPublico[]>("/public/grupos/buscar", { auth: false });
}

export type InscricaoQualquer = InscricaoVoluntariado | InscricaoGrupo | (Record<string, unknown> & { tipo: string });

// `pastor_avisado` só vem no SOS (01/12/2026): false = o WhatsApp do pastor não saiu.
// `vinculado` só vem no voluntariado por culto (08/12/2026): true = já entrou no time.
export function criarInscricaoApi(body: InscricaoQualquer): Promise<{ ok: boolean; message?: string; pastor_avisado?: boolean; vinculado?: boolean }> {
  return apiPost<{ ok: boolean; message?: string; pastor_avisado?: boolean; vinculado?: boolean }>("/app/inscricoes", body);
}

import { normalizarVoluntariadoMe } from "./voluntariadoMe";

// ===== /app/voluntariado/me (fonte da verdade do status do voluntário) =====
export type VoluntariadoStatus = "inscrito" | "enviado_ministerio" | "integrado" | string;

export type VoluntariadoMe = {
  inscricao: {
    id: string;
    status: VoluntariadoStatus;
    area: string | null;
    ministerios_interesse: string[] | null;
    integrado_em: string | null;
  } | null;
  voluntario_ativo: boolean;
  /** Semana do mês (1..4) que a pessoa prefere servir · null = não declarou. */
  rodizio_semana?: number | null;
  /** Semanas do mês (1..5) em que está disponível · [] = todas (09/11/2026). */
  rodizio_semanas?: number[];
  escalas?: Array<{
    id: string;
    data: string;
    papel: string | null;
    confirmado: boolean | null;
    ministerio: string | null;
  }>;
};

export async function getVoluntariadoMe(): Promise<VoluntariadoMe> {
  // ⚠️ O `as VoluntariadoMe` que morava aqui era um CAST: `voluntario_ativo`
  // ausente chegava `undefined` e a tela de Servir mandava quem serve pro
  // formulário. A conferência vive em `lib/voluntariadoMe.ts` (pura, no portão).
  return normalizarVoluntariadoMe(await apiGet<unknown>("/app/voluntariado/me"));
}

export type DisponibilidadeSalva = {
  rodizio_semana: number | null;
  rodizio_semanas: number[] | null;
};

/**
 * A pessoa declara em quais SEMANAS do mês (1..5, várias) está disponível
 * (09/11/2026). Lista vazia = disponível em todas. Os cultos são POR TIME
 * (`salvarCultosDoTime`). Fora do que marcou, o automático não escala.
 */
export type CorpoDisponibilidade = { semanas: number[]; alternar?: { semana: number; marcada: boolean } };
export function salvarDisponibilidade(d: CorpoDisponibilidade) {
  return apiPatch<DisponibilidadeSalva>("/app/voluntariado/me/rodizio", d);
}

/** O admin/líder ajusta as semanas de alguém (mesmo corpo). */
export function salvarDisponibilidadeDe(pessoaId: string, d: CorpoDisponibilidade) {
  return apiPatch<DisponibilidadeSalva>(`/app/voluntariado/admin/pessoas/${pessoaId}/rodizio`, d);
}

// ===== MEUS TIMES · a pessoa vê onde está e decide (09/11/2026) =====
export type MeuTime = {
  team_id: string;
  team_name: string;
  area: string | null;
  funcoes: string[];
  /** Cultos em que serve NESTE time · null = todos. */
  cultos: string[] | null;
  /** Cultos que ESTE time oferece (Kids: só domingo e quarta · 11/11). Ausente = servidor antigo. */
  cultos_opcoes?: unknown;
};

/** Os times da própria pessoa + o catálogo de cultos pra escolher. */
export function getMeusTimes() {
  return apiGet<{ times: MeuTime[]; cultos_opcoes: CultoOpcao[] }>("/app/voluntariado/me/times");
}

/** Escolhe os cultos em que serve NESTE time (mínimo 1; todos = sem restrição). */
export function salvarCultosDoTime(teamId: string, serviceTypeIds: string[]) {
  return apiPatch<{ ok: boolean; cultos: string[] | null }>(
    `/app/voluntariado/me/times/${encodeURIComponent(teamId)}/cultos`,
    { service_type_ids: serviceTypeIds },
  );
}

/** Sai do time (o servidor desativa o vínculo; a coordenação desfaz pelo sistema). */
export function sairDoTime(teamId: string) {
  return apiDelete<{ ok: boolean }>(`/app/voluntariado/me/times/${encodeURIComponent(teamId)}`);
}

// ===== ADMIN do Servir · pessoas × times × cultos (só papel admin; o servidor trava com 403) =====
export type AdminPessoa = { id: string; full_name: string; avatar_url: string | null; rodizio_semana: number | null; times: string[];
  /** Inscrita pelo formulário e ainda sem perfil: id `insc:<id>`, sem times.
   *  `turno_preferencia` (07/12/2026): só PREFERÊNCIA de domingo; ausente = servidor antigo. */
  inscricao?: { id: string; status: string; area: string | null; turno_preferencia?: TurnoValor | null };
};
export type AdminVinculo = {
  id: string; team_id: string; team_name: string | null; team_area: string | null;
  position_id: string | null; position_name: string | null;
  /** null = serve em TODOS os cultos deste time. */
  service_type_ids: string[] | null;
  /** Cultos que o TIME oferece (Kids: só domingo e quarta · 11/11). Ausente = servidor antigo. */
  tipos_permitidos?: string[];
  is_active: boolean;
};
export type AdminPessoaDetalhe = {
  pessoa: {
    id: string; full_name: string; avatar_url: string | null; telefone: string | null; rodizio_semana: number | null;
    /** Disponibilidade declarada (09/11/2026) · ausente = servidor antigo. */
    rodizio_semanas?: number[] | null;
  };
  /** admin vê tudo; lider vê só os times que lidera. */
  escopo?: "admin" | "lider";
  vinculos: AdminVinculo[];
  /** Datas que a pessoa bloqueou e ainda não passaram (03/12/2026). Ausente = servidor antigo. */
  indisponibilidades?: { id: string; unavailable_from: string; unavailable_to: string; reason: string | null; horario?: string | null }[];
  /** Vínculos em times que ESTA pessoa não lidera (escondidos, mas declarados). */
  vinculos_fora?: number;
  /** Pode mexer no domingo de preferência (líder só se a pessoa está num time dele). */
  pode_rodizio?: boolean;
  /** Tem cadastro da igreja ligado ao perfil (sem ele não dá pra tornar líder). Servidor antigo não manda. */
  tem_cadastro?: boolean;
  /** Inscrição do formulário (aberta). Sem perfil ainda: `pessoa.id` é `insc:<id>`.
   *  `turno_preferencia` (07/12/2026): só PREFERÊNCIA de domingo; ausente = servidor antigo. */
  inscricao?: { id: string; status: string; area: string | null; turno_preferencia?: TurnoValor | null } | null;
  /** Cultos de liderança/editor, vindos do servidor (a lista não vive no app). */
  opcoes_culto?: { chave: string; rotulo: string }[];
  /** Só admin: torna editor de culto (escala todos os times daquele culto). */
  pode_editor_culto?: boolean;
  editor_culto?: string[];
  /** Líder da área inteira (só funcionário, dado no ERP · 01/12/2026). O app só mostra. */
  lider_areas?: string[];
  /** `posicoes` = só as funções que a pessoa AINDA não tem no time; `todas_ocupadas` = já tem todas.
   *  `lideranca` = chaves de culto em que ela lidera o time (["todos"] ou avulsos). */
  times: { id: string; name: string; area: string | null; posicoes: { id: string; name: string }[]; todas_ocupadas?: boolean; lider?: boolean; lideranca?: string[] }[];
  tipos: { id: string; name: string; recurrence_day: number | null; recurrence_time: string | null }[];
};
/** `total` = quantos o nome achou (a lista vem cortada em 30). Servidor antigo devolve só a lista. */
export async function buscarPessoasServir(q: string): Promise<{ itens: AdminPessoa[]; total: number }> {
  const r = await apiGet<AdminPessoa[] | { itens: AdminPessoa[]; total: number }>(`/app/voluntariado/admin/pessoas?q=${encodeURIComponent(q)}&com_total=1`);
  return Array.isArray(r) ? { itens: r, total: r.length } : r;
}
export function getPessoaServir(id: string) {
  return apiGet<AdminPessoaDetalhe>(`/app/voluntariado/admin/pessoas/${id}`);
}
/** Vincular avança a inscrição aberta da pessoa (`inscricao.para`); `insc:<id>` cria o perfil (`volunteer_profile_id`). */
export function vincularAoTime(body: { volunteer_profile_id: string; team_id: string; position_id?: string }) {
  return apiPost<AdminVinculo & { volunteer_profile_id?: string; inscricao?: { id: string; de: string; para: string } | null }>("/app/voluntariado/admin/vinculos", body);
}
/** `service_type_ids` vale pra PESSOA no TIME inteiro (o servidor espalha); marcar todos grava "todos". */
export function atualizarVinculo(id: string, body: { service_type_ids?: string[] | null; position_id?: string | null }) {
  return apiPatch<AdminVinculo>(`/app/voluntariado/admin/vinculos/${id}`, body);
}
export function tirarDoTime(id: string) {
  return apiDelete<{ ok: true; id: string }>(`/app/voluntariado/admin/vinculos/${id}`);
}
/** Liderança do time num culto (`culto` = chave de `opcoes_culto`; "todos" = o time inteiro). Admin ou outro líder do time. */
export function tornarLider(pessoaId: string, teamId: string, culto: string) {
  return apiPost<{ ok: true; lideranca: string[] }>(`/app/voluntariado/admin/pessoas/${pessoaId}/lideranca`, { team_id: teamId, culto });
}
export function tirarLideranca(pessoaId: string, teamId: string, culto?: string) {
  const q = culto ? `?culto=${encodeURIComponent(culto)}` : "";
  return apiDelete<{ ok: true; lideranca: string[] }>(`/app/voluntariado/admin/pessoas/${pessoaId}/lideranca/${teamId}${q}`);
}
/** Editor de culto: monta a escala de todos os times daquele culto. Só admin. */
export function tornarEditorDeCulto(pessoaId: string, culto: string) {
  return apiPost<{ ok: true; editor_culto: string[] }>(`/app/voluntariado/admin/pessoas/${pessoaId}/editor-culto`, { culto });
}
export function tirarEditorDeCulto(pessoaId: string, culto: string) {
  return apiDelete<{ ok: true; editor_culto: string[] }>(`/app/voluntariado/admin/pessoas/${pessoaId}/editor-culto/${encodeURIComponent(culto)}`);
}
/** Link da ficha de inscrição do voluntariado, com o nome pré-preenchido, e o texto pro WhatsApp. */
export function conviteServir(nome: string) {
  return apiGet<{ url: string; texto: string }>(`/app/voluntariado/admin/convite?nome=${encodeURIComponent(nome)}`);
}

// ===== /app/grupos/* (líder/supervisor aprova inscrições do grupo) =====
export type GrupoPapel = {
  lider: boolean;
  supervisor: boolean;
  admin_grupos: boolean;
  grupos_liderados: { id: string; nome: string }[];
  grupos_supervisionados: { id: string; nome: string }[];
};

export type GrupoPedido = {
  id: string;
  grupo_id: string;
  grupo_nome: string;
  nome: string;
  telefone: string | null;
  email: string | null;
  origem: string | null;
  created_at: string;
};

export function getGrupoPapel(): Promise<GrupoPapel> {
  return apiGet<GrupoPapel>("/app/grupos/papel");
}

export function listarPedidosGrupo(): Promise<{ admin: boolean; pedidos: GrupoPedido[] }> {
  return apiGet<{ admin: boolean; pedidos: GrupoPedido[] }>("/app/grupos/pedidos");
}

/* ─────────────────────────────────────────────────────────────────────────
 * ⚠️⚠️ ESCRITAS QUE SAÍRAM DO SUPABASE DIRETO (auditoria 06/08/2026 · Onda 2)
 *
 * A LEI do projeto é "quem decide o que é válido é o BACKEND". Três telas ainda
 * escreviam direto na tabela, e cada uma tinha um estrago próprio:
 *   · perfil       → a RPC `app_salvar_membro` vinculava a conta a um cadastro
 *                    por CPF, telefone OU **nome exato**, sem prova de posse;
 *   · indisponib.  → gravava em `vol_availability`, onde só service_role tem
 *                    policy desde 15/06 — a tabela está VAZIA: nunca funcionou;
 *   · editar grupo → a RLS barra supervisor e o update sem `.select()` voltava
 *                    0 linhas SEM erro, com a tela dizendo "Grupo atualizado".
 * ───────────────────────────────────────────────────────────────────────── */

export type PerfilMembroSalvo = {
  id: string;
  nome: string | null;
  telefone: string | null;
  data_nascimento: string | null;
  cpf: string | null;
  foto_url: string | null;
};

/**
 * Salva a ficha do membro JÁ vinculado à conta.
 * ⚠️ NÃO manda CPF: vincular conta a cadastro é ato de IDENTIDADE e passa só por
 * `/app/identidade/*` (CPF acha o cadastro → código vai pro contato DO CADASTRO
 * → quem prova posse é vinculado). O endpoint nem aceita `cpf` no allowlist.
 */
export async function salvarPerfilMembro(dados: {
  nome?: string | null;
  telefone?: string | null;
  data_nascimento?: string | null;
  endereco?: string | null;
}): Promise<PerfilMembroSalvo> {
  return apiPut<PerfilMembroSalvo>("/app/membro/perfil", dados);
}

export type IndisponibilidadeApi = {
  id: string;
  unavailable_from: string;
  unavailable_to: string;
  reason: string | null;
  /** Bloqueio de UM horário ('HH:MM', Brasília) num dia só · null = dia inteiro (07/12/2026). */
  horario?: string | null;
};

/** Escala já feita que cai no bloqueio novo: bloquear NÃO tira ninguém dela. */
export type EscalaNoBloqueio = {
  schedule_id: string;
  service_id: string;
  culto: string | null;
  quando: string | null;
  equipe: string | null;
  funcao: string | null;
};

/** Um horário de culto do dia, com os nomes dos cultos que começam nele. */
export type HorarioDoDia = { hora: string; nomes: string[] };

/** Os horários de culto de um dia (AAAA-MM-DD), para bloquear um horário só. Vazio = não há culto. */
export async function horariosDoDiaApi(dataISO: string): Promise<HorarioDoDia[]> {
  const r = await apiGet<{ data: string; horarios: HorarioDoDia[] }>(
    `/app/voluntariado/horarios-do-dia?data=${encodeURIComponent(dataISO)}`,
  );
  return Array.isArray(r?.horarios) ? r.horarios : [];
}

/** Janelas em que o voluntário não pode servir. */
export async function listarIndisponibilidadesApi(): Promise<IndisponibilidadeApi[]> {
  const r = await apiGet<IndisponibilidadeApi[]>("/app/voluntariado/indisponibilidades");
  return Array.isArray(r) ? r : [];
}

export async function adicionarIndisponibilidadeApi(
  inicio: string,
  fim: string,
  motivo: string | null,
  /** Só alguns horários de UM dia ('HH:MM'). Ausente = o dia inteiro (07/12/2026). */
  horarios?: string[],
): Promise<IndisponibilidadeApi & { escalas_no_bloqueio?: EscalaNoBloqueio[]; dia_inteiro?: boolean }> {
  return apiPost<IndisponibilidadeApi & { escalas_no_bloqueio?: EscalaNoBloqueio[]; dia_inteiro?: boolean }>("/app/voluntariado/indisponibilidade", {
    inicio,
    fim,
    motivo: motivo?.trim() || null,
    ...(horarios && horarios.length ? { horarios } : {}),
  });
}

export async function removerIndisponibilidadeApi(id: string): Promise<void> {
  await apiDelete(`/app/voluntariado/indisponibilidade/${encodeURIComponent(id)}`);
}

export type GrupoEditavel = {
  id: string;
  nome: string;
  categoria: string | null;
  descricao: string | null;
  tema: string | null;
  dia_semana: number | null;
  horario: string | null;
  local: string | null;
  endereco: string | null;
  bairro: string | null;
};

/**
 * Edita o grupo. É PATCH: só vai o que mudou, e o servidor tem allowlist —
 * `lider_id`, `ativo`, `temporada` e `aceitando_inscricoes` NÃO são editáveis
 * por aqui (o PUT do web é update de objeto inteiro e apagaria esses campos).
 * O servidor devolve 409 se nenhuma linha for afetada, em vez de fingir sucesso.
 */
/** O que a tela pode mandar. Aceita `null` de propósito: campo esvaziado é
 *  "limpar" (e `nome` vazio o servidor recusa com 400, que é o certo). */
export type GrupoEdicaoPatch = {
  nome?: string | null;
  categoria?: string | null;
  descricao?: string | null;
  tema?: string | null;
  dia_semana?: number | null;
  horario?: string | null;
  local?: string | null;
  endereco?: string | null;
  bairro?: string | null;
};

export async function editarGrupo(
  grupoId: string,
  campos: GrupoEdicaoPatch,
): Promise<GrupoEditavel> {
  const r = await apiPut<{ ok: boolean; grupo: GrupoEditavel }>(
    `/app/grupos/${encodeURIComponent(grupoId)}`,
    campos,
  );
  return r.grupo;
}

/**
 * Capa do grupo · SAI PELO BACKEND (07/08/2026 · fecho da Onda 2).
 *
 * ⚠️ O caminho antigo (`supabase.storage.upload` + UPDATE direto em
 * `mem_grupos`) nunca gravou NADA: 0 de 278 linhas com `foto_url` e 0 objetos
 * no bucket. Eram dois defeitos empilhados — a policy do bucket exigindo
 * `is_admin_or_diretor()`, e o UPDATE sem `.select()` que dizia "Capa
 * atualizada." com 0 linhas afetadas. Ver `backend/routes/app.js`.
 *
 * ⚠️ Quem manda na `foto_url` final é o SERVIDOR (ele decide o caminho e a
 * extensão) — a tela aplica o que voltar, nunca o que ela mesma montou.
 */
export async function enviarCapaGrupo(
  grupoId: string,
  arquivo: { uri: string; name: string; type: string },
): Promise<string | null> {
  const r = await apiUpload<{ ok: boolean; foto_url: string | null }>(
    `/app/grupos/${encodeURIComponent(grupoId)}/foto`,
    "foto",
    arquivo,
  );
  return r?.foto_url ?? null;
}

/**
 * Foto de PERFIL · sai pelo backend (10/08/2026 · Onda B).
 *
 * ⚠️ O caminho antigo (`fetch(asset.uri)` + `.arrayBuffer()` + upload direto)
 * nunca chegava ao Storage no Android, onde a URI do ImagePicker é
 * `content://…`. Medido: 18 de 121 profiles têm foto — o caminho de GRAVAÇÃO
 * funciona; era o UPLOAD que falhava.
 * ⚠️ Quem decide a URL final é o SERVIDOR (caminho único por upload).
 */
export async function enviarFotoPerfil(
  arquivo: { uri: string; name: string; type: string },
): Promise<string | null> {
  const r = await apiUpload<{ ok: boolean; avatar_url: string | null }>(
    "/app/membro/foto", "foto", arquivo,
  );
  return r?.avatar_url ?? null;
}

/** Foto no chat do assistente (multipart: `foto` + texto/conversa_id/client_id). */
export function enviarAnexoAssistente(
  arquivo: { uri: string; name: string; type: string },
  opts: { texto?: string; conversa_id?: string; client_id: string; expectedUserId?: string },
): Promise<{ conversa_id: string; resposta: string | null; escalado: boolean; acao?: unknown; persistido?: boolean; limitado?: boolean }> {
  return apiUpload("/app/assistente/anexo", "foto", arquivo, {
    ...(opts.texto ? { texto: opts.texto } : {}),
    ...(opts.conversa_id ? { conversa_id: opts.conversa_id } : {}),
    client_id: opts.client_id,
  }, { expectedUserId: opts.expectedUserId });
}

/** Tira a capa do grupo (o app só sabia SUBSTITUIR — foto errada não tinha desfazer). */
export async function removerCapaGrupo(grupoId: string): Promise<void> {
  await apiDelete<{ ok: boolean }>(`/app/grupos/${encodeURIComponent(grupoId)}/foto`);
}

export async function contarPedidosGrupo(): Promise<number> {
  const r = await apiGet<{ count: number }>("/app/grupos/pedidos/count");
  return r?.count ?? 0;
}

export function aprovarPedidoGrupo(id: string): Promise<{ ok: boolean }> {
  return apiPost<{ ok: boolean }>(`/app/grupos/pedidos/${encodeURIComponent(id)}/aprovar`, {});
}

export function recusarPedidoGrupo(id: string, motivo: string): Promise<{ ok: boolean }> {
  return apiPost<{ ok: boolean }>(`/app/grupos/pedidos/${encodeURIComponent(id)}/rejeitar`, { motivo });
}

// ===== Grupos · GERENCIAR (tudo do líder num lugar só · 05/08/2026) =====
// Pedido do Marcos: "ao apertar gerenciar grupo, ali devem ter TODAS as opções
// para se fazer em um grupo". Os endpoints ficam em routes/app.js e reusam os
// escritores canônicos do ERP (RPC de encontro, aprovarPedidoCore).

/**
 * Funções que o APP pode dar. ⚠️⚠️ DUAS COISAS DIFERENTES (corrigido 05/08 por
 * esclarecimento do Marcos — eu tinha confundido as duas):
 *
 *  · `funcao='lider'` no roster é **CADASTRO**: registra que a pessoa lidera
 *    junto. Pode haver vários, e nenhum recebe mensagem por isso.
 *  · `mem_grupos.lider_id` é a **LÍDER PRINCIPAL**: é ela que recebe o WhatsApp
 *    do grupo (lei de 31/07, um destinatário só) e **não pode se remover**.
 *
 * Palavras dele: "só o líder principal recebe mensagem e ele não pode remover a
 * si mesmo, os outros seria apenas para sabermos no cadastro, mas não receberia
 * mensagem nenhum". Por isso `lider` ENTRA aqui, e quem segue protegido é a
 * PESSOA que é `lider_id` (o servidor recusa mudar função/saída dela).
 * ⚠️ `supervisor` e `coordenador` seguem fora: são papéis da hierarquia de
 * supervisão, não do roster do grupo.
 *
 * ⚠️⚠️ `co_lider` SAIU (Marcos · 25/08/2026): *"nós não usamos o termo
 * co-líder, pode excluir esse termo, se alguém estiver com essa categoria,
 * coloque para líder em treinamento e exclua."* Quem tinha virou
 * `lider_treinamento` na migration 20260825170000, e o CHECK do banco recusa
 * gravá-lo de novo — mandar o valor daqui só produziria erro na tela.
 *
 * ⚠️⚠️ E `lider_treinamento` passou a GERENCIAR o grupo, no mesmo pedido:
 * *"quero que quem for líder em treinamento também possa gerenciar grupo."* Quem
 * decide isso é o SERVIDOR (`gruposPapelApp`) — esta lista é só o que a tela
 * oferece pra marcar.
 */
export const FUNCOES_QUE_O_APP_DA = ["frequentador", "lider_treinamento", "lider"] as const;
export type FuncaoApp = (typeof FUNCOES_QUE_O_APP_DA)[number];

export function mudarFuncaoMembroGrupo(grupoId: string, rowId: string, funcao: FuncaoApp) {
  return apiPut<{ ok: boolean; funcao: string }>(
    `/app/grupos/${grupoId}/membros/${rowId}/funcao`, { funcao }
  );
}

export function registrarSaidaGrupo(grupoId: string, rowId: string, motivo?: string) {
  return apiPost<{ ok: boolean }>(
    `/app/grupos/${grupoId}/membros/${rowId}/sair`, { motivo: motivo || "" }
  );
}

/**
 * SOLICITAR transferência — sem escolher destino.
 *
 * ⚠️⚠️ MUDOU EM 25/08/2026 (Marcos): *"eu quero que o líder de grupo não escolha
 * para onde ele está transferindo, eu quero que ele aperte e solicite
 * transferência, isso vai para caixa de entradas como pendente para Naná
 * gerenciar."* O parâmetro `destinoGrupoId` MORREU — o líder só oferecia os
 * grupos que ele mesmo gerencia, e o destino certo raramente é um deles.
 *
 * ⚠️ A pessoa NÃO sai do grupo agora: ela continua onde está até a coordenação
 * resolver. Tirar aqui a deixaria sem grupo nenhum no meio do caminho.
 */
export function transferirMembroGrupo(grupoId: string, rowId: string, motivo?: string) {
  return apiPost<{ ok: boolean; transferencia_id?: string | null; ja_pedido?: boolean }>(
    `/app/grupos/${grupoId}/membros/${rowId}/transferir`, motivo ? { motivo } : {}
  );
}

/**
 * Cadastrar pessoa NOVA já dentro do grupo (Pr. Nélio e Natasha · 25/08/2026).
 *
 * ⚠️ Ela nasce APROVADA: nenhum WhatsApp, nenhuma confirmação. Quem decide é o
 * líder, com a pessoa na frente dele.
 * ⚠️ Obrigatórios só `nome` e `telefone` — o resto o servidor valida quando vem,
 * e cadastro incompleto aparece na fila de "faltam dados" da coordenação.
 * ⚠️ `pessoa_nova: false` significa que o matcher LIGOU num cadastro que já
 * existia. A tela tem que dizer isso, senão o líder acha que não funcionou e
 * tenta de novo com outro nome — que é o comportamento que fabrica duplicata.
 */
export function cadastrarPessoaGrupo(
  grupoId: string,
  dados: {
    // ⚠️⚠️ OBRIGATÓRIOS — os MESMOS do formulário público de grupos (Marcos ·
    // 25/08: *"queremos cadastro completo, os mesmos campos que solicitam a
    // inscrição de grupos"*). Quem valida é o servidor, pelo
    // `inscricaoContrato.validarCamposPadrao`; se algum faltar ele devolve 400
    // com o campo, e a tela aponta.
    nome: string; telefone: string; email: string;
    data_nascimento: string; cpf: string;
    genero?: "masculino" | "feminino" | "";
    /** Fixo-OPCIONAL (Contrato de Inscrição · 28/07). */
    endereco?: string;
    /** ⚠️ Opt-in EXPLÍCITO, default false. O líder está declarando por outra
     *  pessoa, e o servidor grava isso como declaração de terceiro. */
    whatsapp_optin?: boolean;
    funcao?: "frequentador" | "visitante";
  },
) {
  return apiPost<{
    ok: boolean; membro_id: string; vinculo_id: string | null; nome: string;
    funcao: string; pessoa_nova: boolean; ligada_por: string | null;
    ja_no_grupo?: boolean; sem_cpf?: boolean;
  }>(`/app/grupos/${encodeURIComponent(grupoId)}/pessoas`, dados);
}

export type GrupoEncontro = {
  id: string;
  data: string;
  tema: string | null;
  observacoes: string | null;
  registrado_por_nome: string | null;
  presentes: number;
};

/**
 * Uma OCORRÊNCIA que já passou: o encontro que a recorrência do grupo produziu,
 * registrado ou não.
 *
 * ⚠️⚠️ É o conserto do defeito que o Marcos relatou em 25/08: *"quando eu não
 * preencho uma semana e preencho a outra ele dá meio que um bug — ele
 * provavelmente ficou em dúvida se eu estava registrando a presença do dia 18,
 * aí ele marcou que o encontro foi dia 24."* Não havia dúvida: **a tela nunca
 * mandava data**, e o servidor caía em "hoje". Agora a tela escolhe a data DESTA
 * lista e a manda.
 *
 * `status`: `registrado` (chamada feita) · `nao_registrado` (passou e ninguém
 * registrou — o "presença não registrada" que ele pediu, e que pode ser
 * registrada depois) · `cancelado` (o líder cancelou; NÃO é pendência).
 */
export type OcorrenciaEncontro = {
  data_original: string;
  data: string;
  horario: string | null;
  status: "registrado" | "nao_registrado" | "cancelado";
  motivo: string | null;
  dia_semana: number | null;
  registrado: boolean;
  /** ⚠️ Campos PRÓPRIOS porque `status` responde outra pergunta ("a chamada foi
   *  feita?") e colapsa os dois. Sem eles a tela não sabe que há exceção a
   *  DESFAZER, e o botão "voltar ao normal" nunca apareceria depois de uma
   *  correção — o líder ficaria preso com a data que acabou de mudar. */
  remarcado?: boolean;
  cancelado?: boolean;
  /** Chamada gravada num dia FORA da recorrência (inclusive as que nasceram com
   *  a data errada antes deste conserto). Nunca é escondida. */
  avulso?: boolean;
  encontro_id: string | null;
  presentes: number | null;
  tema: string | null;
  observacoes: string | null;
  registrado_por_nome: string | null;
  /** ⚠️ A cadência foi derivada do INÍCIO da temporada porque o grupo nunca
   *  registrou encontro (34 dos 35 não-semanais ativos, medido em 25/08): a data
   *  é PROPOSTA, não fato. A tela DIZ isso e oferece corrigir — e a correção vira
   *  âncora real, então na próxima leitura as datas param de ser estimadas. */
  data_estimada?: boolean;
  /** ⚠️ Janela de CORREÇÃO do passado, decidida no SERVIDOR. É régua DIFERENTE
   *  da remarcação do futuro (aquela proíbe data no passado); o app não
   *  recalcula nenhuma das duas. */
  pode_corrigir?: boolean;
  corrigir_de?: string | null;
  corrigir_ate?: string | null;
};

export function getEncontrosGrupo(grupoId: string): Promise<{
  encontros: GrupoEncontro[];
  /** ⚠️ `null` = o servidor não conseguiu montar a agenda (ou é bundle novo
   *  contra backend antigo). A tela cai na lista crua — nunca afirma que não
   *  houve encontro. */
  ocorrencias?: OcorrenciaEncontro[] | null;
  ocorrencias_aviso?: string | null;
}> {
  return apiGet(`/app/grupos/${grupoId}/encontros`);
}

/**
 * A AGENDA do grupo até o fim da temporada (recorrência + exceções).
 *
 * ⚠️ Nenhuma destas datas é linha no banco: o encontro é DERIVADO de
 * `dia_semana` + `horario` + `recorrencia`. O que se guarda é a EXCEÇÃO
 * (remarcado/cancelado). O app não recalcula nada — inclusive a JANELA de
 * remarcação (`remarcar_de`/`remarcar_ate`) vem pronta, pra não existirem duas
 * réguas discordando sobre o que pode.
 */
export type OcorrenciaAgenda = {
  data_original: string;
  data: string;
  horario: string;
  inicio: string;
  status: "normal" | "cancelado" | "remarcado";
  motivo: string | null;
  dia_semana: number;
  pode_remarcar: boolean;
  remarcar_de: string | null;
  remarcar_ate: string | null;
  ancora_incerta: boolean;
};

/**
 * A PRÓPRIA pessoa sai do grupo (pedido da Naná · 18/08).
 *
 * ⚠️ Não é o mesmo endpoint do líder registrando a saída de um participante —
 * aquele exige gate de gestão. Este é a pessoa saindo de si mesma.
 * O servidor recusa (409) se ela liderar ou co-liderar o grupo.
 */
export function sairDoGrupo(grupoId: string, motivo?: string): Promise<{ ok: boolean; saiu: number }> {
  return apiPost(`/app/meu-grupo/${grupoId}/sair`, motivo ? { motivo } : {});
}

export function getAgendaGrupo(grupoId: string): Promise<{
  grupo?: { id: string; nome: string; dia_semana: number | null; horario: string | null; recorrencia?: string };
  ocorrencias: OcorrenciaAgenda[];
  /** O encontro ANTERIOR (mais recente até hoje) já com a exceção aplicada.
   *  `null` = não há, ou foi cancelado (sem pendência de chamada). */
  anterior?: { data_original: string; data: string; status: string } | null;
  aviso?: string;
}> {
  return apiGet(`/app/grupos/${grupoId}/agenda`);
}

/**
 * O encontro ABERTO: quem esteve presente, com NOME.
 *
 * ⚠️ Sob demanda (ao tocar no card), não na lista: seriam 24 encontros × N
 * pessoas a cada abertura de tela.
 * ⚠️ `presentes` só tem quem ESTEVE — a RPC não cria linha pra ausente, então
 * a tela não pode listar faltosos sem inventá-los a partir do roster de HOJE.
 */
// ⚠️ `Omit` porque na LISTA `presentes` é a CONTAGEM e aqui é a lista de gente —
// mesmo nome, tipos diferentes. Estender direto não compila, e é bom que não:
// são duas respostas distintas do servidor.
export type GrupoEncontroDetalhe = Omit<GrupoEncontro, "presentes"> & {
  presentes: { membro_id: string | null; nome: string }[];
};

export function getEncontroDetalhe(grupoId: string, encontroId: string) {
  return apiGet<{ encontro: GrupoEncontroDetalhe }>(
    `/app/grupos/${encodeURIComponent(grupoId)}/encontros/${encodeURIComponent(encontroId)}`
  );
}

/** Registra a frequência do encontro. `presentes` = ids de MEMBRO (não da linha
 *  do roster) — o servidor confere contra o roster ativo. */
export function registrarEncontroGrupo(
  grupoId: string,
  body: { data?: string; tema?: string; observacoes?: string; presentes: string[] }
) {
  return apiPost<{ ok: boolean; encontro_id: string; presentes: number }>(
    `/app/grupos/${grupoId}/encontros`, body
  );
}

/** O líder pede ajuda à coordenação. Chega como notificação + push pra quem
 *  cuida de Grupos (não abre "ticket" — não existe fila com resolvido ainda). */
export function pedirAjudaGrupo(grupoId: string, mensagem: string) {
  return apiPost<{ ok: boolean }>(`/app/grupos/${grupoId}/ajuda`, { mensagem });
}

export type GrupoMaterial = {
  id: string;
  nome: string;
  tipo: string | null;
  url: string | null;
  etiquetas: string[];
  estudo_semana: boolean;
  created_at: string;
};

export function getMateriaisGrupo(grupoId: string): Promise<{ materiais: GrupoMaterial[] }> {
  return apiGet<{ materiais: GrupoMaterial[] }>(`/app/grupos/${grupoId}/materiais`);
}

// Grupos que EU gerencio (líder OU supervisor) — com contagens. Faz o app
// "ver os grupos que gerencio" mesmo sem nenhuma inscrição pendente.
export type GrupoMeu = {
  id: string;
  nome: string;
  dia_semana: number | null;
  horario: string | null;
  local: string | null;
  bairro: string | null;
  categoria: string | null;
  aceitando_inscricoes: boolean | null;
  membros_ativos: number;
  pendentes: number;
  /** Papel decidido pelo SERVIDOR — ver `lib/papelGrupo.ts`. */
  papel?: string | null;
};
export function listarMeusGruposLider(): Promise<{ admin: boolean; grupos: GrupoMeu[] }> {
  return apiGet<{ admin: boolean; grupos: GrupoMeu[] }>("/app/grupos/meus");
}

// Detalhe do grupo (líder): roster ativo + inscrições pendentes daquele grupo.
export type GrupoMembro = {
  /** id da LINHA do roster (`mem_grupo_membros.id`) — é o que as ações usam. */
  id: string;
  /** id da PESSOA (`mem_membros.id`) — é o que a chamada de frequência manda. */
  membro_id: string | null;
  nome: string;
  telefone: string | null;
  funcao: string | null;
  entrou_em: string | null;
  presencas: number | null;
  /**
   * Marcadores de jornada (batismo · Next · servir · devocional). Quem decide
   * o que entra aqui é o SERVIDOR — generosidade nunca chega por esta rota.
   * Opcional: servidor antigo não manda, e a tela só deixa de desenhar.
   * Ver `lib/marcadoresJornada.ts`.
   */
  marcadores?: Marcadores | null;
};
export type GrupoRoster = {
  grupo: {
    id: string; nome: string; dia_semana: number | null; horario: string | null;
    local: string | null; endereco: string | null; bairro: string | null;
    descricao: string | null; categoria: string | null; aceitando_inscricoes: boolean | null;
    /** 'temporada' | 'sempre_aberto' | 'fechado' — decide o link de convite (lib/convite.ts). */
    modo_inscricao?: string | null;
    /**
     * ⚠️ A LÍDER PRINCIPAL. `funcao='lider'` no roster é só CADASTRO (pode ter
     * vários, nenhum recebe mensagem por isso); quem recebe o WhatsApp do grupo
     * é ESTA pessoa, e é ela que não pode mudar de função nem sair pelo app.
     */
    lider_id: string | null;
  };
  membros: GrupoMembro[];
  pendentes: GrupoPedido[];
  /**
   * ⚠️ Papel DESTA pessoa NESTE grupo, decidido pelo servidor (07/08/2026):
   * `lider` | `supervisor` | `admin` | `nenhum`. É o que faz a tela de destino
   * RE-CONFERIR em vez de confiar no que veio na navegação (deep link).
   * Ausente em servidor antigo → `lib/papelGrupo.ts` cai na tela completa.
   */
  meu_papel?: string | null;
};
export function getGrupoRoster(id: string): Promise<GrupoRoster> {
  return apiGet<GrupoRoster>(`/app/grupos/${encodeURIComponent(id)}/membros`);
}

// ── Visita de supervisão (07/08/2026) ───────────────────────────────────────
// ⚠️ Endpoint SEPARADO do encontro de propósito: a frequência é do GRUPO (vai
// pro líder) e a visita é do SUPERVISOR. Quando o interruptor "estive presente"
// está desligado, a tela chama SÓ a frequência — é isso que faz o interruptor
// ter efeito no indicador (ver `lib/visitaSupervisao.ts`).
export type VisitaSupervisao = {
  id: string;
  data_visita: string;
  observacao: string | null;
  status: string;
};

export function registrarVisitaGrupo(
  grupoId: string,
  body: { data_visita: string; observacao: string | null }
) {
  return apiPost<{ ok: boolean; visita: VisitaSupervisao }>(
    `/app/grupos/${encodeURIComponent(grupoId)}/visitas`, body
  );
}

export function listarVisitasGrupo(grupoId: string) {
  return apiGet<{ visitas: VisitaSupervisao[] }>(
    `/app/grupos/${encodeURIComponent(grupoId)}/visitas`
  );
}

// ===== /app/next (NEXT) =====
// ⚠️ `id` é um `next_encontros.id` (MODELO VIVO do Next: turma → encontro →
// matrícula → presença). Até 05/08/2026 o backend devolvia `next_eventos.id`, a
// camada aposentada no cutover de turmas — e como os 8 eventos 'agendado' têm
// data máxima 21/06, a lista vinha VAZIA com 2 turmas abertas no sistema. Ver a
// varredura app × ERP no topo deste CLAUDE.md.
export type NextEncontro = {
  id: string;
  data: string;             // ISO date
  titulo: string;           // tema do encontro; sem tema, o nome da turma
  inscrito: boolean;        // tem matrícula na turma do encontro
  check_in_at: string | null;
  pode_checkin_hoje: boolean;
  turma_id?: string;
  turma_nome?: string | null;
  horario?: string | null;
  local?: string | null;
  disponivel_inscricao?: boolean;
  /** O servidor decide: matriculado e sem check-in. API antiga não manda o campo. */
  pode_trocar_turma?: boolean;
};

export type NextMe = {
  escolha_encontro?: boolean;
  inscrito_next: boolean;
  encontros: NextEncontro[];
  igreja: { lat: number; lng: number; raio_m: number; local?: string } | null;
};

export async function getNextMe(): Promise<NextMe> {
  const raw = await apiGet<unknown>("/app/next/me?versao=2");
  const obj = (raw && typeof raw === "object" && "data" in (raw as object))
    ? (raw as { data: unknown }).data
    : raw;
  return obj as NextMe;
}

export type NextInscreverResp = {
  ok: boolean;
  jaInscrito?: boolean;
  evento?: NextEncontro;
};

export function inscreverNext(encontroId: string): Promise<NextInscreverResp> {
  return apiPost<NextInscreverResp>("/app/next/inscrever", { encontro_id: encontroId });
}

/** Troca a data da inscrição (move a matrícula; não cria outra). */
export function trocarTurmaNext(encontroId: string): Promise<NextInscreverResp> {
  return apiPost<NextInscreverResp>("/app/next/trocar-turma", { encontro_id: encontroId });
}

export type NextCheckinErro = {
  ok: false;
  error: string;
  distancia_m?: number;
  needLocation?: boolean;
  status: number;
};

export type NextCheckinResp =
  | { ok: true; check_in_at: string }
  | NextCheckinErro;

export async function checkinNext(
  eventoId: string,
  lat: number,
  lng: number
): Promise<NextCheckinResp> {
  try {
    const data = await apiPost<{ ok: boolean; check_in_at: string }>(
      `/app/next/encontros/${encodeURIComponent(eventoId)}/checkin`,
      { lat, lng }
    );
    return { ok: true, check_in_at: data.check_in_at };
  } catch (e) {
    const err = e as Error & { status?: number; raw?: unknown };
    // apiPost lança Error com .status; o body veio em .message OU como JSON.
    // O backend devolve { error, distancia_m?, needLocation? } — tenta extrair.
    let body: Record<string, unknown> = {};
    try {
      body = JSON.parse(err.message) as Record<string, unknown>;
    } catch {
      body = { error: err.message };
    }
    return {
      ok: false,
      error: (body.error as string) ?? err.message ?? "Falha no check-in.",
      distancia_m: typeof body.distancia_m === "number" ? body.distancia_m : undefined,
      needLocation: body.needLocation === true,
      status: err.status ?? 500,
    } as NextCheckinErro;
  }
}

// ===== /app/next — RESPONSÁVEL de turma =====
// Espelha o líder de grupo, mas para a turma do Next. O papel vem do membro
// logado: turmas onde next_turmas.responsavel_id = membro.id.
export type NextTurmaResumo = {
  id: string;
  nome: string;
  status: string;
  observacoes?: string | null;
  origem_mes?: string | null;
  created_at?: string | null;
};

export type NextPapel = {
  responsavel: boolean;
  turmas: NextTurmaResumo[];
};

export function getNextPapel(): Promise<NextPapel> {
  return apiGet<NextPapel>("/app/next/papel");
}

export type NextTurmaEncontro = {
  id: string;
  turma_id: string;
  numero: number | null;
  data: string | null;
  tema: string | null;
};

export type NextMatricula = {
  id: string;
  nome: string | null;
  sobrenome: string | null;
  telefone: string | null;
  status: string | null;
  check_in_at: string | null;
};

export type NextPresenca = {
  encontro_id: string;
  matricula_id: string;
  presente: boolean;
};

export type NextTurmaDetalhe = {
  turma: NextTurmaResumo & { responsavel_id?: string | null };
  encontros: NextTurmaEncontro[];
  matriculas: NextMatricula[];
  presencas: NextPresenca[];
};

export function getNextTurma(turmaId: string): Promise<NextTurmaDetalhe> {
  return apiGet<NextTurmaDetalhe>(`/app/next/turmas/${encodeURIComponent(turmaId)}`);
}

// ===== /app/next — GESTÃO pelo VOLUNTÁRIO (03/09/2026) =====
// ⚠️⚠️ POR QUE ISTO EXISTE. `getNextPapel` gateia por POSSE
// (`next_turmas.responsavel_id = membro.id`) e as turmas vivas têm esse campo
// NULO — medido em 03/09: 44 turmas, ZERO com dono. Ou seja `responsavel`
// respondia `false` pra TODO MUNDO e a seção "Turmas que você conduz" nunca
// renderizava: a tela de gestão existia e era inalcançável.
//
// O portão passou a ser a MATRIZ DE PERMISSÃO (módulo `next` >= 2) **EM UNIÃO**
// com a posse — quem é responsável de turma continua entrando sem nível. Quem
// decide é o SERVIDOR (`backend/utils/nextGestaoApp.js`); aqui a tela só
// pergunta e obedece.
export type NextTurmaGestao = NextTurmaResumo & {
  responsavel_id?: string | null;
  sou_responsavel?: boolean;
  matriculados?: number;
  encontros?: { id: string; numero: number | null; data: string | null }[];
};

export type NextGestao = {
  gerencia: boolean;
  /**
   * ⚠️ O que separa VER de AGIR. Leitura alta na matriz não escreve (é a régua
   * do `authorizeModule` do web) — sem este campo a tela mostraria os botões de
   * presença e walk-in pra quem só lê, e o toque voltaria 403.
   */
  escreve: boolean;
  por_permissao: boolean;
  eh_responsavel: boolean;
  espera: number;
  turmas: NextTurmaGestao[];
};

export function getNextGestao(): Promise<NextGestao> {
  return apiGet<NextGestao>("/app/next/gestao");
}

export type NextPessoaEspera = {
  id: string;
  nome: string | null;
  sobrenome: string | null;
  telefone: string | null;
  observacoes?: string | null;
  created_at?: string | null;
};

export function getNextListaEspera(): Promise<{ count: number; pessoas: NextPessoaEspera[] }> {
  return apiGet<{ count: number; pessoas: NextPessoaEspera[] }>("/app/next/lista-espera");
}

export function alocarNextMatricula(
  matriculaId: string,
  turmaId: string
): Promise<{ ok: boolean; id: string; turma_id: string }> {
  return apiPost(`/app/next/matriculas/${encodeURIComponent(matriculaId)}/alocar`, { turma_id: turmaId });
}

// ⚠️ `direcionar-opcoes` e `POST .../direcionar` SAÍRAM em 29/10/2026 (o
// servidor responde 410 pra binário antigo). No fim do NEXT a equipe mostra na
// TV os QR de inscrição de cada área e a pessoa entra pela porta normal.

/**
 * WALK-IN: quem chegou no encontro sem estar na lista.
 *
 * ⚠️ Política do totem: "nunca travar o atendimento na hora" — só o NOME é
 * obrigatório. CPF e e-mail são opcionais, mas se vierem têm que estar certos
 * (dado errado é pior que ausente), e quem valida é o servidor.
 */
export function nextWalkIn(
  turmaId: string,
  body: {
    nome: string;
    sobrenome?: string | null;
    telefone?: string | null;
    cpf?: string | null;
    email?: string | null;
    data_nascimento?: string | null;
    encontro_id?: string | null;
  }
): Promise<{ ok: boolean; id?: string; ja_inscrito?: boolean; pessoa_nova?: boolean }> {
  return apiPost(`/app/next/turmas/${encodeURIComponent(turmaId)}/matriculas`, body);
}

export function marcarPresencaNext(
  encontroId: string,
  matriculaId: string,
  presente: boolean
): Promise<{ ok: boolean; presente: boolean }> {
  return apiPost<{ ok: boolean; presente: boolean }>(
    `/app/next/encontros/${encodeURIComponent(encontroId)}/presenca`,
    { matricula_id: matriculaId, presente }
  );
}

// ===== Família · convite de familiar =====
export type FamiliarMembro = {
  id: string;
  nome: string;
  foto_url?: string | null;
  status?: string | null;
  parentesco?: string | null;
};
export type MinhaFamilia = {
  familia: { id: string; nome: string } | null;
  familiares: FamiliarMembro[];
};
export type ConviteFamilia = {
  codigo: string;
  parentesco: string;
  rotulo: string;
  link: string;
  mensagem: string;
  expira_em: string;
};
export type ConviteInfo = { criador_nome: string; parentesco: string; rotulo: string };

// Parentesco que a pessoa escolhe ao convidar (do ponto de vista do CONVIDADO).
export type ParentescoConvite = "filho" | "pai_mae" | "conjuge" | "irmao" | "outro";

export function getMinhaFamilia(): Promise<MinhaFamilia> {
  return apiGet<MinhaFamilia>("/app/familia");
}

export function criarConviteFamilia(parentesco: ParentescoConvite): Promise<ConviteFamilia> {
  return apiPost<ConviteFamilia>("/app/familia/convite", { parentesco });
}

export function infoConviteFamilia(codigo: string): Promise<ConviteInfo> {
  return apiGet<ConviteInfo>(`/app/familia/convite-info?codigo=${encodeURIComponent(codigo)}`);
}

export function aceitarConviteFamilia(codigo: string): Promise<MinhaFamilia & { ok: boolean; familia: { id: string; nome: string } | null }> {
  return apiPost("/app/familia/aceitar", { codigo });
}

export function removerDaFamilia(outroId: string): Promise<MinhaFamilia & { ok: boolean }> {
  return apiDelete(`/app/familia/vinculo/${encodeURIComponent(outroId)}`);
}

// ===== Kids · aviso de necessidade especial =====
export type CultoKids = { id: string; nome: string; data: string; hora: string | null };
/** Shape PLANO do backend (`avisos_ativos` de GET /app/kids/filho/:id). */
export type AvisoNecessidadeAtivo = {
  id: string;
  culto_id: string;
  culto_nome: string;
  culto_data: string;
  culto_hora: string | null;
  nota_do_dia?: string | null;
  created_at?: string;
};
export type NovoAvisoNecessidade = {
  culto_id: string;
  nota_do_dia?: string | null;
  consentimento: true;
  consentimento_versao: string;
};

/** Cultos futuros em que dá pra avisar (pode vir vazio). */
export function listarCultosKids(): Promise<{ cultos: CultoKids[] }> {
  return apiGet<{ cultos: CultoKids[] }>("/app/kids/cultos-disponiveis");
}

/** 201 → `{ aviso_id }`; 409 = já há aviso ativo p/ o culto; 422 = recusado. */
export function criarAvisoNecessidade(filhoId: string, body: NovoAvisoNecessidade): Promise<{ aviso_id: string }> {
  return apiPost<{ aviso_id: string }>(`/app/kids/filho/${encodeURIComponent(filhoId)}/aviso-necessidade`, body);
}

/** Só quem criou o aviso consegue cancelar. */
export function cancelarAvisoNecessidade(avisoId: string): Promise<{ ok?: boolean }> {
  return apiPost<{ ok?: boolean }>(`/app/kids/aviso-necessidade/${encodeURIComponent(avisoId)}/cancelar`, {});
}

// ===== Inscrições · eventos publicados (espinha /inscricoes do sistema) =====
/** Campo EXTRA do form-builder do evento (os padrão vêm do cadastro). */
export type CampoEvento = {
  key: string;
  label: string;
  tipo?: string;          // texto|textarea|email|numero|data|select|escolha|multi|rede_social|imagem
  obrigatorio?: boolean;
  opcoes?: string[];
};

export type EventoAberto = {
  id: string;
  nome: string;
  slug: string;
  descricao: string | null;
  area: string | null;
  tipo: string | null;
  data: string | null;
  /** Término (retiro de vários dias). Ausente em servidor antigo; null = um dia só. */
  data_fim?: string | null;
  hora: string | null;
  local: string | null;
  capa_url: string | null;
  vagas: number | null;
  /** Prazo pra se inscrever (`insc_eventos.inscricoes_encerram_em`, ISO). */
  inscricoes_encerram_em: string | null;
  /** Vagas RESTANTES pela régua canônica do servidor (`fn_insc_vagas`).
   *  ⚠️ null = evento sem limite de vagas OU o servidor não soube dizer — nos
   *  dois casos a tela OMITE a linha, nunca mostra "0". */
  vagas_restantes: number | null;
  tem_sorteio: boolean;
  pago: boolean;
  valor_centavos: number | null;
  /** Teto de parcelas do evento (null = teto da conta do provedor). A escolha
   *  das parcelas continua na página hospedada de pagamento. */
  parcelas_max: number | null;
  /** ⚠️ Cartão cobrado por uma plataforma externa (e-Inscrição). Quando true, o
   *  app NÃO inscreve por dentro: abre o formulário público, que é quem sabe
   *  perguntar Pix × cartão. Quem decide é o servidor — o app só obedece. */
  so_web?: boolean;
  checkout_externo?: { nome: string } | null;
  campos: CampoEvento[];
  msg_sucesso_titulo: string | null;
  msg_sucesso_texto: string | null;
  /** Já tenho inscrição viva neste evento (alimenta o seletor "Meus eventos"). */
  inscrito: boolean;
  /** ⚠️ Inscrito MAS sem pagamento: vaga reservada, lugar NÃO garantido. Vem do
   *  backend de propósito — `inscrito` sozinho fazia a aba dizer "Inscrito" pra
   *  quem só reservou. Opcional porque bundle novo fala com backend antigo. */
  pagamento_pendente?: boolean;
  /** Form público — fallback quando o app não sabe renderizar (campo `imagem`). */
  url: string;
};

export type TextosInscricao = { termos_lgpd: string; aviso_optin: string };

// ===== Links públicos das portas de inscrição (compartilhar) =====
// ⚠️ A URL vem do SERVIDOR, derivada do registro canônico de portas. O app NÃO
// monta link: `/apresentacao-criancas` já ficou meses no ar como link MORTO
// (11/08/2026), e bundle só se conserta por OTA.
export type PortaInscricaoLink = { chave: string; nome: string; url: string };

export function buscarPortasInscricao(): Promise<{ portas: PortaInscricaoLink[] }> {
  return apiGet<{ portas: PortaInscricaoLink[] }>("/app/inscricoes/portas");
}

export function buscarEventosAbertos(): Promise<{
  eventos: EventoAberto[];
  textos?: TextosInscricao;
}> {
  return apiGet<{ eventos: EventoAberto[]; textos?: TextosInscricao }>("/app/eventos");
}

// ===== Minhas inscrições em eventos (espinha /inscricoes) =====
// ⚠️ Estado da inscrição da pessoa vive na tabela `inscricoes` do sistema, que o
// app NÃO lia — então confirmar/cancelar/dar bolsa/marcar pago no web não tinha
// onde aparecer (medido em 05/08/2026). Estes 2 endpoints fecham isso.
export type MinhaInscricaoEvento = {
  id: string;
  status: string;              // confirmada | recebida | cancelada | ...
  criado_em: string;
  numero_sorte: number | null;
  bolsa_tipo: string | null;   // integral | parcial
  valor_cobrado_centavos: number | null;
  respostas: Record<string, unknown>;
  // /i/c/<token> — o MESMO QR que a portaria lê no check-in.
  // ⚠️ NULO enquanto a inscrição não está `confirmada`: vaga reservada não é
  // inscrição, e comprovante de quem não pagou é o que a portaria aceitaria na
  // entrada. Quem decide é o servidor — o app não monta esse link sozinho.
  comprovante_url: string | null;
  // Por que não veio: 'aguardando_pagamento' | 'cancelada' (null = veio).
  comprovante_bloqueado?: string | null;
  pagamento: {
    status: string | null;
    metodo: string | null;
    valor_centavos: number | null;
    pago_em: string | null;
    expira_em: string | null;
    url: string | null;        // página hospedada (Pix/boleto/cartão)
  } | null;
  evento: {
    id: string;
    nome: string;
    slug: string;
    data: string | null;
    hora: string | null;
    local: string | null;
    capa_url: string | null;
    tem_sorteio: boolean;
    pago: boolean;
    checkin_ativo: boolean;
    /** Link público do evento — pro botão de compartilhar. Opcional porque
     *  bundle novo fala com backend antigo (aí o botão simplesmente não aparece). */
    url?: string | null;
  };
};

export function minhasInscricoesEventos(): Promise<{ inscricoes: MinhaInscricaoEvento[] }> {
  return apiGet<{ inscricoes: MinhaInscricaoEvento[] }>("/app/eventos/minhas");
}

/**
 * Resposta REAL de `inscreverEspinha` (conferida no servidor em 05/08/2026 —
 * `respostaCobranca` + os dois `res.status(201)`):
 *   gratuito → { ok, numero_sorte, tem_sorteio, comprovante_token, beneficio }
 *   pago     → { ok, pagamento: TRUE (boolean!), status, public_token,
 *                checkout_url, valor_centavos, expira_em, tem_sorteio }
 *   já inscrito → o mesmo + ja_inscrito: true
 * ⚠️ `pagamento` é BOOLEAN, não objeto — o link se monta do `public_token`
 * (página hospedada, que deixa escolher Pix/boleto/cartão). Eu tinha escrito
 * como objeto e a tela nunca acharia o link.
 */
export type InscricaoEventoResp = {
  ok?: boolean;
  ja_inscrito?: boolean;
  numero_sorte?: number | null;
  tem_sorteio?: boolean;
  comprovante_token?: string | null;
  /** 'integral' = gratuidade autorizada pela liderança · 'parcial' = desconto. */
  beneficio?: string | null;
  pagamento?: boolean;
  status?: string | null;
  public_token?: string | null;
  checkout_url?: string | null;
  valor_centavos?: number | null;
  expira_em?: string | null;
};

/** Página hospedada de pagamento (Pix/boleto/cartão) da resposta acima. */
export function urlPagamentoDaResposta(r: InscricaoEventoResp): string | null {
  if (r.public_token) return `https://www.cbrio.org/pagamento/${r.public_token}`;
  return r.checkout_url || null;
}

/**
 * Inscreve no evento POR DENTRO do app. O corpo é o MESMO do formulário público
 * e o servidor roda a MESMA função (`inscreverEspinha`) — contrato, vaga atômica,
 * consentimento e cobrança idênticos. O app só pré-preenche e renderiza.
 */
export function inscreverEmEvento(
  eventoId: string,
  body: Record<string, unknown>
): Promise<InscricaoEventoResp> {
  return apiPost<InscricaoEventoResp>(`/app/eventos/${eventoId}/inscrever`, body);
}

// ===== Identidade da conta · vincular ao cadastro REAL da pessoa =====
// Contrato de porta aplicado ao app (04/08/2026): o gatilho de auth.users cria
// a pessoa sem matcher e sem exigir campo, então entrar por e-mail deixava
// cadastro fantasma (nome = prefixo do e-mail) e já duplicou gente. Estes são
// os 2 caminhos certos: rápido por CPF (com prova de posse do celular) ou
// formulário completo (que passa pelo matcher canônico do sistema).
export type IdentidadeStatus = {
  vinculado: boolean;
  completo: boolean;
  falta: string[]; // 'nome' | 'telefone' | 'nascimento' | 'cpf' | 'sexo'
  /**
   * ⚠️ O SERVIDOR decide se o CPF é obrigatório — o app nunca decide sozinho
   * (mesma lei do resto: quem define o que é válido é o backend). Desde
   * 05/08/2026 o gate está LIGADO pra todo mundo; só conta de REVISÃO DE LOJA
   * é isenta (o revisor da Apple não tem CPF brasileiro e travaria na tela de
   * cadastro → build recusado). Ausente = trata como true.
   */
  exige_cpf?: boolean;
  /**
   * ⚠️ `false` = ESTA conta do app ainda não confirmou a ficha, então o
   * formulário **não** pré-preenche CPF/nascimento/telefone do cadastro que o
   * vínculo encontrou. Decisão do Marcos (05/08): "mesmo que o sistema ache que
   * alguém é igual, não deve liberar acesso; depois de preencher todos os dados
   * aí sim pode se ter 100% de certeza" — o gatilho de auth liga por e-mail +
   * nome, e dado herdado de um import não é prova de identidade.
   * Ausente/erro = tratar como `false` (na dúvida, a pessoa digita).
   */
  pode_preencher_com_vinculo?: boolean;
  nome?: string | null;
  /**
   * `true` = a data de nascimento do cadastro está marcada como suspeita (ano
   * 2000 do calendário antigo, ou data impossível) e ESTA conta já confirmou a
   * ficha. O app mostra o aviso por cima da Home (27/11/2026). Ausente = false.
   */
  nascimento_suspeito?: boolean;
};

export function statusIdentidade(): Promise<IdentidadeStatus> {
  return apiGet<IdentidadeStatus>("/app/identidade/status");
}

/** Quem já está dentro confirma a própria data. Só cadastro marcado aceita. */
export function confirmarNascimentoApp(dataNascimentoISO: string): Promise<{ ok: boolean; data_nascimento: string }> {
  return apiPost("/app/identidade/nascimento", { data_nascimento: dataNascimentoISO });
}

export type IdentidadePorCpf = {
  encontrado: boolean;
  pode_confirmar?: boolean;
  // 'sem_email' = cadastro achado, mas sem e-mail pra provar posse ·
  // 'email_compartilhado' = e-mail em 2+ cadastros (família) — não serve de
  // prova · 'sem_canal' = canal de envio indisponível no servidor.
  motivo?: "nao_encontrado" | "sem_email" | "email_compartilhado" | "telefone_compartilhado" | "sem_telefone" | "sem_canal";
  // Canais que servem de prova para este cadastro (27/11/2026): o servidor
  // decide; o app só mostra. `enviado: false` = só consultou, nada saiu ainda.
  canais?: { canal: "email" | "whatsapp"; destino_mascarado: string | null }[];
  enviado?: boolean;
  destino_mascarado?: string | null;
  verificacao_id?: string;
  nome_mascarado?: string | null;
  telefone_mascarado?: string | null;
  email_mascarado?: string | null;
  expira_em_min?: number;
  canal?: string;
};

/** CPF IDENTIFICA (não autentica): o código vai pro telefone JÁ CADASTRADO. */
export function identidadePorCpf(
  cpf: string,
  opcoes: { canal?: "email" | "whatsapp"; consultar?: boolean } = {},
): Promise<IdentidadePorCpf> {
  return apiPost<IdentidadePorCpf>("/app/identidade/por-cpf", {
    cpf,
    ...(opcoes.canal ? { canal: opcoes.canal } : {}),
    ...(opcoes.consultar ? { consultar: true } : {}),
  });
}

/** O WhatsApp entregou o código? Servidor antigo não tem a rota: quem chama ignora o erro. */
export function entregaCodigoIdentidade(verificacaoId: string): Promise<{ entrega: string | null; canais: unknown }> {
  return apiGet(`/app/identidade/codigo/${encodeURIComponent(verificacaoId)}/entrega`);
}

export function confirmarCodigoIdentidade(
  verificacaoId: string,
  codigo: string
): Promise<{ ok: boolean; fantasma_fundido?: boolean }> {
  return apiPost("/app/identidade/confirmar", { verificacao_id: verificacaoId, codigo });
}

export function completarCadastroApp(dados: {
  nome_completo: string;
  telefone: string;
  data_nascimento: string;
  email?: string;
  cpf?: string; // opcional na porta (ver comentário em completar-cadastro.tsx)
  // Obrigatório: o backend exige (identidade/completar · exigirSexo: true).
  sexo: "masculino" | "feminino";
}): Promise<{ ok: boolean; criado?: boolean }> {
  return apiPost("/app/identidade/completar", dados);
}

/** Mensagem de voz, preservada como áudio na conversa. */
export function enviarAudioAssistente(arquivo: { uri: string; name: string; type: string }, opts: { texto?: string; conversa_id?: string; client_id: string; expectedUserId?: string }) {
  return apiUpload<{ conversa_id: string; resposta: string | null; escalado: boolean; acao?: unknown; persistido?: boolean; limitado?: boolean }>("/app/assistente/audio", "audio", arquivo, {
    ...(opts.conversa_id ? { conversa_id: opts.conversa_id } : {}), client_id: opts.client_id,
  }, { expectedUserId: opts.expectedUserId });
}
