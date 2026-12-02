import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Modal, Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/components/ui/Typography";
import { useColors } from "@/contexts/ThemeContext";
import { font, radius, spacing, type Palette } from "@/constants/theme";
import { apiGet, apiPost } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useMembro } from "@/contexts/MembroContext";

// ============================================================================
// POPUP DE CONSENTIMENTO WHATSAPP (retroativo) · Matheus, 30/11/2026
//
// Quem se inscreveu pelo app antes do checkbox de aceite existir nunca entrou
// em Comunicação > Contatos — ficou sem confirmações, escalas e lembretes.
// Este popup pergunta UMA vez, na primeira abertura do app:
//
// - Régua de exibição: GET /app/whatsapp-optin → mostra só se
//   `!optin && !optin_em` (nunca respondeu). Aceite OU recusa marcam
//   `whatsapp_optin_em` no backend, então ninguém é perguntado duas vezes.
// - "Aceito" e "Não autorizo" são RESPOSTAS: as duas gravam (optin + prova em
//   inscricao_consentimentos, via POST /app/whatsapp-optin — backend #4065).
// - Fechar por fora (voltar do Android / tocar fora) NÃO grava nada: sem
//   resposta explícita o popup volta na próxima abertura. Recusa acidental
//   gravada seria pior que perguntar de novo.
// - O texto é o canônico do backend (mesmo snapshot gravado como prova), com
//   fallback fixo idêntico ao do formulário público se a leitura falhar.
//
// ⚠️⚠️ NUNCA SEM SAÍDA (30/11 a 01/12/2026: 16 pessoas presas no iPhone).
// Conta ainda no portão de cadastro não tem membro: o POST responde 400 por
// desenho, e no iPhone o modal não fecha por fora (`onRequestClose` é só do
// Android). Três travas, todas com teste em test/consentWhatsAppPopup.test.ts:
//   1. sem `membro.membroId` o popup nem consulta o servidor;
//   2. `sem_cadastro` na resposta esconde o popup;
//   3. se salvar falhar, aparece "Agora não", que fecha sem gravar nada.
// O backend também protege (sentinela em utils/appWhatsappOptin.js, ERP #4090),
// mas esta tela não pode depender só dele.
//
// ⚠️ Irmão do <Stack> no _layout das telas principais (padrão do repo, ver
// components/ui/Dialogo.tsx): não é provider acima dos modais de tela.
// ============================================================================

const FALLBACK =
  "Aceito receber mensagens da CBRio no WhatsApp (avisos, escalas, lembretes e felicitações). Se você não marcar, não conseguiremos te enviar confirmações, lembretes e avisos pelo WhatsApp. Você pode cancelar quando quiser. Seus dados são tratados conforme a LGPD.";

type Fase = "verificando" | "pergunta" | "enviando" | "fechado";

export function ConsentWhatsAppPopup() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  const { membro, reload } = useMembro();
  const membroId = membro?.membroId ?? null;
  const [fase, setFase] = useState<Fase>("verificando");
  const [texto, setTexto] = useState(FALLBACK);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    // Sem cadastro ligado não há onde gravar a resposta: não pergunta.
    if (!membroId) { setFase("fechado"); return; }
    let vivo = true;
    (async () => {
      try {
        const r = await apiGet<{ optin: boolean; optin_em: string | null; sem_cadastro?: boolean }>("/app/whatsapp-optin");
        if (!vivo) return;
        if (!r?.sem_cadastro && !r?.optin && !r?.optin_em) {
          setFase("pergunta");
          apiGet<{ aviso_optin?: string }>("/public/voluntariado/textos", { auth: false })
            .then((tx) => { if (vivo && tx?.aviso_optin) setTexto(tx.aviso_optin); })
            .catch(() => { /* fica o fallback fixo */ });
        } else {
          setFase("fechado");
        }
      } catch {
        // Falha de leitura não mostra popup nem grava nada: tenta na próxima abertura.
        if (vivo) setFase("fechado");
      }
    })();
    return () => { vivo = false; };
  }, [membroId]);

  const responder = useCallback(async (aceito: boolean) => {
    setErro(false);
    setFase("enviando");
    try {
      await apiPost("/app/whatsapp-optin", { optin: aceito });
      setFase("fechado");
      reload(); // MembroContext.whatsappOptin passa a refletir a resposta
    } catch {
      setErro(true);
      setFase("pergunta");
    }
  }, [reload]);

  if (fase === "fechado" || fase === "verificando") return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => setFase("fechado")}>
      <View style={styles.fundo}>
        <View style={styles.cartao}>
          <Text style={styles.titulo}>{t("Mensagens da CBRio no WhatsApp")}</Text>
          <Text style={styles.corpo}>{texto}</Text>
          {erro && <Text style={styles.erro}>{t("Não foi possível salvar. Tente de novo.")}</Text>}
          {fase === "enviando" ? (
            <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.md }} />
          ) : (
            <View style={styles.acoes}>
              <Pressable
                style={[styles.botao, styles.botaoSecundario]}
                accessibilityRole="button"
                accessibilityLabel={t("Não autorizo")}
                onPress={() => responder(false)}
              >
                <Text style={styles.botaoSecundarioTxt}>{t("Não autorizo")}</Text>
              </Pressable>
              <Pressable
                style={[styles.botao, styles.botaoPrimario]}
                accessibilityRole="button"
                accessibilityLabel={t("Aceito")}
                onPress={() => responder(true)}
              >
                <Text style={styles.botaoPrimarioTxt}>{t("Aceito")}</Text>
              </Pressable>
            </View>
          )}
          {erro && fase !== "enviando" && (
            <Pressable
              style={styles.sair}
              accessibilityRole="button"
              accessibilityLabel={t("Agora não")}
              onPress={() => setFase("fechado")}
            >
              <Text style={styles.sairTxt}>{t("Agora não")}</Text>
            </Pressable>
          )}
        </View>
      </View>
    </Modal>
  );
}

// Mesmos tokens do Dialogo da casa (components/ui/Dialogo.tsx).
const makeStyles = (c: Palette) =>
  StyleSheet.create({
    fundo: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.55)",
      alignItems: "center",
      justifyContent: "center",
      padding: spacing.lg,
    },
    cartao: {
      width: "100%",
      maxWidth: 420,
      backgroundColor: c.surface,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: c.glassBorder,
      padding: spacing.lg,
      gap: spacing.sm,
    },
    titulo: { color: c.text, fontSize: font.size.lg, fontWeight: "800" },
    corpo: { color: c.textMuted, fontSize: font.size.md, lineHeight: 21 },
    erro: { color: c.danger, fontSize: font.size.sm },
    acoes: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.sm },
    botao: {
      flexGrow: 1,
      flexBasis: "auto",
      minWidth: 110,
      maxWidth: "100%",
      minHeight: 48,
      borderRadius: radius.full,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: spacing.md,
      paddingVertical: 6,
    },
    sair: { minHeight: 44, alignItems: "center", justifyContent: "center", marginTop: spacing.xs },
    sairTxt: { color: c.textMuted, fontSize: font.size.md, fontWeight: "700" },
    botaoPrimario: { backgroundColor: c.primary },
    botaoPrimarioTxt: { color: "#fff", fontSize: font.size.md, fontWeight: "800", textAlign: "center" },
    botaoSecundario: { borderWidth: 1, borderColor: c.glassBorder },
    botaoSecundarioTxt: { color: c.text, fontSize: font.size.md, fontWeight: "700", textAlign: "center" },
  });
