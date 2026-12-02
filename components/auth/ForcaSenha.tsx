import { Text } from "@/components/ui/Typography";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useColors } from "@/contexts/ThemeContext";
import { useT } from "@/lib/i18n";
import { AVISO_SENHA, REQUISITOS_SENHA, ROTULO_NIVEL, type AvaliacaoSenha, type MotivoSenha } from "@/lib/forcaSenha";
import { font, radius, spacing, type Palette } from "@/constants/theme";

/**
 * Barra de força da senha (02/12/2026 · pedido do Marcos): vermelho não passa,
 * amarelo e verde passam. Fica sempre visível embaixo do campo e muda enquanto a
 * pessoa digita. A conta é de `lib/forcaSenha.ts`; aqui é só o desenho.
 * ⚠️ Não mostra a senha nem manda nada pra lugar nenhum.
 */
export function ForcaSenha({ avaliacao, minimo }: { avaliacao: AvaliacaoSenha; minimo: number }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  const { nivel, motivos } = avaliacao;
  const cor = nivel === "verde" ? colors.success : nivel === "amarelo" ? colors.warning : colors.danger;
  const acesos = nivel === "verde" ? 3 : nivel === "amarelo" ? 2 : nivel === "vermelho" ? 1 : 0;
  const texto: Record<string, string> = {
    tamanho: t("Pelo menos {n} caracteres").replace("{n}", String(minimo)),
    maiuscula: t("Uma letra maiúscula"),
    minuscula: t("Uma letra minúscula"),
    numero: t("Um número"),
  };
  const avisos = motivos.filter((m): m is keyof typeof AVISO_SENHA => !REQUISITOS_SENHA.includes(m));
  const falta = (m: MotivoSenha) => nivel === "vazia" || motivos.includes(m);
  return (
    <View style={styles.box} accessibilityLabel={t("Força da senha")}>
      <View style={styles.barra}>
        {[1, 2, 3].map((n) => (
          <View key={n} style={[styles.trecho, n <= acesos && { backgroundColor: cor }]} />
        ))}
      </View>
      {nivel !== "vazia" && (
        <Text style={[styles.rotulo, { color: cor }]} accessibilityLiveRegion="polite">{t(ROTULO_NIVEL[nivel])}</Text>
      )}
      {REQUISITOS_SENHA.map((m) => (
        <View key={m} style={styles.linha}>
          <Ionicons name={falta(m) ? "ellipse-outline" : "checkmark-circle"} size={18} color={falta(m) ? colors.textMuted : colors.success} />
          <Text style={[styles.item, !falta(m) && styles.itemOk]}>{texto[m]}</Text>
        </View>
      ))}
      {avisos.map((m) => (
        <View key={m} style={styles.linha}>
          <Ionicons name="alert-circle" size={18} color={colors.danger} />
          <Text style={[styles.item, { color: colors.danger }]}>{t(AVISO_SENHA[m])}</Text>
        </View>
      ))}
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    box: { backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: c.glassBorder, padding: spacing.md, gap: 6 },
    barra: { flexDirection: "row", gap: 6, marginBottom: 2 },
    trecho: { flex: 1, height: 6, borderRadius: 3, backgroundColor: c.glassBorder },
    rotulo: { fontSize: font.size.sm, fontWeight: "700" },
    linha: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
    item: { color: c.textMuted, fontSize: font.size.sm, flexShrink: 1, lineHeight: 18 },
    itemOk: { color: c.text },
  });
