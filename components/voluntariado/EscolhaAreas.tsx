// Inscrição por área (16/12/2026): até 2 áreas, na ordem de interesse, e os
// cultos em que a pessoa pode servir. Catálogo do ERP; régua pura em lib/volAreas.ts.
import { Pressable, StyleSheet, View } from "react-native";
import { useMemo } from "react";
import { Text } from "@/components/ui/Typography";
import { useColors } from "@/contexts/ThemeContext";
import { useT } from "@/lib/i18n";
import { font, radius, spacing, type Palette } from "@/constants/theme";
import { alternarArea, alternarCulto, type CatalogoAreas, type EscolhaAreas } from "@/lib/volAreas";

export function EscolhaAreasSeletor({ catalogo, value, onChange }: {
  catalogo: CatalogoAreas;
  value: EscolhaAreas;
  onChange: (v: EscolhaAreas) => void;
}) {
  const colors = useColors();
  const s = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  const max = catalogo.max_areas || 2;
  const cheio = value.areas.length >= max;

  const chip = (key: string, ativo: boolean, desligado: boolean, onPress: () => void, titulo: string, rotulo: string) => (
    <Pressable key={key} onPress={onPress} disabled={desligado} accessibilityRole="button" accessibilityLabel={rotulo}
      accessibilityState={{ selected: ativo, disabled: desligado }} style={[s.chip, ativo && s.chipAtivo, desligado && s.chipDesligado]}>
      <Text style={[s.chipTxt, ativo && s.chipTxtAtivo]}>{titulo}</Text>
    </Pressable>
  );

  return (
    <View style={s.bloco}>
      <Text style={s.label}>{`${t("Em qual área você quer servir? Escolha até")} ${max}${t(", começando pela que você mais quer.")}`}</Text>
      <View style={s.lista}>
        {catalogo.areas.map((a) => {
          const pos = value.areas.indexOf(a.chave);
          return chip(a.chave, pos >= 0, pos < 0 && cheio,
            () => onChange({ ...value, areas: alternarArea(value.areas, a.chave, max) }),
            `${pos >= 0 ? `${pos + 1}º · ` : ""}${a.rotulo}`, a.rotulo);
        })}
      </View>
      <Text style={s.ajuda}>{t("A coordenação de voluntários vai falar com você e indicar o time.")}</Text>

      <Text style={s.label}>{t("Em quais cultos você pode servir? Pode marcar mais de um.")}</Text>
      <View style={s.lista}>
        {catalogo.cultos.map((c) => chip(c.chave, value.cultos.includes(c.chave), false,
          () => onChange({ ...value, cultos: alternarCulto(value.cultos, c.chave) }), c.rotulo, c.rotulo))}
      </View>
    </View>
  );
}

const makeStyles = (c: Palette) => StyleSheet.create({
  bloco: { gap: spacing.sm },
  label: { color: c.text, fontSize: font.size.sm, fontWeight: "700", marginTop: spacing.xs },
  ajuda: { color: c.textMuted, fontSize: font.size.sm },
  lista: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: { paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: c.glassBorder, backgroundColor: c.surface },
  chipAtivo: { borderColor: c.primary, backgroundColor: c.primary },
  chipDesligado: { opacity: 0.45 },
  chipTxt: { color: c.text, fontSize: font.size.sm, fontWeight: "600" },
  chipTxtAtivo: { color: "#fff" },
});
