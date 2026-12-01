import { ScrollView } from "@/components/navigation/DockContent";
import { ValorHeader } from "@/components/ui/ValorHeader";
import { Text } from "@/components/ui/Typography";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Image,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { SkeletonCard, SkeletonText } from "@/components/anim/Skeleton";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button } from "@/components/ui/Button";
import { useColors } from "@/contexts/ThemeContext";
import { useMembro } from "@/lib/useMembro";
import { supabase } from "@/lib/supabase";
import { pedirEntrarGrupo } from "@/lib/grupos";
import { grupoAbertoParaInscricao } from "@/lib/grupoInscricaoDisponivel";
import { getTemporadaGrupos } from "@/lib/temporadaGrupos";
import { useAdminGrupo } from "@/lib/useAdminGrupo";
import { useT } from "@/lib/i18n";
import { useDialogo } from "@/components/ui/Dialogo";
import { subirUmNivel } from "@/lib/hierarquia";
import { diaHorario } from "./grupos";
import { font, radius, spacing, type Palette } from "@/constants/theme";
import { abrirRota } from "@/lib/navegacao";

type GrupoDetalhe = {
  id: string;
  nome: string;
  categoria: string | null;
  descricao: string | null;
  tema: string | null;
  dia_semana: number | null;
  horario: string | null;
  local: string | null;
  endereco: string | null;
  bairro: string | null;
  lat: number | null;
  lng: number | null;
  foto_url: string | null;
};

// ⚠️ `"erro"` separado de `"fechada"`: um timeout NÃO é temporada fechada.
type Estado = "carregando" | "participa" | "pendente" | "pode_pedir" | "sem_vinculo" | "fechada" | "sem_cpf" | "erro";

export default function GrupoDetalheScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const router = useRouter();
  const { membro } = useMembro();
  const { isAdmin } = useAdminGrupo(id);
  const t = useT();
  const dlg = useDialogo();

  const [grupo, setGrupo] = useState<GrupoDetalhe | null>(null);
  const [estado, setEstado] = useState<Estado>("carregando");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    if (!id) return;
    const { data: g } = await supabase
      .from("mem_grupos")
      .select(
        "id, nome, categoria, descricao, tema, dia_semana, horario, local, endereco, bairro, lat, lng, foto_url"
      )
      .eq("id", id)
      // ⚠️ A RLS de `mem_grupos` é `FOR SELECT USING (true)` (catálogo) — ela
      // NÃO filtra grupo apagado nem desativado. Medido em 05/08/2026: 137
      // soft-deletados + 38 `ativo=false` vivos, todos abríveis por deep link
      // ou link antigo, com botão "Quero participar".
      .is("deleted_at", null)
      .eq("ativo", true)
      .maybeSingle();
    setGrupo((g as GrupoDetalhe) ?? null);

    if (!membro?.membroId) {
      setEstado("sem_vinculo");
      return;
    }
    const { data: jaMembro } = await supabase
      .from("mem_grupo_membros")
      .select("id")
      .eq("grupo_id", id)
      .eq("membro_id", membro.membroId)
      .is("saiu_em", null)
      .is("deleted_at", null)
      .limit(1);
    if (jaMembro && jaMembro.length > 0) {
      setEstado("participa");
      return;
    }
    // ⚠️ O status do pedido é `pendente|aprovado|rejeitado|devolvido|encaminhado`
    // (CHECK do banco). Até 05/08/2026 este trecho comparava com **"recusado"**,
    // que NUNCA existiu: quem levou recusa ficava com a tela em "aguardando
    // aprovação" pra sempre e não conseguia pedir de novo por nenhum grupo.
    // Medido em prod naquele dia: 20 pedidos vivos rejeitados/devolvidos (14
    // pessoas · 1 com conta no app). Recusa DEVOLVE pra triagem (lei de 14/07),
    // então a pessoa pode pedir de novo — é o que a coordenação espera.
    const EM_ANDAMENTO = ["pendente", "aprovado", "encaminhado"];
    const { data: pedido } = await supabase
      .from("mem_grupo_pedidos")
      .select("id, status")
      .eq("grupo_id", id)
      .eq("membro_id", membro.membroId)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(1);
    if (pedido && pedido.length > 0 && EM_ANDAMENTO.includes(pedido[0].status)) {
      setEstado("pendente");
      return;
    }
    // Pode pedir — mas só se a temporada de inscrição estiver aberta.
    // ⚠️⚠️ `falhou` separa "temporada fechada" de "não consegui perguntar"
    // (07/08/2026 · Onda 4). Antes, um timeout ou 429 devolvia `aberta: false` e
    // a tela AFIRMAVA "inscrições fechadas" — a pessoa desistia de entrar num
    // grupo que estava aberto, e nada indicava que era erro.
    const temporada = await getTemporadaGrupos();
    if (temporada.falhou) { setEstado("erro"); return; }
    if (!grupoAbertoParaInscricao(temporada, id)) { setEstado("fechada"); return; }
    // ⚠️ O BACKEND recusa inscrição sem CPF (Contrato de porta · desde
    // 24/07/2026: `POST /app/inscricoes` devolve 400 "CPF é obrigatório").
    // Medido em 05/08/2026: **50 das 75 contas do app** apontam pra cadastro
    // SEM CPF — ou seja, 2 de cada 3 pessoas tocavam em "Quero participar" e
    // levavam um erro. Agora a tela pede o cadastro ANTES, com caminho pronto.
    const cpfOk = String(membro?.cpf || "").replace(/\D/g, "").length === 11;
    setEstado(cpfOk ? "pode_pedir" : "sem_cpf");
  }, [id, membro?.membroId, membro?.cpf]);

  // ⚠️ RECARREGA AO FOCAR (05/08/2026): o web e o app leem o MESMO banco, mas
  // só refletia o que o web mudou se a tela fosse remontada. Aprovar um pedido,
  // criar um grupo, marcar um batismo como realizado — tudo isso muda por lá e
  // a pessoa volta pra esta tela esperando ver.
  useFocusEffect(
    useCallback(() => {
      carregar();
    }, [carregar])
  );

  // ⚠️⚠️ CONFIRMAÇÃO ANTES DE ENVIAR (10/08/2026 · apontamento 8 do Marcos):
  // *"ao tentar me inscrever em um grupo, ele não colocou janela de
  // confirmação."* O botão disparava no PRIMEIRO toque e o pedido já ia pro
  // líder — e recusar um pedido custa conversa dos dois lados.
  // ⚠️ O nome do grupo entra na pergunta de propósito: o deep link e o mapa
  // levam direto pra esta tela, e a pessoa pode não saber em qual grupo está.
  async function confirmarParticipar() {
    // ⚠️ Diálogo DA CASA (11/08) — era o `Alert` nativo quadrado, a reclamação
    // que o Marcos fez duas vezes. Esta tela não tem nenhum <Modal>, então o
    // diálogo é o único container nativo em cena: caso sem risco de ordem.
    const ok = await dlg.confirmar({
      titulo: t("Pedir para entrar?"),
      mensagem: `${t("Vamos enviar seu pedido para o líder de")} ${grupo?.nome || t("Grupo")}.`,
      acao: t("Enviar pedido"),
    });
    if (ok) void participar();
  }

  async function participar() {
    setErro(null);
    if (!membro?.membroId) {
      setEstado("sem_vinculo");
      return;
    }
    setEnviando(true);
    try {
      await pedirEntrarGrupo(id as string, {
        membro_id: membro.membroId,
        nome: membro.nome || "Membro",
        telefone: membro.telefone || null,
        email: membro.email || null,
      });
      setEstado("pendente");
    } catch (e) {
      const err = e as Error & { code?: number };
      if (err.code === 409) {
        // já é membro ou já tem pedido — recarrega o estado real
        await carregar();
      } else {
        setErro(err.message || t("Não foi possível enviar o pedido."));
      }
    } finally {
      setEnviando(false);
    }
  }

  function abrirMapa() {
    const endereco = [grupo?.local, grupo?.endereco, grupo?.bairro].filter(Boolean).join(", ");
    abrirRota(
      { lat: grupo?.lat, lng: grupo?.lng, endereco },
      { titulo: t("Como chegar"), cancelar: t("Cancelar") },
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["left", "right"]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.topRow}>
          <Pressable onPress={() => subirUmNivel()} hitSlop={8} style={styles.back}>
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </Pressable>
          <View style={{ width: 24 }} />
        </View>
        <ValorHeader rotulo={t("Grupo")} />

        {!grupo ? (
          <View style={{ marginTop: spacing.xl, gap: 14 }}>
            <SkeletonCard height={160} />
            <SkeletonText width="60%" height={18} />
            <SkeletonText width="80%" />
            <SkeletonText width="45%" />
          </View>
        ) : (
          <>
            {grupo.foto_url ? (
              <Image source={{ uri: grupo.foto_url }} style={styles.foto} />
            ) : (
              <View style={[styles.foto, styles.fotoPlaceholder]}>
                <Ionicons name="people" size={40} color={colors.brandMid} />
              </View>
            )}

            <Text style={styles.nome}>{grupo.nome}</Text>
            {!!grupo.categoria && <Text style={styles.categoria}>{grupo.categoria}</Text>}

            <View style={styles.infos}>
              {!!diaHorario(grupo.dia_semana, grupo.horario) && (
                <Info icon="calendar-outline" texto={diaHorario(grupo.dia_semana, grupo.horario)} styles={styles} colors={colors} />
              )}
              {!!(grupo.local || grupo.endereco || grupo.bairro) && (
                <Info
                  icon="location-outline"
                  texto={[grupo.local, grupo.endereco, grupo.bairro].filter(Boolean).join(", ")}
                  styles={styles}
                  colors={colors}
                />
              )}
              {!!grupo.tema && <Info icon="bookmark-outline" texto={grupo.tema} styles={styles} colors={colors} />}
            </View>

            {!!grupo.descricao && <Text style={styles.descricao}>{grupo.descricao}</Text>}

            {(grupo.lat || grupo.endereco) && (
              <Button title={t("Abrir no mapa")} variant="ghost" onPress={abrirMapa} />
            )}

            {estado === "participa" ? (
              <View style={styles.statusOk}>
                <Ionicons name="checkmark-circle" size={20} color={colors.success} />
                <Text style={styles.statusOkTxt}>{t("Você participa deste grupo.")}</Text>
              </View>
            ) : estado === "pendente" ? (
              <View style={styles.statusOk}>
                <Ionicons name="time-outline" size={20} color={colors.brandMid} />
                <Text style={styles.statusOkTxt}>{t("Pedido enviado! Aguarde o contato do líder.")}</Text>
              </View>
            ) : estado === "sem_vinculo" ? (
              <View style={{ gap: spacing.sm }}>
                <Text style={styles.muted}>{t("Vincule seu perfil (CPF) para participar.")}</Text>
                <Button title={t("Ir para o perfil")} onPress={() => router.navigate("/perfil")} />
              </View>
            ) : estado === "sem_cpf" ? (
              <View style={{ gap: spacing.sm }}>
                <Text style={styles.muted}>
                  {t("Pra entrar num grupo a igreja precisa do seu CPF no cadastro. Leva um minuto.")}
                </Text>
                <Button
                  title={t("Completar meu cadastro")}
                  onPress={() => router.navigate("/completar-cadastro")}
                />
              </View>
            ) : estado === "fechada" ? (
              <View style={styles.statusOk}>
                <Ionicons name="lock-closed-outline" size={20} color={colors.textMuted} />
                <Text style={styles.statusOkTxt}>
                  {t("Este grupo não está recebendo inscrições no momento.")}
                </Text>
              </View>
            ) : estado === "erro" ? (
              <Pressable style={styles.statusOk} onPress={carregar} accessibilityRole="button">
                <Ionicons name="cloud-offline-outline" size={20} color={colors.textMuted} />
                <Text style={styles.statusOkTxt}>
                  {t("Não foi possível verificar as inscrições. Toque pra tentar de novo.")}
                </Text>
              </Pressable>
            ) : (
              <Button title={t("Quero participar")} onPress={confirmarParticipar} loading={enviando || estado === "carregando"} />
            )}
            {erro && <Text style={styles.erro}>{erro}</Text>}

            {isAdmin && (
              <View style={styles.adminBox}>
                <Text style={styles.adminTitle}>{t("Administração")}</Text>
                <Button
                  title={t("Editar grupo")}
                  variant="ghost"
                  onPress={() =>
                    router.navigate({ pathname: "/grupo-editar", params: { id: grupo.id } })
                  }
                />
              </View>
            )}
          </>
        )}
      </ScrollView>
          {/* Diálogo da casa · IRMÃO do conteúdo (ver components/ui/Dialogo.tsx) */}
      <dlg.Dialogo />
    </SafeAreaView>
  );
}

function Info({
  icon,
  texto,
  styles,
  colors,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  texto: string;
  styles: ReturnType<typeof makeStyles>;
  colors: Palette;
}) {
  return (
    <View style={styles.info}>
      <Ionicons name={icon} size={18} color={colors.brandMid} />
      <Text style={styles.infoTxt}>{texto}</Text>
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    content: { padding: spacing.lg, paddingBottom: 40, gap: spacing.md },
    topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: spacing.sm },
    back: { width: 24 },
    title: { color: colors.text, fontSize: font.size.lg, fontWeight: "800" },
    foto: { width: "100%", height: 160, borderRadius: radius.lg, backgroundColor: colors.surfaceAlt },
    fotoPlaceholder: { alignItems: "center", justifyContent: "center" },
    nome: { color: colors.text, fontSize: font.size.xl, fontWeight: "800" },
    categoria: { color: colors.brandMid, fontSize: font.size.md, fontWeight: "600" },
    infos: { gap: spacing.sm, marginTop: spacing.xs },
    info: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    infoTxt: { flex: 1, color: colors.textMuted, fontSize: font.size.md },
    descricao: { color: colors.text, fontSize: font.size.md, lineHeight: 22 },
    statusOk: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      backgroundColor: colors.surface,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.glassBorder,
      padding: spacing.md,
    },
    statusOkTxt: { flex: 1, color: colors.text, fontSize: font.size.md },
    muted: { color: colors.textMuted, fontSize: font.size.md },
    erro: { color: colors.danger, fontSize: font.size.sm },
    adminBox: {
      marginTop: spacing.md,
      padding: spacing.md,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.glassBorder,
      backgroundColor: colors.surface,
      gap: spacing.sm,
    },
    adminTitle: { color: colors.text, fontSize: font.size.sm, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.5 },
  });
