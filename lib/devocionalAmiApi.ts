/**
 * Devocional AMI · chamadas ao servidor e fila do aparelho (31/12/2026).
 *
 * As tabelas `ami_*` não têm grant para o app: tudo passa pelas funções do ERP
 * (migration 20261231200000). Quem lê é identificado pelo LOGIN; não precisa de
 * cadastro de membro vinculado para participar. A régua pura está em
 * `lib/devocionalAmi.ts`.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "@/lib/supabase";
import { apiPost } from "@/lib/api";
import { destinoNaFila, entrarNaFila, sairDaFila, type Capitulo, type ComentarioAmi, type EstadoAmi, type ItemBiblioteca, type ItemDaFila, type JornadaAmi, type NotaAmi, type RespostaMarcar } from "@/lib/devocionalAmi";

const CHAVE_FILA = "cbrio:ami:fila:";
const CHAVE_ESTADO = "cbrio:ami:estado:";

async function usuario(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.user?.id ?? null;
}

export async function lerFila(): Promise<ItemDaFila[]> {
  const uid = await usuario();
  if (!uid) return [];
  try {
    const bruto = await AsyncStorage.getItem(CHAVE_FILA + uid);
    const lista = bruto ? JSON.parse(bruto) : [];
    return Array.isArray(lista) ? lista.filter((x) => Number.isInteger(x?.livro) && Number.isInteger(x?.capitulo)) : [];
  } catch { return []; }
}

async function gravarFila(fila: ItemDaFila[]): Promise<void> {
  const uid = await usuario();
  if (!uid) return;
  await AsyncStorage.setItem(CHAVE_FILA + uid, JSON.stringify(fila));
}

/** Uma operação de fila por vez: duas marcações seguidas não se atropelam. */
let corrente: Promise<unknown> = Promise.resolve();
function emOrdem<T>(tarefa: () => Promise<T>): Promise<T> {
  const proxima = corrente.then(tarefa, tarefa);
  corrente = proxima.catch(() => undefined);
  return proxima;
}

async function enviar(item: Capitulo): Promise<RespostaMarcar> {
  try {
    const { data, error } = await supabase.rpc("ami_marcar_capitulo", { p_livro: item.livro, p_capitulo: item.capitulo });
    if (error) return null;
    return data as RespostaMarcar;
  } catch { return null; }
}

export type ResultadoMarcar = { destino: "feito" | "recusado" | "tentar_depois"; motivo?: string };

/**
 * Marca um capítulo. Guarda no aparelho ANTES de ir ao servidor: se a internet
 * cair, o capítulo fica na fila e vai na próxima abertura.
 */
export function marcarCapitulo(item: Capitulo): Promise<ResultadoMarcar> {
  return emOrdem(async () => {
    await gravarFila(entrarNaFila(await lerFila(), item, Date.now()));
    const resposta = await enviar(item);
    const destino = destinoNaFila(resposta);
    if (destino !== "tentar_depois") await gravarFila(sairDaFila(await lerFila(), item));
    return { destino, motivo: resposta?.motivo };
  });
}

/** Reenvia o que ficou na fila. Devolve quantos chegaram ao servidor e quantos seguem esperando. */
export function reenviarFila(): Promise<{ enviados: number; esperando: number }> {
  return emOrdem(async () => {
    let fila = await lerFila(), enviados = 0;
    for (const item of [...fila]) {
      const destino = destinoNaFila(await enviar(item));
      if (destino === "tentar_depois") break; // sem rede: não insiste nos outros agora
      if (destino === "feito") enviados++;
      fila = sairDaFila(fila, item);
      await gravarFila(fila);
    }
    return { enviados, esperando: fila.length };
  });
}

/** O estado do servidor. Sem rede, devolve a última cópia guardada no aparelho (`deCopia`). */
export async function carregarEstado(): Promise<{ estado: EstadoAmi | null; deCopia: boolean }> {
  const uid = await usuario();
  try {
    const { data, error } = await supabase.rpc("ami_estado");
    if (error) throw error;
    const estado = data as EstadoAmi;
    if (uid && estado?.ok) AsyncStorage.setItem(CHAVE_ESTADO + uid, JSON.stringify(estado)).catch(() => undefined);
    return { estado, deCopia: false };
  } catch (e) {
    if (uid) {
      try {
        const bruto = await AsyncStorage.getItem(CHAVE_ESTADO + uid);
        if (bruto) return { estado: JSON.parse(bruto) as EstadoAmi, deCopia: true };
      } catch { /* sem cópia */ }
    }
    throw e;
  }
}

export async function participar(): Promise<void> {
  const { data, error } = await supabase.rpc("ami_participar");
  if (error) throw error;
  if (!(data as { ok?: boolean } | null)?.ok) throw new Error("recusado");
}

export async function marcarPapel(data: string): Promise<{ ok: boolean; motivo?: string; novos?: number }> {
  const { data: r, error } = await supabase.rpc("ami_marcar_papel", { p_data: data });
  if (error) throw error;
  return r as { ok: boolean; motivo?: string; novos?: number };
}

/** Desfaz o que foi marcado HOJE naquele dia do calendário. */
export async function desfazerDia(data: string): Promise<number> {
  const { data: r, error } = await supabase.rpc("ami_desfazer", { p_data: data });
  if (error) throw error;
  return Number((r as { desfeitos?: number } | null)?.desfeitos ?? 0);
}

export async function paginaVista(livro: number): Promise<void> {
  const { error } = await supabase.rpc("ami_pagina_vista", { p_livro: livro });
  if (error) throw error;
}

export type BlocoTexto = { tipo: "titulo" | "paragrafo" | "item" | "subitem" | "subsubitem"; texto: string };
export type ItemConteudo = { id: string; tipo: "video" | "texto" | "link" | "pregacao"; titulo: string; url: string | null; blocos: BlocoTexto[] | null };
export type ConteudoDoLivro = { livro: { id: number; nome: string; modulo: number } | null; itens: ItemConteudo[] };

export async function conteudoDoLivro(livro: number): Promise<ConteudoDoLivro> {
  const { data, error } = await supabase.rpc("ami_conteudo", { p_livro: livro });
  if (error) throw error;
  const r = data as { livro?: ConteudoDoLivro["livro"]; itens?: ItemConteudo[] } | null;
  return { livro: r?.livro ?? null, itens: Array.isArray(r?.itens) ? r.itens : [] };
}

// ── Fase 2 (02/01/2027) · Minha jornada, Biblioteca e Meu caderno ───────────

const CHAVE_JORNADA = "cbrio:ami:jornada:";

/** Os números da jornada, calculados no servidor. Sem rede, a última cópia do aparelho (`deCopia`). */
export async function carregarJornada(): Promise<{ jornada: JornadaAmi; deCopia: boolean }> {
  const uid = await usuario();
  try {
    const { data, error } = await supabase.rpc("ami_jornada");
    if (error) throw error;
    const jornada = data as JornadaAmi;
    if (!jornada?.ok) throw new Error("recusado");
    if (uid) AsyncStorage.setItem(CHAVE_JORNADA + uid, JSON.stringify(jornada)).catch(() => undefined);
    return { jornada, deCopia: false };
  } catch (e) {
    if (uid) {
      try {
        const bruto = await AsyncStorage.getItem(CHAVE_JORNADA + uid);
        if (bruto) return { jornada: JSON.parse(bruto) as JornadaAmi, deCopia: true };
      } catch { /* sem cópia */ }
    }
    throw e;
  }
}

export async function carregarBiblioteca(): Promise<ItemBiblioteca[]> {
  const { data, error } = await supabase.rpc("ami_biblioteca");
  if (error) throw error;
  const itens = (data as { itens?: ItemBiblioteca[] } | null)?.itens;
  return Array.isArray(itens) ? itens : [];
}

/** A abertura do módulo, no mesmo formato da página do livro. */
export async function conteudoDoModulo(modulo: number): Promise<{ nome: string; itens: ItemConteudo[] }> {
  const { data, error } = await supabase.rpc("ami_conteudo_modulo", { p_modulo: modulo });
  if (error) throw error;
  const r = data as { modulo?: { nome?: string } | null; itens?: ItemConteudo[] } | null;
  return { nome: r?.modulo?.nome ?? "", itens: Array.isArray(r?.itens) ? r.itens : [] };
}

export type Caderno = { total: number; porModulo: [number, number][]; porLivro: [number, number][]; itens: NotaAmi[] };
export async function carregarCaderno(filtro: { modulo?: number | null; livro?: number | null; capitulo?: number | null } = {}): Promise<Caderno> {
  const { data, error } = await supabase.rpc("ami_caderno", { p_modulo: filtro.modulo ?? null, p_livro: filtro.livro ?? null, p_capitulo: filtro.capitulo ?? null });
  if (error) throw error;
  const r = data as { ok?: boolean; total?: number; por_modulo?: [number, number][]; por_livro?: [number, number][]; itens?: NotaAmi[] } | null;
  if (!r?.ok) throw new Error("recusado");
  return { total: Number(r.total ?? 0), porModulo: r.por_modulo ?? [], porLivro: r.por_livro ?? [], itens: Array.isArray(r.itens) ? r.itens : [] };
}

export type RespostaNota = { ok: boolean; motivo?: string; id?: string };
/** Marca versículos (`cor`) ou guarda uma anotação (`texto`). Precisa de internet. */
export async function salvarNota(p: { livro: number; capitulo: number; versiculos: number[]; cor?: string; texto?: string; textoBiblico?: string }): Promise<RespostaNota> {
  const { data, error } = await supabase.rpc("ami_nota_salvar", {
    p_livro: p.livro, p_capitulo: p.capitulo, p_versiculos: p.versiculos,
    p_cor: p.cor ?? null, p_texto: p.texto ?? null, p_texto_biblico: p.textoBiblico ?? null,
  });
  if (error) throw error;
  return (data as RespostaNota) ?? { ok: false };
}

export async function removerMarca(livro: number, capitulo: number, versiculos: number[]): Promise<void> {
  const { error } = await supabase.rpc("ami_marca_remover", { p_livro: livro, p_capitulo: capitulo, p_versiculos: versiculos });
  if (error) throw error;
}

export async function apagarNota(id: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("ami_nota_apagar", { p_id: id });
  if (error) throw error;
  return (data as { ok?: boolean } | null)?.ok === true;
}

// ── Fase 3 (03/01/2027): mural do devocional ────────────────────────────────
// Tudo pelo servidor: o filtro de palavras, os limites e o anônimo são de lá.
// Comentário anônimo já chega sem autor; a tela não tem como mostrar o nome.

export type MuralAmi = { ok: boolean; motivo?: string; moderador: boolean; itens: ComentarioAmi[] };

export async function carregarMural(modulo: number, antes?: string | null): Promise<MuralAmi> {
  const { data, error } = await supabase.rpc("ami_mural", { p_modulo: modulo, p_antes: antes ?? null });
  if (error) throw error;
  const r = (data ?? {}) as Partial<MuralAmi>;
  return { ok: r.ok === true, motivo: r.motivo, moderador: r.moderador === true, itens: Array.isArray(r.itens) ? r.itens : [] };
}

export type RespostaMural = { ok: boolean; motivo?: string; id?: string };

export async function comentarNoMural(modulo: number, texto: string, anonimo: boolean): Promise<RespostaMural> {
  const { data, error } = await supabase.rpc("ami_comentar", { p_modulo: modulo, p_texto: texto, p_anonimo: anonimo });
  if (error) throw error;
  const r = (data ?? { ok: false }) as RespostaMural;
  // Aviso aos moderadores: quem decide e monta é o servidor (sem nome). Falha aqui não desfaz o comentário.
  if (r.ok && r.id) apiPost(`/app/devocional-ami/mural/${r.id}/avisar`, {}).catch(() => undefined);
  return r;
}

export async function responderNoMural(comentario: string, texto: string): Promise<RespostaMural> {
  const { data, error } = await supabase.rpc("ami_responder", { p_comentario: comentario, p_texto: texto });
  if (error) throw error;
  return (data ?? { ok: false }) as RespostaMural;
}

export async function reagirAoComentario(comentario: string, tipo: string): Promise<RespostaMural> {
  const { data, error } = await supabase.rpc("ami_comentario_reagir", { p_comentario: comentario, p_tipo: tipo });
  if (error) throw error;
  return (data ?? { ok: false }) as RespostaMural;
}

export async function removerComentario(comentario: string): Promise<RespostaMural> {
  const { data, error } = await supabase.rpc("ami_comentario_remover", { p_comentario: comentario });
  if (error) throw error;
  return (data ?? { ok: false }) as RespostaMural;
}
