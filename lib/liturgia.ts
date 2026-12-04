// Liturgia do culto (fase 1 leitura · fase 2 edição · 25/11/2026).
// O servidor decide quem vê e monta a lista (rota
// `/app/voluntariado/liturgia/:serviceId`, régua `utils/liturgiaCulto.js` no
// sistema). Aqui só tipos e formatação, para a tela não fazer conta de fuso.

// Blocos fixos do culto (01/12/2026), na ordem em que acontecem. É a mesma
// divisão do cronograma da Produção no sistema.
export type BlocoLiturgia = "musicas" | "avisos" | "pregacao" | "final";
export const BLOCOS_LITURGIA: { v: BlocoLiturgia; rotulo: string }[] = [
  { v: "musicas", rotulo: "Músicas" },
  { v: "avisos", rotulo: "Avisos" },
  { v: "pregacao", rotulo: "Pregação" },
  { v: "final", rotulo: "Final" },
];
const ehBloco = (v: unknown): v is BlocoLiturgia => BLOCOS_LITURGIA.some((b) => b.v === v);

export type ItemLiturgia = {
  ordem: number;
  titulo: string;
  // "pre_culto" (03/12/2026): preparativos antes da hora do culto. Só vem
  // quando a tela pede (`rotaLiturgiaLer`); fica fora do tempo do culto.
  secao: "pre_culto" | "culto" | "pos_culto";
  bloco?: BlocoLiturgia | null; // null no pré e no pós-culto
  previsto_seg: number | null;
  inicio: string | null; // ISO
  observacao: string | null;
  especial: boolean;
  // Fase 2 (opcionais: API anterior não mandava).
  etapa_id?: string | null; // só no cronograma do culto; null no roteiro padrão
  e_musica?: boolean; // "Música 1", "Música Dízimo"… recebem música do catálogo
  musica?: MusicaCatalogo | null;
};

// Músicas do Louvor do culto (as mesmas do card "Músicas do culto de hoje").
export type MusicaLiturgia = {
  ordem: number;
  titulo: string;
  artista: string | null;
  tom: string | null;
  link: string | null;
};

export type Liturgia = {
  culto: { id: string; nome: string; scheduled_at: string | null };
  fonte: "culto" | "padrao" | "vazio";
  itens: ItemLiturgia[];
  total_previsto_seg: number | null;
  // `null` + `musicas_erro` = não deu pra ler; nunca confundir com "nenhuma".
  // Opcionais: API anterior a 25/11 (tarde) não mandava.
  musicas?: MusicaLiturgia[] | null;
  musicas_erro?: boolean;
  pode_editar: boolean;
  versao?: number; // trava contra salvamento cruzado com o sistema
  faltas?: string[]; // o que falta (mesma régua do ponto vermelho do relógio)
};

export function rotaLiturgia(serviceId: string): string {
  return `/app/voluntariado/liturgia/${encodeURIComponent(serviceId)}`;
}

// Leitura com o pré-culto. O PUT continua em `rotaLiturgia`: o pré-culto só
// se edita na Produção do sistema.
export function rotaLiturgiaLer(serviceId: string): string {
  return `${rotaLiturgia(serviceId)}?pre=1`;
}

// "19:05" em Brasília (UTC-3 fixo, sem horário de verão — mesma régua do servidor).
export function horaBRT(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return null;
  const d = new Date(t - 3 * 3600 * 1000);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

// 300 → "5 min" · 330 → "5min30" · 3900 → "1h05". Nulo/negativo → null.
export function duracaoCurta(seg: number | null | undefined): string | null {
  if (seg == null || !Number.isFinite(seg) || seg < 0) return null;
  const total = Math.round(seg);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}h${String(m).padStart(2, "0")}`;
  if (s > 0) return `${m}min${String(s).padStart(2, "0")}`;
  return `${m} min`;
}

// Separa pré-culto, culto e pós-culto, mantendo a ordem do servidor.
export function dividirSecoes(itens: ItemLiturgia[]): { preCulto: ItemLiturgia[]; culto: ItemLiturgia[]; posCulto: ItemLiturgia[] } {
  return {
    preCulto: itens.filter((i) => i.secao === "pre_culto"),
    culto: itens.filter((i) => i.secao !== "pos_culto" && i.secao !== "pre_culto"),
    posCulto: itens.filter((i) => i.secao === "pos_culto"),
  };
}

export type GrupoBloco<T> = { bloco: BlocoLiturgia | null; rotulo: string; itens: T[] };

// Os momentos do culto nos 4 blocos fixos, na ordem dos blocos. Bloco sem
// momento não aparece. Momento sem bloco (servidor antigo) vai para um grupo
// "Culto" no fim, para nada sumir da tela.
export function dividirBlocos<T extends { bloco?: BlocoLiturgia | null }>(itens: T[]): GrupoBloco<T>[] {
  const grupos: GrupoBloco<T>[] = BLOCOS_LITURGIA
    .map((b) => ({ bloco: b.v as BlocoLiturgia | null, rotulo: b.rotulo, itens: itens.filter((i) => i.bloco === b.v) }))
    .filter((g) => g.itens.length > 0);
  const semBloco = itens.filter((i) => !ehBloco(i.bloco));
  if (semBloco.length) grupos.push({ bloco: null, rotulo: "Culto", itens: semBloco });
  return grupos;
}

// Soma dos previstos de um grupo (o bloco não tem tempo próprio). Nenhum
// momento com previsto = null.
export function previstoDoGrupo(itens: { previsto_seg: number | null }[]): number | null {
  const com = itens.filter((i) => i.previsto_seg != null && Number.isFinite(i.previsto_seg) && i.previsto_seg >= 0);
  return com.length ? com.reduce((s, i) => s + (i.previsto_seg as number), 0) : null;
}

// ============================================================================
// Fase 2 (25/11/2026): EDITAR a liturgia pelo app. Grava no MESMO cronograma
// que a Produção edita no sistema (`/producao`), então o que muda aqui aparece
// lá e vice-versa. Quem pode editar e o que vale decide o servidor
// (`pode_editar`, escrita 2+ na Produção); aqui só o rascunho da tela.
// O app nunca manda o executado: o servidor o preserva pela `etapa_id`.
// ============================================================================

export type MusicaCatalogo = {
  id: string;
  titulo: string;
  artista: string | null;
  tom: string | null;
  link: string | null;
  duracao_seg?: number | null; // do arranjo do Planning Center
  // Letra e cifra (o "preview" do PCO): só vêm nas músicas da liturgia do culto.
  letra?: string | null;
  cifra?: string | null;
  // Arquivos da música (cifra, letra, áudio) e links: só nas músicas do culto.
  arquivos?: ArquivoMusica[];
};

// Arquivo (`tipo: "arquivo"`) vem SEM endereço: o link temporário é pedido na
// hora de baixar (`rotaLinkArquivo`). Link e YouTube já trazem o endereço.
export type ArquivoMusica = {
  id: string;
  nome: string;
  tipo: "arquivo" | "link" | "youtube";
  mime: string | null;
  tamanho_bytes: number | null;
  url: string | null;
};

export function rotaLinkArquivo(serviceId: string, arquivoId: string): string {
  return `${rotaLiturgia(serviceId)}/arquivos/${encodeURIComponent(arquivoId)}/link`;
}

// 48000 → "47 KB" · 6400000 → "6,1 MB". Nulo/inválido → null.
export function tamanhoArquivo(bytes: number | null | undefined): string | null {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return null;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

export function ehPdf(a: Pick<ArquivoMusica, "nome" | "mime">): boolean {
  return a.mime === "application/pdf" || /\.pdf$/i.test(String(a.nome || "").trim());
}

export const ROTA_CATALOGO_MUSICAS = "/app/voluntariado/liturgia-musicas";

export type RascunhoItem = {
  chave: string; // estável na tela (etapa_id ou índice do roteiro padrão)
  etapa_id: string | null;
  titulo: string;
  secao: "culto" | "pos_culto";
  bloco: BlocoLiturgia | null;
  previsto: string; // "mm:ss" como a pessoa digita
  e_musica: boolean;
  musica: MusicaCatalogo | null;
};

// 330 → "5:30" · null → "".
export function segParaMMSS(seg: number | null | undefined): string {
  if (seg == null || !Number.isFinite(seg) || seg < 0) return "";
  const total = Math.round(seg);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

// "5:30" → 330 · "5" → 300 (minutos) · "" → null · lixo → NaN (a tela recusa).
export function mmssParaSeg(txt: string): number | null {
  const s = String(txt || "").trim();
  if (!s) return null;
  const m = /^(\d{1,3})(?::(\d{1,2}))?$/.exec(s);
  if (!m) return NaN;
  const seg = m[2] === undefined ? 0 : Number(m[2]);
  if (seg > 59) return NaN;
  return Number(m[1]) * 60 + seg;
}

// O pré-culto fica FORA do rascunho: ele só se edita na Produção do sistema, e
// o servidor o preserva quando o app salva.
export function rascunhoDe(itens: ItemLiturgia[]): RascunhoItem[] {
  return itens.filter((it) => it.secao !== "pre_culto").map((it, i) => ({
    chave: it.etapa_id ?? `padrao-${i}`,
    etapa_id: it.etapa_id ?? null,
    titulo: it.titulo,
    secao: it.secao === "pos_culto" ? "pos_culto" : "culto",
    bloco: it.secao !== "pos_culto" && ehBloco(it.bloco) ? it.bloco : null,
    previsto: segParaMMSS(it.previsto_seg),
    e_musica: it.e_musica === true,
    musica: it.musica ?? null,
  }));
}

// Move um momento uma posição para cima (-1) ou para baixo (+1) DENTRO do seu
// bloco (ou do pós-culto): troca com o vizinho mais próximo do mesmo grupo.
// Sem vizinho no grupo, devolve a MESMA lista.
export function moverItem(lista: RascunhoItem[], chave: string, direcao: -1 | 1): RascunhoItem[] {
  const i = lista.findIndex((x) => x.chave === chave);
  if (i < 0) return lista;
  const mesmoGrupo = (x: RascunhoItem) => x.secao === lista[i].secao && x.bloco === lista[i].bloco;
  let j = i + direcao;
  while (j >= 0 && j < lista.length && !mesmoGrupo(lista[j])) j += direcao;
  if (j < 0 || j >= lista.length) return lista;
  const copia = lista.slice();
  [copia[i], copia[j]] = [copia[j], copia[i]];
  return copia;
}

export type ItemParaSalvar = {
  etapa_id: string | null;
  titulo: string;
  previsto_seg: number | null;
  secao: "culto" | "pos_culto";
  bloco: BlocoLiturgia | null;
  musica_id: string | null;
};

// Corpo do PUT. Tempo ilegível vira erro com o nome do momento (nada é enviado).
export function itensParaSalvar(lista: RascunhoItem[]): { itens: ItemParaSalvar[] } | { erro: string } {
  // Na ordem da tela: blocos na ordem fixa, depois o pós-culto.
  const doCulto = lista.filter((x) => x.secao !== "pos_culto");
  const ordenada = [...dividirBlocos(doCulto).flatMap((g) => g.itens), ...lista.filter((x) => x.secao === "pos_culto")];
  const itens: ItemParaSalvar[] = [];
  for (const x of ordenada) {
    const seg = mmssParaSeg(x.previsto);
    if (seg !== null && !Number.isFinite(seg)) return { erro: x.titulo };
    itens.push({ etapa_id: x.etapa_id, titulo: x.titulo, previsto_seg: seg, secao: x.secao, bloco: x.secao === "pos_culto" ? null : x.bloco, musica_id: x.musica?.id ?? null });
  }
  return { itens };
}

export function rotuloMusica(m: MusicaCatalogo | null | undefined): string {
  if (!m) return "";
  return [m.titulo, m.artista, m.tom].filter(Boolean).join(" · ");
}

// Ao escolher uma música, o previsto VAZIO ganha a duração dela (o que já foi
// digitado nunca é trocado).
export function previstoAoEscolher(previstoAtual: string, musica: MusicaCatalogo | null): string {
  if (String(previstoAtual || "").trim()) return previstoAtual;
  return musica?.duracao_seg ? segParaMMSS(musica.duracao_seg) : previstoAtual;
}

// ── Ponto vermelho no relógio (25/11/2026) ───────────────────────────────────
// { [service_id]: lista do que falta }. Culto fora da resposta = sem ponto.
export type PendenciasLiturgia = Record<string, string[]>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Rota em lote (até 40 cultos, sem repetir, só ids válidos, ordem estável para
// não refazer a busca à toa). Nenhum id = null (nada a buscar).
export function rotaPendencias(ids: (string | null | undefined)[]): string | null {
  const validos = [...new Set(ids.filter((x): x is string => typeof x === "string" && UUID.test(x)))].sort().slice(0, 40);
  return validos.length ? `/app/voluntariado/liturgia-pendencias?ids=${validos.join(",")}` : null;
}

export function temPendencia(pendencias: PendenciasLiturgia, serviceId: string | null | undefined): boolean {
  return !!serviceId && Array.isArray(pendencias[serviceId]) && pendencias[serviceId].length > 0;
}
