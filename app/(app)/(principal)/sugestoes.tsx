import { ScrollView } from "@/components/navigation/DockContent";
import { Text, TextInput } from "@/components/ui/Typography";
// ════════════════════════════════════════════════════════════════════════════
//  CAIXINHA DE SUGESTÕES (Matheus · 30/11/2026)
//
//  Cartão na Home abre esta tela. A sugestão chega SÓ para a equipe, nunca
//  aparece para outros membros. "Enviar anonimamente" = o servidor não grava
//  quem enviou (membro, usuário, nome).
// ════════════════════════════════════════════════════════════════════════════
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Switch, View, Platform } from "react-native";
import { Stack } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import { Button } from "@/components/ui/Button";
import { TecladoSeguro } from "@/components/ui/TecladoSeguro";
import { useDialogo } from "@/components/ui/Dialogo";
import { useColors } from "@/contexts/ThemeContext";
import { useT } from "@/lib/i18n";
import { apiPost } from "@/lib/api";
import { subirUmNivel } from "@/lib/hierarquia";
import { acaoAoFechar } from "@/lib/descartarRascunho";
import { font, radius, spacing, type Palette } from "@/constants/theme";

const MAX = 500;
const ASSUNTOS = [
  { id: "culto", label: "Culto" },
  { id: "app", label: "App" },
  { id: "grupos", label: "Grupos" },
  { id: "kids", label: "Kids" },
  { id: "outro", label: "Outro" },
] as const;

export default function SugestoesScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  const dlg = useDialogo();

  const [assunto, setAssunto] = useState<(typeof ASSUNTOS)[number]["id"]>("outro");
  const [mensagem, setMensagem] = useState("");
  const [anonima, setAnonima] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function voltar() {
    const acao = acaoAoFechar({ campos: [mensagem], salvando: enviando });
    if (acao === "aguardar") return;
    if (acao === "fechar") return subirUmNivel();
    const descartar = await dlg.confirmar({
      titulo: t("Descartar sua sugestão?"),
      mensagem: t("O que você escreveu não foi enviado."),
      cancelar: t("Continuar escrevendo"),
      acao: t("Descartar"),
      perigo: true,
    });
    if (descartar) subirUmNivel();
  }

  async function enviar() {
    setErro(null);
    if (mensagem.trim().length < 5) {
      setErro(t("Escreva sua sugestão com um pouco mais de detalhe."));
      return;
    }
    setEnviando(true);
    try {
      await apiPost("/app/sugestoes", {
        mensagem: mensagem.trim(),
        assunto,
        anonima,
        app_versao: Constants.expoConfig?.version,
        plataforma: Platform.OS,
      });
      setEnviado(true);
    } catch (e) {
      setErro((e as { message?: string })?.message || t("Não foi possível enviar agora. Tente de novo em instantes."));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={["left", "right"]}>
      <Stack.Screen options={{ headerShown: false }} />
      <TecladoSeguro style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.topRow}>
            <Pressable onPress={enviado ? () => subirUmNivel() : voltar} hitSlop={8} style={styles.back} accessibilityRole="button" accessibilityLabel={t("Voltar")}>
              <Ionicons name="chevron-back" size={24} color={colors.text} />
            </Pressable>
            <Text style={styles.title}>{t("Caixinha de sugestões")}</Text>
            <View style={{ width: 24 }} />
          </View>

          {enviado ? (
            <View style={styles.ok}>
              <Ionicons name="checkmark-circle" size={56} color={colors.success} />
              <Text style={styles.okTitulo}>{t("Sugestão enviada")}</Text>
              <Text style={styles.okTxt}>{t("Obrigado por ajudar a CBRio a melhorar. A equipe lê todas as sugestões.")}</Text>
              <Button title={t("Voltar para o início")} onPress={() => subirUmNivel()} />
            </View>
          ) : (
            <>
              <Text style={styles.intro}>
                {t("Tem uma ideia, um elogio ou algo que podemos melhorar? Escreva aqui. Só a equipe lê, ninguém mais vê.")}
              </Text>

              <Text style={styles.rotulo}>{t("Sobre o que é?")}</Text>
              <View style={styles.chips}>
                {ASSUNTOS.map((a) => (
                  <Pressable key={a.id} onPress={() => setAssunto(a.id)} accessibilityRole="button" accessibilityState={{ selected: assunto === a.id }}
                    style={[styles.chip, assunto === a.id && styles.chipSel]}>
                    <Text style={[styles.chipTxt, assunto === a.id && styles.chipTxtSel]}>{t(a.label)}</Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.rotulo}>{t("Sua sugestão")}</Text>
              <TextInput
                style={styles.textarea}
                value={mensagem}
                onChangeText={(v) => setMensagem(v.slice(0, MAX))}
                placeholder={t("Escreva aqui…")}
                placeholderTextColor={colors.textMuted}
                multiline
                maxLength={MAX}
              />
              <Text style={styles.contador}>{mensagem.length}/{MAX}</Text>

              <View style={styles.linhaAnonima}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.anonTitulo}>{t("Enviar anonimamente")}</Text>
                  <Text style={styles.anonTxt}>
                    {anonima ? t("A equipe recebe sem o seu nome.") : t("A equipe vê quem enviou. Ninguém mais vê.")}
                  </Text>
                </View>
                <Switch value={anonima} onValueChange={setAnonima} accessibilityLabel={t("Enviar anonimamente")}
                  trackColor={{ false: colors.border, true: colors.primary }} />
              </View>

              {erro && <Text style={styles.erro}>{erro}</Text>}
              <Button title={t("Enviar sugestão")} onPress={enviar} loading={enviando} />
            </>
          )}
        </ScrollView>
      </TecladoSeguro>
      <dlg.Dialogo />
    </SafeAreaView>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: c.background },
    content: { padding: spacing.lg, paddingBottom: 40, gap: spacing.md },
    topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    back: { width: 24 },
    title: { color: c.text, fontSize: font.size.lg, fontWeight: "800" },
    intro: { color: c.textMuted, fontSize: font.size.md },
    rotulo: { color: c.text, fontSize: font.size.sm, fontWeight: "700" },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    chip: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: radius.full, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
    chipSel: { backgroundColor: c.primary, borderColor: c.primary },
    chipTxt: { color: c.text, fontSize: font.size.sm },
    chipTxtSel: { color: "#fff", fontWeight: "700" },
    textarea: {
      minHeight: 150, backgroundColor: c.surface, borderRadius: radius.lg,
      borderWidth: 1, borderColor: c.glassBorder, padding: spacing.md,
      color: c.text, fontSize: font.size.md, textAlignVertical: "top",
    },
    contador: { color: c.textMuted, fontSize: 11, textAlign: "right" },
    linhaAnonima: {
      flexDirection: "row", alignItems: "center", gap: spacing.md, backgroundColor: c.surface,
      borderRadius: radius.lg, borderWidth: 1, borderColor: c.glassBorder, padding: spacing.md,
    },
    anonTitulo: { color: c.text, fontSize: font.size.md, fontWeight: "600" },
    anonTxt: { color: c.textMuted, fontSize: font.size.sm, marginTop: 2 },
    erro: { color: "#ef4444", fontSize: font.size.sm },
    ok: { alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xl },
    okTitulo: { color: c.text, fontSize: font.size.xl, fontWeight: "800" },
    okTxt: { color: c.textMuted, fontSize: font.size.md, textAlign: "center", marginBottom: spacing.md },
  });
