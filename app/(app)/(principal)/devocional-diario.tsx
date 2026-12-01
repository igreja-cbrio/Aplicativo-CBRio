// LEGADO/órfã — decisão de remover pendente (toca o KPI Investir via mem_devocionais).
// Nada no app navega pra esta tela (só a hierarquia em lib/hierarquia.ts a referencia).
// NÃO apagar a tela nem a rota sem decisão do Matheus: o check-in diário grava em
// `mem_devocionais`, que alimenta o KPI do valor "Investir".
import { ScrollView } from "@/components/navigation/DockContent";
import { Text, TextInput } from "@/components/ui/Typography";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from "react-native";
import { SkeletonCard, SkeletonText } from "@/components/anim/Skeleton";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { useColors } from "@/contexts/ThemeContext";
import { useT } from "@/lib/i18n";
import { ErrorState } from "@/components/ui/ErrorState";
import { apiGet } from "@/lib/api";
import { trackEvento } from "@/lib/telemetria";
import { useMembro } from "@/lib/useMembro";
import {
  semanaDevocional,
  checkInDevocional,
  streakDevocional,
  salvarRegistroPessoal,
  hojeISO,
  type DevocionalItem,
  type CheckinDevocional,
} from "@/lib/devocional";
import { compartilharDevocional } from "@/lib/devocionalShare";
import { mensagemDoErro } from "@/lib/devocional";
import { naoRepetir, registrarAtividade } from "@/lib/investir";
import { useFonteLeitura } from "@/lib/useFonteLeitura";
import { ControleFonte } from "@/components/devocional/ControleFonte";
import { PassagemBiblica, TextoDevocional } from "@/components/devocional/TextoLeitura";
import { VideoDevocional } from "@/components/devocional/VideoDevocional";

const DIAS_SEMANA_LABEL = ["Seg", "Ter", "Qua", "Qui", "Sex"];
const DIAS_QUARTA_LABEL = ["Qui", "Sex", "Sáb", "Dom", "Seg", "Ter", "Qua"];

type PenseVideo = { video_id: string; titulo: string; thumbnail_url: string | null; publicado_em: string | null };

export default function DevocionalDiarioScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  const { membro } = useMembro();
  const fonte = useFonteLeitura();
  const { planoId, titulo, ciclo } = useLocalSearchParams<{ planoId?: string; titulo?: string; ciclo?: string }>();
  const ehPlanoQuarta = ciclo === "quinta-quarta";

  const [itens, setItens] = useState<DevocionalItem[]>([]);
  const [versoSelecionado, setVersoSelecionado] = useState<string | null>(null);
  const [checkins, setCheckins] = useState<CheckinDevocional[]>([]);
  const [streak, setStreak] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [obs, setObs] = useState("");
  const [celebra, setCelebra] = useState(false);
  const [compartilhando, setCompartilhando] = useState(false);
  const [pense, setPense] = useState<PenseVideo | null>(null);

  const hoje = hojeISO();
  const itensHoje = itens.filter((i) => i.data === hoje);
  const itemHoje = itensHoje[0] ?? null;
  const lidoHoje = checkins.some((c) => c.data_devocional === hoje);

  const load = useCallback(
    async (comSpinner = true) => {
      if (comSpinner) setLoading(true);
      try {
        const r = await semanaDevocional(membro?.membroId ?? null, ehPlanoQuarta);
        setItens(planoId ? r.itens.filter((item) => item.plano_id === planoId) : r.itens);
        setCheckins(r.checkins);
        setFalhou(false);
        if (membro?.membroId) setStreak(await streakDevocional(membro.membroId));
      } catch {
        // mantém o que tem — mas sem dado NENHUM a tela precisa dizer que foi
        // erro de conexão (antes mostrava "ainda não foi publicado", mentira).
        setFalhou(true);
      }
      setLoading(false);
      setRefreshing(false);
    },
    [membro?.membroId, planoId, ehPlanoQuarta]
  );

  // ⚠️ RECARREGA AO FOCAR (05/08/2026): o web e o app leem o MESMO banco, mas
  // só refletia o que o web mudou se a tela fosse remontada. Aprovar um pedido,
  // criar um grupo, marcar um batismo como realizado — tudo isso muda por lá e
  // a pessoa volta pra esta tela esperando ver.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  // Último "Pense" do Pr. Pedrão (YouTube @CanalPense) — atalho de vídeo.
  useEffect(() => {
    apiGet<{ video: PenseVideo | null }>("/app/pense-ultimo")
      .then((r) => setPense(r.video))
      .catch(() => {});
  }, []);

  function abrirPense() {
    if (!pense) return;
    trackEvento("pense_aberto", { entity_id: pense.video_id });
    // Toca DENTRO do app (01/12/2026): assistir conta em Investir.
    router.navigate({ pathname: "/video-youtube", params: { id: pense.video_id, titulo: pense.titulo ?? "", origem: "pense" } });
  }

  async function compartilhar() {
    if (!itemHoje) return;
    setCompartilhando(true);
    try {
      Haptics.selectionAsync();
      await compartilharDevocional(itemHoje);
    } catch (e) {
      Alert.alert(t("Erro"), e instanceof Error ? e.message : t("Não foi possível compartilhar."));
    }
    setCompartilhando(false);
  }

  async function concluir() {
    if (!itemHoje) return;
    if (!membro?.membroId) {
      Alert.alert(
        t("Vincule seu cadastro"),
        t("Pra registrar sua leitura, complete seu perfil com o CPF (Menu → Perfil).")
      );
      return;
    }
    setSalvando(true);
    try {
      await checkInDevocional(membro.membroId, itemHoje.id, obs);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setCelebra(true);
      setTimeout(() => setCelebra(false), 4000);
      await load(false);
    } catch (e) {
      // ⚠️ O check-in grava DIRETO no Supabase (lib/devocional.ts), então não existe
      // log de runtime na Vercel — sem esta linha, a falha só aparece quando alguém
      // reporta (foi o que aconteceu em 12/08). `reason` é a mensagem do PostgREST
      // (código + texto do banco), nunca dado da pessoa.
      // `mensagemDoErro`: o erro do PostgREST é objeto plano, não Error — com
      // `String(e)` a telemetria gravava "[object Object]" (24/09).
      const motivo = mensagemDoErro(e);
      trackEvento("devocional_checkin_erro", { screen: "devocional", reason: motivo });
      Alert.alert(t("Não foi possível registrar."), motivo);
    }
    setSalvando(false);
  }

  // Faixa do ciclo: planos semanais usam seg–sex; Quarta com Deus usa qui–qua.
  const seg = itens.length > 0 ? itens[0].data : null;
  const diasSemana = useMemo(() => {
    const base = new Date(`${hoje}T12:00:00`);
    const dow = base.getDay();
    const delta = ehPlanoQuarta ? (dow >= 4 ? 4 - dow : -(dow + 3)) : (dow === 0 ? -6 : 1 - dow);
    base.setDate(base.getDate() + delta);
    const labels = ehPlanoQuarta ? DIAS_QUARTA_LABEL : DIAS_SEMANA_LABEL;
    return Array.from({ length: labels.length }, (_, i) => {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      const pad = (n: number) => String(n).padStart(2, "0");
      const iso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      return {
        iso,
        label: labels[i],
        lido: checkins.some((c) => c.data_devocional === iso),
        ehHoje: iso === hoje,
        temItem: itens.some((it) => it.data === iso),
      };
    });
  }, [hoje, checkins, itens, seg, ehPlanoQuarta]);

  const lidosSemana = diasSemana.filter((d) => d.lido).length;

  return (
    <SafeAreaView style={styles.safe} edges={["left", "right"]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(false); }} tintColor={colors.primary} />
        }
      >
        {/* Sem seta local (a faixa superior global tem a dela) — o que sobra
            aqui é o que é DESTA tela: streak e atalho pras anotações. */}
        <View style={styles.header}>
          <Text style={styles.title}>{titulo || t("Devocional")}</Text>
          {/* Os controles andam juntos: quando não cabem ao lado do título
              (letra grande, streak), descem inteiros pra linha de baixo. */}
          <View style={styles.headerAcoes}>
            {streak > 0 && (
              <View style={styles.streakPill}>
                <Text style={styles.streakTxt}>🔥 {streak} {streak === 1 ? t("dia") : t("dias")}</Text>
              </View>
            )}
            <Pressable
              onPress={() => router.navigate("/devocional-registros")}
              hitSlop={8}
              style={styles.anotacoesBtn}
              accessibilityRole="button"
              accessibilityLabel={t("Anotações do devocional")}
            >
              <Ionicons name="bookmark-outline" size={20} color={colors.brandMid} />
            </Pressable>
            <ControleFonte passo={fonte.passo} mudar={fonte.mudar} cor={colors.text} fundo={colors.surface} />
          </View>
        </View>

        {/* Progresso do ciclo do plano */}
        <View style={styles.semanaCard}>
          <View style={styles.semanaRow}>
            {diasSemana.map((d) => (
              <View key={d.iso} style={styles.diaCol}>
                <View
                  style={[
                    styles.diaBolha,
                    d.lido && styles.diaBolhaLida,
                    d.ehHoje && !d.lido && styles.diaBolhaHoje,
                  ]}
                >
                  {d.lido ? (
                    <Ionicons name="checkmark" size={16} color="#fff" />
                  ) : (
                    <Text style={[styles.diaLabel, d.ehHoje && { color: colors.primary }]}>{d.label}</Text>
                  )}
                </View>
              </View>
            ))}
          </View>
          <Text style={styles.semanaResumo}>
            {lidosSemana > 0
              ? `${lidosSemana}/${diasSemana.length} ${t("nesta semana")}`
              : t("Comece sua semana com a Palavra 💙")}
          </Text>
        </View>

        {/* Atalho: último "Pense" do Pr. Pedrão (YouTube) */}
        {pense && (
          <Pressable style={styles.penseCard} onPress={abrirPense} accessibilityRole="button" accessibilityLabel={t("Assista ao Pense")}>
            <View style={styles.penseThumbWrap}>
              {pense.thumbnail_url ? (
                <Image source={{ uri: pense.thumbnail_url }} style={styles.penseThumb} />
              ) : (
                <View style={[styles.penseThumb, styles.penseThumbVazio]}>
                  <Ionicons name="logo-youtube" size={24} color="#FF0000" />
                </View>
              )}
              <View style={styles.pensePlay}><Ionicons name="play" size={18} color="#fff" /></View>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.penseLabel}>{t("Pense · Pr. Pedrão")}</Text>
              <Text style={styles.penseTitulo} numberOfLines={2}>{pense.titulo}</Text>
              <Text style={styles.penseCta}>{t("Assista ao último vídeo")} ›</Text>
            </View>
          </Pressable>
        )}

        {loading ? (
          <View style={{ gap: 14, marginTop: 40 }}>
            <SkeletonText width="40%" height={18} />
            <SkeletonCard height={170} />
          </View>
        ) : !itemHoje && falhou && itens.length === 0 ? (
          <ErrorState onRetry={() => load()} />
        ) : !itemHoje ? (
          <View style={styles.vazio}>
            <Ionicons name="book-outline" size={32} color={colors.textMuted} />
            <Text style={styles.vazioTitulo}>{t("O devocional de hoje ainda não foi publicado.")}</Text>
          </View>
        ) : (
          <>
            <Text style={styles.dataLabel}>
              {new Date(`${itemHoje.data}T12:00:00`).toLocaleDateString("pt-BR", {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}
            </Text>
            {itensHoje.map((item) => (
              <View key={item.id} style={styles.cardDevocional}>
                <Text style={styles.devTitulo}>{item.titulo}</Text>
                {item.passagem && !item.passagem_texto && <Text style={styles.passagemRef}>{item.passagem}</Text>}
                <VideoDevocional key={item.id} url={item.video_url} onAssistido={(ev) => registrarAtividade("video_devocional", item.id, ev).then(naoRepetir)} />
                {/* Passagem em "papel" (estética da aba Bíblia) + texto em
                    parágrafos curtos, com o A−/A+ (24/09/2026). */}
                {item.passagem_texto && (
                  <PassagemBiblica referencia={item.passagem} texto={item.passagem_texto} passo={fonte.passo} selecionado={versoSelecionado === item.id} onPress={() => setVersoSelecionado(versoSelecionado === item.id ? null : item.id)}>
                    {versoSelecionado === item.id && <View style={styles.verseActions}>
                      <Pressable style={styles.verseAction} onPress={() => router.navigate({ pathname: "/devocional-registros", params: { referencia: item.passagem ?? "", textoBiblico: item.passagem_texto, origem: "devocional", itemId: item.id } })}><Ionicons name="bookmark-outline" size={17} color="#263234" /><Text style={styles.compartilharVersiculo}>{t("Salvar")}</Text></Pressable>
                      <Pressable style={styles.verseAction} onPress={() => router.navigate({ pathname: "/devocional-mural", params: { referencia: item.passagem ?? "", textoBiblico: item.passagem_texto, itemId: item.id } })}><Ionicons name="chatbubble-outline" size={17} color="#263234" /><Text style={styles.compartilharVersiculo}>{t("Comentários")}</Text></Pressable>
                      <Pressable style={styles.verseAction} onPress={async () => { if (!membro?.membroId) return; await salvarRegistroPessoal({ membroId: membro.membroId, origem: "devocional", referencia: item.passagem ?? "", textoBiblico: item.passagem_texto ?? undefined, cor: "amarelo", itemId: item.id }); setVersoSelecionado(null); Alert.alert(t("Marcação salva")); }}><Ionicons name="color-fill-outline" size={17} color="#263234" /><Text style={styles.compartilharVersiculo}>{t("Marcar")}</Text></Pressable>
                    </View>}
                  </PassagemBiblica>
                )}
                <View style={styles.corpo}>
                  <TextoDevocional texto={item.reflexao} passo={fonte.passo} cor={colors.text} />
                  {item.aplicacao && (
                    <>
                      <Text style={styles.secao}>{t("Pra viver hoje")}</Text>
                      <TextoDevocional texto={item.aplicacao} passo={fonte.passo} cor={colors.text} />
                    </>
                  )}
                  {item.oracao && (
                    <>
                      <Text style={styles.secao}>{t("Oração")}</Text>
                      <TextoDevocional texto={item.oracao} passo={fonte.passo} cor={colors.text} italico />
                    </>
                  )}
                </View>
              </View>
            ))}

            {lidoHoje ? (
              <View style={styles.feito}>
                <Ionicons name="checkmark-circle" size={22} color={colors.success} />
                <Text style={styles.feitoTxt}>
                  {celebra ? t("Leitura registrada! 🎉") : t("Você já leu hoje. Deus te abençoe! 💙")}
                </Text>
              </View>
            ) : (
              <>
                <TextInput
                  style={styles.obsInput}
                  placeholder={t("O que Deus falou com você? (opcional)")}
                  placeholderTextColor={colors.textMuted}
                  value={obs}
                  onChangeText={setObs}
                  multiline
                />
                <Pressable onPress={concluir} disabled={salvando} style={[styles.botao, salvando && { opacity: 0.6 }]}>
                  {salvando ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <>
                      <Ionicons name="checkmark" size={18} color="#fff" />
                      <Text style={styles.botaoTxt}>{t("Li o devocional de hoje")}</Text>
                    </>
                  )}
                </Pressable>
              </>
            )}

            <Pressable onPress={compartilhar} disabled={compartilhando} style={styles.compartilhar}>
              {compartilhando ? (
                <ActivityIndicator color={colors.brandMid} />
              ) : (
                <>
                  <Ionicons name="share-outline" size={18} color={colors.brandMid} />
                  <Text style={styles.compartilharTxt}>{t("Compartilhar")}</Text>
                </>
              )}
            </Pressable>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}


function makeStyles(colors: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    content: { padding: 20, paddingBottom: 40 },
    header: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 14 },
    headerAcoes: { flexDirection: "row", alignItems: "center", gap: 8 },
    back: { padding: 2 },
    // Base de 140 (e não flex: 1): é o que faz os controles descerem em vez de espremer o título.
    title: { fontSize: 24, fontWeight: "800", color: colors.text, flexGrow: 1, flexShrink: 1, flexBasis: 140 },
    streakPill: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 999,
      paddingHorizontal: 12,
      paddingVertical: 6,
    },
    streakTxt: { color: colors.text, fontWeight: "700", fontSize: 13 },
    anotacoesBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    semanaCard: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 16,
      padding: 14,
      marginBottom: 16,
    },
    semanaRow: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 8 },
    diaCol: { alignItems: "center" },
    diaBolha: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.background,
      borderWidth: 1.5,
      borderColor: colors.border,
    },
    diaBolhaLida: { backgroundColor: colors.primary, borderColor: colors.primary },
    diaBolhaHoje: { borderColor: colors.primary },
    diaLabel: { color: colors.textMuted, fontWeight: "700", fontSize: 10 },
    semanaResumo: { color: colors.textMuted, fontSize: 12, textAlign: "center", marginTop: 10 },
    penseCard: {
      flexDirection: "row", gap: 12, alignItems: "center", marginTop: 14,
      backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.glassBorder,
      borderRadius: 16, padding: 10,
    },
    penseThumbWrap: { position: "relative" },
    penseThumb: { width: 116, height: 70, borderRadius: 10, backgroundColor: colors.background },
    penseThumbVazio: { alignItems: "center", justifyContent: "center" },
    pensePlay: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" },
    penseLabel: { color: colors.brandMid, fontSize: 12, fontWeight: "700" },
    penseTitulo: { color: colors.text, fontSize: 14, fontWeight: "600" },
    penseCta: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
    vazio: { alignItems: "center", gap: 8, paddingVertical: 48, paddingHorizontal: 16 },
    vazioTitulo: { color: colors.text, fontSize: 15, fontWeight: "700", textAlign: "center" },
    vazioTxt: { color: colors.textMuted, fontSize: 13, textAlign: "center", lineHeight: 19 },
    cardDevocional: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 16,
      padding: 18,
      marginBottom: 16,
    },
    dataLabel: { color: colors.textMuted, fontSize: 12, textTransform: "capitalize", marginBottom: 4 },
    devTitulo: { color: colors.text, fontSize: 20, fontWeight: "800", marginBottom: 2 },
    passagemRef: { color: colors.brandMid, fontSize: 14, fontWeight: "700", marginBottom: 10 },
    passagemBox: {
      borderLeftWidth: 3,
      borderLeftColor: colors.primary,
      paddingLeft: 12,
      marginBottom: 12,
    },
    passagemTxt: { color: colors.text, fontSize: 15, lineHeight: 23, fontStyle: "italic" },
    compartilharVersiculo: { color: "#263234", fontSize: 11, fontWeight: "800" },
    // Ações do versículo vivem DENTRO do papel da passagem — cores fixas do papel, não do tema.
    verseActions: { flexDirection: "row", flexWrap: "wrap", gap: 18, rowGap: 8, marginTop: 12, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#DDD8CE" },
    corpo: { marginTop: 14 },
    verseAction: { flexDirection: "row", alignItems: "center", gap: 4 },
    secao: { color: colors.text, fontSize: 15, fontWeight: "800", marginTop: 14, marginBottom: 4 },
    reflexao: { color: colors.text, fontSize: 15, lineHeight: 23, opacity: 0.92 },
    obsInput: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      padding: 14,
      color: colors.text,
      fontSize: 14,
      minHeight: 64,
      textAlignVertical: "top",
      marginBottom: 12,
    },
    botao: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      backgroundColor: colors.primary,
      borderRadius: 999,
      paddingVertical: 15,
    },
    botaoTxt: { color: "#fff", fontSize: 15, fontWeight: "700" },
    feito: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 16,
      paddingVertical: 16,
      paddingHorizontal: 14,
    },
    feitoTxt: { color: colors.text, fontSize: 14, fontWeight: "600", flex: 1 },
    compartilhar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      paddingVertical: 12,
      marginTop: 12,
    },
    compartilharTxt: { color: colors.brandMid, fontSize: 14, fontWeight: "700" },
  });
}
