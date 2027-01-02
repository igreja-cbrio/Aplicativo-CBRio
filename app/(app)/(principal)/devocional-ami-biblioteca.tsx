import { ScrollView } from "@/components/navigation/DockContent";
import { Text } from "@/components/devocional/TextoAmi";
import { useCallback, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useT } from "@/lib/i18n";
import { AMI } from "@/constants/amiTema";
import { LIVROS_BIBLIA } from "@/lib/bibliaLivre";
import { trackEvento } from "@/lib/telemetria";
import { carregarBiblioteca, carregarEstado } from "@/lib/devocionalAmiApi";
import { bibliotecaDoModulo, conjuntoDeLidos, diaDaIgreja, modulosDaRodada, type EstadoAmi, type ItemBiblioteca, type LivroNaBiblioteca } from "@/lib/devocionalAmi";

/**
 * Devocional AMI · Biblioteca (02/01/2027). Por módulo e por livro: a abertura
 * do módulo no topo e, em cada livro, a página dele (vídeo, texto base, links e
 * pregações). Módulo que a igreja ainda não alcançou fica "em breve".
 */
const nomeDoLivro = (livro: number) => LIVROS_BIBLIA[livro - 1]?.nome ?? "";

export default function DevocionalAmiBiblioteca() {
  const t = useT();
  const params = useLocalSearchParams<{ modulo?: string }>();
  const [estado, setEstado] = useState<EstadoAmi | null>(null), [itens, setItens] = useState<ItemBiblioteca[]>([]);
  const [carregando, setCarregando] = useState(true), [erro, setErro] = useState(false);
  const [escolhido, setEscolhido] = useState<number | null>(() => { const n = Number(params.modulo); return Number.isInteger(n) && n >= 1 ? n : null; });
  const geracao = useRef(0);

  const carregar = useCallback(async () => {
    const g = ++geracao.current;
    setErro(false);
    try {
      const [e, lista] = await Promise.all([carregarEstado(), carregarBiblioteca()]);
      if (g !== geracao.current) return;
      setEstado(e.estado); setItens(lista);
    } catch {
      if (g === geracao.current) setErro(true);
    } finally {
      if (g === geracao.current) setCarregando(false);
    }
  }, []);
  useFocusEffect(useCallback(() => { trackEvento("devocional_ami_biblioteca"); carregar(); }, [carregar]));

  const dias = estado?.dias ?? [], hoje = estado?.hoje ?? "";
  const modulos = useMemo(() => modulosDaRodada(estado?.modulos ?? [], dias, conjuntoDeLidos(estado?.lidos ?? []), hoje), [estado, dias, hoje]);
  const daIgreja = diaDaIgreja(dias, hoje)?.modulo ?? dias[0]?.modulo ?? 1;
  const abertos = modulos.filter((m) => m.aberto);
  const modulo = escolhido != null && abertos.some((m) => m.id === escolhido) ? escolhido : daIgreja;
  const conteudo = useMemo(() => bibliotecaDoModulo(itens, modulo), [itens, modulo]);

  function legenda(l: LivroNaBiblioteca): string {
    const partes: string[] = [];
    if (l.temVideo) partes.push(t("vídeo"));
    if (l.temTexto) partes.push(t("texto base"));
    if (l.links > 0) partes.push(l.links === 1 ? t("1 link") : `${l.links} ${t("links")}`);
    return partes.join(" · ");
  }

  return <SafeAreaView style={s.safe} edges={["left", "right"]}>
    <Stack.Screen options={{ headerShown: false }} />
    <ScrollView style={s.safe} contentContainerStyle={s.conteudo}>
      <Text style={s.sobretitulo}>{t("DEVOCIONAL AMI")}</Text>
      <Text style={s.titulo}>{t("Biblioteca")}</Text>
      <Text style={s.subtitulo}>{t("Vídeos, textos e links para entender cada livro.")}</Text>

      {carregando && <ActivityIndicator color={AMI.botao} style={{ marginTop: 40 }} />}
      {!carregando && erro && <View style={s.cartao}>
        <Text style={s.cartaoTexto}>{t("Não foi possível carregar. Confira a internet e tente de novo.")}</Text>
        <Pressable style={s.botaoSecundario} onPress={() => { setCarregando(true); carregar(); }} accessibilityRole="button"><Text style={s.botaoSecundarioTexto}>{t("Tentar de novo")}</Text></Pressable>
      </View>}

      {!carregando && !erro && <>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips} style={s.chipsFaixa}>
          {modulos.map((m) => <Pressable key={m.id} disabled={!m.aberto} onPress={() => setEscolhido(m.id)} accessibilityRole="button" accessibilityState={{ selected: m.id === modulo, disabled: !m.aberto }}
            style={[s.chip, m.id === modulo && s.chipAtivo, !m.aberto && s.chipFechado]}>
            <Text style={[s.chipTexto, m.id === modulo && s.chipTextoAtivo]}>{m.nome}{!m.aberto ? ` · ${t("em breve")}` : ""}</Text>
          </Pressable>)}
        </ScrollView>

        {conteudo.abertura.length > 0 && <View style={s.secao}>
          <Text style={s.rotulo}>{t("ABERTURA DO MÓDULO")}</Text>
          <Pressable style={({ pressed }) => [s.linhaForte, pressed && s.apertado]} accessibilityRole="button"
            onPress={() => router.navigate({ pathname: "/devocional-ami-livro", params: { modulo: String(modulo), origem: "biblioteca" } } as any)}>
            <Ionicons name="compass-outline" size={22} color={AMI.texto} />
            <Text style={s.linhaForteTexto}>{conteudo.abertura[0].titulo}</Text>
            <Ionicons name="chevron-forward" size={18} color={AMI.texto} />
          </Pressable>
        </View>}

        <View style={s.secao}>
          <Text style={s.rotulo}>{t("LIVROS")}</Text>
          {conteudo.livros.length === 0 && <Text style={s.cartaoTexto}>{t("O material deste módulo ainda está sendo preparado.")}</Text>}
          {conteudo.livros.map((l) => <Pressable key={l.livro} style={({ pressed }) => [s.linha, pressed && s.apertado]} accessibilityRole="button"
            onPress={() => router.navigate({ pathname: "/devocional-ami-livro", params: { livro: String(l.livro), origem: "biblioteca" } } as any)}>
            <Ionicons name={l.temVideo ? "play-circle-outline" : "book-outline"} size={22} color={AMI.titulo} />
            <View style={{ flex: 1 }}>
              <Text style={s.linhaTitulo}>{nomeDoLivro(l.livro)}</Text>
              {!!legenda(l) && <Text style={s.linhaLegenda}>{legenda(l)}</Text>}
            </View>
            <Ionicons name="chevron-forward" size={16} color={AMI.textoFraco} />
          </Pressable>)}
        </View>
      </>}
    </ScrollView>
  </SafeAreaView>;
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: AMI.fundo },
  conteudo: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 36, gap: 12 },
  sobretitulo: { color: "#A9BDC3", fontSize: 12, fontWeight: "600", letterSpacing: 1.4 },
  titulo: { color: AMI.titulo, fontSize: 27, lineHeight: 33, fontWeight: "600", letterSpacing: -0.5 },
  subtitulo: { color: "#C9DADF", fontSize: 14, lineHeight: 20 },
  cartao: { backgroundColor: AMI.cartao, borderRadius: 16, borderWidth: 1, borderColor: AMI.borda, padding: 16, gap: 12 },
  cartaoTexto: { color: "#C9DADF", fontSize: 14, lineHeight: 21 },
  botaoSecundario: { minHeight: 44, borderRadius: 22, borderWidth: 1, borderColor: AMI.borda, alignItems: "center", justifyContent: "center" },
  botaoSecundarioTexto: { color: AMI.texto, fontSize: 14, fontWeight: "700" },
  chipsFaixa: { marginHorizontal: -20, flexGrow: 0 },
  chips: { paddingHorizontal: 20, gap: 8 },
  chip: { minHeight: 38, borderRadius: 19, borderWidth: 1, borderColor: AMI.borda, paddingHorizontal: 14, alignItems: "center", justifyContent: "center" },
  chipAtivo: { backgroundColor: AMI.botaoClaro, borderColor: AMI.botaoClaro },
  chipFechado: { opacity: .55 },
  chipTexto: { color: "#C9DADF", fontSize: 13, fontWeight: "600" },
  chipTextoAtivo: { color: AMI.textoBotao },
  secao: { gap: 10, marginTop: 8 },
  rotulo: { color: "#A9BDC3", fontSize: 12, fontWeight: "600", letterSpacing: 1.4 },
  linhaForte: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: AMI.cartaoForte, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 16 },
  linhaForteTexto: { flex: 1, color: AMI.texto, fontSize: 15, lineHeight: 21, fontWeight: "600" },
  linha: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: AMI.cartao, borderRadius: 16, borderWidth: 1, borderColor: AMI.borda, paddingHorizontal: 14, paddingVertical: 14 },
  linhaTitulo: { color: AMI.texto, fontSize: 15, fontWeight: "600" },
  linhaLegenda: { color: "#A9BDC3", fontSize: 12, lineHeight: 17, marginTop: 2 },
  apertado: { opacity: .7 },
});
