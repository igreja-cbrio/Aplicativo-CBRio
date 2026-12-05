// ============================================================================
// CONVITE DE NATAL · a página do marketing dentro do app (04/12/2026 · Fase 2)
//
// ⚠️ TEMPORÁRIA: apagar depois de 25/12/2026 (Fase 5). A data de corte está em
// `CONVITE_NATAL_ULTIMO_DIA` (lib/conviteNatal.ts): passou dela, esta rota manda
// para a Home. A Fase 3 vai abrir esta tela pelo card do carrossel (`/convite-natal`).
//
// A página (cbrio.org/convite-natal, ERP #4186) monta o convite; aqui só
// recebemos a imagem pela ponte e fazemos o que o navegador do app não faz:
// salvar na galeria e abrir a lista de compartilhar.
// A contagem de quem abriu a tela já sai da telemetria de tela (`/convite-natal`,
// app/_layout.tsx). Convites feitos = eventos `convite_natal` (baixar + enviar).
// ============================================================================
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from "react-native";
import { Redirect, Stack } from "expo-router";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import WebView, { type WebViewMessageEvent } from "react-native-webview";
import * as WebBrowser from "expo-web-browser";
import { Text } from "@/components/ui/Typography";
import { Button } from "@/components/ui/Button";
import { useColors } from "@/contexts/ThemeContext";
import { useT } from "@/lib/i18n";
import { useDialogo } from "@/components/ui/Dialogo";
import { subirUmNivel } from "@/lib/hierarquia";
import { hojeBRT } from "@/lib/dataBRT";
import { trackEvento } from "@/lib/telemetria";
import { CONVITE_NATAL_ORIGEM, CONVITE_NATAL_URL, conviteNatalNoAr, lerMensagemConvite, mensagemDaPaginaDoConvite, type MensagemConvite } from "@/lib/conviteNatal";
import {
  baixarConvite,
  compartilharConvite,
  copiarTextoConvite,
  limparTemporariosConvite,
} from "@/lib/conviteNatalAcoes";

const ORIGEM = CONVITE_NATAL_ORIGEM;
// Cores da página do convite (cbrio.org/convite-natal): o papel de carta no alto e o
// papel vermelho do menu embaixo. A moldura do app usa as mesmas, sem o azul do tema.
const PAPEL = "#f3f0ea";
const VERMELHO = "#ad131f";
const VERMELHO_MENU = "#aa0513";

export default function ConviteNatal() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const t = useT();
  const dlg = useDialogo();
  const web = useRef<WebView>(null);
  const ocupado = useRef(false);
  const [erro, setErro] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [trabalhando, setTrabalhando] = useState(false);
  const noAr = conviteNatalNoAr(hojeBRT());

  useEffect(() => {
    void limparTemporariosConvite();
  }, []);

  const voltar = useCallback(() => subirUmNivel("/convite-natal"), []);

  const compartilhar = useCallback(async (msg: MensagemConvite, origem: "enviar" | "baixar") => {
    const r = await compartilharConvite(msg);
    if (r.tipo === "aberto") {
      trackEvento("convite_natal", { action: origem, label: msg.formato, source: "folha" });
      return;
    }
    await dlg.avisar(t("Não foi possível abrir"), t("Tente de novo em instantes."));
  }, [dlg, t]);

  const baixar = useCallback(async (msg: MensagemConvite) => {
    const r = await baixarConvite(msg);
    if (r.tipo === "salvo") {
      trackEvento("convite_natal", { action: "baixar", label: msg.formato, source: "galeria" });
      await dlg.avisar(t("Imagem salva"), t("O convite está na galeria do seu celular."));
      return;
    }
    if (r.tipo === "sem_permissao") {
      const compartilharAgora = await dlg.confirmar({
        titulo: t("Sem acesso à galeria"),
        mensagem: r.podePerguntarDeNovo
          ? t("Para salvar o convite, o CBRio precisa da sua permissão para adicionar fotos à galeria. Você também pode compartilhar a imagem e escolher onde guardar.")
          : t("Para salvar o convite, libere nos Ajustes do celular a permissão do CBRio para adicionar fotos. Você também pode compartilhar a imagem e escolher onde guardar."),
        acao: t("Compartilhar imagem"),
        cancelar: t("Agora não"),
      });
      if (compartilharAgora) await compartilhar(msg, "baixar");
      return;
    }
    if (r.tipo === "sem_galeria") {
      // Binário antigo, sem o módulo da galeria: a lista de compartilhar resolve.
      await compartilhar(msg, "baixar");
      return;
    }
    await dlg.avisar(t("Não foi possível salvar"), t("Tente de novo em instantes."));
  }, [compartilhar, dlg, t]);

  const enviar = useCallback(async (msg: MensagemConvite) => {
    if (await copiarTextoConvite(msg.texto)) {
      await dlg.confirmar({
        titulo: t("Texto copiado. Cole na conversa."),
        mensagem: t("Escolha o WhatsApp e a conversa. Depois de mandar a imagem, toque no campo de mensagem e cole o texto."),
        acao: t("Continuar"),
        cancelar: null,
      });
    }
    await compartilhar(msg, "enviar");
  }, [compartilhar, dlg, t]);

  const aoReceber = useCallback(async (e: WebViewMessageEvent) => {
    // Só a página do convite fala com o app; qualquer outra mensagem é ignorada.
    // No Android o `url` chega só com a origem, sem barra (ver `mensagemDaPaginaDoConvite`).
    if (!mensagemDaPaginaDoConvite(e.nativeEvent.url)) return;
    const msg = lerMensagemConvite(e.nativeEvent.data);
    if (!msg || ocupado.current) return;
    ocupado.current = true;
    setTrabalhando(true);
    try {
      if (msg.acao === "baixar") await baixar(msg);
      else await enviar(msg);
    } finally {
      ocupado.current = false;
      setTrabalhando(false);
    }
  }, [baixar, enviar]);

  // TEMPORÁRIA: depois de 25/12/2026 a tela some (link antigo cai na Home).
  if (!noAr) return <Redirect href="/" />;

  return (
    // Embaixo a SafeAreaView não pinta nada: a faixa da barra de gestos é vermelha, como o
    // menu da página, em vez de uma tira cinza sobrando abaixo dele.
    <SafeAreaView edges={["top", "left", "right"]} style={{ flex: 1, backgroundColor: PAPEL }}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style="dark" />
      <View style={styles.header}>
        <Pressable onPress={voltar} style={styles.action} accessibilityRole="button" accessibilityLabel={t("Voltar")}>
          <Ionicons name="chevron-back" size={24} color={VERMELHO} />
        </Pressable>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ flex: 1, color: VERMELHO, fontSize: 18, fontWeight: "700", textAlign: "center" }}>{t("Convite de Natal")}</Text>
        <View style={styles.action} />
      </View>
      <View style={{ flex: 1 }}>
        <WebView
          ref={web}
          source={{ uri: CONVITE_NATAL_URL }}
          style={{ flex: 1, backgroundColor: PAPEL }}
          // A página é um editor com medidas em px: no Android, a letra grande do sistema
          // estourava os botões e cortava o menu. 100 = tamanho do desenho (o iOS já não aumenta).
          textZoom={100}
          originWhitelist={["*"]}
          allowFileAccess={false}
          allowFileAccessFromFileURLs={false}
          allowUniversalAccessFromFileURLs={false}
          mixedContentMode="never"
          onMessage={aoReceber}
          onShouldStartLoadWithRequest={(request) => {
            if (request.url.startsWith(`${ORIGEM}/convite-natal`) || request.url === "about:blank") return true;
            // Frames HTTPS (fontes, mapas) não são navegação da pessoa.
            if (request.isTopFrame === false) return request.url.startsWith("https://");
            // Qualquer outro link (site, mapa, Instagram) abre fora, sem tirar a pessoa do convite.
            if (request.url.startsWith("https://")) WebBrowser.openBrowserAsync(request.url).catch(() => {});
            return false;
          }}
          onLoadStart={() => { setErro(false); setCarregando(true); }}
          onLoadEnd={() => setCarregando(false)}
          onError={() => { setErro(true); setCarregando(false); }}
          onHttpError={({ nativeEvent }) => {
            if (nativeEvent.url.startsWith(CONVITE_NATAL_URL) && nativeEvent.statusCode >= 400) { setErro(true); setCarregando(false); }
          }}
          onContentProcessDidTerminate={() => { setErro(true); setCarregando(false); }}
          onRenderProcessGone={() => { setErro(true); setCarregando(false); }}
        />
        {(carregando || trabalhando) && !erro ? <View pointerEvents="none" style={styles.loading} accessibilityLiveRegion="polite">
          <ActivityIndicator color={colors.primary} />
        </View> : null}
        {erro ? <View style={[styles.error, { backgroundColor: colors.background }]}>
          <Text style={{ color: colors.text, textAlign: "center" }}>{t("Não foi possível carregar. Verifique sua conexão.")}</Text>
          <Button title={t("Tentar novamente")} onPress={() => { setErro(false); setCarregando(true); web.current?.reload(); }} />
          <Button title={t("Voltar")} onPress={voltar} />
        </View> : null}
      </View>
      {/* No iPhone, o menu da página já tem 8 px de respiro: a faixa da barra de gestos
          encolhe 10 px para não sobrar vermelho vazio. No Android fica inteira (botões de navegação). */}
      <View style={{ height: Platform.OS === "ios" ? Math.max(insets.bottom - 10, 0) : insets.bottom, backgroundColor: VERMELHO_MENU }} />
      <dlg.Dialogo />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 12, paddingVertical: 2 },
  action: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  loading: { position: "absolute", top: 8, alignSelf: "center", padding: 12, borderRadius: 24, backgroundColor: "#fff" },
  error: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center", padding: 24, gap: 16 },
});
