// ============================================================================
// CONVITE DE NATAL · o que o app faz com a mensagem da página (Fase 2)
//
// ⚠️ TEMPORÁRIA: apagar depois de 25/12/2026 (ver o cabeçalho de lib/conviteNatal.ts).
//
// baixar → grava a imagem num temporário e salva na galeria (pede SÓ a
//          permissão de adicionar fotos). Apaga o temporário em seguida.
// enviar → copia o texto, grava a imagem num temporário e abre a lista de
//          compartilhar do celular (a pessoa escolhe o WhatsApp). Não abre o
//          WhatsApp direto: isso pediria build de loja (decisão da Fase 1).
//
// ⚠️⚠️ OTA × módulo nativo: este código chega por OTA também a quem tem um
// binário MAIS ANTIGO que o da loja de hoje (runtime 1.0.0 em todos). Por isso
// galeria, área de transferência e compartilhar são lidos com
// `requireOptionalNativeModule` e o `require` acontece DENTRO da guarda, como em
// lib/salvarFotos.ts: import no topo derrubaria esses binários na abertura.
// O binário publicado (iOS build 54, Android vc 17, commit e45a90a) tem os quatro.
//
// ⚠️ iPhone com binário antigo (sem a galeria) também não tem a chave
// NSPhotoLibraryAddUsageDescription: tocar em "Salvar imagem" na folha ENCERRA
// o app. Nesse caso a folha é a do react-native, sem essa opção.
// ============================================================================
import * as FileSystem from "expo-file-system/legacy";
import { Platform, Share } from "react-native";
import { requireOptionalNativeModule } from "expo";
import {
  PASTA_CONVITE,
  dadosDaImagem,
  ehArquivoDoConvite,
  nomeDoArquivoConvite,
  type MensagemConvite,
} from "./conviteNatal";

type Galeria = {
  requestPermissionsAsync(writeOnly?: boolean, granular?: ("photo" | "video" | "audio")[]): Promise<{ granted: boolean; canAskAgain?: boolean }>;
  saveToLibraryAsync(localUri: string): Promise<void>;
};

function galeria(): Galeria | null {
  if (Platform.OS === "web" || !requireOptionalNativeModule("ExpoMediaLibrary")) return null;
  return require("expo-media-library") as Galeria;
}

/** Põe o texto do convite na área de transferência. `false` = não deu. */
export async function copiarTextoConvite(texto: string): Promise<boolean> {
  if (!texto || !requireOptionalNativeModule("ExpoClipboard")) return false;
  try {
    const Clipboard = require("expo-clipboard") as { setStringAsync(t: string): Promise<boolean> };
    await Clipboard.setStringAsync(texto);
    return true;
  } catch {
    return false;
  }
}

/** Abre a lista de compartilhar com o arquivo. `false` = não deu para abrir. */
async function abrirFolha(uri: string, mime: string): Promise<boolean> {
  const temSharing = !!requireOptionalNativeModule("ExpoSharing");
  if (Platform.OS === "ios" && (!galeria() || !temSharing)) {
    await Share.share({ url: uri }, { excludedActivityTypes: ["com.apple.UIKit.activity.SaveToCameraRoll"] });
    return true;
  }
  if (!temSharing) return false;
  const Sharing = require("expo-sharing") as typeof import("expo-sharing");
  if (!(await Sharing.isAvailableAsync())) return false;
  const UTI = mime === "image/png" ? "public.png" : mime === "image/jpeg" ? "public.jpeg" : undefined;
  await Sharing.shareAsync(uri, { mimeType: mime, UTI, dialogTitle: "Convite de Natal" });
  return true;
}

const SOBRA_MS = 10 * 60_000;

/**
 * Apaga temporários de vezes anteriores. No Android a folha devolve o controle
 * antes de o app escolhido terminar de ler o arquivo, então o do "enviar" não é
 * apagado na hora: sai aqui, na próxima ação ou na próxima abertura da tela.
 */
export async function limparTemporariosConvite(tudo = false): Promise<void> {
  const raiz = FileSystem.cacheDirectory;
  if (!raiz) return;
  const pasta = raiz + PASTA_CONVITE;
  try {
    const info = await FileSystem.getInfoAsync(pasta);
    if (!info.exists) return;
    const nomes = await FileSystem.readDirectoryAsync(pasta);
    await Promise.all(
      nomes.filter(ehArquivoDoConvite).map(async (n) => {
        const f = await FileSystem.getInfoAsync(pasta + n);
        const velho = f.exists && f.modificationTime && f.modificationTime * 1000 < Date.now() - SOBRA_MS;
        if (tudo || velho) await FileSystem.deleteAsync(pasta + n, { idempotent: true });
      }),
    );
  } catch {
    /* faxina é melhor-esforço */
  }
}

async function gravarTemporario(msg: MensagemConvite): Promise<{ uri: string; mime: string }> {
  const dados = dadosDaImagem(msg.imagem);
  const raiz = FileSystem.cacheDirectory;
  if (!dados || !raiz) throw new Error("imagem");
  const pasta = raiz + PASTA_CONVITE;
  await FileSystem.makeDirectoryAsync(pasta, { intermediates: true }).catch(() => {});
  const uri = pasta + nomeDoArquivoConvite(msg.formato, dados.ext, Date.now());
  await FileSystem.writeAsStringAsync(uri, dados.base64, { encoding: FileSystem.EncodingType.Base64 });
  return { uri, mime: dados.mime };
}

export type ResultadoBaixar =
  | { tipo: "salvo" }
  | { tipo: "sem_permissao"; podePerguntarDeNovo: boolean }
  | { tipo: "sem_galeria" }
  | { tipo: "erro" };

export async function baixarConvite(msg: MensagemConvite): Promise<ResultadoBaixar> {
  const g = galeria();
  if (!g) return { tipo: "sem_galeria" };
  void limparTemporariosConvite();
  try {
    // Permissão ANTES de gravar qualquer byte. Só ADICIONAR (iOS "add only").
    const p = await g.requestPermissionsAsync(true, ["photo"]);
    if (!p.granted) return { tipo: "sem_permissao", podePerguntarDeNovo: p.canAskAgain !== false };
  } catch {
    return { tipo: "erro" };
  }
  let uri: string | null = null;
  try {
    uri = (await gravarTemporario(msg)).uri;
    await g.saveToLibraryAsync(uri);
    return { tipo: "salvo" };
  } catch {
    return { tipo: "erro" };
  } finally {
    if (uri) await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
  }
}

export type ResultadoCompartilhar = { tipo: "aberto" } | { tipo: "erro" };

/** Abre a lista de compartilhar do celular com a imagem do convite. */
export async function compartilharConvite(msg: MensagemConvite): Promise<ResultadoCompartilhar> {
  void limparTemporariosConvite();
  let uri: string | null = null;
  try {
    const arq = await gravarTemporario(msg);
    uri = arq.uri;
    const abriu = await abrirFolha(arq.uri, arq.mime);
    return abriu ? { tipo: "aberto" } : { tipo: "erro" };
  } catch {
    return { tipo: "erro" };
  } finally {
    // iPhone: a folha só fecha depois que a ação escolhida leu o arquivo, então
    // apagar agora é seguro. Android: fica para a faxina (ver acima).
    if (uri && Platform.OS === "ios") await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
  }
}
