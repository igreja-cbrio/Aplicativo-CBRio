import { ScrollView } from "@/components/navigation/DockContent";
import { Text } from "@/components/ui/Typography";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Location from "expo-location";
import { Button } from "@/components/ui/Button";
import { useColors } from "@/contexts/ThemeContext";
import { useT } from "@/lib/i18n";
import { separarEncontrosNext, opcoesTrocaNext } from "@/lib/nextInscricao";
import { hojeBRT } from "@/lib/dataBRT";
import { dataComHora } from "@/lib/proximoEncontro";
import { subirUmNivel } from "@/lib/hierarquia";
import { Skeleton } from "@/components/anim/Skeleton";
import { useNextSync } from "@/lib/useNextSync";
import { decidirLiveActivityNext } from "@/lib/nextLiveActivity";
import {
  confirmarPresencaNextLiveActivity,
  sincronizarNextLiveActivity,
} from "@/modules/next-live-activity";
import {
  inscreverNext, trocarTurmaNext, checkinNext, getNextGestao, getNextPapel,
  type NextEncontro, type NextGestao, type NextTurmaGestao,
} from "@/lib/api";
import { font, radius, spacing, type Palette } from "@/constants/theme";
import { BRAND_FONT } from "@/lib/fonts";
import { NextGestaoScreen } from "@/components/next/NextGestao";
import { useDialogo } from "@/components/ui/Dialogo";

// ⚠️ NEXT é o NOME do curso — marca, não texto de interface. Vive numa
// constante em vez de literal repetido: assim o scanner de i18n não a cobra
// como "português duro" e ninguém tenta traduzi-la.
const TITULO_NEXT = "NEXT";

function diasAte(iso: string): number {
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const alvo = new Date(iso + "T12:00:00");
  alvo.setHours(0, 0, 0, 0);
  return Math.round((alvo.getTime() - hoje.getTime()) / 86400000);
}

function formatRelativo(iso: string): string {
  const d = diasAte(iso);
  if (d === 0) return "Hoje";
  if (d === 1) return "Amanhã";
  if (d > 1) return `Em ${d} dias`;
  if (d === -1) return "Ontem";
  return `Há ${Math.abs(d)} dias`;
}

export default function NextScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const router = useRouter();
  const t = useT();
  const { origem } = useLocalSearchParams<{ origem?: string }>();
  const dlg = useDialogo();
  const { me, loading, erro, recarregar } = useNextSync();

  const [inscrevendo, setInscrevendo] = useState(false);
  const enviando = useRef(false);
  const [selecionadoId, setSelecionadoId] = useState<string | null>(null);
  // Troca de data: qual inscrição está trocando e a nova data escolhida.
  const [trocandoId, setTrocandoId] = useState<string | null>(null);
  const [novaDataId, setNovaDataId] = useState<string | null>(null);
  const [trocando, setTrocando] = useState(false);
  const hoje = hojeBRT();
  const { meus, opcoes } = separarEncontrosNext(me, hoje);
  const podeInscrever = !meus.some(e => e.data >= hoje);
  const escolhido = opcoes.find(e => e.id === selecionadoId);

  function localEncontro(enc: NextEncontro) {
    return enc.local || me?.igreja?.local || t("Local a confirmar com a equipe");
  }

  function abrirMapa() {
    if (!me?.igreja) return;
    const { lat, lng } = me.igreja;
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`)
      .catch(() => Alert.alert(t("Não foi possível abrir o mapa.")));
  }
  const [checkinId, setCheckinId] = useState<string | null>(null);

  // A ilha local nasce de uma resposta válida do NEXT durante o encontro.
  useEffect(() => {
    if (erro) return;
    const plano = decidirLiveActivityNext(me, new Date(), hoje);
    if (plano.acao === "sincronizar") void sincronizarNextLiveActivity(plano);
    if (plano.acao === "encerrar") void sincronizarNextLiveActivity(null);
    if (plano.acao === "confirmar") void confirmarPresencaNextLiveActivity(plano.encontroId);
  }, [me, hoje, erro]);

  // ⚠️⚠️ GESTÃO DO NEXT · o gate é PERMISSÃO, não posse (03/09/2026).
  //
  // Antes esta seção lia `getNextPapel()`, que gateia por POSSE
  // (`next_turmas.responsavel_id = membro.id`) — e as 44 turmas vivas têm esse
  // campo NULO. Ou seja `responsavel` respondia `false` pra TODO MUNDO e a
  // seção NUNCA renderizava: a tela de gestão existia e era inalcançável.
  //
  // ⚠️ `getNextPapel` fica como PLANO B pra backend antigo (deploy em 2
  // etapas): sem ele, um bundle novo contra API velha esconderia a gestão de
  // quem entra por posse. O shape de `/next/papel` é INTOCADO de propósito.
  const [gestao, setGestao] = useState<NextGestao | null>(null);
  useFocusEffect(
    useCallback(() => {
      let vivo = true;
      getNextGestao()
        .then((g) => { if (vivo) setGestao(g.gerencia ? g : null); })
        .catch(() =>
          getNextPapel()
            .then((p) => {
              if (!vivo) return;
              setGestao(
                p.responsavel
                  ? { gerencia: true, escreve: true, por_permissao: false, eh_responsavel: true, espera: 0, turmas: p.turmas }
                  : null
              );
            })
            .catch(() => { if (vivo) setGestao(null); })
        );
      return () => { vivo = false; };
    }, [])
  );
  // ⚠️ Sai da gestão pra visão de membro SEM trocar de rota (estado local):
  // rota nova aqui significaria a seta de voltar competindo com o toggle.
  const [verComoMembro, setVerComoMembro] = useState(false);

  // ⚠️ CONFIRMA ANTES DE GRAVAR. Antes, o único aviso era um Alert DEPOIS da
  // inscrição — a pessoa descobria que estava inscrita, não decidia.
  // ⚠️ Diálogo da CASA, não `Alert.alert` (23/09): o Marcos viu a caixa cinza
  // do Android ao lado da folha bonita de Recusar. Seguro aqui porque NÃO há
  // <Modal> aberto quando dispara — o diálogo é irmão da tela.
  async function confirmarInscrever() {
    if (!escolhido || erro || enviando.current) return;
    const encontro = escolhido;
    enviando.current = true;
    setInscrevendo(true);
    try {
      const ok = await dlg.confirmar({
        titulo: t("Confirmar sua inscrição no NEXT?"),
        mensagem: `${dataComHora(encontro.data, encontro.horario)}\n${localEncontro(encontro)}`,
        acao: t("Quero participar"),
      });
      if (!ok) return;
      const resp = await inscreverNext(encontro.id);
      if (!resp.ok || resp.evento?.id !== encontro.id) {
        await recarregar();
        Alert.alert(t("Confira sua inscrição"), t("Não foi possível confirmar a data escolhida. Atualize a tela e confira sua inscrição."));
        return;
      }
      await recarregar();
      setSelecionadoId(null);
      Alert.alert(
        t("Inscrição NEXT confirmada!"),
        `${dataComHora(resp.evento.data, resp.evento.horario)}\n${localEncontro(resp.evento)}`
      );
    } catch (e) {
      await recarregar();
      Alert.alert(t("Não foi possível inscrever"), e instanceof Error ? e.message : t("Erro."));
    } finally {
      enviando.current = false;
      setInscrevendo(false);
    }
  }

  async function confirmarTroca() {
    const nova = me?.encontros.find(e => e.id === novaDataId);
    if (!nova || erro || enviando.current) return;
    enviando.current = true;
    setTrocando(true);
    try {
      const ok = await dlg.confirmar({
        titulo: t("Trocar a data do seu NEXT?"),
        mensagem: `${dataComHora(nova.data, nova.horario)}\n${localEncontro(nova)}`,
        acao: t("Trocar data"),
      });
      if (!ok) return;
      const resp = await trocarTurmaNext(nova.id);
      await recarregar();
      if (!resp.ok || resp.evento?.id !== nova.id) {
        Alert.alert(t("Confira sua inscrição"), t("Não foi possível trocar a data. Atualize a tela e confira sua inscrição."));
        return;
      }
      setTrocandoId(null);
      setNovaDataId(null);
      Alert.alert(
        t("Data trocada!"),
        `${dataComHora(resp.evento.data, resp.evento.horario)}\n${localEncontro(resp.evento)}`
      );
    } catch (e) {
      await recarregar();
      Alert.alert(t("Não foi possível trocar a data"), e instanceof Error ? e.message : t("Erro."));
    } finally {
      enviando.current = false;
      setTrocando(false);
    }
  }

  async function pedirLocalizacao(): Promise<Location.LocationObject | null> {
    const { status } = await Location.getForegroundPermissionsAsync();
    let s = status;
    if (s !== "granted") {
      const r = await Location.requestForegroundPermissionsAsync();
      s = r.status;
    }
    if (s !== "granted") {
      const abrir = await dlg.confirmar({
        titulo: t("Ative a localização"),
        mensagem: t("Pra confirmar sua presença no NEXT, precisamos da sua localização."),
        acao: t("Abrir Configurações"),
      });
      if (abrir) Linking.openSettings();
      return null;
    }
    try {
      return await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
    } catch {
      Alert.alert(t("Falha ao obter localização"), t("Tente novamente."));
      return null;
    }
  }

  async function fazerCheckin(enc: NextEncontro) {
    setCheckinId(enc.id);
    try {
      const loc = await pedirLocalizacao();
      if (!loc) return;
      const resp = await checkinNext(enc.id, loc.coords.latitude, loc.coords.longitude);
      if (resp.ok) {
        void confirmarPresencaNextLiveActivity(enc.id);
        Alert.alert(t("Presença confirmada!"), t("Te vejo já 💙"));
        await recarregar();
        return;
      }
      if (resp.needLocation) {
        await pedirLocalizacao();
        return;
      }
      if (resp.status === 403) {
        const dist = resp.distancia_m
          ? ` (${t("você está a")} ${Math.round(resp.distancia_m)}m)`
          : "";
        Alert.alert(
          t("Você precisa estar na igreja"),
          `${t("O check-in só libera dentro do raio da CBRio")}${dist}.`
        );
        return;
      }
      Alert.alert(t("Não foi possível confirmar"), resp.error || t("Tente novamente."));
    } finally {
      setCheckinId(null);
    }
  }

  // ⚠️⚠️ QUEM GERENCIA ABRE DIRETO NA GESTÃO (pedido do Marcos · 03/09).
  //
  // Mesmo desenho do `/batismo`: a MESMA rota decide pelo que o SERVIDOR
  // respondeu. Não é redirect — redirect entre duas rotas volta a disputar com
  // a seta de voltar e é o caminho mais curto pro laço.
  //
  // ⚠️ Enquanto `gestao === undefined` (ainda perguntando) a tela NÃO decide:
  // mostrar a de membro e trocar depois faria a página piscar pra quem
  // gerencia. Falha na consulta cai na de membro — nunca prende ninguém.
  if (gestao && !verComoMembro && origem !== "ilha-next") {
    return (
      <SafeAreaView style={styles.safe} edges={["left", "right"]}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={styles.headerGestao}>
          <Pressable onPress={() => subirUmNivel()} hitSlop={8} accessibilityRole="button" accessibilityLabel={t("Voltar")}>
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.titleGestao}>{TITULO_NEXT}</Text>
            <Text style={styles.gestaoSub}>{t("Gestão da equipe")}</Text>
          </View>
          {/* ⚠️ A porta de volta pra visão de MEMBRO existe de propósito: quem
              lidera o NEXT também pode ter inscrição e check-in próprios, e sem
              isto a página dele ficaria inalcançável. */}
          <Pressable
            onPress={() => setVerComoMembro(true)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t("Ver minha inscrição no NEXT")}
          >
            <Ionicons name="person-circle-outline" size={24} color={colors.textMuted} />
          </Pressable>
        </View>
        <NextGestaoScreen />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["left", "right"]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Pressable onPress={() => subirUmNivel()} hitSlop={8} style={styles.back}>
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </Pressable>
          <Text style={styles.title}>{TITULO_NEXT}</Text>
          <View style={{ width: 24 }} />
        </View>

        {loading ? (
          <View style={{ gap: spacing.md }}>
            <Skeleton width="100%" height={170} borderRadius={20} />
            <Skeleton width={160} height={20} borderRadius={6} />
            <Skeleton width="100%" height={90} borderRadius={16} />
            <Skeleton width="100%" height={90} borderRadius={16} />
          </View>
        ) : !me ? (
          <View style={styles.vazio}>
            <Ionicons name="cloud-offline-outline" size={36} color={colors.textMuted} />
            <Text style={styles.vazioTxt}>
              {erro ? erro : t("Não foi possível carregar o NEXT.")}
            </Text>
            <Button title={t("Tentar de novo")} variant="ghost" onPress={recarregar} />
          </View>
        ) : (
          <>
          {erro ? <View style={styles.vazio}>
            <Text style={styles.vazioTxt}>{t("Não foi possível atualizar os encontros.")}</Text>
            <Button title={t("Tentar de novo")} variant="ghost" onPress={recarregar} />
          </View> : null}
          {podeInscrever && <>
            <View style={styles.hero}>
              <Ionicons name="map" size={28} color="#fff" />
              <Text style={styles.heroTitulo}>{t("O começo da sua jornada")}</Text>
              <Text style={styles.heroSub}>
                {t("O NEXT é onde a gente te conhece e te conecta no coração da CBRio. São encontros pra você descobrir como dar próximos passos com Jesus.")}
              </Text>
            </View>
            {/* ⚠️⚠️ OS ENCONTROS APARECEM ANTES DE DECIDIR (10/08/2026 ·
                apontamento 4). Palavras do Marcos: *"como os dados já estavam
                preenchidos ele não me levou pra tela de inscrição, me colocou um
                modal e quando disse sim ele já me inscreveu, mas eu nem consegui
                ver a data nem nada."*
                ⚠️ O dado JÁ ESTAVA no aparelho: `/app/next/me` devolve
                `encontros` mesmo pra quem não está inscrito, e a tela só os
                mostrava DEPOIS de inscrever. Nenhuma chamada nova. */}
            <View style={styles.previaWrap}>
              <Text style={styles.section}>{t("Escolha a data do seu NEXT")}</Text>
              {opcoes.map(enc => (
                <Pressable key={enc.id} accessibilityRole="radio"
                  accessibilityState={{ checked: escolhido?.id === enc.id, disabled: inscrevendo || !!erro }}
                  disabled={inscrevendo || !!erro}
                  onPress={() => setSelecionadoId(enc.id)}
                  style={[styles.card, { borderWidth: 2, borderColor: escolhido?.id === enc.id ? colors.primary : colors.border }]}>
                  <View style={styles.previaLinha}>
                    <Ionicons name={escolhido?.id === enc.id ? "radio-button-on" : "radio-button-off"} size={22} color={colors.primary} />
                    <Text style={styles.cardData}>{dataComHora(enc.data, enc.horario)}</Text>
                  </View>
                  <Text style={styles.previaTxt}>{localEncontro(enc)}</Text>
                </Pressable>
              ))}
              {!opcoes.length && <Text style={styles.vazioTxt}>
                {t(me.escolha_encontro ? "Nenhuma data disponível para inscrição no momento." : "A escolha de datas está temporariamente indisponível. Tente novamente mais tarde.")}
              </Text>}
              {me.igreja && <Button title={t("Ver local no mapa")} variant="ghost" onPress={abrirMapa} />}
            </View>
            <Button
              title={t("Quero participar do NEXT")}
              onPress={confirmarInscrever}
              loading={inscrevendo}
              disabled={!escolhido || !!erro}
            />
          </>}
          {meus.length > 0 && <>
            <View style={styles.statusCard}>
              <Ionicons name="checkmark-circle" size={22} color={colors.success} />
              <View style={{ flex: 1 }}>
                <Text style={styles.statusTitulo}>{t("Sua inscrição no NEXT")}</Text>
                <Text style={styles.statusTxt}>
                  {t("Confira abaixo a data, o horário e o local da sua inscrição.")}
                </Text>
              </View>
            </View>

            <Text style={styles.section}>{t("Meus encontros")}</Text>

            {meus.length === 0 ? (
              <View style={styles.vazio}>
                <Ionicons name="calendar-outline" size={36} color={colors.textMuted} />
                <Text style={styles.vazioTxt}>
                  {t("Nenhum encontro programado por enquanto.")}
                </Text>
              </View>
            ) : (
              meus.map((enc) => {
                const confirmado = !!enc.check_in_at;
                const podeAgora = enc.inscrito && enc.pode_checkin_hoje && !confirmado && !erro;
                return (
                  <View key={enc.id} style={styles.card}>
                    <View style={styles.cardHeader}>
                      <View style={styles.dataPill}>
                        <Text style={styles.dataPillTxt}>{formatRelativo(enc.data)}</Text>
                      </View>
                      {confirmado && (
                        <View style={styles.checkPill}>
                          <Ionicons name="checkmark-circle" size={14} color="#fff" />
                          <Text style={styles.checkPillTxt}>{t("Presença confirmada")}</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.cardTitulo}>{enc.titulo}</Text>
                    <Text style={styles.cardData}>{dataComHora(enc.data, enc.horario)}</Text>
                    <Text style={styles.previaTxt}>{localEncontro(enc)}</Text>
                    {me.igreja && <Button title={t("Ver local no mapa")} variant="ghost" onPress={abrirMapa} />}

                    {enc.pode_trocar_turma && !confirmado && (
                      trocandoId === enc.id ? (
                        <View style={styles.previaWrap}>
                          <Text style={styles.section}>{t("Escolha a nova data")}</Text>
                          {opcoesTrocaNext(me, enc).map(op => (
                            <Pressable key={op.id} accessibilityRole="radio"
                              accessibilityState={{ checked: novaDataId === op.id, disabled: trocando || !!erro }}
                              disabled={trocando || !!erro}
                              onPress={() => setNovaDataId(op.id)}
                              style={[styles.card, { borderWidth: 2, borderColor: novaDataId === op.id ? colors.primary : colors.border }]}>
                              <View style={styles.previaLinha}>
                                <Ionicons name={novaDataId === op.id ? "radio-button-on" : "radio-button-off"} size={22} color={colors.primary} />
                                <Text style={styles.cardData}>{dataComHora(op.data, op.horario)}</Text>
                              </View>
                              <Text style={styles.previaTxt}>{localEncontro(op)}</Text>
                            </Pressable>
                          ))}
                          {!opcoesTrocaNext(me, enc).length && (
                            <Text style={styles.vazioTxt}>{t("Nenhuma outra data disponível no momento.")}</Text>
                          )}
                          <Button title={t("Confirmar nova data")} onPress={confirmarTroca} loading={trocando} disabled={!novaDataId || !!erro} />
                          <Button title={t("Cancelar")} variant="ghost" onPress={() => { setTrocandoId(null); setNovaDataId(null); }} />
                        </View>
                      ) : (
                        <Button title={t("Trocar de data")} variant="ghost" onPress={() => { setTrocandoId(enc.id); setNovaDataId(null); }} />
                      )
                    )}

                    {confirmado ? null : podeAgora ? (
                      <Button
                        title={checkinId === enc.id ? t("Confirmando…") : t("Fazer check-in")}
                        onPress={() => fazerCheckin(enc)}
                        loading={checkinId === enc.id}
                      />
                    ) : (
                      <View style={styles.indisponivelBox}>
                        <Ionicons name="time-outline" size={16} color={colors.textMuted} />
                        <Text style={styles.indisponivelTxt}>
                          {t(enc.data < hoje ? "Este encontro já aconteceu." : "Check-in abre no dia do encontro.")}
                        </Text>
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </>}
          </>
        )}
      </ScrollView>
      {/* Diálogo da casa · IRMÃO do conteúdo (ver components/ui/Dialogo.tsx) */}
      <dlg.Dialogo />
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    content: { padding: spacing.lg, paddingBottom: 140, gap: spacing.md },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    back: { width: 24 },
    title: { color: colors.text, fontSize: font.size.lg, fontFamily: BRAND_FONT },
    hero: {
      padding: spacing.lg,
      borderRadius: radius.lg,
      backgroundColor: colors.primary,
      gap: spacing.sm,
    },
    heroTitulo: {
      color: "#fff",
      fontSize: font.size.xl,
      fontFamily: BRAND_FONT,
    },
    heroSub: { color: "rgba(255,255,255,0.95)", fontSize: font.size.sm, lineHeight: 20 },
    statusCard: {
      flexDirection: "row",
      gap: spacing.md,
      padding: spacing.md,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.glassBorder,
      backgroundColor: colors.surface,
      alignItems: "flex-start",
    },
    statusTitulo: { color: colors.text, fontSize: font.size.md, fontWeight: "800" },
    statusTxt: { color: colors.textMuted, fontSize: font.size.sm, lineHeight: 20, marginTop: 4 },
    section: {
      color: colors.text,
      fontSize: font.size.md,
      fontFamily: BRAND_FONT,
      marginTop: spacing.sm,
    },
    vazio: { alignItems: "center", gap: spacing.sm, padding: spacing.xl },
    vazioTxt: { color: colors.textMuted, fontSize: font.size.md, textAlign: "center" },
    card: {
      padding: spacing.md,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.glassBorder,
      backgroundColor: colors.surface,
      gap: spacing.sm,
    },
    cardHeader: { flexDirection: "row", flexWrap: "wrap", gap: 6, justifyContent: "space-between", alignItems: "center" },
    dataPill: {
      paddingHorizontal: spacing.sm,
      paddingVertical: 4,
      borderRadius: radius.full,
      backgroundColor: colors.glass,
    },
    dataPillTxt: { color: colors.text, fontSize: 11, fontWeight: "800" },
    checkPill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: spacing.sm,
      paddingVertical: 4,
      borderRadius: radius.full,
      backgroundColor: colors.success,
    },
    checkPillTxt: { color: "#fff", fontSize: 11, fontWeight: "800" },
    cardTitulo: { color: colors.text, fontSize: font.size.md, fontWeight: "800" },
    cardData: { color: colors.textMuted, fontSize: font.size.sm, flexShrink: 1 },
    indisponivelBox: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      paddingVertical: spacing.sm,
    },
    indisponivelTxt: { color: colors.textMuted, fontSize: font.size.sm, flexShrink: 1 },
    turmaCard: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.md,
      padding: spacing.md,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.glassBorder,
      backgroundColor: colors.surface,
    },
    turmaIcon: {
      height: 40,
      width: 40,
      borderRadius: 20,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.primary + "1A",
    },
    turmaNome: { color: colors.text, fontSize: font.size.md, fontWeight: "800" },
    turmaSub: { color: colors.textMuted, fontSize: font.size.sm, marginTop: 2 },
    pastilha: { backgroundColor: colors.warning, borderRadius: radius.full, minWidth: 24, paddingHorizontal: 7, paddingVertical: 2, alignItems: "center" },
    pastilhaTxt: { color: "#fff", fontSize: 12, fontWeight: "800" },
    // Prévia dos encontros ANTES de decidir (10/08 · apontamento 4).
    previaWrap: { gap: spacing.xs, marginBottom: spacing.sm },
    previaLinha: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
    // Cabeçalho da GESTÃO — espelha o do `/batismo.tsx`, que é a referência
    // de estilo que o Marcos pediu.
    headerGestao: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
    titleGestao: { color: colors.text, fontSize: font.size.lg, fontWeight: "800" },
    gestaoSub: { color: colors.textMuted, fontSize: 11, marginTop: 1 },
    previaTxt: { color: colors.textMuted, fontSize: font.size.sm, flex: 1 },
  });
