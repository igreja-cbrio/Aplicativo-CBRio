import { ScrollView } from "@/components/navigation/DockContent";
import { Text } from "@/components/devocional/TextoAmi";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Ionicons } from "@expo/vector-icons";
import { useT } from "@/lib/i18n";
import { AMI } from "@/constants/amiTema";
import { LIVROS_BIBLIA } from "@/lib/bibliaLivre";
import { subirUmNivel } from "@/lib/hierarquia";
import { idDoYoutube, videoSeguro } from "@/lib/videoDevocional";
import { trackEvento } from "@/lib/telemetria";
import { VideoDevocional } from "@/components/devocional/VideoDevocional";
import { conteudoDoLivro, conteudoDoModulo, paginaVista, type BlocoTexto, type ItemConteudo } from "@/lib/devocionalAmiApi";

/**
 * Devocional AMI · página do livro (31/12/2026). Aparece antes da leitura
 * quando começa um livro novo: o vídeo, o texto base para quem quiser se
 * aprofundar, os links e as pregações da igreja sobre o livro.
 *
 * ⚠️ Vídeo toca DENTRO do app (link do YouTube ou arquivo nosso), no mesmo
 * player do devocional. Link que não é vídeo abre no navegador de dentro do app.
 * ⚠️ O texto é do AMI e chega pronto do servidor: a tela não reescreve nada.
 * Com `?modulo=` (Fase 2, 02/01/2027) a mesma tela mostra a ABERTURA do módulo,
 * que mora na Biblioteca: o conteúdo sem livro, com o texto já aberto.
 */
export default function DevocionalAmiLivro() {
  const t = useT();
  const params = useLocalSearchParams<{ livro?: string; seguir?: string; modulo?: string }>();
  const modulo = Number(params.modulo), abertura = !params.livro && Number.isInteger(modulo) && modulo >= 1 && modulo <= 6;
  const numero = Number(params.livro), valido = abertura || (Number.isInteger(numero) && numero >= 1 && numero <= 66);
  const [nomeDoModulo, setNomeDoModulo] = useState("");
  const nome = abertura ? nomeDoModulo : valido ? LIVROS_BIBLIA[numero - 1].nome : "";
  const [itens, setItens] = useState<ItemConteudo[] | null>(null), [erro, setErro] = useState(false), [tentativa, setTentativa] = useState(0);
  const [textoAberto, setTextoAberto] = useState<string | null>(null), [tocando, setTocando] = useState<string | null>(null);

  useEffect(() => {
    if (!valido) return;
    let vivo = true;
    setErro(false); setItens(null);
    if (abertura) {
      conteudoDoModulo(modulo)
        .then((r) => { if (vivo) { setNomeDoModulo(r.nome); setItens(r.itens); setTextoAberto(r.itens.find((i) => i.tipo === "texto")?.id ?? null); } })
        .catch(() => { if (vivo) setErro(true); });
      return () => { vivo = false; };
    }
    conteudoDoLivro(numero)
      .then((r) => { if (vivo) { setItens(r.itens); if (r.itens.length) paginaVista(numero).catch(() => undefined); } })
      .catch(() => { if (vivo) setErro(true); });
    return () => { vivo = false; };
  }, [numero, modulo, abertura, valido, tentativa]);

  const videos = (itens ?? []).filter((i) => i.tipo === "video");
  const textos = (itens ?? []).filter((i) => i.tipo === "texto");
  const links = (itens ?? []).filter((i) => i.tipo === "link");
  const pregacoes = (itens ?? []).filter((i) => i.tipo === "pregacao");

  function abrir(item: ItemConteudo) {
    if (!item.url) return;
    trackEvento("devocional_ami_conteudo", { label: item.tipo });
    if (idDoYoutube(item.url)) { setTocando((atual) => (atual === item.id ? null : item.id)); return; }
    const seguro = videoSeguro(item.url);
    if (seguro) WebBrowser.openBrowserAsync(seguro).catch(() => undefined);
  }
  const linhaDeLink = (item: ItemConteudo) => <View key={item.id}>
    <Pressable style={({ pressed }) => [s.link, pressed && s.apertado]} onPress={() => abrir(item)} accessibilityRole="button">
      <Ionicons name={idDoYoutube(item.url) ? "play-circle-outline" : "open-outline"} size={20} color={AMI.titulo} />
      <Text style={s.linkTexto}>{item.titulo}</Text>
      <Ionicons name={tocando === item.id ? "chevron-up" : "chevron-forward"} size={16} color={AMI.textoFraco} />
    </Pressable>
    {tocando === item.id && <View style={s.player}><VideoDevocional key={item.id} url={item.url} /></View>}
  </View>;

  return <SafeAreaView style={s.safe} edges={["left", "right"]}>
    <Stack.Screen options={{ headerShown: false }} />
    <ScrollView style={s.safe} contentContainerStyle={s.conteudo}>
      <Text style={s.sobretitulo}>{abertura ? t("ABERTURA DO MÓDULO") : t("ANTES DE LER")}</Text>
      <Text style={s.titulo}>{nome}</Text>

      {!valido && <Text style={s.paragrafo}>{t("Não encontramos esse livro.")}</Text>}
      {valido && itens == null && !erro && <ActivityIndicator color={AMI.botao} style={{ marginTop: 40 }} />}
      {erro && <View style={s.cartao}>
        <Text style={s.paragrafo}>{t("Não foi possível carregar. Confira a internet e tente de novo.")}</Text>
        <Pressable style={s.botaoSecundario} onPress={() => setTentativa((n) => n + 1)} accessibilityRole="button"><Text style={s.botaoSecundarioTexto}>{t("Tentar de novo")}</Text></Pressable>
      </View>}
      {itens != null && !itens.length && <Text style={s.paragrafo}>{abertura ? t("O material deste módulo ainda está sendo preparado.") : t("O conteúdo deste livro ainda está sendo preparado.")}</Text>}

      {videos.map((v) => <View key={v.id} style={s.bloco}>
        <View style={s.player}><VideoDevocional url={v.url} /></View>
        <Text style={s.legenda}>{v.titulo}</Text>
      </View>)}

      {textos.map((tx) => <View key={tx.id} style={s.cartao}>
        <Pressable style={s.cabecalho} onPress={() => setTextoAberto((a) => (a === tx.id ? null : tx.id))} accessibilityRole="button">
          <View style={{ flex: 1 }}><Text style={s.cartaoTitulo}>{tx.titulo}</Text>{!abertura && <Text style={s.cartaoLegenda}>{t("Para quem quiser se aprofundar")}</Text>}</View>
          <Ionicons name={textoAberto === tx.id ? "chevron-up" : "chevron-down"} size={20} color={AMI.botao} />
        </Pressable>
        {textoAberto === tx.id && (tx.blocos ?? []).map((b, i) => <Bloco key={i} bloco={b} />)}
      </View>)}

      {links.length > 0 && <View style={s.bloco}><Text style={s.secao}>{t("PARA IR ALÉM")}</Text>{links.map(linhaDeLink)}</View>}
      {pregacoes.length > 0 && <View style={s.bloco}><Text style={s.secao}>{t("PREGAÇÕES DA CBRIO SOBRE ESTE LIVRO")}</Text>{pregacoes.map(linhaDeLink)}</View>}

      {valido && <Pressable style={({ pressed }) => [s.botao, pressed && s.apertado]} onPress={() => (params.seguir === "1" && router.canGoBack() ? router.back() : subirUmNivel())} accessibilityRole="button">
        <Text style={s.botaoTexto}>{params.seguir === "1" ? t("Começar a leitura") : t("Voltar")}</Text>
      </Pressable>}
    </ScrollView>
  </SafeAreaView>;
}

function Bloco({ bloco }: { bloco: BlocoTexto }) {
  if (bloco.tipo === "titulo") return <Text style={s.blocoTitulo}>{bloco.texto}</Text>;
  if (bloco.tipo === "paragrafo") return <Text style={s.blocoParagrafo}>{bloco.texto}</Text>;
  const recuo = bloco.tipo === "item" ? 0 : bloco.tipo === "subitem" ? 16 : 32;
  return <View style={[s.item, { marginLeft: recuo }]}><Text style={s.marcador}>{bloco.tipo === "item" ? "•" : "–"}</Text><Text style={s.itemTexto}>{bloco.texto}</Text></View>;
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: AMI.fundo },
  conteudo: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 36, gap: 14 },
  sobretitulo: { color: AMI.titulo, fontSize: 12, fontWeight: "800", letterSpacing: 1.6 },
  titulo: { color: AMI.texto, fontSize: 30, lineHeight: 36, fontWeight: "900" },
  paragrafo: { color: AMI.textoSuave, fontSize: 15, lineHeight: 22 },
  bloco: { gap: 8 },
  player: { borderRadius: 16, overflow: "hidden" },
  legenda: { color: AMI.textoSuave, fontSize: 13, lineHeight: 19 },
  cartao: { backgroundColor: AMI.cartao, borderRadius: 18, borderWidth: 1, borderColor: AMI.borda, padding: 16, gap: 10 },
  cabecalho: { flexDirection: "row", alignItems: "center", gap: 10 },
  cartaoTitulo: { color: AMI.texto, fontSize: 16, fontWeight: "800" },
  cartaoLegenda: { color: AMI.textoFraco, fontSize: 13, marginTop: 2 },
  blocoTitulo: { color: AMI.titulo, fontSize: 16, fontWeight: "800", marginTop: 10 },
  blocoParagrafo: { color: AMI.textoSuave, fontSize: 15, lineHeight: 23 },
  item: { flexDirection: "row", gap: 8 },
  marcador: { color: AMI.titulo, fontSize: 15, lineHeight: 22 },
  itemTexto: { flex: 1, color: AMI.textoSuave, fontSize: 15, lineHeight: 22 },
  secao: { color: AMI.botaoClaro, fontSize: 12, fontWeight: "800", letterSpacing: 1.2, marginTop: 6 },
  link: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: AMI.cartao, borderRadius: 14, borderWidth: 1, borderColor: AMI.borda, paddingHorizontal: 14, paddingVertical: 13 },
  linkTexto: { flex: 1, color: AMI.texto, fontSize: 14, lineHeight: 20, fontWeight: "600" },
  botao: { minHeight: 52, borderRadius: 26, backgroundColor: AMI.botao, alignItems: "center", justifyContent: "center", paddingHorizontal: 20, marginTop: 8 },
  botaoTexto: { color: AMI.textoBotao, fontSize: 16, fontWeight: "800" },
  botaoSecundario: { minHeight: 44, borderRadius: 22, borderWidth: 1, borderColor: AMI.borda, alignItems: "center", justifyContent: "center" },
  botaoSecundarioTexto: { color: AMI.texto, fontSize: 14, fontWeight: "700" },
  apertado: { opacity: .7 },
});
