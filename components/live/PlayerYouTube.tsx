import { Modal } from "@/components/navigation/DockContent";
import { Text } from "@/components/ui/Typography";
import { useMemo, useState } from "react";
import { Pressable, StatusBar, StyleSheet, View } from "react-native";
import WebView, { type WebViewProps } from "react-native-webview";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "@/lib/i18n";
import { htmlDoYouTubeLive, navegacaoYouTubePermitida } from "@/lib/liveCulto";

/**
 * Player da live do culto (29/11/2026) — iframe do YouTube num WebView.
 *
 * Estrutura herdada do PlayerVimeo (quadro 16:9 + tela cheia por Modal nosso;
 * o app é travado em retrato). `videoId` null cai no embed da live do canal
 * (ver `htmlDoYouTubeLive`). `onErro` avisa a tela pra mostrar a saída
 * externa ("Abrir no YouTube").
 */
export function PlayerYouTube({ videoId, onErro }: { videoId: string | null; onErro?: () => void }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const [cheia, setCheia] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const htmlInline = useMemo(() => htmlDoYouTubeLive(videoId), [videoId]);
  const htmlCheia = useMemo(() => htmlDoYouTubeLive(videoId, { tocar: true }), [videoId]);

  function erro() {
    setFalhou(true);
    onErro?.();
  }

  const propsComuns: Partial<WebViewProps> = {
    originWhitelist: ["*"],
    javaScriptEnabled: true,
    allowsInlineMediaPlayback: true,
    allowsFullscreenVideo: true,
    mediaPlaybackRequiresUserAction: false,
    scrollEnabled: false,
    bounces: false,
    style: s.web,
    setSupportMultipleWindows: false,
    onShouldStartLoadWithRequest: (req) => navegacaoYouTubePermitida(req.url, req.isTopFrame),
    onError: erro,
    onHttpError: erro,
  };

  return (
    <View style={s.wrap}>
      <View style={s.quadro}>
        {/* ⚠️ `key` força remontar quando o vídeo chega DEPOIS da tela abrir:
            sem ele o WebView segura o embed antigo (o do canal) mesmo com o
            youtube_video_id já linkado. */}
        <WebView key={videoId ?? "canal"} source={{ html: htmlInline, baseUrl: "https://www.youtube-nocookie.com" }} {...propsComuns} />
        <Pressable onPress={() => setCheia(true)} style={s.expandir} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("Tela cheia")}>
          <Ionicons name="expand" size={18} color="#fff" />
        </Pressable>
      </View>
      {falhou && <Text style={s.erroTxt}>{t("Não foi possível carregar a transmissão. Confira sua internet e tente de novo.")}</Text>}

      <Modal visible={cheia} animationType="fade" onRequestClose={() => setCheia(false)} supportedOrientations={["portrait", "landscape"]} statusBarTranslucent>
        <StatusBar hidden />
        <View style={s.cheia}>
          {cheia && <WebView key={`cheia-${videoId ?? "canal"}`} source={{ html: htmlCheia, baseUrl: "https://www.youtube-nocookie.com" }} {...propsComuns} />}
          <Pressable onPress={() => setCheia(false)} style={[s.fechar, { top: insets.top + 12 }]} hitSlop={12} accessibilityRole="button" accessibilityLabel={t("Fechar")}>
            <Ionicons name="close" size={24} color="#fff" />
          </Pressable>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: 6 },
  quadro: { width: "100%", aspectRatio: 16 / 9, borderRadius: 16, overflow: "hidden", backgroundColor: "#000" },
  web: { flex: 1, backgroundColor: "#000" },
  expandir: { position: "absolute", top: 10, right: 10, width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,.55)" },
  erroTxt: { color: "#B45309", fontSize: 13, lineHeight: 18 },
  cheia: { flex: 1, backgroundColor: "#000" },
  fechar: { position: "absolute", right: 16, width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,.55)" },
});
