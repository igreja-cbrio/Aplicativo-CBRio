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
import { destinoNaFila, entrarNaFila, sairDaFila, type Capitulo, type EstadoAmi, type ItemDaFila, type RespostaMarcar } from "@/lib/devocionalAmi";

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
