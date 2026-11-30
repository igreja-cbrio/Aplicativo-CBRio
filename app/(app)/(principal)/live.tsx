import { Text } from "@/components/ui/Typography";
import { Button } from "@/components/ui/Button";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Linking, Pressable, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useColors } from "@/contexts/ThemeContext";
import { useT } from "@/lib/i18n";
import { subirUmNivel } from "@/lib/hierarquia";
import { cultoAoVivo, getCulto, formatCultoHora } from "@/lib/cultos";
import { CANAL_YOUTUBE_ID } from "@/lib/liveCulto";
import { PlayerYouTube } from "@/components/live/PlayerYouTube";
import { trackEvento, trackTela } from "@/lib/telemetria";
import { font, radius, spacing, type Palette } from "@/constants/theme";

// ============================================================================
// /live — assistir o culto ao vivo DENTRO do app (29/11/2026, pedido do
// Matheus). Chega aqui: a push de 5 min (tipo "culto"), o card piscando da
// Home, o fixado de Pregações e o Modo Culto. Parâmetros (todos opcionais):
//   culto — id do culto, pra buscar nome/horário e o vídeo linkado
//   video — youtube_video_id direto (quando quem chamou já tinha)
// Sem nenhum dos dois, a tela pergunta ao backend qual é o culto de agora e
// cai no embed da live do canal até o vídeo aparecer.
// ============================================================================

export default function LiveScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  const { culto: cultoParam, video: videoParam } = useLocalSearchParams<{ culto?: string; video?: string }>();

  const [videoId, setVideoId] = useState<string | null>(videoParam || null);
  const [nome, setNome] = useState<string | null>(null);
  const [hora, setHora] = useState<string | null>(null);
  const [cultoId, setCultoId] = useState<string | null>(cultoParam || null);

  const resolver = useCallback(async () => {
    try {
      let id = cultoParam || null;
      if (!id) {
        const agora = await cultoAoVivo();
        id = agora?.culto?.id ?? null;
        if (agora?.culto?.nome) setNome(agora.culto.nome);
        if (agora?.culto?.hora) setHora(agora.culto.hora);
      }
      setCultoId(id);
      if (!id) return;
      const det = await getCulto(id);
      if (det) {
        setNome(det.nome);
        setHora(det.hora);
        if (det.youtube_video_id) setVideoId(det.youtube_video_id);
      }
    } catch {
      /* sem culto resolvido: o embed da live do canal segue valendo */
    }
  }, [cultoParam]);

  useFocusEffect(
    useCallback(() => {
      trackTela("live");
      trackEvento("live_aberta", cultoParam ? { entity_id: cultoParam } : undefined);
      void resolver();
    }, [resolver, cultoParam])
  );

  // Enquanto o vídeo não aparece (monitor do ERP ainda não linkou), re-tenta
  // a cada 60s: a tela troca sozinha do embed do canal pro vídeo do culto.
  useEffect(() => {
    if (videoParam || videoId) return;
    const id = setInterval(() => void resolver(), 60_000);
    return () => clearInterval(id);
  }, [videoParam, videoId, resolver]);

  // Ponto AO VIVO piscando — o mesmo sinal do card da Home.
  const pulso = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulso, { toValue: 0.25, duration: 700, useNativeDriver: true }),
        Animated.timing(pulso, { toValue: 1, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulso]);

  function abrirNoYouTube() {
    const url = videoId
      ? `https://youtu.be/${videoId}`
      : `https://www.youtube.com/channel/${CANAL_YOUTUBE_ID}/live`;
    trackEvento("live_abrir_youtube", cultoId ? { entity_id: cultoId } : undefined);
    Linking.openURL(url).catch(() => {});
  }

  return (
    <SafeAreaView style={styles.safe} edges={["left", "right"]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.content}>
        <View style={styles.header}>
          <Pressable onPress={() => subirUmNivel()} hitSlop={8} style={styles.back} accessibilityRole="button" accessibilityLabel={t("Voltar")}>
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </Pressable>
          <Text style={styles.title}>{t("Culto ao vivo")}</Text>
          <View style={{ width: 24 }} />
        </View>

        <View style={styles.badgeRow}>
          <View style={styles.badge}>
            <Animated.View style={[styles.badgeDot, { opacity: pulso }]} />
            <Text style={styles.badgeTxt}>{t("AO VIVO")}</Text>
          </View>
          {nome ? <Text style={styles.cultoNome} numberOfLines={1}>{nome}</Text> : null}
          {hora ? <Text style={styles.cultoHora}>{formatCultoHora(hora)}</Text> : null}
        </View>

        <PlayerYouTube videoId={videoParam || videoId} />

        {!videoId && !videoParam ? (
          <Text style={styles.aguarde}>{t("Se a transmissão ainda não apareceu, ela começa em instantes.")}</Text>
        ) : null}

        <View style={styles.saida}>
          <Button title={t("Abrir no YouTube")} variant="ghost" onPress={abrirNoYouTube} />
        </View>
      </View>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    content: { padding: spacing.lg, gap: spacing.md },
    header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    back: { width: 24 },
    title: { color: colors.text, fontSize: font.size.lg, fontWeight: "800" },
    badgeRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    badge: {
      flexDirection: "row", alignItems: "center", gap: 5,
      backgroundColor: "rgba(220,38,38,0.14)", borderWidth: 1, borderColor: "rgba(220,38,38,0.5)",
      paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.full,
    },
    badgeDot: { width: 7, height: 7, borderRadius: 999, backgroundColor: "#DC2626" },
    badgeTxt: { color: "#DC2626", fontSize: 10, fontWeight: "900", letterSpacing: 0.4 },
    cultoNome: { color: colors.text, fontSize: font.size.sm, fontWeight: "700", flex: 1 },
    cultoHora: { color: colors.textMuted, fontSize: font.size.sm, fontWeight: "700" },
    aguarde: { color: colors.textMuted, fontSize: font.size.sm, textAlign: "center" },
    saida: { marginTop: spacing.sm },
  });
