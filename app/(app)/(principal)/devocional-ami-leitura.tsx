import { ScrollView } from "@/components/navigation/DockContent";
import { Text } from "@/components/ui/Typography";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { SkeletonText } from "@/components/anim/Skeleton";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Stack, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useT } from "@/lib/i18n";
import { AMI } from "@/constants/amiTema";
import { carregarCapitulo, LIVROS_BIBLIA, VERSOES_BIBLIA, type VersiculoLivre } from "@/lib/bibliaLivre";
import { subirUmNivel } from "@/lib/hierarquia";
import { useFonteLeitura } from "@/lib/useFonteLeitura";
import { escalar } from "@/lib/fonteLeitura";
import { FONTE_SERIF } from "@/lib/fonteSerif";
import { ControleFonte } from "@/components/devocional/ControleFonte";
import { chegouAoFim } from "@/lib/fimDeLeitura";
import { trackEvento } from "@/lib/telemetria";
import { carregarEstado, lerFila, marcarCapitulo } from "@/lib/devocionalAmiApi";
import { capitulosDoDia, chave, conjuntoDeLidos, precisaDaPaginaDoLivro, type Capitulo, type EstadoAmi } from "@/lib/devocionalAmi";

/**
 * Devocional AMI · leitor (31/12/2026). Abre no intervalo do DIA, passa de um
 * livro ao outro e marca capítulo a capítulo quando a pessoa chega ao fim do
 * texto (a mesma régua do Investir, `chegouAoFim`).
 *
 * ⚠️ Tela própria: não mexe em `biblia.tsx`. Sem casca, como a Bíblia.
 * ⚠️ O capítulo lido entra na fila do aparelho ANTES de ir ao servidor
 * (`marcarCapitulo`): sem internet, ele fica guardado e vai depois.
 * ⚠️ Livro novo com página ainda não vista: a leitura para e a página abre.
 */
const FOLGA = 200;
const versao = VERSOES_BIBLIA[0];

export default function DevocionalAmiLeitura() {
  const t = useT(), insets = useSafeAreaInsets();
  const { data } = useLocalSearchParams<{ data?: string }>();
  const fonte = useFonteLeitura();
  const tamVerso = escalar({ fontSize: 19, lineHeight: 32 }, fonte.passo);
  const [estado, setEstado] = useState<EstadoAmi | null>(null), [lidos, setLidos] = useState<Set<string>>(() => new Set());
  const [indice, setIndice] = useState<number | null>(null), [versiculos, setVersiculos] = useState<VersiculoLivre[]>([]);
  const [carregando, setCarregando] = useState(true), [erro, setErro] = useState<"estado" | "capitulo" | null>(null);
  const [guardado, setGuardado] = useState(false), [recusa, setRecusa] = useState(false);
  const scrollRef = useRef<ScrollView>(null), alturaVisivel = useRef(0), alturaConteudo = useRef(0), contado = useRef<string | null>(null);
  const pedido = useRef(0), paginasAbertas = useRef<number[]>([]);
  const [tentativa, setTentativa] = useState(0);

  const dia = useMemo(() => estado?.dias.find((d) => d.data === data) ?? null, [estado, data]);
  const capitulos = useMemo<Capitulo[]>(() => (dia ? capitulosDoDia(dia) : []), [dia]);
  const atual = indice != null ? capitulos[indice] ?? null : null;
  const livro = atual ? LIVROS_BIBLIA[atual.livro - 1] : null;
  const aberto = !!dia && !!estado && dia.data <= estado.hoje;

  // Estado + fila a cada vez que a tela ganha foco (volta da página do livro).
  useFocusEffect(useCallback(() => {
    let vivo = true;
    (async () => {
      try {
        const [r, fila] = await Promise.all([carregarEstado(), lerFila()]);
        if (!vivo) return;
        setEstado(r.estado); setLidos(conjuntoDeLidos(r.estado?.lidos ?? [], fila)); setErro(null);
      } catch { if (vivo) { setErro("estado"); setCarregando(false); } }
    })();
    return () => { vivo = false; };
  }, []));

  // Onde começar: o primeiro capítulo do dia que ainda não foi lido.
  useEffect(() => {
    if (indice != null || !capitulos.length) return;
    const primeiro = capitulos.findIndex((c) => !lidos.has(chave(c.livro, c.capitulo)));
    setIndice(primeiro >= 0 ? primeiro : 0);
  }, [capitulos, lidos, indice]);

  // Livro novo: a página do livro vem antes da leitura.
  useEffect(() => {
    if (!atual || !estado || !aberto) return;
    if (precisaDaPaginaDoLivro(atual.livro, estado, paginasAbertas.current)) {
      // Uma vez por livro: quem volta da página sem internet não fica preso num vaivém.
      paginasAbertas.current.push(atual.livro);
      router.navigate({ pathname: "/devocional-ami-livro", params: { livro: String(atual.livro), seguir: "1" } } as any);
    }
  }, [atual, estado, aberto]);

  useEffect(() => {
    if (!atual || !livro || !aberto) return;
    const meu = ++pedido.current;
    setCarregando(true); setErro(null); setVersiculos([]);
    contado.current = null; alturaConteudo.current = 0;
    carregarCapitulo(livro, atual.capitulo, versao.id)
      .then((versos) => { if (meu === pedido.current) { setVersiculos(versos); scrollRef.current?.scrollTo({ y: 0, animated: false }); } })
      .catch(() => { if (meu === pedido.current) setErro("capitulo"); })
      .finally(() => { if (meu === pedido.current) setCarregando(false); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [atual?.livro, atual?.capitulo, aberto, tentativa]);

  function conferirFim(rolagem: number) {
    // Enquanto o próximo capítulo carrega, o esqueleto cabe na tela: sem esta
    // guarda o capítulo anterior seria contado de novo (mesma lição da Bíblia).
    if (carregando || !atual || !versiculos.length) return;
    const k = chave(atual.livro, atual.capitulo);
    if (contado.current === k) return;
    if (!chegouAoFim({ rolagem, alturaVisivel: alturaVisivel.current, alturaConteudo: alturaConteudo.current, folgaFinal: FOLGA + insets.bottom })) return;
    contado.current = k;
    if (lidos.has(k)) return;
    setLidos((antes) => new Set(antes).add(k));
    marcarCapitulo(atual).then((r) => {
      if (r.destino === "tentar_depois") setGuardado(true);
      if (r.destino === "recusado") {
        setRecusa(true);
        setLidos((antes) => { const s = new Set(antes); s.delete(k); return s; });
        trackEvento("devocional_ami_recusa", { reason: String(r.motivo ?? "").slice(0, 40) });
      }
    });
  }

  const total = capitulos.length, posicao = indice != null ? indice + 1 : 0;
  const lidoAtual = !!atual && lidos.has(chave(atual.livro, atual.capitulo));
  const ultimo = indice != null && indice >= total - 1;
  const diaCompleto = total > 0 && capitulos.every((c) => lidos.has(chave(c.livro, c.capitulo)));

  return <SafeAreaView style={s.safe} edges={["left", "right"]}>
    <Stack.Screen options={{ headerShown: false }} />
    <StatusBar style="dark" />
    <View style={[s.cabecalho, { paddingTop: insets.top + 12 }]}>
      <Pressable onPress={() => subirUmNivel()} hitSlop={12} style={s.voltar} accessibilityRole="button" accessibilityLabel={t("Voltar")}><Ionicons name="chevron-back" size={24} color="#263234" /></Pressable>
      <View style={s.centro}>
        <Text style={s.local} numberOfLines={1}>{livro && atual ? `${livro.nome} ${atual.capitulo}` : t("Devocional AMI")}</Text>
        {total > 0 && <Text style={s.posicao}>{posicao} {t("de")} {total} · {versao.sigla}</Text>}
      </View>
      <ControleFonte passo={fonte.passo} mudar={fonte.mudar} papel />
    </View>
    {total > 0 && <View style={s.trilha}>{capitulos.map((c, i) => <View key={chave(c.livro, c.capitulo)} style={[s.passo, lidos.has(chave(c.livro, c.capitulo)) && s.passoLido, i === indice && s.passoAtual]} />)}</View>}

    <ScrollView ref={scrollRef}
      onLayout={(e) => { alturaVisivel.current = e.nativeEvent.layout.height; }}
      onContentSizeChange={(_, h) => { alturaConteudo.current = h; conferirFim(0); }}
      onMomentumScrollEnd={(e) => conferirFim(e.nativeEvent.contentOffset.y)}
      onScrollEndDrag={(e) => conferirFim(e.nativeEvent.contentOffset.y)}
      onScroll={(e) => conferirFim(e.nativeEvent.contentOffset.y)} scrollEventThrottle={250}
      contentContainerStyle={[s.conteudo, { paddingBottom: FOLGA + insets.bottom }]}>
      {erro === "estado" && <Text style={s.mensagem}>{t("Não foi possível carregar. Confira a internet e tente de novo.")}</Text>}
      {!erro && estado && !dia && <Text style={s.mensagem}>{t("Essa leitura não faz parte do devocional.")}</Text>}
      {!erro && dia && !aberto && <Text style={s.mensagem}>{t("Essa leitura ainda não abriu.")}</Text>}
      {erro === "capitulo" && <View style={{ gap: 14 }}>
        <Text style={s.mensagem}>{t("Não foi possível carregar este capítulo. Confira a internet e tente de novo.")}</Text>
        <Pressable style={s.botaoClaro} onPress={() => setTentativa((n) => n + 1)} accessibilityRole="button"><Text style={s.botaoClaroTexto}>{t("Tentar de novo")}</Text></Pressable>
      </View>}
      {carregando && !erro && <View style={{ gap: 12, marginTop: 16 }}>
        <SkeletonText width="25%" height={30} /><SkeletonText width="100%" /><SkeletonText width="96%" /><SkeletonText width="88%" /><SkeletonText width="100%" /><SkeletonText width="72%" />
      </View>}
      {!carregando && !erro && aberto && atual && versiculos.length > 0 && <View>
        <Text style={s.numero}>{atual.capitulo}</Text>
        {versiculos.map((v) => <Text key={v.verse} style={[s.verso, { fontSize: tamVerso.fontSize, lineHeight: tamVerso.lineHeight }]}><Text style={s.versoNumero}>{v.verse} </Text>{v.text.trim()}</Text>)}
        <Text style={s.traducao}>{versao.nome} · {versao.licenca}</Text>
        <View style={s.fim}>
          {lidoAtual && <View style={s.lido}><Ionicons name="checkmark-circle" size={20} color="#2F7D62" /><Text style={s.lidoTexto}>{t("Capítulo lido")}</Text></View>}
          {guardado && <Text style={s.nota}>{t("Sem internet agora. Sua leitura está guardada no aparelho e vai ser enviada depois.")}</Text>}
          {recusa && <Text style={s.nota}>{t("Essa leitura ainda não abriu.")}</Text>}
          {ultimo && diaCompleto && <>
            <Text style={s.fimTitulo}>{t("Leitura concluída")}</Text>
            <Pressable style={s.botaoEscuro} onPress={() => subirUmNivel()} accessibilityRole="button"><Text style={s.botaoEscuroTexto}>{t("Voltar ao devocional")}</Text></Pressable>
          </>}
          {!ultimo && lidoAtual && <Pressable style={s.botaoEscuro} onPress={() => setIndice((i) => (i == null ? 0 : Math.min(i + 1, total - 1)))} accessibilityRole="button">
            <Text style={s.botaoEscuroTexto}>{t("Próximo capítulo")}</Text>
          </Pressable>}
        </View>
      </View>}
    </ScrollView>

    {aberto && total > 0 && <View style={[s.navegacao, { bottom: Math.max(insets.bottom, 8) + 10 }]}>
      <Pressable disabled={carregando || !indice} onPress={() => setIndice((i) => Math.max((i ?? 0) - 1, 0))} style={[s.seta, !indice && s.setaApagada]} accessibilityRole="button"><Ionicons name="chevron-back" size={22} color="#263234" /><Text style={s.setaTexto}>{t("Anterior")}</Text></Pressable>
      <Text style={s.navegacaoMeio} numberOfLines={1}>{livro?.nome} {atual?.capitulo}</Text>
      <Pressable disabled={carregando || ultimo} onPress={() => setIndice((i) => Math.min((i ?? 0) + 1, total - 1))} style={[s.seta, s.setaDireita, ultimo && s.setaApagada]} accessibilityRole="button"><Text style={s.setaTexto}>{t("Próximo")}</Text><Ionicons name="chevron-forward" size={22} color="#263234" /></Pressable>
    </View>}
  </SafeAreaView>;
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#FBFAF7" },
  cabecalho: { flexDirection: "row", alignItems: "center", paddingHorizontal: 18, paddingBottom: 10, gap: 8 },
  voltar: { width: 32, minHeight: 32, justifyContent: "center" },
  centro: { flex: 1, alignItems: "center" },
  local: { color: "#263234", fontSize: 16, fontWeight: "800" },
  posicao: { color: "#738083", fontSize: 12, fontWeight: "700", marginTop: 2 },
  trilha: { flexDirection: "row", gap: 4, paddingHorizontal: 20, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#DDD8CE" },
  passo: { flex: 1, height: 4, borderRadius: 2, backgroundColor: "#E4E1DA" },
  passoLido: { backgroundColor: AMI.cartaoForte },
  passoAtual: { height: 6, marginTop: -1 },
  conteudo: { paddingHorizontal: 25, paddingTop: 8 },
  mensagem: { color: "#263234", fontSize: 16, lineHeight: 24, marginTop: 30 },
  numero: { color: "#2D3B3D", fontFamily: FONTE_SERIF, fontSize: 58, lineHeight: 66, marginBottom: 7 },
  verso: { color: "#252827", fontFamily: FONTE_SERIF, paddingVertical: 3 },
  versoNumero: { color: "#738083", fontFamily: "Gotham-Bold", fontSize: 12 },
  traducao: { color: "#8B8A84", fontSize: 12, textAlign: "center", marginTop: 28 },
  fim: { marginTop: 26, gap: 14, alignItems: "stretch" },
  lido: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7 },
  lidoTexto: { color: "#2F7D62", fontSize: 14, fontWeight: "800" },
  nota: { color: "#667173", fontSize: 13, lineHeight: 19, textAlign: "center" },
  fimTitulo: { color: "#263234", fontSize: 21, fontWeight: "900", textAlign: "center" },
  botaoEscuro: { minHeight: 52, borderRadius: 26, backgroundColor: AMI.fundo, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 },
  botaoEscuroTexto: { color: "#fff", fontSize: 16, fontWeight: "800" },
  botaoClaro: { minHeight: 46, borderRadius: 23, borderWidth: 1, borderColor: "#C9C5BB", alignItems: "center", justifyContent: "center" },
  botaoClaroTexto: { color: "#263234", fontSize: 14, fontWeight: "800" },
  navegacao: { position: "absolute", left: 12, right: 12, height: 54, borderRadius: 17, backgroundColor: "#F1EFEA", flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 10, borderWidth: 1, borderColor: "#DDD8CE" },
  seta: { flexDirection: "row", alignItems: "center", minWidth: 86, minHeight: 42 },
  setaDireita: { justifyContent: "flex-end" },
  setaApagada: { opacity: .25 },
  setaTexto: { color: "#263234", fontSize: 12, fontWeight: "800" },
  navegacaoMeio: { flex: 1, textAlign: "center", color: "#667173", fontSize: 12, fontWeight: "700" },
});
