import { ScrollView } from "@/components/navigation/DockContent";
import { Text } from "@/components/devocional/TextoAmi";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useT } from "@/lib/i18n";
import { AMI } from "@/constants/amiTema";
import { LIVROS_BIBLIA } from "@/lib/bibliaLivre";
import { trackEvento } from "@/lib/telemetria";
import { guardarLivros } from "@/lib/bibliaAmiCopia";
import { carregarEstado, desfazerDia, lerFila, marcarPapel, participar, reenviarFila } from "@/lib/devocionalAmiApi";
import {
  conjuntoDeLidos, diaDaIgreja, livrosParaGuardar, marcadosHojeNoDia, modulosDaRodada, partesDaData, proximaLeitura, rotuloDoDia, semanasDoModulo,
  type Capitulo, type DiaAmi, type EstadoAmi,
} from "@/lib/devocionalAmi";

/**
 * Devocional AMI · entrada (31/12/2026). Quem ainda não participa vê a
 * apresentação e o botão; quem participa vê o módulo que a igreja está lendo,
 * com a PRÓXIMA leitura dela. Sem data de cobrança, sem total, sem minutos, e a
 * palavra que não existe aqui continua não existindo.
 */
const nomeDoLivro = (livro: number) => LIVROS_BIBLIA[livro - 1]?.nome ?? "";

export default function DevocionalAmi() {
  const t = useT();
  const [estado, setEstado] = useState<EstadoAmi | null>(null), [pendentes, setPendentes] = useState<Capitulo[]>([]);
  const [carregando, setCarregando] = useState(true), [erro, setErro] = useState(false), [semRede, setSemRede] = useState(false);
  const [ocupado, setOcupado] = useState(false), [aviso, setAviso] = useState(""), [semanasAbertas, setSemanasAbertas] = useState(false);
  // Fase 3: depois de marcar a leitura no papel, o convite para comentar no mural daquele módulo.
  const [convite, setConvite] = useState<number | null>(null);
  // null = a tela de escolha do módulo; número = dentro daquele módulo.
  const [moduloEscolhido, setModuloEscolhido] = useState<number | null>(null);
  const geracao = useRef(0);

  const carregar = useCallback(async () => {
    const g = ++geracao.current;
    setErro(false);
    try {
      // Primeiro manda o que ficou no aparelho; depois lê o estado já com isso.
      await reenviarFila().catch(() => undefined);
      const [r, fila] = await Promise.all([carregarEstado(), lerFila()]);
      if (g !== geracao.current) return;
      setEstado(r.estado); setSemRede(r.deCopia); setPendentes(fila);
    } catch {
      if (g === geracao.current) setErro(true);
    } finally {
      if (g === geracao.current) setCarregando(false);
    }
  }, []);
  useFocusEffect(useCallback(() => { carregar(); }, [carregar]));

  const lidos = useMemo(() => conjuntoDeLidos(estado?.lidos ?? [], pendentes), [estado, pendentes]);
  const dias = estado?.dias ?? [], hoje = estado?.hoje ?? "";
  const igreja = useMemo(() => diaDaIgreja(dias, hoje), [dias, hoje]);
  const moduloDaIgreja = igreja?.modulo ?? dias[0]?.modulo ?? 1;
  const moduloAtual = moduloEscolhido ?? moduloDaIgreja;
  const modulos = useMemo(() => modulosDaRodada(estado?.modulos ?? [], dias, lidos, hoje), [estado, dias, lidos, hoje]);
  const proximaDaIgreja = useMemo(() => proximaLeitura(dias.filter((d) => d.modulo === moduloDaIgreja), lidos, hoje), [dias, moduloDaIgreja, lidos, hoje]);
  const doModulo = useMemo(() => dias.filter((d) => d.modulo === moduloAtual), [dias, moduloAtual]);
  const proxima = useMemo(() => proximaLeitura(doModulo, lidos, hoje), [doModulo, lidos, hoje]);
  const semanas = useMemo(() => semanasDoModulo(dias, moduloAtual, lidos, hoje), [dias, moduloAtual, lidos, hoje]);
  const semanaDaPessoa = semanas.find((s) => s.daPessoa) ?? semanas.find((s) => s.daIgreja) ?? semanas[0];
  const nomeDoModulo = estado?.modulos.find((m) => m.id === moduloAtual)?.nome ?? "";

  // Fase 2: guarda no aparelho o texto dos próximos dias, para a leitura abrir sem internet.
  const paraGuardar = useMemo(() => (estado?.ok && estado.inscrito ? livrosParaGuardar(dias, moduloAtual, lidos, hoje) : []).join(","), [estado, dias, moduloAtual, lidos, hoje]);
  useEffect(() => { if (paraGuardar) guardarLivros(paraGuardar.split(",").map(Number)); }, [paraGuardar]);

  async function entrar() {
    if (ocupado) return;
    setOcupado(true); setAviso("");
    try { await participar(); trackEvento("devocional_ami_participar"); await carregar(); }
    catch { setAviso(t("Não deu para registrar agora. Confira a internet e toque de novo.")); }
    finally { setOcupado(false); }
  }
  function ler(dia: DiaAmi) { router.navigate({ pathname: "/devocional-ami-leitura", params: { data: dia.data } } as any); }
  async function papel(dia: DiaAmi) {
    if (ocupado) return;
    setOcupado(true); setAviso(""); setConvite(null);
    try {
      const r = await marcarPapel(dia.data);
      if (!r.ok) setAviso(t("Essa leitura ainda não abriu."));
      else { trackEvento("devocional_ami_papel"); setAviso(t("Leitura marcada. Se foi engano, dá para desfazer até o fim do dia.")); setConvite(dia.modulo); }
      await carregar();
    } catch { setAviso(t("Não deu para marcar agora. Confira a internet e toque de novo.")); }
    finally { setOcupado(false); }
  }
  async function desfazer(dia: DiaAmi) {
    if (ocupado) return;
    setOcupado(true); setAviso(""); setConvite(null);
    try { await desfazerDia(dia.data); setAviso(t("Marcação desfeita.")); await carregar(); }
    catch { setAviso(t("Não deu para desfazer agora. Confira a internet e toque de novo.")); }
    finally { setOcupado(false); }
  }
  const dataPorExtenso = (data: string) => { const p = partesDaData(data); return `${t(p.diaSemana)}, ${p.dia} ${t("de")} ${t(p.mes)}`; };

  return <SafeAreaView style={s.safe} edges={["left", "right"]}>
    <Stack.Screen options={{ headerShown: false }} />
    <ScrollView style={s.safe} contentContainerStyle={s.conteudo} refreshControl={<RefreshControl refreshing={false} onRefresh={carregar} tintColor={AMI.botao} />}>
      <Text style={s.sobretitulo}>{t("DEVOCIONAL AMI")}</Text>
      <Text style={s.titulo}>{t("Fazer a Bíblia conhecida")}</Text>

      {carregando && <ActivityIndicator color={AMI.botao} style={{ marginTop: 40 }} />}
      {!carregando && erro && <View style={s.cartao}>
        <Text style={s.cartaoTexto}>{t("Não foi possível carregar. Confira a internet e tente de novo.")}</Text>
        <Pressable style={s.botaoSecundario} onPress={() => { setCarregando(true); carregar(); }}><Text style={s.botaoSecundarioTexto}>{t("Tentar de novo")}</Text></Pressable>
      </View>}
      {!carregando && !erro && estado && !estado.ok && <View style={s.cartao}><Text style={s.cartaoTexto}>{t("O devocional ainda não está aberto. Volte em breve.")}</Text></View>}

      {!carregando && !erro && estado?.ok && !estado.inscrito && <>
        <Text style={s.paragrafo}>{t("Vamos ler a Bíblia inteira juntos, de janeiro a junho. Um trecho por dia, de segunda a sexta, no ritmo da igreja.")}</Text>
        <View style={s.cartao}>
          <Linha icone="book-outline" texto={t("A leitura do dia abre aqui, pronta para ler.")} />
          <Linha icone="refresh-outline" texto={t("Perdeu um dia? É só continuar de onde parou.")} />
          <Linha icone="play-circle-outline" texto={t("A cada livro novo, um vídeo e um resumo para entender o que vem.")} />
        </View>
        <Pressable style={({ pressed }) => [s.botao, (pressed || ocupado) && s.apertado]} onPress={entrar} disabled={ocupado} accessibilityRole="button">
          {ocupado ? <ActivityIndicator color={AMI.textoBotao} /> : <Text style={s.botaoTexto}>{t("Participar da devocional")}</Text>}
        </Pressable>
        {!!aviso && <Text style={s.aviso}>{aviso}</Text>}
      </>}

      {!carregando && !erro && estado?.ok && estado.inscrito && moduloEscolhido === null && <>
        <Text style={s.paragrafo}>{t("São 6 módulos, um por mês. Escolha por onde ler.")}</Text>
        {semRede && <Text style={s.aviso}>{t("Sem internet agora. Mostrando o que estava guardado no aparelho.")}</Text>}
        {pendentes.length > 0 && <Text style={s.aviso}>{t("Sua leitura está guardada no aparelho e vai ser enviada quando a internet voltar.")}</Text>}
        {modulos.map((m) => {
          const daVez = m.situacao === "atual";
          return <Pressable key={m.id} style={({ pressed }) => [daVez ? s.moduloDaVez : s.moduloCartao, !m.aberto && s.moduloFechado, pressed && m.aberto && s.apertado]} disabled={!m.aberto}
            onPress={() => { setSemanasAbertas(false); setAviso(""); setModuloEscolhido(m.id); }} accessibilityRole="button" accessibilityState={{ disabled: !m.aberto }}>
            <View style={[s.moduloNumero, daVez && s.moduloNumeroDaVez]}><Text style={[s.moduloNumeroTexto, daVez && s.moduloNumeroTextoDaVez]}>{m.id}</Text></View>
            <View style={s.moduloMeio}>
              <Text style={s.moduloNome}>{m.nome}</Text>
              <Text style={daVez ? s.moduloLegendaDaVez : s.moduloLegenda}>{daVez ? t("A igreja está lendo este módulo") : m.situacao === "encerrado" ? t("Encerrado") : t("Em breve")}</Text>
              {daVez && proximaDaIgreja.tipo === "ler" && <Text style={s.moduloProxima}>{t("Sua próxima leitura")}: {rotuloDoDia(proximaDaIgreja.dia, nomeDoLivro)}</Text>}
              {m.concluido && <Text style={s.moduloProxima}>{t("Você leu este módulo inteiro")}</Text>}
            </View>
            <Ionicons name={m.concluido ? "checkmark-circle" : m.aberto ? "chevron-forward" : "lock-closed-outline"} size={m.concluido ? 22 : 18} color={m.concluido ? AMI.botao : daVez ? AMI.texto : AMI.textoFraco} />
          </Pressable>;
        })}
        <Atalhos t={t} />
      </>}

      {!carregando && !erro && estado?.ok && estado.inscrito && moduloEscolhido !== null && <>
        <Pressable style={s.voltarModulos} onPress={() => { setModuloEscolhido(null); setSemanasAbertas(false); setAviso(""); setConvite(null); }} hitSlop={10} accessibilityRole="button">
          <Ionicons name="chevron-back" size={16} color={AMI.botao} /><Text style={s.verSemanas}>{t("Módulos")}</Text>
        </Pressable>
        <Text style={s.modulo}>{nomeDoModulo}</Text>
        {semRede && <Text style={s.aviso}>{t("Sem internet agora. Mostrando o que estava guardado no aparelho.")}</Text>}
        {pendentes.length > 0 && <Text style={s.aviso}>{t("Sua leitura está guardada no aparelho e vai ser enviada quando a internet voltar.")}</Text>}

        <View style={s.cartaoForte}>
          {proxima.tipo === "ler" && <>
            <Text style={s.rotulo}>{t("SUA PRÓXIMA LEITURA")}</Text>
            <Text style={s.leitura}>{rotuloDoDia(proxima.dia, nomeDoLivro)}</Text>
            {proxima.lidosNoDia > 0 && <Text style={s.leituraLegenda}>{t("Continua em")} {nomeDoLivro(proxima.capitulo.livro)} {proxima.capitulo.capitulo}</Text>}
            <Pressable style={({ pressed }) => [s.botao, pressed && s.apertado]} onPress={() => ler(proxima.dia)} accessibilityRole="button">
              <Text style={s.botaoTexto}>{proxima.lidosNoDia > 0 ? t("Continuar a leitura") : t("Ler agora")}</Text>
            </Pressable>
            <Pressable style={({ pressed }) => [s.botaoPapel, (pressed || ocupado) && s.apertado]} onPress={() => papel(proxima.dia)} disabled={ocupado} accessibilityRole="button">
              <Text style={s.botaoPapelTexto}>{t("Li na Bíblia de papel")}</Text>
            </Pressable>
          </>}
          {proxima.tipo === "em_dia" && <>
            <Text style={s.rotulo}>{t("LEITURA EM DIA")}</Text>
            <Text style={s.leitura}>{t("Você leu tudo o que abriu até hoje.")}</Text>
            {proxima.proximoDia && <Text style={s.leituraLegenda}>{t("A próxima leitura abre")} {dataPorExtenso(proxima.proximoDia.data)}.</Text>}
          </>}
          {proxima.tipo === "antes_do_inicio" && <>
            <Text style={s.rotulo}>{t("VOCÊ ESTÁ DENTRO")}</Text>
            <Text style={s.leitura}>{proxima.primeiroDia ? rotuloDoDia(proxima.primeiroDia, nomeDoLivro) : t("Em breve")}</Text>
            {proxima.primeiroDia && <Text style={s.leituraLegenda}>{t("A primeira leitura abre")} {dataPorExtenso(proxima.primeiroDia.data)}.</Text>}
          </>}
        </View>
        {!!aviso && <Text style={s.aviso}>{aviso}</Text>}
        {convite !== null && <View style={s.convite}>
          <Text style={s.conviteTexto}>{t("O que essa leitura falou com você? Conte no mural do devocional.")}</Text>
          <Pressable style={({ pressed }) => [s.conviteBotao, pressed && s.apertado]} accessibilityRole="button"
            onPress={() => { const m = convite; setConvite(null); router.navigate({ pathname: "/devocional-ami-mural", params: { modulo: String(m), escrever: "1" } } as any); }}>
            <Text style={s.conviteBotaoTexto}>{t("Comentar no mural")}</Text>
          </Pressable>
        </View>}
        <Atalhos t={t} modulo={moduloAtual} />

        {igreja && igreja.modulo === moduloAtual && <Pressable style={({ pressed }) => [s.igreja, pressed && s.apertado]} onPress={() => setSemanasAbertas(true)} accessibilityRole="button">
          <Ionicons name="people-outline" size={19} color={AMI.titulo} />
          <Text style={s.igrejaTexto}>{t("A igreja está em")} <Text style={s.igrejaForte}>{rotuloDoDia(igreja, nomeDoLivro)}</Text></Text>
          <Ionicons name="chevron-forward" size={16} color={AMI.textoFraco} />
        </Pressable>}

        {semanaDaPessoa && !semanasAbertas && <Pressable style={({ pressed }) => [s.cartao, pressed && s.apertado]} onPress={() => setSemanasAbertas(true)} accessibilityRole="button">
          <View style={s.cabecalhoSemana}><Text style={s.rotulo}>{t("SUA SEMANA")}</Text><Text style={s.verSemanas}>{t("Ver semanas")}</Text></View>
          <View style={s.bolinhas}>{semanaDaPessoa.dias.map((d) => <View key={d.dia.data} style={s.bolinhaCaixa}>
            <View style={[s.bolinha, d.completo && s.bolinhaCheia, !d.completo && d.lidos > 0 && s.bolinhaMeio, !d.aberto && s.bolinhaFechada]}>{d.completo && <Ionicons name="checkmark" size={15} color={AMI.textoBotao} />}</View>
            <Text style={s.bolinhaTexto}>{t(partesDaData(d.dia.data).diaSemana).slice(0, 3)}</Text>
          </View>)}</View>
        </Pressable>}

        {semanasAbertas && <View style={s.cartao}>
          <View style={s.cabecalhoSemana}><Text style={s.rotulo}>{t("SEMANAS DESTE MÓDULO")}</Text><Pressable onPress={() => setSemanasAbertas(false)} hitSlop={10}><Text style={s.verSemanas}>{t("Fechar")}</Text></Pressable></View>
          {semanas.map((sem, i) => <View key={sem.inicio} style={[s.semana, sem.daPessoa && s.semanaDaPessoa]}>
            <Text style={s.semanaTitulo}>{t("Semana")} {i + 1}{sem.daPessoa ? ` · ${t("você está aqui")}` : sem.daIgreja ? ` · ${t("a igreja está aqui")}` : ""}</Text>
            {sem.dias.map((d) => {
              const desfaz = marcadosHojeNoDia(d.dia, estado.lidos, estado.dia_real) > 0;
              return <View key={d.dia.data} style={s.diaLinha}>
                <Pressable style={s.diaToque} disabled={!d.aberto} onPress={() => ler(d.dia)} accessibilityRole="button">
                  <Ionicons name={d.completo ? "checkmark-circle" : d.aberto ? "ellipse-outline" : "lock-closed-outline"} size={19} color={d.completo ? AMI.botao : AMI.textoFraco} />
                  <Text style={[s.diaTexto, !d.aberto && s.diaFechado]}>{rotuloDoDia(d.dia, nomeDoLivro)}</Text>
                  {d.aberto && !d.completo && d.lidos > 0 && <Text style={s.diaParcial}>{d.lidos}/{d.total}</Text>}
                </Pressable>
                {desfaz && <Pressable onPress={() => desfazer(d.dia)} disabled={ocupado} hitSlop={8}><Text style={s.desfazer}>{t("Desfazer")}</Text></Pressable>}
                {d.aberto && !d.completo && !desfaz && <Pressable onPress={() => papel(d.dia)} disabled={ocupado} hitSlop={8}><Text style={s.desfazer}>{t("Li no papel")}</Text></Pressable>}
              </View>;
            })}
          </View>)}
        </View>}

        {estado.livros_com_pagina.filter((l) => doModulo.some((d) => d.data <= hoje && d.trechos.some((x) => x.livro === l))).map((l) =>
          <Pressable key={l} style={({ pressed }) => [s.igreja, pressed && s.apertado]} onPress={() => router.navigate({ pathname: "/devocional-ami-livro", params: { livro: String(l) } } as any)} accessibilityRole="button">
            <Ionicons name="play-circle-outline" size={19} color={AMI.titulo} />
            <Text style={s.igrejaTexto}>{t("Sobre o livro de")} <Text style={s.igrejaForte}>{nomeDoLivro(l)}</Text></Text>
            <Ionicons name="chevron-forward" size={16} color={AMI.textoFraco} />
          </Pressable>)}
      </>}
    </ScrollView>
  </SafeAreaView>;
}

/** As portas do devocional: jornada, biblioteca, caderno (Fase 2) e o mural (Fase 3). */
function Atalhos({ t, modulo }: { t: (chave: string) => string; modulo?: number }) {
  const params = modulo ? { modulo: String(modulo) } : undefined;
  const itens: { icone: keyof typeof Ionicons.glyphMap; texto: string; rota: string; comModulo: boolean }[] = [
    { icone: "map-outline", texto: t("Minha jornada"), rota: "/devocional-ami-jornada", comModulo: false },
    { icone: "library-outline", texto: t("Biblioteca"), rota: "/devocional-ami-biblioteca", comModulo: true },
    { icone: "create-outline", texto: t("Meu caderno"), rota: "/devocional-ami-caderno", comModulo: true },
    { icone: "chatbubbles-outline", texto: t("Mural do devocional"), rota: "/devocional-ami-mural", comModulo: true },
  ];
  return <View style={s.atalhos}>{itens.map((i) => <Pressable key={i.rota} style={({ pressed }) => [s.atalho, pressed && s.apertado]} accessibilityRole="button"
    onPress={() => router.navigate((i.comModulo && params ? { pathname: i.rota, params } : i.rota) as any)}>
    <Ionicons name={i.icone} size={20} color={AMI.titulo} />
    <Text style={s.atalhoTexto} numberOfLines={2}>{i.texto}</Text>
  </Pressable>)}</View>;
}

function Linha({ icone, texto }: { icone: keyof typeof Ionicons.glyphMap; texto: string }) {
  return <View style={s.linha}><Ionicons name={icone} size={20} color={AMI.titulo} /><Text style={s.linhaTexto}>{texto}</Text></View>;
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: AMI.fundo },
  conteudo: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 36, gap: 12 },
  sobretitulo: { color: AMI.titulo, fontSize: 12, fontWeight: "800", letterSpacing: 1.6 },
  titulo: { color: AMI.texto, fontSize: 27, lineHeight: 33, fontWeight: "900" },
  modulo: { color: AMI.titulo, fontSize: 17, fontWeight: "800", marginTop: 2 },
  moduloCartao: { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: AMI.cartao, borderRadius: 18, borderWidth: 1, borderColor: AMI.borda, padding: 16 },
  moduloDaVez: { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: AMI.cartaoForte, borderRadius: 20, padding: 18 },
  moduloFechado: { opacity: .6 },
  moduloNumero: { width: 38, height: 38, borderRadius: 19, borderWidth: 1.5, borderColor: AMI.borda, alignItems: "center", justifyContent: "center" },
  moduloNumeroDaVez: { backgroundColor: AMI.botao, borderColor: AMI.botao },
  moduloNumeroTexto: { color: AMI.textoSuave, fontSize: 16, fontWeight: "800" },
  moduloNumeroTextoDaVez: { color: AMI.textoBotao },
  moduloMeio: { flex: 1, gap: 3 },
  moduloNome: { color: AMI.texto, fontSize: 17, fontWeight: "800" },
  moduloLegenda: { color: AMI.textoFraco, fontSize: 13 },
  moduloLegendaDaVez: { color: AMI.botaoClaro, fontSize: 13, fontWeight: "700" },
  moduloProxima: { color: AMI.textoSuave, fontSize: 13, lineHeight: 18 },
  voltarModulos: { flexDirection: "row", alignItems: "center", gap: 2, alignSelf: "flex-start", marginTop: 2 },
  paragrafo: { color: AMI.textoSuave, fontSize: 16, lineHeight: 24, marginTop: 4 },
  cartao: { backgroundColor: AMI.cartao, borderRadius: 18, borderWidth: 1, borderColor: AMI.borda, padding: 16, gap: 12 },
  cartaoForte: { backgroundColor: AMI.cartaoForte, borderRadius: 20, padding: 18, gap: 10 },
  cartaoTexto: { color: AMI.textoSuave, fontSize: 15, lineHeight: 22 },
  rotulo: { color: AMI.botaoClaro, fontSize: 12, fontWeight: "800", letterSpacing: 1.2 },
  leitura: { color: AMI.texto, fontSize: 24, lineHeight: 30, fontWeight: "900" },
  leituraLegenda: { color: AMI.textoSuave, fontSize: 14, lineHeight: 20 },
  botao: { minHeight: 52, borderRadius: 26, backgroundColor: AMI.botao, alignItems: "center", justifyContent: "center", paddingHorizontal: 20, marginTop: 6 },
  botaoTexto: { color: AMI.textoBotao, fontSize: 16, fontWeight: "800" },
  botaoPapel: { minHeight: 46, borderRadius: 23, borderWidth: 1, borderColor: "rgba(255,255,255,.45)", alignItems: "center", justifyContent: "center", paddingHorizontal: 20 },
  botaoPapelTexto: { color: AMI.texto, fontSize: 14, fontWeight: "700" },
  botaoSecundario: { minHeight: 44, borderRadius: 22, borderWidth: 1, borderColor: AMI.borda, alignItems: "center", justifyContent: "center" },
  botaoSecundarioTexto: { color: AMI.texto, fontSize: 14, fontWeight: "700" },
  apertado: { opacity: .7 },
  aviso: { color: AMI.botaoClaro, fontSize: 13, lineHeight: 19 },
  atalhos: { flexDirection: "row", gap: 6 },
  convite: { backgroundColor: AMI.cartao, borderRadius: 16, borderWidth: 1, borderColor: AMI.borda, padding: 14, gap: 10 },
  conviteTexto: { color: AMI.texto, fontSize: 14, lineHeight: 20 },
  conviteBotao: { alignSelf: "flex-start", minHeight: 40, borderRadius: 20, paddingHorizontal: 16, backgroundColor: AMI.botaoClaro, alignItems: "center", justifyContent: "center" },
  conviteBotaoTexto: { color: AMI.textoBotao, fontSize: 14, fontWeight: "700" },
  atalho: { flex: 1, minHeight: 72, borderRadius: 16, borderWidth: 1, borderColor: AMI.borda, backgroundColor: AMI.cartao, alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 6, paddingVertical: 10 },
  atalhoTexto: { color: AMI.texto, fontSize: 12, lineHeight: 15, fontWeight: "600", textAlign: "center" },
  linha: { flexDirection: "row", alignItems: "center", gap: 12 },
  linhaTexto: { flex: 1, color: AMI.textoSuave, fontSize: 15, lineHeight: 21 },
  igreja: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: AMI.cartao, borderRadius: 16, borderWidth: 1, borderColor: AMI.borda, paddingHorizontal: 14, paddingVertical: 14 },
  igrejaTexto: { flex: 1, color: AMI.textoSuave, fontSize: 14, lineHeight: 20 },
  igrejaForte: { color: AMI.texto, fontWeight: "800" },
  cabecalhoSemana: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  verSemanas: { color: AMI.botao, fontSize: 13, fontWeight: "800" },
  bolinhas: { flexDirection: "row", justifyContent: "space-between" },
  bolinhaCaixa: { alignItems: "center", gap: 6, flex: 1 },
  bolinha: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: AMI.borda, alignItems: "center", justifyContent: "center" },
  bolinhaCheia: { backgroundColor: AMI.botao, borderColor: AMI.botao },
  bolinhaMeio: { borderColor: AMI.botao },
  bolinhaFechada: { opacity: .45 },
  bolinhaTexto: { color: AMI.textoFraco, fontSize: 12, fontWeight: "700" },
  semana: { gap: 8, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: AMI.borda },
  semanaDaPessoa: { borderTopColor: AMI.botao, borderTopWidth: 2 },
  semanaTitulo: { color: AMI.texto, fontSize: 14, fontWeight: "800" },
  diaLinha: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 36 },
  diaToque: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  diaTexto: { flexShrink: 1, color: AMI.textoSuave, fontSize: 15 },
  diaFechado: { color: AMI.textoFraco },
  diaParcial: { color: AMI.textoFraco, fontSize: 12, fontWeight: "700" },
  desfazer: { color: AMI.botao, fontSize: 13, fontWeight: "800" },
});
