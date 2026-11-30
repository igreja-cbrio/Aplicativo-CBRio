import { Text } from "@/components/ui/Typography";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useColors } from "@/contexts/ThemeContext";
import { useT } from "@/lib/i18n";
import { itensDicaSenha } from "@/lib/dicaSenha";
import { font, radius, spacing, type Palette } from "@/constants/theme";

/**
 * "Como criar sua senha" (30/11/2026): fica sempre visível embaixo do campo de
 * senha do cadastro e marca cada item conforme a pessoa digita.
 * ⚠️ Não mostra a senha nem manda nada pra lugar nenhum: só lê o texto digitado.
 */
export function DicaSenha({ senha, minimo }: { senha: string; minimo: number }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  const itens = itensDicaSenha(senha, minimo);
  return (
    <View style={styles.box} accessibilityLabel={t("Como criar sua senha")}>
      <Text style={styles.titulo}>{t("Como criar sua senha")}</Text>
      {itens.map((i) => (
        <View key={i.id} style={styles.linha}>
          <Ionicons name={i.ok ? "checkmark-circle" : "ellipse-outline"} size={18} color={i.ok ? colors.success : colors.textMuted} />
          <Text style={[styles.item, i.ok && styles.itemOk]}>{i.id === "tamanho" ? t("Pelo menos {n} caracteres").replace("{n}", String(minimo)) : t(i.texto)}</Text>
        </View>
      ))}
      <Text style={styles.dica}>
        {t("Dica: junte duas palavras que você lembra com um número que só você sabe. Não use seu nome nem sua data de nascimento.")}
      </Text>
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    box: { backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: c.glassBorder, padding: spacing.md, gap: 6 },
    titulo: { color: c.text, fontSize: font.size.sm, fontWeight: "700", marginBottom: 2 },
    linha: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    item: { color: c.textMuted, fontSize: font.size.sm, flexShrink: 1 },
    itemOk: { color: c.text },
    dica: { color: c.textMuted, fontSize: font.size.sm, lineHeight: 18, marginTop: 4 },
  });
