import { Modal, ScrollView } from "@/components/navigation/DockContent";
import { Text, TextInput } from "@/components/ui/Typography";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator, Alert, Linking, Platform,
  Pressable, RefreshControl, StyleSheet, View,
} from "react-native";
import { SkeletonLista } from "@/components/anim/Skeleton";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Stack, useFocusEffect, useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { useColors } from "@/contexts/ThemeContext";
import { useT } from "@/lib/i18n";
import { subirUmNivel } from "@/lib/hierarquia";
import { font, radius, spacing, type Palette } from "@/constants/theme";
import {
  listarPedidosGrupo, aprovarPedidoGrupo, recusarPedidoGrupo,
  listarMeusGruposLider,
  type GrupoPedido, type GrupoMeu,
} from "@/lib/api";
import { TecladoSeguro } from "@/components/ui/TecladoSeguro";
import { fundoDaFolha } from "@/lib/folha";
import { useDialogo } from "@/components/ui/Dialogo";

const DIAS_SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
function quandoGrupo(dia: number | null, horario: string | null): string {
  const p: string[] = [];
  if (dia != null && dia >= 0 && dia <= 6) p.push(DIAS_SEMANA[dia]);
  if (horario) p.push(String(horario).slice(0, 5));
  return p.join(" · ");
}

function waLink(tel: string | null): string | null {
  if (!tel) return null;
  let d = String(tel).replace(/\D/g, "");
  if (!d) return null;
  if (d.length <= 11 && !d.startsWith("55")) d = "55" + d;
  return `https://wa.me/${d}`;
}

const DIA_MS = 86400000;
function haQuantoTempo(iso: string, t: (s: string) => string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const dias = Math.floor((Date.now() - d.getTime()) / DIA_MS);
  if (dias <= 0) return t("hoje");
  if (dias === 1) return t("1 dia atrás");
  return `${dias} ${t("dias atrás")}`;
}

function iniciais(nome: string): string {
  const p = (nome || "").trim().split(/\s+/).filter(Boolean);
  if (!p.length) return "?";
  return ((p[0][0] || "") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
}

export default function GrupoInscricoesScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const router = useRouter();
  const t = useT();
  const dlg = useDialogo();

  const [pedidos, setPedidos] = useState<GrupoPedido[] | null>(null);
  const [grupos, setGrupos] = useState<GrupoMeu[]>([]);
  const [multiGrupo, setMultiGrupo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [semPermissao, setSemPermissao] = useState(false);
  const [refrescando, setRefrescando] = useState(false);
  const [processandoId, setProcessandoId] = useState<string | null>(null);

  // Modal de recusa (molde escala-supervisor)
  const [recusaAlvo, setRecusaAlvo] = useState<GrupoPedido | null>(null);
  const [motivo, setMotivo] = useState("");

  const carregar = useCallback(async (silencioso = false) => {
    if (!silencioso) setErro(null);
    try {
      // Meus grupos (não crítico) em paralelo com os pedidos.
      listarMeusGruposLider()
        .then((r) => setGrupos(Array.isArray(r?.grupos) ? r.grupos : []))
        .catch(() => {});
      const r = await listarPedidosGrupo();
      const lista = r.pedidos || [];
      setPedidos(lista);
      setSemPermissao(false);
      setErro(null);
      // Mostra o nome do grupo em cada card só quando há mais de um grupo em jogo.
      setMultiGrupo(new Set(lista.map((p) => p.grupo_id)).size > 1);
    } catch (e: any) {
      const status = (e as { status?: number })?.status;
      if (status === 403) {
        setSemPermissao(true);
        setPedidos([]);
      } else {
        setErro(e?.message || t("Erro ao carregar as inscrições."));
        if (pedidos === null) setPedidos([]);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t]);

  useFocusEffect(useCallback(() => { carregar(); }, [carregar]));

  async function refrescar() {
    setRefrescando(true);
    try { await carregar(true); } finally { setRefrescando(false); }
  }

  // ⚠️ Diálogo da CASA, não `Alert.alert` (23/09): o Marcos viu a caixa cinza
  // do Android ao lado da folha bonita de Recusar. Seguro aqui porque NÃO há
  // <Modal> aberto quando dispara — o diálogo é irmão da tela.
  async function aceitar(p: GrupoPedido) {
    const ok = await dlg.confirmar({
      titulo: t("Aceitar inscrição"),
      mensagem: `${t("Aprovar")} ${p.nome} ${t("no grupo")} ${p.grupo_nome}?`,
      acao: t("Aceitar"),
    });
    if (!ok) return;
    setProcessandoId(p.id);
    try {
      await aprovarPedidoGrupo(p.id);
      setPedidos((prev) => (prev || []).filter((x) => x.id !== p.id));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e: any) {
      void dlg.avisar(t("Erro"), e?.message || t("Não foi possível aprovar."));
    } finally { setProcessandoId(null); }
  }

  function abrirRecusa(p: GrupoPedido) {
    setRecusaAlvo(p);
    setMotivo("");
  }

  async function confirmarRecusa() {
    const p = recusaAlvo;
    if (!p) return;
    setProcessandoId(p.id);
    try {
      await recusarPedidoGrupo(p.id, motivo.trim());
      setPedidos((prev) => (prev || []).filter((x) => x.id !== p.id));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setRecusaAlvo(null);
      setMotivo("");
    } catch (e: any) {
      Alert.alert(t("Erro"), e?.message || t("Não foi possível recusar."));
    } finally { setProcessandoId(null); }
  }

  return (
    <SafeAreaView style={styles.safe} edges={["left", "right"]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.header}>
        <Pressable onPress={() => subirUmNivel()} hitSlop={12} accessibilityRole="button" accessibilityLabel={t("Voltar")}>
          <Ionicons name="chevron-back" size={26} color={colors.text} />
        </Pressable>
        <Text style={styles.title}>{t("Meus grupos")}</Text>
        <View style={{ width: 26 }} />
      </View>

      {pedidos === null ? (
        <SkeletonLista itens={3} alturaItem={84} style={{ marginTop: 16 }} />
      ) : semPermissao ? (
        <View style={styles.center}>
          <Ionicons name="lock-closed-outline" size={32} color={colors.textMuted} />
          <Text style={styles.muted}>{t("Esta área é só para quem gerencia um grupo.")}</Text>
        </View>
      ) : erro ? (
        <View style={styles.center}>
          <Text style={[styles.muted, { marginBottom: 12 }]}>{erro}</Text>
          <Pressable style={styles.retry} onPress={() => { setPedidos(null); carregar(); }} accessibilityRole="button">
            <Ionicons name="refresh" size={16} color={colors.primary} />
            <Text style={[styles.pequeno, { color: colors.primary }]}>{t("Tentar de novo")}</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: 40, gap: spacing.md }}
          refreshControl={<RefreshControl refreshing={refrescando} onRefresh={refrescar} tintColor={colors.primary}/>}
        >
          {grupos.length > 0 && (
            <View style={{ gap: spacing.sm }}>
              <Text style={styles.secLabel}>{t("Meus grupos")} ({grupos.length})</Text>
              {grupos.map((g) => {
                const sub = [quandoGrupo(g.dia_semana, g.horario), g.local || g.bairro].filter(Boolean).join("  ·  ");
                return (
                  <Pressable
                    key={g.id}
                    style={styles.grupoCard}
                    onPress={() => router.navigate({ pathname: "/grupo-membros", params: { id: g.id, nome: g.nome } } as any)}
                    accessibilityRole="button"
                    accessibilityLabel={g.nome}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.nome} numberOfLines={2}>{g.nome}</Text>
                      {!!sub && <Text style={[styles.pequeno, { marginTop: 2 }]} numberOfLines={1}>{sub}</Text>}
                      <Text style={[styles.pequeno, { marginTop: 2 }]}>
                        {g.membros_ativos} {g.membros_ativos === 1 ? t("membro") : t("membros")}
                      </Text>
                    </View>
                    {g.pendentes > 0 && (
                      <View style={styles.grupoBadge}><Text style={styles.grupoBadgeTxt}>{g.pendentes}</Text></View>
                    )}
                    <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                  </Pressable>
                );
              })}
            </View>
          )}

          <Text style={styles.secLabel}>
            {t("Inscrições pendentes")}{pedidos.length ? ` (${pedidos.length})` : ""}
          </Text>
          {pedidos.length === 0 ? (
            <View style={[styles.center, { paddingTop: spacing.lg }]}>
              <Ionicons name="checkmark-done-circle-outline" size={40} color={colors.textMuted} />
              <Text style={styles.muted}>{t("Nenhuma inscrição aguardando no momento.")}</Text>
            </View>
          ) : (
            pedidos.map((p) => {
              const wa = waLink(p.telefone);
              const proc = processandoId === p.id;
              return (
                <View key={p.id} style={styles.card}>
                  <View style={styles.cardHead}>
                    <View style={styles.avatar}>
                      <Text style={styles.avatarTxt}>{iniciais(p.nome)}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.nome} numberOfLines={1}>{p.nome}</Text>
                      <Text style={styles.pequeno}>{haQuantoTempo(p.created_at, t)}{p.origem ? ` · ${p.origem}` : ""}</Text>
                    </View>
                  </View>

                  {multiGrupo && (
                    <View style={styles.linha}>
                      <Ionicons name="people-outline" size={16} color={colors.textMuted} />
                      <Text style={styles.linhaTxt} numberOfLines={1}>{p.grupo_nome}</Text>
                    </View>
                  )}
                  {p.email ? (
                    <View style={styles.linha}>
                      <Ionicons name="mail-outline" size={16} color={colors.textMuted} />
                      <Text style={styles.linhaTxt} numberOfLines={1}>{p.email}</Text>
                    </View>
                  ) : null}
                  {wa ? (
                    <Pressable style={styles.linha} onPress={() => Linking.openURL(wa)} accessibilityRole="button" accessibilityLabel={`${t("WhatsApp")} ${p.telefone}`}>
                      <Ionicons name="logo-whatsapp" size={16} color="#25D366" />
                      <Text style={[styles.linhaTxt, { color: colors.primary }]} numberOfLines={1}>{p.telefone}</Text>
                    </Pressable>
                  ) : null}

                  <View style={styles.acoes}>
                    <Pressable
                      style={[styles.btn, styles.btnRecusar]}
                      disabled={proc}
                      onPress={() => abrirRecusa(p)}
                      accessibilityRole="button"
                      accessibilityLabel={`${t("Recusar")} ${p.nome}`}
                    >
                      <Ionicons name="close" size={18} color={colors.danger} />
                      <Text style={[styles.btnTxt, { color: colors.danger }]}>{t("Recusar")}</Text>
                    </Pressable>
                    <Pressable
                      style={[styles.btn, styles.btnAceitar]}
                      disabled={proc}
                      onPress={() => aceitar(p)}
                      accessibilityRole="button"
                      accessibilityLabel={`${t("Aceitar")} ${p.nome}`}
                    >
                      {proc ? <ActivityIndicator color="#fff" size="small" /> : (
                        <>
                          <Ionicons name="checkmark" size={18} color="#fff" />
                          <Text style={[styles.btnTxt, { color: "#fff" }]}>{t("Aceitar")}</Text>
                        </>
                      )}
                    </Pressable>
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      )}

      {/* Modal de recusa · motivo (molde escala-supervisor) */}
      <Modal visible={!!recusaAlvo} animationType="slide" transparent statusBarTranslucent onRequestClose={() => setRecusaAlvo(null)}>
        <TecladoSeguro style={styles.modalWrap}>
          <View style={[styles.sheet, { paddingBottom: fundoDaFolha(insets.bottom) }]}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>{t("Recusar inscrição")}</Text>
              <Pressable onPress={() => setRecusaAlvo(null)} hitSlop={12} accessibilityRole="button" accessibilityLabel={t("Fechar")}>
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </View>
            {recusaAlvo && (
              <Text style={[styles.muted, { marginBottom: spacing.xs }]}>
                {t("Recusar a inscrição de")} {recusaAlvo.nome}?
              </Text>
            )}
            <Text style={[styles.muted, { marginBottom: spacing.sm }]}>
              {t("O pedido volta pra equipe de grupos, que cuida do próximo passo com a pessoa. Ela não recebe aviso automático.")}
            </Text>
            <Text style={styles.sheetLabel}>{t("Motivo (opcional)")}</Text>
            <TextInput
              style={styles.input}
              placeholder={t("Ex.: grupo lotado, pessoa já em outro grupo…")}
              placeholderTextColor={colors.textMuted}
              value={motivo}
              onChangeText={setMotivo}
              multiline
            />
            <Pressable
              style={[styles.btn, styles.btnRecusarSolido, { marginTop: spacing.md }]}
              disabled={!!processandoId}
              onPress={confirmarRecusa}
              accessibilityRole="button"
            >
              {processandoId ? <ActivityIndicator color="#fff" size="small" /> : (
                <Text style={[styles.btnTxt, { color: "#fff" }]}>{t("Confirmar recusa")}</Text>
              )}
            </Pressable>
          </View>
        </TecladoSeguro>
      </Modal>
      {/* Diálogo da casa · IRMÃO do conteúdo (ver components/ui/Dialogo.tsx) */}
      <dlg.Dialogo />
    </SafeAreaView>
  );
}

function makeStyles(c: Palette) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: c.background },
    header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
    title: { color: c.text, fontSize: font.size.lg, fontWeight: "800" },
    center: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.lg, gap: spacing.md },
    muted: { color: c.textMuted, fontSize: font.size.md, textAlign: "center" },
    pequeno: { color: c.textMuted, fontSize: font.size.sm },
    secLabel: { color: c.textMuted, fontSize: font.size.sm - 1, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.5, marginTop: spacing.xs },
    grupoCard: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: c.glassBorder, padding: spacing.md },
    grupoBadge: { minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 6, backgroundColor: c.primary, alignItems: "center", justifyContent: "center" },
    grupoBadgeTxt: { color: "#fff", fontSize: font.size.sm, fontWeight: "800" },
    retry: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.full, borderWidth: 1, borderColor: c.primary },
    card: { backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: c.glassBorder, padding: spacing.md, gap: spacing.sm },
    cardHead: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    avatar: { height: 44, width: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: c.primary + "22" },
    avatarTxt: { color: c.primary, fontWeight: "800", fontSize: font.size.md },
    nome: { color: c.text, fontSize: font.size.md, fontWeight: "800" },
    linha: { flexDirection: "row", alignItems: "center", gap: 8 },
    linhaTxt: { color: c.textMuted, fontSize: font.size.sm, flex: 1 },
    acoes: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.xs },
    btn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 12, borderRadius: radius.full },
    btnTxt: { fontWeight: "700", fontSize: font.size.sm },
    btnRecusar: { borderWidth: 1, borderColor: c.danger },
    btnAceitar: { backgroundColor: c.primary },
    btnRecusarSolido: { backgroundColor: c.danger },
    modalWrap: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.45)" },
    sheet: { backgroundColor: c.background, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.md },
    sheetHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.sm },
    sheetTitle: { color: c.text, fontSize: font.size.lg, fontWeight: "800" },
    sheetLabel: { color: c.textMuted, fontSize: font.size.sm - 1, marginBottom: 4 },
    input: { backgroundColor: c.surfaceAlt, borderRadius: radius.sm, paddingHorizontal: 12, paddingVertical: 10, color: c.text, borderWidth: 1, borderColor: c.border, minHeight: 70, textAlignVertical: "top" },
  });
}
