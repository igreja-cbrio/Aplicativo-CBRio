/**
 * Devocional AMI · cópia do texto bíblico no aparelho (02/01/2027).
 *
 * A leitura do dia tem de abrir sem internet. O texto vem do getBible, sem
 * cache; aqui o LIVRO inteiro fica guardado num arquivo (um por livro, ~150 KB)
 * na pasta de documentos do app. O leitor procura primeiro a cópia e só vai à
 * internet se ela não existir.
 *
 * ⚠️ Só módulos que JÁ estão no binário das lojas (expo-file-system): sai por OTA.
 * ⚠️ Arquivo, e não AsyncStorage: no Android o AsyncStorage tem teto de 6 MB no
 * total e 2 MB por chave; a Bíblia inteira passa disso.
 * ⚠️ Nada aqui pode quebrar a leitura: toda falha de arquivo vira "sem cópia".
 */
import * as FileSystem from "expo-file-system/legacy";
import { carregarCapitulo, LIVROS_BIBLIA, VERSOES_BIBLIA, type VersiculoLivre } from "@/lib/bibliaLivre";
import { livroDaResposta, type CapituloGuardado } from "@/lib/devocionalAmi";

const VERSAO = VERSOES_BIBLIA[0].id;
const PASTA = `${FileSystem.documentDirectory ?? ""}ami-biblia/`;
const arquivo = (livro: number) => `${PASTA}${VERSAO}-${livro}.json`;

/** Livros já lidos do arquivo nesta sessão: o leitor troca de capítulo sem ir ao disco de novo. */
const memoria = new Map<number, Record<number, CapituloGuardado>>();

async function lerLivro(livro: number): Promise<Record<number, CapituloGuardado> | null> {
  const emMemoria = memoria.get(livro);
  if (emMemoria) return emMemoria;
  if (!FileSystem.documentDirectory) return null;
  try {
    const info = await FileSystem.getInfoAsync(arquivo(livro));
    if (!info.exists) return null;
    const dados = JSON.parse(await FileSystem.readAsStringAsync(arquivo(livro))) as Record<number, CapituloGuardado>;
    if (!dados || typeof dados !== "object") return null;
    memoria.set(livro, dados);
    return dados;
  } catch { return null; }
}

export async function livroGuardado(livro: number): Promise<boolean> {
  return (await lerLivro(livro)) != null;
}

/** Baixa o livro inteiro e guarda. Devolve se ficou guardado. Não lança. */
export async function guardarLivro(livro: number): Promise<boolean> {
  if (!FileSystem.documentDirectory || !LIVROS_BIBLIA[livro - 1]) return false;
  if (await livroGuardado(livro)) return true;
  try {
    const resposta = await fetch(`https://api.getbible.net/v2/${encodeURIComponent(VERSAO)}/${livro}.json`);
    if (!resposta.ok) return false;
    const dados = livroDaResposta(await resposta.json());
    // Livro incompleto não é cópia: melhor não ter do que faltar capítulo no meio da leitura.
    if (Object.keys(dados).length < LIVROS_BIBLIA[livro - 1].capitulos) return false;
    await FileSystem.makeDirectoryAsync(PASTA, { intermediates: true }).catch(() => undefined);
    await FileSystem.writeAsStringAsync(arquivo(livro), JSON.stringify(dados));
    memoria.set(livro, dados);
    return true;
  } catch { return false; }
}

let emCurso: Promise<void> = Promise.resolve();
/** Guarda os livros pedidos, um de cada vez, sem travar a tela. Chamada repetida não baixa de novo. */
export function guardarLivros(livros: number[]): void {
  emCurso = emCurso.then(async () => { for (const l of livros) await guardarLivro(l); }).catch(() => undefined);
}

/** O capítulo para o leitor: da cópia do aparelho se houver; senão, da internet. */
export async function capituloDoDevocional(livro: number, capitulo: number): Promise<{ versiculos: VersiculoLivre[]; deCopia: boolean }> {
  const dados = await lerLivro(livro);
  const guardado = dados?.[capitulo];
  const nome = LIVROS_BIBLIA[livro - 1]?.nome ?? "";
  if (guardado?.length) return { versiculos: guardado.map(([verse, text]) => ({ book_name: nome, chapter: capitulo, verse, text })), deCopia: true };
  return { versiculos: await carregarCapitulo(LIVROS_BIBLIA[livro - 1], capitulo, VERSAO), deCopia: false };
}
