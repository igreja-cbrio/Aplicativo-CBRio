import { Text } from "@/components/ui/Typography";
// ════════════════════════════════════════════════════════════════════════════
//  Card do Kids na Home — só no DIA em que tem culto com Kids
//
//  Pedido do Matheus (29/08/2026). ⚠️⚠️ O pré-check-in JÁ EXISTIA e ninguém
//  achava: **1 uso na história inteira** contra 888 check-ins no totem em 30
//  dias. Isto não é recurso novo — é o caminho até ele.
//
//  ⚠️ Este card NÃO é uma segunda implementação do pré-check-in: ele chama o
//  MESMO endpoint da tela `/kids` e manda a pessoa pra lá pra ver o QR. Duas
//  implementações divergiriam no primeiro ajuste, e o sintoma seria "gerei pela
//  Home e o código não é o mesmo da tela do Kids".
//
//  07/12/2026 · pré-check-in por culto: o card gera para o culto de HOJE (o
//  primeiro que ainda não terminou). Família com criança de inclusão vai para a
//  tela do Kids, porque autorizar o aviso à equipe é decisão do responsável e o
//  card nunca marca isso por ele. A régua está em `lib/kidsPreCheckin.ts`.
// ════════════════════════════════════════════════════════════════════════════
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useColors } from "@/contexts/ThemeContext";
import { useT } from "@/lib/i18n";
import { apiGet, apiPost } from "@/lib/api";
import { hojeBRT } from "@/lib/dataBRT";
import { temKidsHoje, rotuloFilhos, type CultoDoDia } from "@/lib/kidsHoje";
import {
  cardPrecisaDaTela,
  cultoDeHojeParaCard,
  normalizarMeusFilhos,
  preCheckinDoDia,
  type MeusFilhosApp,
} from "@/lib/kidsPreCheckin";
import { trackEvento } from "@/lib/telemetria";
import { font, radius, spacing, type Palette } from "@/constants/theme";

export function CardKidsCheckin({ cultos }: { cultos: CultoDoDia[] }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const router = useRouter();
  const t = useT();
  const [dados, setDados] = useState<MeusFilhosApp | null>(null);
  const [gerando, setGerando] = useState(false);

  // ⚠️ A condição vem do que a Home JÁ carregou — nenhuma consulta nova só pra
  // decidir se o card existe. E só busca os filhos quando HOJE tem Kids: quem
  // não tem culto hoje não paga uma chamada de rede por um card invisível.
  const hojeISO = hojeBRT();
  const hoje = temKidsHoje(cultos, hojeISO);

  const carregar = useCallback(async () => {
    if (!hoje) return;
    try {
      setDados(normalizarMeusFilhos(await apiGet<unknown>("/app/kids/meus-filhos"), Date.now()));
    } catch {
      // ⚠️ Falha de rede esconde o card, nunca mostra card quebrado: a pessoa
      // ainda tem a tela /kids inteira pelo menu.
      setDados(null);
    }
  }, [hoje]);

  useEffect(() => { carregar(); }, [carregar]);
  // Voltar da tela do Kids tem que refletir o código recém-gerado.
  useFocusEffect(useCallback(() => { carregar(); }, [carregar]));

  const filhos = dados?.filhos ?? [];
  if (!hoje || filhos.length === 0) return null;

  // O código que vale HOJE (pode haver outro, de outro dia, na tela do Kids).
  const preHoje = preCheckinDoDia(dados?.preCheckins ?? [], hojeISO, Date.now());
  const pronto = !!preHoje;
  const nomes = rotuloFilhos(filhos.map((f) => f.nome));

  async function gerar() {
    if (gerando || !dados) return;
    const cultoId = cultoDeHojeParaCard(dados.cultosKids, hojeISO);
    // Criança de inclusão (a autorização é do responsável) ou nenhum culto de
    // hoje ainda aberto: a escolha é feita na tela do Kids.
    if (cardPrecisaDaTela(dados) || cultoId === null) {
      router.navigate("/kids");
      return;
    }
    setGerando(true);
    try {
      // ⚠️ Gera pra TODOS os filhos: a família chega junta, e é isso que torna
      // o card "mais rápido" (o pedido). Quem precisa escolher ajusta em /kids.
      // Servidor antigo (sem lista de cultos): sem `culto_id`, como antes.
      await apiPost("/app/kids/pre-checkin", {
        crianca_ids: filhos.map((f) => f.id),
        ...(cultoId ? { culto_id: cultoId } : {}),
      });
      trackEvento("kids_precheckin_home", { entity_id: filhos[0]?.id });
      router.navigate("/kids");
    } catch {
      // O erro é resolvido na tela cheia, que mostra a mensagem do servidor.
      router.navigate("/kids");
    } finally {
      setGerando(false);
    }
  }

  return (
    <Pressable
      onPress={() => router.navigate("/kids")}
      accessibilityRole="button"
      accessibilityLabel={t("Check-in do Kids")}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.9 }]}
    >
      <View style={styles.icone}>
        <Ionicons name="happy-outline" size={22} color="#fff" />
      </View>

      <View style={styles.texto}>
        <Text style={styles.titulo}>{t("Check-in do Kids")}</Text>
        <Text style={styles.sub} numberOfLines={1}>
          {pronto ? `${nomes} · ${t("código")} ${preHoje?.codigo}` : nomes}
        </Text>
      </View>

      <Pressable
        onPress={pronto ? () => router.navigate("/kids") : gerar}
        disabled={gerando}
        accessibilityRole="button"
        style={({ pressed }) => [styles.botao, pressed && { opacity: 0.8 }]}
      >
        {gerando
          ? <ActivityIndicator size="small" color={colors.primary} />
          // ⚠️ "Adiantar", nunca "Fazer check-in": o app NÃO faz check-in — ele
          // gera o código que a pessoa digita no totem ("Tenho um código"). A
          // retirada segue presencial, por decisão de segurança do módulo.
          : <Text style={styles.botaoTexto}>{pronto ? t("Ver código") : t("Adiantar")}</Text>}
      </Pressable>
    </Pressable>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    // Quando o botão não cabe ao lado do texto (letra grande), ele desce.
    card: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: spacing.sm,
      backgroundColor: colors.primary,
      borderRadius: radius.lg,
      padding: spacing.md,
    },
    icone: {
      width: 38, height: 38, borderRadius: 19,
      backgroundColor: "rgba(255,255,255,0.18)",
      alignItems: "center", justifyContent: "center",
    },
    texto: { flexGrow: 1, flexShrink: 1, flexBasis: 110, gap: 2 },
    titulo: { color: "#fff", fontSize: font.size.lg, fontWeight: "800" },
    sub: { color: "rgba(255,255,255,0.92)", fontSize: font.size.sm },
    botao: {
      backgroundColor: "#fff",
      borderRadius: 999,
      paddingVertical: 9,
      paddingHorizontal: spacing.md,
      minWidth: 92,
      alignItems: "center",
    },
    botaoTexto: { color: colors.primary, fontSize: font.size.sm, fontWeight: "800" },
  });
