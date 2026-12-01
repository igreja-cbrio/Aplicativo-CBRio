import { ScrollView } from "@/components/navigation/DockContent";
import { Text } from "@/components/ui/Typography";
import { useMemo, useState } from "react";
import { Linking, Pressable, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useColors } from "@/contexts/ThemeContext";
import { useT } from "@/lib/i18n";
import { subirUmNivel } from "@/lib/hierarquia";
import { trackEvento } from "@/lib/telemetria";
import { naoRepetir, registrarAtividade } from "@/lib/investir";
import { VideoDevocional } from "@/components/devocional/VideoDevocional";
import { font, spacing, type Palette } from "@/constants/theme";

/**
 * Vídeo do YouTube tocado DENTRO do app (01/12/2026 · Investir).
 *
 * Pedido do Matheus: "se der pra contabilizar quem assistiu o Pense também".
 * Antes o Pense e as pregações abriam o YouTube fora do app, e não havia como
 * saber se a pessoa assistiu. Agora tocam no mesmo player do vídeo do
 * devocional (IFrame API, sai por OTA) e contam em Investir quando o tempo
 * REALMENTE assistido chega à régua de `lib/tempoAssistido.ts`.
 *
 * `origem` = `pense` (vem do Devocional) ou `pregacao` (vem de Pregações); a
 * seta de voltar usa a mesma `origem` (`rotaPai`). "Abrir no YouTube" fica como
 * saída para quando o vídeo não toca embutido, e não conta.
 */
const ID_YOUTUBE = /^[A-Za-z0-9_-]{11}$/;

export default function VideoYoutubeScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  const params = useLocalSearchParams<{ id?: string; titulo?: string; origem?: string }>();
  const id = typeof params.id === "string" && ID_YOUTUBE.test(params.id) ? params.id : null;
  const origem = params.origem === "pense" ? "pense" : "pregacao";
  const [contou, setContou] = useState(false);

  async function aoAssistir(ev: { segundos: number; duracao: number }): Promise<boolean> {
    if (!id) return true;
    const r = await registrarAtividade(origem, id, ev);
    if (r.ok) setContou(true);
    return naoRepetir(r);
  }

  function abrirNoYoutube() {
    if (!id) return;
    trackEvento("video_youtube_externo", { entity_id: id, label: origem });
    Linking.openURL(`https://www.youtube.com/watch?v=${id}`);
  }

  return (
    <SafeAreaView style={styles.safe} edges={["left", "right"]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Pressable onPress={() => subirUmNivel()} hitSlop={8} style={styles.back} accessibilityRole="button" accessibilityLabel={t("Voltar")}>
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </Pressable>
          <Text style={styles.title} numberOfLines={1}>{origem === "pense" ? "Pense Pedrão" : t("Pregações")}</Text>
          <View style={{ width: 24 }} />
        </View>
        {!id ? (
          <Text style={styles.vazio}>{t("Este conteúdo não está mais disponível.")}</Text>
        ) : (
          <>
            <VideoDevocional key={id} url={`https://www.youtube.com/watch?v=${id}`} onAssistido={aoAssistir} />
            {params.titulo ? <Text style={styles.videoTitulo}>{params.titulo}</Text> : null}
            {contou ? (
              <View style={styles.contou}>
                <Ionicons name="checkmark-circle" size={18} color={colors.success} />
                <Text style={styles.contouTxt}>{t("Contou no seu tempo com Deus de hoje.")}</Text>
              </View>
            ) : null}
            <Pressable onPress={abrirNoYoutube} style={styles.externo} accessibilityRole="link">
              <Ionicons name="logo-youtube" size={16} color={colors.textMuted} />
              <Text style={styles.externoTxt}>{t("Abrir no YouTube")}</Text>
            </Pressable>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    content: { padding: spacing.lg, paddingBottom: 40, gap: spacing.sm },
    header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.xs, gap: spacing.sm },
    back: { width: 24 },
    title: { flex: 1, color: colors.text, fontSize: font.size.lg, fontWeight: "800", textAlign: "center" },
    vazio: { color: colors.textMuted, fontSize: font.size.md, textAlign: "center", paddingVertical: spacing.md },
    videoTitulo: { color: colors.text, fontSize: font.size.lg, fontWeight: "800", marginTop: spacing.xs },
    contou: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: spacing.xs },
    contouTxt: { color: colors.textMuted, fontSize: font.size.sm },
    externo: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingVertical: spacing.sm, marginTop: spacing.sm },
    externoTxt: { color: colors.textMuted, fontSize: font.size.sm, textDecorationLine: "underline" },
  });
