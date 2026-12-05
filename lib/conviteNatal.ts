// ============================================================================
// CONVITE DE NATAL · régua PURA da ponte com a página (04/12/2026 · Fase 2)
//
// ⚠️ TEMPORÁRIA: apagar depois de 25/12/2026 (Fase 5 do convite), junto com a
// tela `app/(app)/(principal)/convite-natal.tsx`, `lib/conviteNatalAcoes.ts`, o
// teste `test/conviteNatal.test.ts` e as linhas com "convite-natal" em
// `lib/hierarquia.ts`, `lib/appNavigation.ts` e `app/(app)/_layout.tsx`.
//
// A página é do ERP (`public/convite-natal.html`, PR #4186). Dentro do app ela
// não baixa nem compartilha sozinha: `enviaProApp(acao)` manda ao WebView
//   { tipo: 'convite-natal', acao: 'baixar' | 'enviar',
//     png: 'data:image/jpeg;base64,...', texto: '...', formato: 'feed' | 'story' }
// ⚠️⚠️ ESSE FORMATO É O CONTRATO entre os dois repos. Mudou lá, muda aqui (e
// vice-versa), registrado nos dois.
// ⚠️ O campo se chama `png`, mas a imagem vem em JPEG 0,92 (em PNG o story
// passava de 6 MB). O tipo e a extensão saem do começo do dataURL e dos
// primeiros bytes, nunca de `.png` cravado.
// ============================================================================

/** A página que a tela abre. */
export const CONVITE_NATAL_URL = "https://www.cbrio.org/convite-natal";

/** De onde a página fala com o app. */
export const CONVITE_NATAL_ORIGEM = "https://www.cbrio.org";

/**
 * A mensagem veio da página do convite? `url` é o `nativeEvent.url` do WebView.
 * ⚠️ No Android (react-native-webview 13.15, com `WEB_MESSAGE_LISTENER`) chega só
 * a ORIGEM, sem barra nem caminho (`https://www.cbrio.org`); no iPhone chega a
 * URL inteira. Exigir a barra descartava em silêncio todo Baixar/Compartilhar no
 * Android (achado no teste do Marcos, 04/12/2026). Vazio passa, como antes.
 */
export function mensagemDaPaginaDoConvite(url: string | null | undefined, origem: string = CONVITE_NATAL_ORIGEM): boolean {
  if (!url) return true;
  return url === origem || url.startsWith(`${origem}/`);
}

/**
 * Último dia (BRT) em que a tela existe. De 26/12/2026 em diante ela some.
 * Para desligar antes, troque esta data por uma já passada.
 * TEMPORÁRIA: apagar depois de 25/12/2026.
 */
export const CONVITE_NATAL_ULTIMO_DIA = "2026-12-25";

/** A tela está no ar neste dia (`AAAA-MM-DD` em BRT, de `hojeBRT()`)? */
export function conviteNatalNoAr(hojeBRT: string, ultimoDia: string = CONVITE_NATAL_ULTIMO_DIA): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(hojeBRT)) return false;
  return hojeBRT <= ultimoDia;
}

export type AcaoConvite = "baixar" | "enviar";
export type FormatoConvite = "feed" | "story";

export type MensagemConvite = {
  acao: AcaoConvite;
  /** dataURL da imagem (o campo `png` do contrato). */
  imagem: string;
  texto: string;
  formato: FormatoConvite;
};

/** Teto da imagem que aceitamos (a real tem ~0,9 MB; 15 MB evita estourar a memória). */
export const MAX_DATAURL = 15 * 1024 * 1024;
const MAX_TEXTO = 4000;

/**
 * Lê o que chegou do WebView. Qualquer coisa que não seja JSON do contrato,
 * com `tipo === 'convite-natal'`, ação conhecida e imagem válida, vira `null`
 * e é ignorada.
 */
export function lerMensagemConvite(bruto: unknown): MensagemConvite | null {
  if (typeof bruto !== "string" || bruto.length > MAX_DATAURL + MAX_TEXTO + 1000) return null;
  let m: unknown;
  try {
    m = JSON.parse(bruto);
  } catch {
    return null;
  }
  if (!m || typeof m !== "object" || Array.isArray(m)) return null;
  const o = m as Record<string, unknown>;
  if (o.tipo !== "convite-natal") return null;
  if (o.acao !== "baixar" && o.acao !== "enviar") return null;
  if (typeof o.png !== "string" || o.png.length > MAX_DATAURL || !dadosDaImagem(o.png)) return null;
  const texto = typeof o.texto === "string" ? o.texto.slice(0, MAX_TEXTO) : "";
  const formato: FormatoConvite = o.formato === "story" ? "story" : "feed";
  return { acao: o.acao, imagem: o.png, texto, formato };
}

export type ExtensaoConvite = "jpg" | "png" | "webp";

export type DadosDaImagem = { mime: string; ext: ExtensaoConvite; base64: string };

const POR_MIME: Record<string, ExtensaoConvite> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** Tipo pelos primeiros caracteres do base64 (assinatura do arquivo). */
function extPelosBytes(base64: string): ExtensaoConvite | null {
  if (base64.startsWith("/9j/")) return "jpg"; // FF D8 FF
  if (base64.startsWith("iVBORw0KGgo")) return "png"; // 89 50 4E 47 0D 0A 1A 0A
  if (base64.startsWith("UklGR") && base64.slice(8, 16).startsWith("V0VCU")) return "webp"; // RIFF....WEBP
  return null;
}

export function mimeDaExtensao(ext: ExtensaoConvite): string {
  return ext === "jpg" ? "image/jpeg" : `image/${ext}`;
}

/**
 * Separa o dataURL em tipo, extensão e base64. Os bytes mandam quando
 * discordam do prefixo (o arquivo é o que ele é, não o que diz ser).
 * Não é imagem que a gente conheça → `null`.
 */
export function dadosDaImagem(dataUrl: string): DadosDaImagem | null {
  const m = /^data:(image\/[a-z0-9.+-]+)(;[a-z0-9=._-]+)*;base64,/i.exec(dataUrl);
  if (!m) return null;
  const base64 = dataUrl.slice(m[0].length);
  if (base64.length < 16 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64.slice(0, 64).replace(/=+$/, "") || "x")) return null;
  const ext = extPelosBytes(base64) ?? POR_MIME[m[1].toLowerCase()];
  if (!ext) return null;
  return { mime: mimeDaExtensao(ext), ext, base64 };
}

/** Nome do arquivo temporário (e do que vai para a galeria). */
export function nomeDoArquivoConvite(formato: FormatoConvite, ext: ExtensaoConvite, agora: number): string {
  const carimbo = Number.isFinite(agora) ? Math.max(0, Math.floor(agora)) : 0;
  return `convite-natal-cbrio-${formato}-${carimbo}.${ext}`;
}

/** Pasta do cache onde os temporários vivem (só esta tela escreve nela). */
export const PASTA_CONVITE = "convite-natal/";

/** Arquivo desta tela? Só esses podem ser apagados na faxina. */
export function ehArquivoDoConvite(nome: string): boolean {
  return /^convite-natal-cbrio-(feed|story)-\d+\.(jpg|png|webp)$/.test(nome);
}
