// ════════════════════════════════════════════════════════════════════════════
//  Inclusão Kids · lista da equipe por culto + ficha ao tocar (07/12/2026)
//
//  Para quem é: a equipe de inclusão do Kids (lista do admin em Regras de
//  notificação + as escaladas do time Inclusão Kids no culto). O SERVIDOR decide
//  a cada chamada (`GET /app/kids/inclusao` e `/inclusao/crianca/:id`); o app só
//  mostra. 403 vira mensagem, erro vira mensagem: NUNCA lista vazia.
//
//  ⚠️ Dado de saúde de menor: a ficha é lida ao vivo (cada abertura é registrada
//  pelo servidor) e não fica guardada no aparelho. A regra de negócio mora em
//  `lib/kidsInclusao.ts` (puro, testado).
// ════════════════════════════════════════════════════════════════════════════
import { Modal, ScrollView } from "@/components/navigation/DockContent";
import { Text } from "@/components/ui/Typography";
import { useCallback, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { SkeletonLista } from "@/components/anim/Skeleton";
import { useColors } from "@/contexts/ThemeContext";
import { useT } from "@/lib/i18n";
import { subirUmNivel } from "@/lib/hierarquia";
import { apiGet } from "@/lib/api";
import { rotuloCulto } from "@/lib/kidsPreCheckin";
import {
  diaMesBRT,
  horaBRT,
  normalizarItem,
  normalizarLista,
  ordenarCultos,
  rotuloParentesco,
  selosCondicoes,
  statusChegada,
  type CultoInclusao,
  type InclusaoLista,
  type ItemConfirmacao,
  type Selo,
} from "@/lib/kidsInclusao";
import { font, radius, spacing, type Palette } from "@/constants/theme";

type Ficha = { carregando: boolean; erro: string | null; item: ItemConfirmacao | null };

export default function KidsInclusaoScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  const { culto_id: cultoDestaque } = useLocalSearchParams<{ culto_id?: string }>();

  const [lista, setLista] = useState<InclusaoLista | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [aberta, setAberta] = useState<{ crianca: string; culto: string; nome: string } | null>(null);
  const [ficha, setFicha] = useState<Ficha>({ carregando: false, erro: null, item: null });
  // ⚠️ Cada abertura ganha um número. Resposta de uma ficha ANTERIOR (fechou e
  // tocou em outra criança com a rede lenta) é descartada: dado de saúde de uma
  // criança nunca pode aparecer debaixo do nome de outra.
  const pedidoFicha = useRef(0);

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const raw = await apiGet<unknown>("/app/kids/inclusao");
      setLista(normalizarLista(raw));
      setErro(null);
    } catch (e) {
      const err = e as Error & { status?: number };
      setLista(null);
      setErro(
        err.status === 403
          ? err.message && !/^Erro \d+$/.test(err.message)
            ? err.message
            : t("Esta área é da equipe de inclusão do Kids.")
          : err.message || t("Não foi possível carregar a lista. Tente de novo."),
      );
    } finally {
      setCarregando(false);
    }
  }, [t]);

  useFocusEffect(useCallback(() => { carregar(); }, [carregar]));

  async function abrirFicha(culto: CultoInclusao, item: ItemConfirmacao) {
    const pedido = ++pedidoFicha.current;
    setAberta({ crianca: item.crianca_id, culto: culto.id, nome: item.nome });
    setFicha({ carregando: true, erro: null, item: null });
    try {
      const raw = await apiGet<{ item?: unknown }>(
        `/app/kids/inclusao/crianca/${encodeURIComponent(item.crianca_id)}?culto_id=${encodeURIComponent(culto.id)}`,
      );
      const lido = normalizarItem(raw?.item);
      // A ficha que voltou tem de ser a da criança tocada.
      if (!lido || lido.crianca_id !== item.crianca_id) throw new Error(t("Não foi possível abrir a ficha. Tente de novo."));
      if (pedido !== pedidoFicha.current) return;
      setFicha({ carregando: false, erro: null, item: lido });
    } catch (e) {
      if (pedido !== pedidoFicha.current) return;
      setFicha({ carregando: false, erro: e instanceof Error && e.message ? e.message : t("Não foi possível abrir a ficha. Tente de novo."), item: null });
    }
  }

  function fecharFicha() {
    pedidoFicha.current += 1;
    setAberta(null);
    setFicha({ carregando: false, erro: null, item: null });
  }

  const rotuloSelo = (s: Selo) =>
    s.chave === "espectro" ? t("Espectro autista") : s.chave === "limitacao" ? t("Limitação física") : t("Alergia");

  const renderStatus = (item: ItemConfirmacao) => {
    const st = statusChegada(item);
    if (st.tipo === "chegou") {
      const partes = [st.hora ? `${t("Chegou às")} ${st.hora}` : t("Já chegou"), st.sala].filter(Boolean);
      return (
        <View style={styles.statusRow}>
          <Ionicons name="checkmark-circle" size={16} color={colors.success} />
          <Text style={[styles.statusTxt, { color: colors.success }]}>{partes.join(" · ")}</Text>
        </View>
      );
    }
    return (
      <View style={styles.statusRow}>
        <Ionicons name={st.tipo === "pre_checkin" ? "qr-code-outline" : "time-outline"} size={16} color={colors.brandMid} />
        <Text style={styles.statusTxt}>
          {st.tipo === "pre_checkin" ? t("Pré-check-in feito") : t("Presença confirmada pela família")}
        </Text>
      </View>
    );
  };

  const renderSelos = (item: ItemConfirmacao) => {
    const selos = selosCondicoes(item.condicoes);
    if (selos.length === 0) return null;
    return (
      <View style={styles.selos}>
        {selos.map((s) => (
          <View key={s.chave} style={styles.selo}>
            <Text style={styles.seloTxt}>{rotuloSelo(s)}</Text>
          </View>
        ))}
      </View>
    );
  };

  const renderFoto = (item: ItemConfirmacao, grande = false) =>
    item.foto_url ? (
      <Image source={{ uri: item.foto_url }} style={grande ? styles.fotoGrande : styles.foto} />
    ) : (
      <View style={[grande ? styles.fotoGrande : styles.foto, styles.fotoVazia]}>
        <Ionicons name="happy-outline" size={grande ? 36 : 24} color={colors.brandMid} />
      </View>
    );

  const cultos = lista ? ordenarCultos(lista.cultos, cultoDestaque) : [];
  const totalConfirmacoes = cultos.reduce((n, c) => n + c.confirmacoes.length, 0);
  const item = ficha.item;
  const parentescoFicha = rotuloParentesco(item?.parentesco);

  return (
    <SafeAreaView style={styles.safe} edges={["left", "right"]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Pressable onPress={() => subirUmNivel()} hitSlop={8} style={styles.back} accessibilityRole="button" accessibilityLabel={t("Voltar")}>
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </Pressable>
          <Text style={styles.title} numberOfLines={1}>{t("Inclusão Kids")}</Text>
          <View style={{ width: 24 }} />
        </View>

        <Text style={styles.intro}>
          {t("Crianças de inclusão cujas famílias confirmaram presença nos próximos cultos. Toque na criança para ver a ficha e se preparar para recebê-la.")}
        </Text>

        {carregando && !lista && !erro ? (
          <SkeletonLista itens={3} alturaItem={84} style={{ marginTop: spacing.md }} />
        ) : erro ? (
          <View style={styles.card}>
            <Ionicons name="alert-circle-outline" size={26} color={colors.warning} />
            <Text style={styles.erroTxt}>{erro}</Text>
            <Pressable onPress={carregar} style={styles.btnPrim} accessibilityRole="button">
              <Text style={styles.btnPrimTxt}>{t("Tentar de novo")}</Text>
            </Pressable>
          </View>
        ) : lista ? (
          <>
            {lista.base.criancas_inclusao_ativas !== null && (
              <Text style={styles.base}>
                {t("Crianças de inclusão cadastradas:")} {lista.base.criancas_inclusao_ativas}
              </Text>
            )}

            {totalConfirmacoes === 0 && (
              <View style={styles.card}>
                <Ionicons name="calendar-outline" size={26} color={colors.textMuted} />
                <Text style={styles.vazioTxt}>{t("Nenhuma família confirmou ainda para os próximos cultos.")}</Text>
              </View>
            )}

            {cultos.map((culto) => (
              <View key={culto.id} style={styles.secao}>
                <Text style={styles.secaoTitulo}>{culto.nome || t("Culto")}</Text>
                <Text style={styles.secaoSub}>{rotuloCulto(culto)}</Text>
                {culto.confirmacoes.length === 0 ? (
                  <Text style={styles.vazioSecao}>{t("Nenhuma família confirmou ainda para este culto.")}</Text>
                ) : (
                  culto.confirmacoes.map((c) => (
                    <Pressable
                      key={`${culto.id}-${c.crianca_id}`}
                      onPress={() => abrirFicha(culto, c)}
                      accessibilityRole="button"
                      accessibilityLabel={`${t("Ver ficha de")} ${c.primeiro_nome || c.nome}`}
                      style={({ pressed }) => [styles.item, pressed && { opacity: 0.7 }]}
                    >
                      {renderFoto(c)}
                      <View style={{ flex: 1, gap: 4 }}>
                        <Text style={styles.itemNome}>{c.nome}</Text>
                        {!!(c.idade_texto || c.sala_prevista) && (
                          <Text style={styles.itemSub}>
                            {[c.idade_texto, c.sala_prevista ? `${t("Sala prevista:")} ${c.sala_prevista}` : null].filter(Boolean).join(" · ")}
                          </Text>
                        )}
                        {renderSelos(c)}
                        {!!c.nota_do_dia && (
                          <Text style={styles.nota} numberOfLines={2}>
                            {t("Nota da família:")} {c.nota_do_dia}
                          </Text>
                        )}
                        {renderStatus(c)}
                      </View>
                      <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
                    </Pressable>
                  ))
                )}
              </View>
            ))}
          </>
        ) : null}
      </ScrollView>

      <Modal visible={!!aberta} animationType="slide" transparent statusBarTranslucent onRequestClose={fecharFicha}>
        <View style={styles.modalWrap}>
          <View style={styles.sheet}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle} numberOfLines={1}>{aberta?.nome || t("Ficha da criança")}</Text>
              <Pressable onPress={fecharFicha} hitSlop={12} accessibilityRole="button" accessibilityLabel={t("Fechar")}>
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.sheetBody}>
              {ficha.carregando ? (
                <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.lg }} />
              ) : ficha.erro ? (
                <Text style={styles.erroTxt}>{ficha.erro}</Text>
              ) : item ? (
                <>
                  <View style={styles.fichaTopo}>
                    {renderFoto(item, true)}
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.itemNome}>{item.nome}</Text>
                      {!!item.idade_texto && <Text style={styles.itemSub}>{item.idade_texto}</Text>}
                      {!!item.sala_prevista && <Text style={styles.itemSub}>{t("Sala prevista:")} {item.sala_prevista}</Text>}
                    </View>
                  </View>
                  {renderStatus(item)}

                  <Text style={styles.rotulo}>{t("Condições informadas")}</Text>
                  {selosCondicoes(item.condicoes).length === 0 ? (
                    <Text style={styles.valor}>{t("Nenhuma condição marcada na ficha.")}</Text>
                  ) : (
                    selosCondicoes(item.condicoes).map((s) => (
                      <Text key={s.chave} style={styles.valor}>
                        {rotuloSelo(s)}{s.qual ? `: ${s.qual}` : ""}
                      </Text>
                    ))
                  )}

                  {!!item.necessidades_especiais && (
                    <>
                      <Text style={styles.rotulo}>{t("Necessidades especiais")}</Text>
                      <Text style={styles.valor}>{item.necessidades_especiais}</Text>
                    </>
                  )}

                  {!!item.nota_do_dia && (
                    <>
                      <Text style={styles.rotulo}>{t("Nota da família para hoje")}</Text>
                      <Text style={styles.valor}>{item.nota_do_dia}</Text>
                    </>
                  )}

                  {!!item.responsavel_primeiro_nome && (
                    <>
                      <Text style={styles.rotulo}>{t("Responsável")}</Text>
                      <Text style={styles.valor}>
                        {item.responsavel_primeiro_nome}{parentescoFicha ? ` (${t(parentescoFicha)})` : ""}
                      </Text>
                    </>
                  )}

                  {!!item.confirmado_em && (
                    <Text style={styles.itemSub}>
                      {t("Confirmado em")} {diaMesBRT(item.confirmado_em)}{horaBRT(item.confirmado_em) ? `, ${horaBRT(item.confirmado_em)}` : ""}
                    </Text>
                  )}

                  <Text style={styles.cuidado}>
                    {t("São informações de saúde de uma criança. Use só para se preparar para recebê-la e não compartilhe.")}
                  </Text>
                </>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    content: { padding: spacing.lg, paddingBottom: 40, gap: spacing.md },
    header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.xs },
    back: { width: 24 },
    title: { color: colors.text, fontSize: font.size.lg, fontWeight: "800", flex: 1, textAlign: "center" },
    intro: { color: colors.textMuted, fontSize: font.size.md, lineHeight: 21 },
    base: { color: colors.textMuted, fontSize: font.size.sm, fontWeight: "600" },
    card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.glassBorder, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm, alignItems: "center" },
    erroTxt: { color: colors.text, fontSize: font.size.md, textAlign: "center", lineHeight: 21 },
    vazioTxt: { color: colors.textMuted, fontSize: font.size.md, textAlign: "center", lineHeight: 21 },
    secao: { gap: spacing.sm },
    secaoTitulo: { color: colors.text, fontSize: font.size.lg, fontWeight: "800" },
    secaoSub: { color: colors.textMuted, fontSize: font.size.sm, marginTop: -4 },
    vazioSecao: { color: colors.textMuted, fontSize: font.size.sm },
    item: { flexDirection: "row", alignItems: "center", gap: spacing.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.glassBorder, borderRadius: radius.lg, padding: spacing.md },
    foto: { width: 48, height: 48, borderRadius: 24 },
    fotoGrande: { width: 72, height: 72, borderRadius: 36 },
    fotoVazia: { backgroundColor: colors.surfaceAlt, alignItems: "center", justifyContent: "center" },
    itemNome: { color: colors.text, fontSize: font.size.md, fontWeight: "700" },
    itemSub: { color: colors.textMuted, fontSize: font.size.sm },
    selos: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    selo: { borderRadius: radius.full, borderWidth: 1, borderColor: colors.brandMid, paddingHorizontal: 8, paddingVertical: 2 },
    seloTxt: { color: colors.text, fontSize: 12, fontWeight: "600" },
    nota: { color: colors.text, fontSize: font.size.sm, fontStyle: "italic" },
    statusRow: { flexDirection: "row", alignItems: "center", gap: 6 },
    statusTxt: { color: colors.textMuted, fontSize: font.size.sm, fontWeight: "600", flexShrink: 1 },
    btnPrim: { backgroundColor: colors.primary, paddingHorizontal: spacing.lg, paddingVertical: 12, borderRadius: radius.full, alignItems: "center" },
    btnPrimTxt: { color: "#fff", fontSize: font.size.md, fontWeight: "800" },
    modalWrap: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.45)" },
    sheet: { backgroundColor: colors.background, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.lg, maxHeight: "85%", gap: spacing.sm },
    sheetHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
    sheetTitle: { color: colors.text, fontSize: font.size.lg, fontWeight: "800", flex: 1 },
    sheetBody: { gap: spacing.sm, paddingBottom: spacing.lg },
    fichaTopo: { flexDirection: "row", alignItems: "center", gap: spacing.md },
    rotulo: { color: colors.textMuted, fontSize: font.size.sm, fontWeight: "700", marginTop: spacing.sm },
    valor: { color: colors.text, fontSize: font.size.md, lineHeight: 21 },
    cuidado: { color: colors.textMuted, fontSize: font.size.sm, lineHeight: 19, marginTop: spacing.md },
  });
