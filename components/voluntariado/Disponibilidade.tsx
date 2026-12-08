import { Modal, ScrollView } from "@/components/navigation/DockContent";
import { Text } from "@/components/ui/Typography";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { CalendarioBR } from "@/components/ui/CalendarioBR";
import { useColors } from "@/contexts/ThemeContext";
import {
  listarIndisponibilidades,
  adicionarIndisponibilidade,
  removerIndisponibilidade,
  horariosDoDia,
  type Indisponibilidade,
} from "@/lib/disponibilidade";
import type { EscalaNoBloqueio, HorarioDoDia } from "@/lib/api";
import { horaCurta } from "@/lib/escalaHorario";
import { fmtDataHoraBRT } from "@/lib/escalaQuando";
import { janelaIndisponibilidadeBR, type ErroJanela } from "@/lib/validators";
import { hojeBRT } from "@/lib/dataBRT";
import { aoDigitarMotivo, MOTIVO_MAX_LETRAS } from "@/lib/disponibilidadeSemanas";
import { useT } from "@/lib/i18n";
import { font, radius, spacing, type Palette } from "@/constants/theme";
import { TecladoSeguro } from "@/components/ui/TecladoSeguro";

function fmtIso(iso: string) {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

function isoParaBR(iso: string) {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

function brParaISO(br: string) {
  const m = br.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

/** "13/12/2026" ou "13/12/2026 · 19:00" (bloqueio de um horário · 07/12/2026). */
function rotuloDoBloqueio(i: Indisponibilidade) {
  const periodo = `${fmtIso(i.unavailable_from)}${i.unavailable_from !== i.unavailable_to ? ` – ${fmtIso(i.unavailable_to)}` : ""}`;
  return i.horario ? `${periodo} · ${horaCurta(i.horario)}` : periodo;
}

export function Disponibilidade({ volProfileId }: { volProfileId: string }) {
  const colors = useColors();
  const t = useT();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [itens, setItens] = useState<Indisponibilidade[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [aberto, setAberto] = useState(false);
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [motivo, setMotivo] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [calendario, setCalendario] = useState<null | "de" | "ate">(null);
  // Bloqueio por HORÁRIO (07/12/2026 · pedido do Matheus): num dia só com mais de
  // um culto (domingo: 9:30, 11:30, 19:00), a pessoa escolhe os horários em que
  // não pode. Nada marcado = o dia inteiro (como sempre foi). Quem diz quais
  // horários o dia tem é o servidor.
  const [horariosDia, setHorariosDia] = useState<HorarioDoDia[]>([]);
  const [horasSel, setHorasSel] = useState<string[]>([]);
  const [carregandoHorarios, setCarregandoHorarios] = useState(false);
  // Escala já feita que cai no bloqueio recém-salvo: bloquear não tira a pessoa dela.
  const [escalasAfetadas, setEscalasAfetadas] = useState<EscalaNoBloqueio[]>([]);

  const carregar = useCallback(async () => {
    setCarregando(true);
    // ⚠️ Antes não havia try/catch: com a leitura indo pro backend (06/08), uma
    // falha de rede rejeitaria a promise, `carregando` ficaria true PRA SEMPRE e
    // a tela travaria num spinner. Erro tem que virar mensagem, não silêncio.
    try {
      const lista = await listarIndisponibilidades(volProfileId);
      setItens(lista);
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : t("Não conseguimos carregar suas datas."));
    } finally {
      setCarregando(false);
    }
  }, [volProfileId, t]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  function fecharForm() {
    setAberto(false);
    setCalendario(null);
    setErro(null);
    setDe("");
    setAte("");
    setMotivo("");
    setHorasSel([]);
    setHorariosDia([]);
  }

  // Um dia só → busca os horários de culto daquele dia. Faixa de vários dias
  // continua sendo bloqueio do dia inteiro.
  const diaUnicoISO = de && de === ate ? brParaISO(de) : null;
  useEffect(() => {
    setHorasSel([]);
    setHorariosDia([]);
    // Uma busca cancelada no meio (trocou a data, fechou) não desliga o
    // "carregando" no `.finally`: desliga aqui, antes da próxima.
    setCarregandoHorarios(false);
    if (!aberto || !diaUnicoISO) return;
    let vivo = true;
    setCarregandoHorarios(true);
    horariosDoDia(diaUnicoISO)
      .then((h) => { if (vivo) setHorariosDia(h); })
      // Sem os horários a tela continua bloqueando o dia inteiro: nada se perde.
      .catch(() => { if (vivo) setHorariosDia([]); })
      .finally(() => { if (vivo) setCarregandoHorarios(false); });
    return () => { vivo = false; };
  }, [aberto, diaUnicoISO]);
  const escolheHorario = horariosDia.length >= 2;

  function alternarHora(hora: string) {
    setErro(null);
    setHorasSel((atual) => {
      const nova = atual.includes(hora) ? atual.filter((h) => h !== hora) : [...atual, hora];
      // Marcar TODOS os horários é o mesmo que o dia inteiro.
      return nova.length >= horariosDia.length ? [] : nova;
    });
  }

  const MENSAGEM_ERRO: Record<ErroJanela, string> = {
    de_invalida: t("Escolha a data de início."),
    ate_invalida: t("Escolha a data de fim."),
    fim_antes_do_inicio: t("A data final precisa ser igual ou depois da inicial."),
    janela_passada: t("Esse período já passou. Bloqueie datas de hoje em diante."),
  };

  async function salvar() {
    setErro(null);
    // ⚠️ A régua vive em `lib/validators` (pura, no portão do CI) — aqui só
    // traduzimos o motivo. Era esta validação que recusava TODA data futura,
    // porque usava a régua de NASCIMENTO (`isValidDateBR`).
    const janela = janelaIndisponibilidadeBR(de, ate, hojeBRT());
    if (!janela.ok) {
      setErro(MENSAGEM_ERRO[janela.erro]);
      return;
    }
    setSalvando(true);
    try {
      const horas = escolheHorario && janela.de === janela.ate && horasSel.length ? horasSel : undefined;
      const r = await adicionarIndisponibilidade(volProfileId, janela.de, janela.ate, motivo, horas);
      setEscalasAfetadas(r.escalas_no_bloqueio);
      fecharForm();
      await carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : t("Falha ao salvar."));
    } finally {
      setSalvando(false);
    }
  }

  function confirmarRemocao(item: Indisponibilidade) {
    Alert.alert(
      t("Remover indisponibilidade"),
      `${t("Liberar")} ${rotuloDoBloqueio(item)}?`,
      [
        { text: t("Cancelar"), style: "cancel" },
        {
          text: t("Remover"),
          style: "destructive",
          onPress: async () => {
            await removerIndisponibilidade(item.id);
            await carregar();
          },
        },
      ]
    );
  }

  // A data final nunca pode ser antes da inicial nem antes de hoje — o
  // calendário já desabilita esses dias em vez de deixar a pessoa errar.
  const hoje = hojeBRT();
  const minimoAte = useMemo(() => {
    const isoDe = brParaISO(de);
    return isoDe && isoDe > hoje ? isoDe : hoje;
  }, [de, hoje]);

  function escolherData(dataBR: string) {
    if (calendario === "de") {
      setDe(dataBR);
      // Facilita o caso mais comum (bloquear UM dia) e conserta a janela
      // invertida na hora, em vez de esperar o erro no Salvar.
      const isoNovo = brParaISO(dataBR);
      const isoAte = brParaISO(ate);
      if (!ate || (isoNovo && isoAte && isoAte < isoNovo)) setAte(dataBR);
    } else if (calendario === "ate") {
      setAte(dataBR);
    }
    setErro(null);
    setCalendario(null);
  }

  // ⚠️ Sem bloqueio nenhum, o quadro vira só um BOTÃO (Marcos · 09/11/2026):
  // a aba Servir ganhou "Quando posso servir" e "Meus times", e um quadro grande
  // dizendo "nenhum bloqueio" só empurrava o resto pra baixo. Com data
  // bloqueada (ou erro de carregamento, que não pode virar silêncio) o quadro volta.
  const compacto = !carregando && !erro && itens.length === 0 && escalasAfetadas.length === 0;

  return (
    <View style={compacto ? undefined : styles.box}>
      {compacto ? (
        <Pressable
          onPress={() => setAberto(true)}
          style={({ pressed }) => [styles.botaoCompacto, pressed && { opacity: 0.7 }]}
          accessibilityRole="button"
        >
          <Ionicons name="calendar-clear-outline" size={18} color={colors.brandMid} />
          <Text style={styles.botaoCompactoTxt}>{t("Bloquear datas em que não posso servir")}</Text>
          <Ionicons name="add" size={18} color={colors.primary} />
        </Pressable>
      ) : (
      <>
      <View style={styles.headerRow}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 }}>
          <Ionicons name="calendar-clear-outline" size={18} color={colors.brandMid} />
          <Text style={[styles.titulo, { flexShrink: 1 }]}>{t("Disponibilidade")}</Text>
        </View>
        {!aberto && (
          <Pressable onPress={() => setAberto(true)} hitSlop={6}>
            <Text style={styles.linkAcao}>{t("+ Bloquear datas")}</Text>
          </Pressable>
        )}
      </View>

      <Text style={styles.hint}>
        {t("Por padrão você está disponível. Bloqueie as datas em que não pode servir (viagem, prova, etc.) — a coordenação não vai te escalar nesse período.")}
      </Text>

      {escalasAfetadas.length > 0 && (
        <View style={styles.avisoEscalas}>
          <Text style={styles.avisoEscalasTxt}>
            {t("Você já estava escalado nesse bloqueio, e a escala continua de pé. Se não puder ir, recuse a escala ou avise a coordenação.")}
          </Text>
          {escalasAfetadas.map((e) => (
            <Text key={e.schedule_id} style={styles.itemMotivo}>
              {[e.culto, fmtDataHoraBRT(e.quando) || null, e.equipe].filter(Boolean).join(" · ")}
            </Text>
          ))}
          <Pressable onPress={() => setEscalasAfetadas([])} hitSlop={6}>
            <Text style={styles.linkAcao}>{t("Entendi")}</Text>
          </Pressable>
        </View>
      )}

      {carregando ? (
        <ActivityIndicator color={colors.primary} />
      ) : erro && !aberto ? (
        <View style={styles.erroBox}>
          <Text style={styles.erro}>{erro}</Text>
          <Pressable onPress={carregar} hitSlop={6}>
            <Text style={styles.linkAcao}>{t("Tentar de novo")}</Text>
          </Pressable>
        </View>
      ) : itens.length === 0 ? (
        <Text style={styles.semNada}>{t("Nenhum bloqueio. Você está disponível!")}</Text>
      ) : (
        itens.map((i) => (
          <View key={i.id} style={styles.item}>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemPeriodo}>{rotuloDoBloqueio(i)}</Text>
              {!!i.reason && <Text style={styles.itemMotivo}>{i.reason}</Text>}
            </View>
            <Pressable
              onPress={() => confirmarRemocao(i)}
              hitSlop={8}
              style={({ pressed }) => [styles.removerBtn, pressed && { opacity: 0.6 }]}
            >
              <Ionicons name="trash-outline" size={18} color={colors.danger} />
            </Pressable>
          </View>
        ))
      )}
      </>
      )}

      {/*
        ⚠️ O formulário virou MODAL (07/08). Inline, ele ficava no meio de uma
        tela longa: o teclado subia e cobria justamente o campo que estava sendo
        preenchido ("a interface é ruim de ver os dados"). Aqui ele tem a tela
        toda e o `KeyboardAvoidingView` é dele, não da tela hospedeira.
      */}
      <Modal
        visible={aberto}
        transparent
        animationType="fade"
        onRequestClose={fecharForm}
        statusBarTranslucent
      >
        <TecladoSeguro          style={styles.modalFundo}>
          {/*
            ⚠️⚠️ O calendário vive DENTRO desta janela, no lugar do formulário —
            não como um segundo <Modal> irmão (13/08/2026). Relato do Matheus no
            iPhone: tocar em "Escolher" **não abria calendário nenhum**, porque o
            modal do calendário nascia ATRÁS deste, que já estava apresentado.
            O formulário não é desmontado: as datas e o motivo já digitados
            continuam lá quando a pessoa volta.
          */}
          {calendario !== null ? (
            <CalendarioBR
              embutido
              visivel
              titulo={calendario === "ate" ? t("Até que dia?") : t("A partir de que dia?")}
              valor={calendario === "ate" ? ate : de}
              // Só a data FINAL tem piso: bloqueio que começou ontem e termina
              // semana que vem é legítimo, e é o fim dele que protege a escala.
              minimoISO={calendario === "ate" ? minimoAte : null}
              hojeISO={hoje}
              onFechar={() => setCalendario(null)}
              onEscolher={escolherData}
            />
          ) : (
          <View style={styles.modalCartao}>
            <View style={styles.topo}>
              <Text style={styles.titulo}>{t("Bloquear datas")}</Text>
              <Pressable onPress={fecharForm} hitSlop={10} accessibilityLabel={t("Fechar")}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </Pressable>
            </View>

            <ScrollView
              automaticallyAdjustKeyboardInsets
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.form}
              showsVerticalScrollIndicator={false}>
              <View style={styles.row2}>
                <CampoData
                  label={t("De")}
                  valor={de}
                  onPress={() => setCalendario("de")}
                  colors={colors}
                  placeholder={t("Escolher")}
                />
                <CampoData
                  label={t("Até")}
                  valor={ate}
                  onPress={() => setCalendario("ate")}
                  colors={colors}
                  placeholder={t("Escolher")}
                />
              </View>

              {/* Um dia só com mais de um culto: escolher os horários. */}
              {carregandoHorarios ? (
                <ActivityIndicator color={colors.primary} />
              ) : escolheHorario ? (
                <View style={{ gap: spacing.xs }}>
                  <Text style={styles.campoLabel}>{t("Horários em que não posso")}</Text>
                  <View style={styles.chips}>
                    <Chip
                      rotulo={t("Dia inteiro")}
                      ativo={horasSel.length === 0}
                      onPress={() => { setErro(null); setHorasSel([]); }}
                      colors={colors}
                    />
                    {horariosDia.map((h) => (
                      <Chip
                        key={h.hora}
                        rotulo={horaCurta(h.hora)}
                        ativo={horasSel.includes(h.hora)}
                        onPress={() => alternarHora(h.hora)}
                        colors={colors}
                        acessivel={h.nomes.length ? `${horaCurta(h.hora)} · ${h.nomes.join(", ")}` : undefined}
                      />
                    ))}
                  </View>
                </View>
              ) : null}

              <Text style={styles.itemMotivo}>{t("Bloquear não tira você de escala já feita.")}</Text>

              <Input
                label={t("Motivo (opcional, até 3 palavras)")}
                value={motivo}
                onChangeText={(v: string) => setMotivo(aoDigitarMotivo(v))}
                maxLength={MOTIVO_MAX_LETRAS}
                placeholder={t("Viagem, prova, etc.")}
                returnKeyType="done"
              />

              {!!erro && <Text style={styles.erro}>{erro}</Text>}
            </ScrollView>

            <View style={styles.botoes}>
              <Button title={t("Cancelar")} variant="ghost" onPress={fecharForm} />
              <Button title={t("Salvar")} onPress={salvar} loading={salvando} />
            </View>
          </View>
          )}
        </TecladoSeguro>
      </Modal>
    </View>
  );
}

function Chip({
  rotulo,
  ativo,
  onPress,
  colors,
  acessivel,
}: {
  rotulo: string;
  ativo: boolean;
  onPress: () => void;
  colors: Palette;
  acessivel?: string;
}) {
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: ativo }}
      accessibilityLabel={acessivel || rotulo}
      style={({ pressed }) => [
        styles.chip,
        ativo && { borderColor: colors.primary, backgroundColor: colors.primary + "1A" },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Text style={[styles.chipTxt, ativo && { color: colors.primary }]}>{rotulo}</Text>
    </Pressable>
  );
}

function CampoData({
  label,
  valor,
  placeholder,
  onPress,
  colors,
}: {
  label: string;
  valor: string;
  placeholder: string;
  onPress: () => void;
  colors: Palette;
}) {
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={{ flex: 1, gap: spacing.xs }}>
      <Text style={styles.campoLabel}>{label}</Text>
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [styles.campoData, pressed && { opacity: 0.7 }]}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${valor || placeholder}`}
      >
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          style={valor ? styles.campoValor : styles.campoPlaceholder}
        >
          {valor || placeholder}
        </Text>
        <Ionicons name="calendar-outline" size={18} color={colors.textMuted} />
      </Pressable>
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    box: {
      padding: spacing.md,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.glassBorder,
      backgroundColor: colors.surface,
      gap: spacing.sm,
    },
    botaoCompacto: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingHorizontal: spacing.md,
      paddingVertical: 12,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.glassBorder,
      backgroundColor: colors.surface,
    },
    botaoCompactoTxt: { flex: 1, color: colors.text, fontSize: font.size.sm, fontWeight: "700" },
    // Com letra grande o link "+ Bloquear datas" desce para a linha de baixo.
    headerRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      gap: spacing.sm,
    },
    topo: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: spacing.sm,
    },
    titulo: { color: colors.text, fontSize: font.size.md, fontWeight: "800" },
    hint: { color: colors.textMuted, fontSize: font.size.sm, lineHeight: 20 },
    linkAcao: { color: colors.primary, fontSize: font.size.sm, fontWeight: "700" },
    semNada: { color: colors.textMuted, fontSize: font.size.sm, paddingVertical: spacing.sm },
    item: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      paddingVertical: spacing.sm,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    itemPeriodo: { color: colors.text, fontSize: font.size.sm, fontWeight: "700" },
    itemMotivo: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
    removerBtn: { padding: 6 },
    modalFundo: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.55)",
      alignItems: "center",
      justifyContent: "center",
      padding: spacing.lg,
    },
    modalCartao: {
      width: "100%",
      maxWidth: 420,
      maxHeight: "80%",
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.glassBorder,
      padding: spacing.md,
    },
    form: { gap: spacing.sm, paddingBottom: spacing.sm },
    row2: { flexDirection: "row", gap: spacing.sm },
    botoes: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm },
    erroBox: { gap: spacing.xs, paddingVertical: spacing.sm },
    erro: { color: colors.danger, fontSize: font.size.sm },
    campoLabel: { color: colors.textMuted, fontSize: font.size.sm, fontWeight: "600" },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
    chip: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      minHeight: 40,
      justifyContent: "center",
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceAlt,
    },
    chipTxt: { color: colors.text, fontSize: font.size.sm, fontWeight: "700" },
    avisoEscalas: {
      gap: 4,
      padding: spacing.sm,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.warning,
      backgroundColor: colors.warning + "14",
    },
    avisoEscalasTxt: { color: colors.text, fontSize: font.size.sm },
    campoData: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 6,
      minHeight: 52,
      paddingHorizontal: spacing.md,
      backgroundColor: colors.surfaceAlt,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
    },
    campoValor: { flexShrink: 1, color: colors.text, fontSize: font.size.md, fontWeight: "600" },
    campoPlaceholder: { flexShrink: 1, color: colors.textMuted, fontSize: font.size.md },
  });
