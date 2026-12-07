// Chat "Fale conosco" (assistente automático): régua PURA do polling.
//
// ⚠️ Polling, NÃO websocket: há o risco conhecido de 401 em massa por bundle
// velho no realtime. A tela chama o GET `…/mensagens?apos=` em intervalo
// adaptativo enquanto focada; aqui mora só a conta (mescla, cursor, intervalo),
// para ser testável sem React.

export type AutorChat = "membro" | "assistente" | "equipe";

export type MensagemChat = {
  id: string;
  autor: AutorChat;
  corpo: string;
  created_at: string;
  sequencia?: number;
  transitoria?: boolean;
  /** Foto anexada (URL assinada do servidor, ou URI local na mensagem otimista). */
  anexo_url?: string | null;
  anexo_mime?: string | null;
  /** Id gerado no app; casa a mensagem otimista com a do servidor. */
  client_id?: string;
};

/**
 * Frase enviada pelo botão "Falar com uma pessoa".
 * ⚠️ PRECISA casar com `RE_PEDIU_HUMANO` do backend (é ela que força a escalada).
 * Mudou aqui, muda lá.
 */
export const FRASE_PEDIR_HUMANO = "Quero falar com uma pessoa.";

/** Espera sem resposta (ms) antes de trocar o "Digitando…" por uma dica. */
export const LIMITE_DIGITANDO_MS = 18000;

/**
 * Sem resposta (ms) depois disso, a mensagem é dada como não respondida: some o
 * "Digitando…" e aparece o aviso para tocar em "Falar com uma pessoa". Cobre o
 * bot que não soube responder, rede e servidor (07/12/2026).
 */
export const LIMITE_SEM_RESPOSTA_MS = 60000;

/** Conversa com o bot parada há mais que isso abre limpa ao voltar ao chat. */
export const CONVERSA_PARADA_MS = 24 * 3600000;

/** Idade (ms) da última mensagem; null sem mensagem ou data inválida. */
export function idadeUltimaMs(msgs: MensagemChat[], agora: number): number | null {
  const ultima = msgs[msgs.length - 1];
  if (!ultima) return null;
  const t = Date.parse(ultima.created_at);
  return Number.isFinite(t) ? Math.max(0, agora - t) : null;
}

/**
 * Ao voltar ao chat: conversa com o bot (não com a equipe) parada há mais de
 * 24 h começa limpa. Nada é apagado: a antiga segue em "Conversas anteriores".
 */
export function conversaParada(msgs: MensagemChat[], escalado: boolean, agora: number): boolean {
  if (escalado) return false;
  const idade = idadeUltimaMs(msgs, agora);
  return idade !== null && idade > CONVERSA_PARADA_MS;
}

/** Conversa ativa guardada no aparelho (uma por membro). */
export type ConversaGuardada = { conversa_id: string; escalado: boolean };

export const chaveConversa = (userId: string): string => `assistente_conversa:${userId}`;

export function serializarConversa(c: ConversaGuardada): string {
  return JSON.stringify({ conversa_id: c.conversa_id, escalado: !!c.escalado });
}

/** Lê o valor guardado; qualquer lixo vira null (começa conversa nova). */
export function restaurarConversa(raw: string | null | undefined): ConversaGuardada | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw);
    if (o && idConversaValido(o.conversa_id)) {
      return { conversa_id: o.conversa_id, escalado: o.escalado === true };
    }
  } catch {}
  return null;
}

export function idConversaValido(valor: unknown): valor is string {
  return typeof valor === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(valor);
}

export function destinoNotificacaoChat(data: { conversa_id?: unknown }) {
  return idConversaValido(data.conversa_id)
    ? { pathname: "/fale-conosco-chat" as const, params: { conversa_id: data.conversa_id } }
    : "/fale-conosco-chat" as const;
}

export function maiorSequencia(msgs: MensagemChat[]): number | null {
  const seqs = msgs.filter(m => !ehLocal(m) && Number.isSafeInteger(m.sequencia) && m.sequencia! > 0).map(m => m.sequencia!);
  return seqs.length ? Math.max(...seqs) : null;
}

/** Cursor das mensagens anteriores; avisos locais nunca fazem parte da paginação. */
export function menorSequencia(msgs: MensagemChat[]): number | null {
  const seqs = msgs.filter(m => !ehLocal(m) && Number.isSafeInteger(m.sequencia) && m.sequencia! > 0).map(m => m.sequencia!);
  return seqs.length ? Math.min(...seqs) : null;
}

const LOCAL = "local-";

export function ehLocal(m: MensagemChat): boolean {
  return m.id.startsWith(LOCAL);
}

/** Mensagem otimista (ainda não confirmada pelo servidor). `agoraIso` vem do chamador. */
export function mensagemLocal(
  seq: number,
  autor: AutorChat,
  corpo: string,
  agoraIso: string,
  extra?: Partial<MensagemChat>,
): MensagemChat {
  return { id: `${LOCAL}${autor}-${seq}`, autor, corpo, created_at: agoraIso, ...extra };
}

/** Remove avisos locais de tentativas anteriores; não toca no envio em andamento. */
export function limparMensagensTransitorias(msgs: MensagemChat[]): MensagemChat[] {
  return msgs.filter(m => !(ehLocal(m) && m.transitoria));
}

const ms = (iso: string): number => {
  const n = Date.parse(iso);
  return Number.isFinite(n) ? n : 0;
};

/** Maior `created_at` entre as mensagens do servidor (locais ficam de fora). */
export function maiorCriadoEm(msgs: MensagemChat[]): string | null {
  let melhor: string | null = null;
  for (const m of msgs) {
    if (ehLocal(m)) continue;
    if (melhor === null || ms(m.created_at) > ms(melhor)) melhor = m.created_at;
  }
  return melhor;
}

/**
 * Junta o que veio do polling ao que a tela já tem.
 *  - dedupe por `id` (o cursor do backend pode reenviar a linha mais nova);
 *  - uma mensagem otimista do membro some quando chega a versão do servidor
 *    com o mesmo `client_id` (ou, sem ele, o mesmo corpo);
 *  - ordena mensagens confirmadas pela sequência do servidor; locais ficam no fim;
 *  - mensagens legadas sem sequência mantêm a ordem cronológica antes das novas;
 *  - `desde` continua disponível para compatibilidade com o cursor legado.
 * `houveNovidade` = chegou id que a tela ainda não tinha.
 */
export function mesclarMensagens(
  atuais: MensagemChat[],
  recebidas: MensagemChat[],
  desdeAnterior: string | null = null,
): { mensagens: MensagemChat[]; desde: string | null; houveNovidade: boolean } {
  const ids = new Set(atuais.map((m) => m.id));
  const novas = recebidas.filter((m) => !ids.has(m.id));
  // dedupe dentro do próprio lote
  const vistos = new Set<string>();
  const unicas = novas.filter((m) => (vistos.has(m.id) ? false : (vistos.add(m.id), true)));

  let base = atuais;
  for (const n of unicas) {
    if (n.autor !== "membro") continue;
    // Com client_id o casamento é por ele (foto sem texto tem corpo vazio e
    // colidiria por corpo); sem client_id vale o corpo, como antes (texto puro).
    const i = base.findIndex((m) =>
      ehLocal(m) &&
      m.autor === "membro" &&
      (n.client_id ? m.client_id === n.client_id : !m.client_id && m.corpo === n.corpo),
    );
    if (i >= 0) base = base.filter((_, j) => j !== i);
  }

  const todas = [...base, ...unicas]
    .map((m, i) => ({ m, i }))
    .sort((a, b) => {
      const grupo = (m: MensagemChat) => ehLocal(m) ? 2 : Number.isSafeInteger(m.sequencia) && m.sequencia! > 0 ? 1 : 0;
      const ga = grupo(a.m), gb = grupo(b.m);
      if (ga !== gb) return ga - gb;
      if (ga === 1) return a.m.sequencia! - b.m.sequencia! || a.i - b.i;
      if (ga === 2) return a.i - b.i;
      return ms(a.m.created_at) - ms(b.m.created_at) || a.i - b.i;
    })
    .map((x) => x.m);

  const topo = maiorCriadoEm(todas);
  const desde =
    topo !== null && (desdeAnterior === null || ms(topo) > ms(desdeAnterior)) ? topo : desdeAnterior;
  return { mensagens: todas, desde, houveNovidade: unicas.length > 0 };
}

/** O assistente está "digitando" enquanto a última mensagem real é do membro. */
export function aguardandoResposta(msgs: MensagemChat[], enviando: boolean): boolean {
  if (enviando) return true;
  const ultima = msgs[msgs.length - 1];
  return !!ultima && ultima.autor === "membro";
}

/**
 * Intervalo do próximo poll (ms). Rápido logo após enviar/novidade; vai
 * espaçando quando nada chega; teto de 20 s (a equipe pode responder horas depois).
 */
export function proximoIntervalo(semNovidadeSeguidas: number, aguardando: boolean): number {
  if (aguardando) return semNovidadeSeguidas < 10 ? 2500 : 6000;
  const escada = [4000, 6000, 10000, 15000, 20000];
  return escada[Math.min(Math.max(semNovidadeSeguidas, 0), escada.length - 1)];
}
