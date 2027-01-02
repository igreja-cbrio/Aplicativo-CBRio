import { ScrollView } from "@/components/navigation/DockContent";
import { Text } from "@/components/devocional/TextoAmi";
import { useCallback, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useT } from "@/lib/i18n";
import { AMI } from "@/constants/amiTema";
import { LIVROS_BIBLIA } from "@/lib/bibliaLivre";
import { trackEvento } from "@/lib/telemetria";
import { carregarEstado, carregarJornada, lerFila, reenviarFila } from "@/lib/devocionalAmiApi";
import {
  conjuntoDeLidos, dataCurta, diaDaIgreja, estadoNaJornada, larguraDaBarra, marcosDaJornada, modulosDaRodada, partesDaData, proximaLeitura,
  quadradosDoModulo, referenciaDaNota, rotuloDoDia, type Capitulo, type EstadoAmi, type JornadaAmi, type MarcoAmi,
} from "@/lib/devocionalAmi";

/**
 * Devocional AMI · Minha jornada (02/01/2027). Desenho aprovado pelo Marcos em
 * 31/12/2026. Os números vêm prontos do servidor (`ami_jornada`); a próxima
 * leitura e "a igreja está em" saem do calendário, como no resto do devocional.
 *
 * ⚠️ Sem dias seguidos, sem ranking, sem vermelho, e a palavra que não existe
 * no devocional continua não existindo aqui.
 * ⚠️ "Comentários no mural" mostra 0 até a Fase 3 (decisão do Marcos, 01/01/2027).
 */
const nomeDoLivro = (livro: number) => LIVROS_BIBLIA[livro - 1]?.nome ?? "";
const capitulosDoLivro = (livro: number) => LIVROS_BIBLIA[livro - 1]?.capitulos ?? 0;
const milhar = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

export default function DevocionalAmiJornada() {
  const t = useT();
  const [estado, setEstado] = useState<EstadoAmi | null>(null), [jornada, setJornada] = useState<JornadaAmi | null>(null), [pendentes, setPendentes] = useState<Capitulo[]>([]);
  const [carregando, setCarregando] = useState(true), [erro, setErro] = useState(false), [semRede, setSemRede] = useState(false);
  const geracao = useRef(0);

  const carregar = useCallback(async () => {
    const g = ++geracao.current;
    setErro(false);
    try {
      await reenviarFila().catch(() => undefined);
      const [e, j, fila] = await Promise.all([carregarEstado(), carregarJornada(), lerFila()]);
      if (g !== geracao.current) return;
      setEstado(e.estado); setJornada(j.jornada); setSemRede(e.deCopia || j.deCopia); setPendentes(fila);
    } catch {
      if (g === geracao.current) setErro(true);
    } finally {
      if (g === geracao.current) setCarregando(false);
    }
  }, []);
  useFocusEffect(useCallback(() => { trackEvento("devocional_ami_jornada"); carregar(); }, [carregar]));

  const lidos = useMemo(() => conjuntoDeLidos(estado?.lidos ?? [], pendentes), [estado, pendentes]);
  const dias = estado?.dias ?? [], hoje = estado?.hoje ?? "";
  const igreja = useMemo(() => diaDaIgreja(dias, hoje), [dias, hoje]);
  const moduloDaIgreja = igreja?.modulo ?? dias[0]?.modulo ?? 1;
  const modulos = useMemo(() => modulosDaRodada(estado?.modulos ?? [], dias, lidos, hoje), [estado, dias, lidos, hoje]);
  const proxima = useMemo(() => proximaLeitura(dias.filter((d) => d.modulo === moduloDaIgreja), lidos, hoje), [dias, moduloDaIgreja, lidos, hoje]);
  const marcos = useMemo(() => (jornada ? marcosDaJornada(jornada, moduloDaIgreja, capitulosDoLivro) : []), [jornada, moduloDaIgreja]);

  const dataPorExtenso = (data: string) => { const p = partesDaData(data); return `${t(p.diaSemana)}, ${p.dia} ${t("de")} ${t(p.mes)}`; };
  const curta = (data: string | null) => { const d = dataCurta(data); return d ? `${d.dia} ${t(d.mes).slice(0, 3)}` : ""; };
  const nomeDoModulo = (id: number) => estado?.modulos.find((m) => m.id === id)?.nome ?? "";

  function textoDoEstado(m: (typeof modulos)[number]): string {
    const e = estadoNaJornada(m, dias, lidos, hoje);
    if (e.tipo === "concluido") return t("concluído");
    if (e.tipo === "em_breve") return t("em breve");
    if (e.tipo === "encerrado") return t("encerrado");
    return e.semana ? `${t("em andamento")} · ${t("semana")} ${e.semana}` : t("em andamento");
  }
  function tituloDoMarco(m: MarcoAmi): string {
    if (m.tipo === "primeiro_livro") return t("Primeiro livro concluído");
    if (m.tipo === "modulo") return nomeDoModulo(m.modulo);
    if (m.tipo === "novo_testamento") return t("Novo Testamento inteiro");
    return t("A Bíblia inteira");
  }
  function detalheDoMarco(m: MarcoAmi): string {
    if (m.tipo === "primeiro_livro") return m.feito && m.livro ? [nomeDoLivro(m.livro), curta(m.em)].filter(Boolean).join(" · ") : "";
    if (m.tipo === "modulo" && !m.feito) return m.faltam === 1 ? t("falta 1 livro") : `${t("faltam")} ${m.faltam} ${t("livros")}`;
    return m.feito ? curta(m.em) : "";
  }

  const ok = !carregando && !erro && !!estado?.ok && !!jornada;
  const j = jornada;
  const comecou = j?.comecou_em ? (() => { const p = partesDaData(j.comecou_em!); return `${t("começou em")} ${p.dia} ${t("de")} ${t(p.mes)}`; })() : "";

  return <SafeAreaView style={s.safe} edges={["left", "right"]}>
    <Stack.Screen options={{ headerShown: false }} />
    <ScrollView style={s.safe} contentContainerStyle={s.conteudo} refreshControl={<RefreshControl refreshing={false} onRefresh={carregar} tintColor={AMI.botao} />}>
      <Text style={s.sobretitulo}>{t("DEVOCIONAL AMI")}</Text>
      <View style={s.topo}>
        <Text style={s.titulo}>{t("Minha jornada")}</Text>
        <Text style={s.subtitulo}>{t("Tudo o que você já leu, anotou e comentou desde que começou.")}</Text>
      </View>

      {carregando && <ActivityIndicator color={AMI.botao} style={{ marginTop: 40 }} />}
      {!carregando && (erro || (estado && !estado.ok)) && <View style={s.cartao}>
        <Text style={s.cartaoTexto}>{t("Não foi possível carregar. Confira a internet e tente de novo.")}</Text>
        <Pressable style={s.botaoSecundario} onPress={() => { setCarregando(true); carregar(); }} accessibilityRole="button"><Text style={s.botaoSecundarioTexto}>{t("Tentar de novo")}</Text></Pressable>
      </View>}

      {ok && j && <>
        {semRede && <Text style={s.aviso}>{t("Sem internet agora. Mostrando o que estava guardado no aparelho.")}</Text>}
        {pendentes.length > 0 && <Text style={s.aviso}>{t("Sua leitura está guardada no aparelho e vai ser enviada quando a internet voltar.")}</Text>}

        <View style={s.cartao}>
          <View style={s.numeroLinha}>
            <Text style={s.numero}>{milhar(j.capitulos_lidos)}</Text>
            <Text style={s.numeroLegenda}>{t("de")} {milhar(j.capitulos_total)} {t("capítulos")}{"\n"}{t("da Bíblia")}</Text>
          </View>
          <View style={s.barra} accessibilityRole="progressbar" accessibilityLabel={`${j.capitulos_lidos} ${t("de")} ${j.capitulos_total} ${t("capítulos")}`}>
            <View style={[s.barraCheia, { width: `${larguraDaBarra(j.capitulos_lidos, j.capitulos_total)}%` }]} />
          </View>
          <Text style={s.resumo}>
            <Text style={s.resumoForte}>{j.livros_concluidos} {j.livros_concluidos === 1 ? t("livro concluído") : t("livros concluídos")}</Text>
            {` · ${j.livros_em_andamento} ${t("em andamento")}`}{comecou ? ` · ${comecou}` : ""}
          </Text>
        </View>

        <View style={s.cartaoForte}>
          {proxima.tipo === "ler" && <>
            <Text style={s.rotuloClaro}>{t("SUA PRÓXIMA LEITURA")}</Text>
            <Text style={s.leitura}>{rotuloDoDia(proxima.dia, nomeDoLivro)}</Text>
            {igreja && <Text style={s.leituraLegenda}>{t("A igreja está em")} {rotuloDoDia(igreja, nomeDoLivro)}.</Text>}
            <Pressable style={({ pressed }) => [s.botao, pressed && s.apertado]} accessibilityRole="button"
              onPress={() => router.navigate({ pathname: "/devocional-ami-leitura", params: { data: proxima.dia.data } } as any)}>
              <Text style={s.botaoTexto}>{t("Continuar de onde parei")}</Text>
            </Pressable>
          </>}
          {proxima.tipo === "em_dia" && <>
            <Text style={s.rotuloClaro}>{t("LEITURA EM DIA")}</Text>
            <Text style={s.leitura}>{t("Você leu tudo o que abriu até hoje.")}</Text>
            {igreja && <Text style={s.leituraLegenda}>{t("A igreja está em")} {rotuloDoDia(igreja, nomeDoLivro)}.</Text>}
            {proxima.proximoDia && <Text style={s.leituraLegenda}>{t("A próxima leitura abre")} {dataPorExtenso(proxima.proximoDia.data)}.</Text>}
          </>}
          {proxima.tipo === "antes_do_inicio" && <>
            <Text style={s.rotuloClaro}>{t("SUA PRÓXIMA LEITURA")}</Text>
            <Text style={s.leitura}>{proxima.primeiroDia ? rotuloDoDia(proxima.primeiroDia, nomeDoLivro) : t("Em breve")}</Text>
            {proxima.primeiroDia && <Text style={s.leituraLegenda}>{t("A primeira leitura abre")} {dataPorExtenso(proxima.primeiroDia.data)}.</Text>}
          </>}
        </View>

        <View style={s.secao}>
          <Text style={s.rotulo}>{t("OS 66 LIVROS")}</Text>
          {modulos.map((m) => {
            const quadrados = quadradosDoModulo(m.id, j.livros, capitulosDoLivro);
            const lidosDoModulo = quadrados.filter((q) => q.estado === "lido").length;
            return <View key={m.id} style={s.modulo}>
              <View style={s.moduloLinha}>
                <Text style={s.moduloNome}>{m.nome}</Text>
                <Text style={[s.moduloEstado, m.situacao === "em_breve" && !m.concluido && s.moduloEstadoFraco]}>{textoDoEstado(m)}</Text>
              </View>
              <View style={s.quadrados} accessible accessibilityLabel={`${m.nome}: ${lidosDoModulo} ${t("de")} ${quadrados.length} ${t("livros")}`}>
                {quadrados.map((q) => <View key={q.livro} style={[s.quadrado, q.estado === "lido" && s.quadradoLido]}>
                  {q.estado === "andamento" && <View style={s.quadradoMeio} />}
                </View>)}
              </View>
            </View>;
          })}
        </View>

        <View style={s.secao}>
          <Text style={s.rotulo}>{t("SUA PARTICIPAÇÃO")}</Text>
          <View style={s.grade}>
            <Quadro numero={j.dias_de_leitura} legenda={t("dias de leitura")} />
            <Quadro numero={j.anotacoes} legenda={t("anotações")} />
            <Quadro numero={j.versiculos_marcados} legenda={t("versículos marcados")} />
            <Quadro numero={j.comentarios} legenda={t("comentários no mural")} />
          </View>
        </View>

        <View style={s.secaoJunta}>
          <Text style={[s.rotulo, { marginBottom: 4 }]}>{t("MARCOS")}</Text>
          {marcos.map((m) => <View key={m.tipo} style={s.marco}>
            {m.feito
              ? <View style={s.marcoFeito}><Ionicons name="checkmark" size={18} color={AMI.textoBotao} /></View>
              : <View style={s.marcoAberto} />}
            <Text style={[s.marcoTitulo, m.feito && s.marcoTituloFeito]}>{tituloDoMarco(m)}</Text>
            {!!detalheDoMarco(m) && <Text style={[s.marcoDetalhe, !m.feito && s.marcoDetalheFraco]}>{detalheDoMarco(m)}</Text>}
          </View>)}
        </View>

        <View style={s.secao}>
          <Text style={s.rotulo}>{t("VOCÊ ESCREVEU")}</Text>
          <View style={s.cartao}>
            {j.ultima_nota ? <>
              <Text style={s.notaCabecalho}>{`${referenciaDaNota(nomeDoLivro(j.ultima_nota.livro), j.ultima_nota.capitulo, j.ultima_nota.versiculos)} · ${(() => { const p = partesDaData(j.ultima_nota!.dia); return `${p.dia} ${t("de")} ${t(p.mes)}`; })()}`.toUpperCase()}</Text>
              <Text style={s.notaTexto} numberOfLines={8}>{j.ultima_nota.texto}</Text>
            </> : <Text style={s.cartaoTexto}>{t("Suas anotações aparecem aqui. Durante a leitura, toque num versículo para marcar ou anotar.")}</Text>}
            <Pressable onPress={() => router.navigate("/devocional-ami-caderno" as any)} hitSlop={8} accessibilityRole="button">
              <Text style={s.link}>{t("Ver meu caderno")}</Text>
            </Pressable>
          </View>
        </View>
      </>}
    </ScrollView>
  </SafeAreaView>;
}

function Quadro({ numero, legenda }: { numero: number; legenda: string }) {
  return <View style={s.quadro}><Text style={s.quadroNumero}>{milhar(numero)}</Text><Text style={s.quadroLegenda}>{legenda}</Text></View>;
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: AMI.fundo },
  conteudo: { paddingHorizontal: 18, paddingTop: 18, paddingBottom: 36, gap: 22 },
  sobretitulo: { color: "#A9BDC3", fontSize: 12, fontWeight: "600", letterSpacing: 1.4 },
  topo: { gap: 6, marginTop: -8 },
  titulo: { color: AMI.titulo, fontSize: 27, lineHeight: 33, fontWeight: "600", letterSpacing: -0.5 },
  subtitulo: { color: "#C9DADF", fontSize: 14, lineHeight: 20 },
  aviso: { color: AMI.botaoClaro, fontSize: 13, lineHeight: 19 },
  cartao: { backgroundColor: AMI.cartao, borderRadius: 16, borderWidth: 1, borderColor: AMI.borda, padding: 18, gap: 12 },
  cartaoTexto: { color: "#C9DADF", fontSize: 14, lineHeight: 21 },
  numeroLinha: { flexDirection: "row", alignItems: "flex-end", gap: 10 },
  numero: { color: AMI.texto, fontSize: 56, lineHeight: 62, fontWeight: "700", letterSpacing: -2 },
  numeroLegenda: { color: "#C9DADF", fontSize: 14, lineHeight: 19, paddingBottom: 8 },
  barra: { height: 8, borderRadius: 4, backgroundColor: "#1B343C", overflow: "hidden" },
  barraCheia: { height: 8, borderRadius: 4, backgroundColor: AMI.botaoClaro },
  resumo: { color: "#C9DADF", fontSize: 13, lineHeight: 19 },
  resumoForte: { color: AMI.texto, fontWeight: "600" },
  cartaoForte: { backgroundColor: AMI.cartaoForte, borderRadius: 16, padding: 16, gap: 6 },
  rotuloClaro: { color: "#E4F3F7", fontSize: 12, fontWeight: "600", letterSpacing: 1.4 },
  leitura: { color: AMI.texto, fontSize: 22, lineHeight: 28, fontWeight: "700", letterSpacing: -0.5 },
  leituraLegenda: { color: AMI.texto, fontSize: 13, lineHeight: 19 },
  botao: { minHeight: 46, borderRadius: 11, backgroundColor: AMI.botaoClaro, alignItems: "center", justifyContent: "center", paddingHorizontal: 16, marginTop: 8 },
  botaoTexto: { color: AMI.textoBotao, fontSize: 14, fontWeight: "700" },
  botaoSecundario: { minHeight: 44, borderRadius: 22, borderWidth: 1, borderColor: AMI.borda, alignItems: "center", justifyContent: "center" },
  botaoSecundarioTexto: { color: AMI.texto, fontSize: 14, fontWeight: "700" },
  apertado: { opacity: .7 },
  secao: { gap: 14 },
  secaoJunta: { gap: 8 },
  rotulo: { color: "#A9BDC3", fontSize: 12, fontWeight: "600", letterSpacing: 1.4 },
  modulo: { gap: 8 },
  moduloLinha: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  moduloNome: { flex: 1, color: AMI.texto, fontSize: 14, fontWeight: "600" },
  moduloEstado: { color: AMI.botaoClaro, fontSize: 12, fontWeight: "500" },
  moduloEstadoFraco: { color: "#A9BDC3" },
  quadrados: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  quadrado: { width: 22, height: 22, borderRadius: 5, backgroundColor: "#35606D", overflow: "hidden" },
  quadradoLido: { backgroundColor: AMI.botaoClaro },
  quadradoMeio: { width: "55%", height: "100%", backgroundColor: AMI.botaoClaro },
  grade: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  quadro: { flexBasis: "47%", flexGrow: 1, backgroundColor: AMI.cartao, borderRadius: 13, borderWidth: 1, borderColor: AMI.borda, padding: 14 },
  quadroNumero: { color: AMI.texto, fontSize: 26, lineHeight: 32, fontWeight: "700" },
  quadroLegenda: { color: "#C9DADF", fontSize: 12, lineHeight: 17 },
  marco: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 },
  marcoFeito: { width: 28, height: 28, borderRadius: 14, backgroundColor: AMI.botaoClaro, alignItems: "center", justifyContent: "center" },
  marcoAberto: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: "#5F8A97" },
  marcoTitulo: { flex: 1, color: "#C9DADF", fontSize: 14 },
  marcoTituloFeito: { color: AMI.texto, fontWeight: "600" },
  marcoDetalhe: { color: "#C9DADF", fontSize: 12 },
  marcoDetalheFraco: { color: "#A9BDC3" },
  notaCabecalho: { color: "#A9BDC3", fontSize: 12, fontWeight: "600", letterSpacing: 1.2 },
  notaTexto: { color: AMI.texto, fontSize: 14, lineHeight: 21 },
  link: { color: AMI.botaoClaro, fontSize: 13, fontWeight: "600", paddingTop: 4 },
});
