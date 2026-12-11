import { destinoNotificacaoComunicado } from "@/lib/comunicadoLink";
import { destinoDevocionalKids } from "@/lib/kidsDevocionalDestino";
import { destinoAvisoKids } from "@/lib/kidsAvisoDestino";
import { destinoCertificadoKids } from "@/lib/kidsCertificadoDestino";
import { destinoNotificacaoBatismo } from "@/lib/batismoFotosDestino";
import { destinoInclusaoKids, DESTINO_VESPERA_KIDS } from "@/lib/kidsInclusao";
import { destinoNotificacaoChat } from "@/lib/assistenteChat";
import { ScrollView, SectionList } from "@/components/navigation/DockContent";
import { Text } from "@/components/ui/Typography";
import { useEffect, useMemo, useState } from "react";
import {
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { Stack, useLocalSearchParams, usePathname, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Icone, ICONE_SERVIR, type NomeIcone } from "@/components/ui/Icone";
import { SafeAreaView } from "react-native-safe-area-context";
import { useColors } from "@/contexts/ThemeContext";
import { SkeletonLista } from "@/components/anim/Skeleton";
import { useNotificacoes, type AppNotificacao } from "@/lib/useNotificacoes";
import { AcoesNotificacao } from "@/components/notificacoes/AcoesNotificacao";
import { EmptyState } from "@/components/ui/EmptyState";
import { ListaAvisos } from "@/components/comunicados/ListaAvisos";
import { abaInicial, type AbaAvisos } from "@/lib/menuRegras";
import { useLang, useT } from "@/lib/i18n";
import { rotuloDataAviso } from "@/lib/dataAvisos";
import { useDiaAvisos } from "@/lib/useDiaAvisos";
import { subirUmNivel } from "@/lib/hierarquia";
import { irPara } from "@/lib/nav";
import { destinoNotificacaoEvento } from "@/lib/eventoDestino";
import { font, radius, spacing, type Palette } from "@/constants/theme";

const ICONES: Record<string, NomeIcone> = {
  kids_devocional: "book",
  kids_mural: "megaphone",
  kids_certificado_apresentacao: "ribbon",
  kids_precheckin_vespera: "happy-outline",
  kids_inclusao_confirmacao: "heart-circle",
  carta_transferencia_pronta: "document-text",
  escala: ICONE_SERVIR,
  sos: "alert-circle",
  cuidado: "heart",
  grupo_pedido: "people",
  grupo_saida: "exit-outline",
  batismo: "water",
  culto: "videocam",
  next: "sparkles",
  devocional: "book",
  aniversario: "gift",
  inscricao_evento: "calendar",
  inscricao_evento_checkin: "qr-code",
  comunicado: "megaphone",
};

// tipo técnico -> categoria amigável (pros filtros)
const CATEGORIA: Record<string, string> = {
  kids_devocional: "Devocionais Kids",
  kids_mural: "Kids",
  kids_certificado_apresentacao: "Kids",
  kids_precheckin_vespera: "Kids",
  kids_inclusao_confirmacao: "Kids",
  carta_transferencia_pronta: "Cuidados",
  escala: "Voluntariado",
  sos: "Cuidados",
  cuidado: "Cuidados",
  grupo_pedido: "Grupos",
  grupo_saida: "Grupos",
  batismo: "Batismo",
  culto: "Cultos",
  next: "NEXT",
  devocional: "Devocional",
  aniversario: "Outros",
  inscricao_evento: "Inscrições",
  inscricao_evento_checkin: "Inscrições",
  comunicado: "Avisos",
};

function iconePorTipo(tipo: string): NomeIcone {
  return ICONES[tipo] ?? "notifications";
}

function formatTempo(iso: string, t: (s: string) => string) {
  const d = new Date(iso);
  const diff = Math.max(0, Date.now() - d.getTime());
  const min = Math.floor(diff / 60000);
  if (min < 1) return t("agora");
  if (min < 60) return `${min} ${t("min")}`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}h`;
  return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export default function NotificacoesScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const router = useRouter();
  const t = useT();
  const { lang } = useLang();
  const hoje = useDiaAvisos();
  const { itens, loading, carregar, marcarLida, marcarTodasLidas } = useNotificacoes();
  const [filtro, setFiltro] = useState<string>("Todas");
  // Avisos e notificações são UMA tela com duas tags (25/11/2026 · pedido do
  // Marcos). A Home chega com `aba=avisos`; o menu e o sino, em Notificações.
  // A tela pode já estar montada quando chega um destino novo, então a tag
  // acompanha o parâmetro sempre que ele muda.
  const { aba: abaParam } = useLocalSearchParams<{ aba?: string }>();
  const pathname = usePathname();
  const [aba, setAba] = useState<AbaAvisos>(() => abaInicial(abaParam, pathname));
  useEffect(() => { setAba(abaInicial(abaParam, pathname)); }, [abaParam, pathname]);

  const naoLidas = itens.filter((n) => !n.lida_em).length;

  // Categorias presentes (pros chips de filtro)
  const categorias = useMemo(() => {
    const set = new Set<string>();
    itens.forEach((n) => set.add(CATEGORIA[n.tipo] ?? "Outros"));
    return Array.from(set);
  }, [itens]);

  // Filtra + agrupa por dia em seções
  const secoes = useMemo(() => {
    const filtrados = itens.filter((n) => {
      if (filtro === "Todas") return true;
      if (filtro === "Não lidas") return !n.lida_em;
      return (CATEGORIA[n.tipo] ?? "Outros") === filtro;
    });
    const grupos = new Map<string, AppNotificacao[]>();
    for (const n of filtrados) {
      const r = rotuloDataAviso(n.criada_em, hoje, t, lang, false) || t("Data indisponível");
      if (!grupos.has(r)) grupos.set(r, []);
      grupos.get(r)!.push(n);
    }
    return Array.from(grupos.entries()).map(([title, data]) => ({ title, data }));
  }, [itens, filtro, t, hoje, lang]);

  function abrir(n: AppNotificacao) {
    if (!n.lida_em) marcarLida(n.id);
    const data = n.data ?? {};
    switch (n.tipo) {
      case "chat_assistente":
        router.navigate(destinoNotificacaoChat(data)); return;
      case "kids_devocional":
        router.navigate(destinoDevocionalKids(data)); return;
      case "kids_mural":
        router.navigate(destinoAvisoKids(data)); return;
      case "kids_certificado_apresentacao":
        router.navigate(destinoCertificadoKids(data)); return;
      // Mesmo destino do toque na push (lib/notifTap.ts) · pré-check-in 07/12.
      case "kids_precheckin_vespera":
        router.navigate(DESTINO_VESPERA_KIDS); return;
      case "kids_inclusao_confirmacao":
        router.navigate(destinoInclusaoKids(data as Record<string, unknown>)); return;
      case "carta_transferencia_pronta":
        router.navigate("/carta-transferencia"); return;
      case "escala":
        irPara("/voluntariado"); return;
      case "sos":
      case "cuidado":
        irPara("/cuidados"); return;
      case "grupo_pedido":
        router.navigate("/grupo-inscricoes"); return;
      // ⚠️ Os DOIS mapas ensinados na mesma leva: tipo que só um conhece cai em
      // "Outros" e o toque não leva a lugar nenhum (lição de 11/08).
      case "grupo_saida":
        router.navigate("/meu-grupo"); return;
      // Mesmo destino do toque na push (lib/notifTap.ts): álbum → galeria.
      case "batismo":
        router.navigate(destinoNotificacaoBatismo(data)); return;
      case "devocional":
        router.navigate("/devocional"); return;
      // Mesmo destino do toque na push (lib/notifTap.ts).
      case "devocional_mural_reacao":
        router.navigate("/devocional-mural"); return;
      case "comunicado": {
        router.navigate(destinoNotificacaoComunicado(data)); return;
      }
      case "culto": {
        const cultoId = (data as { culto_id?: string }).culto_id;
        if (cultoId) router.navigate({ pathname: "/culto-detalhe", params: { id: cultoId } });
        return;
      }
      case "inscricao_evento_checkin": {
        const eventoId = (n.data as { evento_id?: string })?.evento_id;
        if (eventoId) router.navigate({ pathname: "/evento", params: { id: eventoId } });
        else router.navigate("/inscricoes");
        return;
      }
      case "inscricao_evento": {
        router.navigate(destinoNotificacaoEvento(data));
        return;
      }
    }
  }

  function renderItem({ item }: { item: AppNotificacao }) {
    const naoLida = !item.lida_em;
    return (
      <Pressable
        onPress={() => abrir(item)}
        accessibilityRole="button"
        accessibilityLabel={`${item.titulo}. ${item.body}${naoLida ? `. ${t("Não lida")}` : ""}`}
        style={({ pressed }) => [styles.item, naoLida && styles.itemNaoLida, pressed && { opacity: 0.7 }]}
      >
        <View style={[styles.icone, naoLida && styles.iconeNaoLida]}>
          <Icone name={iconePorTipo(item.tipo)} size={20} color={naoLida ? "#fff" : colors.brandMid} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.titulo} numberOfLines={1}>{item.titulo}</Text>
          <Text style={styles.body} numberOfLines={2}>{item.body}</Text>
          <Text style={styles.tempo}>{formatTempo(item.criada_em, t)}</Text>
          {/* ⚠️ Os botões ficam DENTRO do card: tocar fora deles continua
              abrindo a rota da notificação (pedido do Matheus). Notificação
              sem alvo — as de escala anteriores a 29/08 — não ganha botão. */}
          <AcoesNotificacao id={item.id} tipo={item.tipo} data={item.data} onFeito={carregar} />
        </View>
        {naoLida && <View style={styles.dot} />}
      </Pressable>
    );
  }

  const chips = ["Todas", ...(naoLidas > 0 ? ["Não lidas"] : []), ...categorias];

  return (
    <SafeAreaView style={styles.safe} edges={["left", "right"]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.header}>
        <Pressable
          // Fallback pra Home quando esta é a PRIMEIRA rota (app aberto
          // direto aqui por uma push): back() sem histórico não faz nada e o
          // usuário ficava preso (Xiaomi · 04/08).
          onPress={() => subirUmNivel()}
          hitSlop={8}
          style={styles.back}
          accessibilityRole="button"
          accessibilityLabel={t("Voltar")}
        >
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.title} numberOfLines={1}>{t("Avisos e notificações")}</Text>
        {aba === "notificacoes" && naoLidas > 0 ? (
          <Pressable onPress={marcarTodasLidas} hitSlop={8} accessibilityRole="button" accessibilityLabel={t("Marcar todas como lidas")}>
            <Text style={styles.acao}>{t("Marcar todas")}</Text>
          </Pressable>
        ) : (
          <View style={{ width: 24 }} />
        )}
      </View>

      <View style={styles.abas} accessibilityRole="tablist">
        {([["notificacoes", "Notificações", "notifications-outline"], ["avisos", "Avisos", "megaphone-outline"]] as const).map(([id, rotulo, icone]) => {
          const sel = aba === id;
          return (
            <Pressable
              key={id}
              onPress={() => setAba(id)}
              style={[styles.aba, sel && styles.abaSel]}
              accessibilityRole="tab"
              accessibilityState={{ selected: sel }}
            >
              <Ionicons name={icone} size={18} color={sel ? "#fff" : colors.brandMid} />
              {/* Letra grande em tela de 360: "Notificações" + ícone não cabia na pílula e vazava. */}
              <Text style={[styles.abaTxt, { flexShrink: 1 }, sel && styles.chipTxtSel]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{t(rotulo)}</Text>
            </Pressable>
          );
        })}
      </View>

      {aba === "notificacoes" && !loading && itens.length > 0 && chips.length > 1 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.chipsBar}
          contentContainerStyle={styles.chips}
        >
          {chips.map((c) => {
            const sel = filtro === c;
            return (
              <Pressable
                key={c}
                onPress={() => setFiltro(c)}
                style={[styles.chip, sel && styles.chipSel]}
                accessibilityRole="button"
                accessibilityState={{ selected: sel }}
              >
                <Text style={[styles.chipTxt, sel && styles.chipTxtSel]}>{t(c)}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {aba === "avisos" ? (
        <ListaAvisos />
      ) : loading ? (
        <SkeletonLista itens={5} alturaItem={76} style={{ marginTop: spacing.sm }} />
      ) : itens.length === 0 ? (
        <EmptyState icon="notifications-off-outline" titulo={t("Nenhuma notificação por enquanto.")} />
      ) : (
        <SectionList
          sections={secoes}
          keyExtractor={(n) => n.id}
          renderItem={renderItem}
          renderSectionHeader={({ section }) => <Text style={styles.secaoTitulo}>{section.title}</Text>}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
          stickySectionHeadersEnabled={false}
        />
      )}
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm, padding: spacing.lg, paddingBottom: spacing.md },
    back: { width: 24 },
    title: { color: colors.text, fontSize: font.size.lg, fontWeight: "800", flexShrink: 1, textAlign: "center" },
    acao: { color: colors.primary, fontSize: font.size.sm, fontWeight: "700" },
    abas: { flexDirection: "row", gap: 8, marginHorizontal: spacing.lg, marginBottom: spacing.md },
    aba: { flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 14, borderRadius: radius.full, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
    abaSel: { backgroundColor: colors.primary, borderColor: colors.primary },
    abaTxt: { color: colors.text, fontSize: font.size.md, fontWeight: "700" },
    chipsBar: { flexGrow: 0, flexShrink: 0 },
    chips: { paddingHorizontal: spacing.lg, gap: 8, paddingBottom: spacing.md, alignItems: "center" },
    chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.full, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
    chipSel: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipTxt: { color: colors.text, fontSize: font.size.sm, fontWeight: "600", lineHeight: 20 },
    chipTxtSel: { color: "#fff" },
    list: { padding: spacing.lg, paddingTop: 0, paddingBottom: 40 },
    secaoTitulo: { color: colors.textMuted, fontSize: 12, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.5, marginTop: spacing.md, marginBottom: spacing.sm },
    item: { flexDirection: "row", gap: spacing.md, padding: spacing.md, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.glassBorder, alignItems: "flex-start" },
    itemNaoLida: { borderColor: colors.primary },
    icone: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.glass, alignItems: "center", justifyContent: "center" },
    iconeNaoLida: { backgroundColor: colors.primary },
    titulo: { color: colors.text, fontSize: font.size.md, fontWeight: "700" },
    body: { color: colors.textMuted, fontSize: font.size.sm, lineHeight: 18 },
    tempo: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
    dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary, marginTop: 6 },
  });
