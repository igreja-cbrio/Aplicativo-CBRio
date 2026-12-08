// Fase 2 do Servir (08/12/2026): 1 culto → horários (Kids e Domingo) → até 2
// funções daquele culto. Catálogo do ERP; régua pura em lib/volCulto.ts.
import { Pressable, StyleSheet, View } from "react-native";
import { useMemo } from "react";
import { Text } from "@/components/ui/Typography";
import { useColors } from "@/contexts/ThemeContext";
import { useT } from "@/lib/i18n";
import { font, radius, spacing, type Palette } from "@/constants/theme";
import {
  alternarFuncao, alternarHorario, escolherCulto, funcoesVisiveis,
  type CatalogoCultos, type EscolhaCulto,
} from "@/lib/volCulto";

export function EscolhaCultoSeletor({ catalogo, value, onChange }: {
  catalogo: CatalogoCultos;
  value: EscolhaCulto;
  onChange: (v: EscolhaCulto) => void;
}) {
  const colors = useColors();
  const s = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  const culto = catalogo.cultos.find((c) => c.chave === value.culto);
  const funcoes = funcoesVisiveis(culto, value.horarios);
  const max = catalogo.max_funcoes || 2;

  const chip = (key: string, ativo: boolean, onPress: () => void, titulo: string, sub?: string, rotulo?: string) => (
    <Pressable key={key} onPress={onPress} accessibilityRole="button" accessibilityLabel={rotulo || titulo}
      accessibilityState={{ selected: ativo }} style={[s.chip, ativo && s.chipAtivo]}>
      <Text style={[s.chipTxt, ativo && s.chipTxtAtivo]}>{titulo}</Text>
      {sub ? <Text style={[s.chipSub, ativo && s.chipTxtAtivo]}>{sub}</Text> : null}
    </Pressable>
  );

  return (
    <View style={s.bloco}>
      <Text style={s.label}>{t("Em qual culto você quer servir?")}</Text>
      <View style={s.lista}>
        {catalogo.cultos.map((c) => chip(c.chave, value.culto === c.chave, () => onChange(escolherCulto(value, c.chave)), c.rotulo))}
      </View>

      {culto?.pede_horario ? (
        <>
          <Text style={s.label}>{t("Em quais horários você pode servir? Pode marcar mais de um.")}</Text>
          <View style={s.lista}>
            {culto.horarios.map((h) => chip(h.id, value.horarios.includes(h.id), () => onChange(alternarHorario(culto, value, h.id)), h.rotulo))}
          </View>
        </>
      ) : null}

      {culto && (!culto.pede_horario || value.horarios.length > 0) ? (
        <>
          <Text style={s.label}>{`${t("Escolha até")} ${max} ${t("funções, começando pela que você mais quer.")}`}</Text>
          <View style={s.lista}>
            {funcoes.map((f) => {
              const pos = value.funcoes.indexOf(f.id);
              return chip(f.id, pos >= 0, () => onChange({ ...value, funcoes: alternarFuncao(value.funcoes, f.id, max) }),
                `${pos >= 0 ? `${pos + 1}º · ` : ""}${f.funcao}`, f.time, f.rotulo);
            })}
          </View>
        </>
      ) : null}
    </View>
  );
}

const makeStyles = (c: Palette) => StyleSheet.create({
  bloco: { gap: spacing.sm },
  label: { color: c.text, fontSize: font.size.sm, fontWeight: "700", marginTop: spacing.xs },
  lista: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: { paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: c.glassBorder, backgroundColor: c.surface },
  chipAtivo: { borderColor: c.primary, backgroundColor: c.primary },
  chipTxt: { color: c.text, fontSize: font.size.sm, fontWeight: "600" },
  chipSub: { color: c.textMuted, fontSize: font.size.sm },
  chipTxtAtivo: { color: "#fff" },
});
