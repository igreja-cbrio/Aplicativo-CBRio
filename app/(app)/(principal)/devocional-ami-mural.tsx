import { ScrollView } from "@/components/navigation/DockContent";
import { Text } from "@/components/devocional/TextoAmi";
import { TextInput } from "@/components/ui/Typography";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useT } from "@/lib/i18n";
import { useDialogo } from "@/components/ui/Dialogo";
import { AMI } from "@/constants/amiTema";
import { trackEvento } from "@/lib/telemetria";
import { REACOES, alternarReacao } from "@/lib/muralDevocional";
import { carregarEstado, carregarMural, comentarNoMural, reagirAoComentario, removerComentario, responderNoMural } from "@/lib/devocionalAmiApi";
import {
  LIMITE_COMENTARIO, acoesDoComentario, autorNoMural, avisoDoMural, conjuntoDeLidos, diaDaIgreja, diaDoComentario, juntarPaginas, modulosDaRodada, partesDaData,
  type ComentarioAmi, type EstadoAmi, type TipoReacaoAmi,
} from "@/lib/devocionalAmi";

/**
 * Devocional AMI · Mural do devocional (03/01/2027). Um mural por módulo, só
 * de quem participa do devocional; não é o mural geral da igreja e não tem
 * filtro de grupo nem de time.
 *
 * ⚠️ Anônimo: quem tira o nome é o servidor. O comentário anônimo já chega sem
 * autor para todo mundo, moderador incluído; esta tela não tem o nome para
 * mostrar. Não "esconder" nome aqui: se um dia ele chegar, o erro é no servidor.
 * Só moderador vê Responder e Esconder (o servidor confere de novo).
 */
const PAGINA = 40;

export default function DevocionalAmiMural() {
  const t = useT(), dlg = useDialogo();
  const params = useLocalSearchParams<{ modulo?: string; escrever?: string }>();
  const [estado, setEstado] = useState<EstadoAmi | null>(null);
  const [modulo, setModulo] = useState<number | undefined>(() => { const n = Number(params.modulo); return Number.isInteger(n) && n >= 1 ? n : undefined; });
  const [itens, setItens] = useState<ComentarioAmi[]>([]), [moderador, setModerador] = useState(false), [temMais, setTemMais] = useState(false);
  const [carregando, setCarregando] = useState(true), [erro, setErro] = useState(false), [recusa, setRecusa] = useState<string | null>(null);
  const [escrevendo, setEscrevendo] = useState(params.escrever === "1"), [texto, setTexto] = useState(""), [anonimo, setAnonimo] = useState(false);
  const [respondendo, setRespondendo] = useState<string | null>(null), [resposta, setResposta] = useState("");
  const [ocupado, setOcupado] = useState(false), [aviso, setAviso] = useState("");
  const geracao = useRef(0);

  useFocusEffect(useCallback(() => {
    trackEvento("devocional_ami_mural");
    let vivo = true;
    carregarEstado().then((r) => { if (vivo) setEstado(r.estado); }).catch(() => undefined);
    return () => { vivo = false; };
  }, []));

  const dias = estado?.dias ?? [], hoje = estado?.hoje ?? "";
  const abertos = useMemo(() => (estado ? modulosDaRodada(estado.modulos, dias, conjuntoDeLidos(estado.lidos ?? []), hoje).filter((m) => m.aberto) : []), [estado, dias, hoje]);
  const moduloDaIgreja = diaDaIgreja(dias, hoje)?.modulo ?? dias[0]?.modulo;
  // Sem módulo no endereço, vale o que a igreja está lendo.
  const moduloAtivo = modulo ?? moduloDaIgreja;

  const carregar = useCallback(async (mais = false, ultimo?: string) => {
    if (!moduloAtivo) return;
    const g = ++geracao.current;
    if (!mais) setErro(false);
    try {
      const r = await carregarMural(moduloAtivo, mais ? ultimo : null);
      if (g !== geracao.current) return;
      if (!r.ok) { setRecusa(r.motivo ?? "erro"); setItens([]); setTemMais(false); return; }
      setRecusa(null); setModerador(r.moderador); setTemMais(r.itens.length >= PAGINA);
      setItens((atuais) => (mais ? juntarPaginas(atuais, r.itens) : r.itens));
    } catch {
      if (g === geracao.current) { if (mais) setAviso(t("Não foi possível carregar. Confira a internet e tente de novo.")); else setErro(true); }
    } finally {
      if (g === geracao.current) setCarregando(false);
    }
  }, [moduloAtivo, t]);
  useEffect(() => { setCarregando(true); carregar(); }, [carregar]);

  function trocarModulo(id: number) {
    if (id === moduloAtivo) return;
    setItens([]); setAviso(""); setRespondendo(null); setModulo(id);
  }

  async function publicar() {
    if (ocupado || !moduloAtivo) return;
    if (!texto.trim()) { setAviso(t(avisoDoMural("texto_vazio"))); return; }
    setOcupado(true); setAviso("");
    try {
      const r = await comentarNoMural(moduloAtivo, texto, anonimo);
      if (!r.ok) { setAviso(t(avisoDoMural(r.motivo))); return; }
      trackEvento("devocional_ami_comentar");
      setTexto(""); setAnonimo(false); setEscrevendo(false);
      await carregar();
    } catch { setAviso(t(avisoDoMural(null))); }
    finally { setOcupado(false); }
  }

  async function responder(c: ComentarioAmi) {
    if (ocupado) return;
    if (!resposta.trim()) { setAviso(t(avisoDoMural("texto_vazio"))); return; }
    setOcupado(true); setAviso("");
    try {
      const r = await responderNoMural(c.id, resposta);
      if (!r.ok) { setAviso(t(avisoDoMural(r.motivo))); return; }
      setResposta(""); setRespondendo(null);
      await carregar();
    } catch { setAviso(t(avisoDoMural(null))); }
    finally { setOcupado(false); }
  }

  async function reagir(c: ComentarioAmi, tipo: TipoReacaoAmi) {
    const antes = { reacoes: c.reacoes ?? {}, minhas: c.minhas ?? [] };
    const depois = alternarReacao(antes, tipo);
    setItens((lista) => lista.map((x) => (x.id === c.id ? { ...x, ...depois } : x)));
    try {
      const r = await reagirAoComentario(c.id, tipo);
      if (!r.ok) throw new Error(r.motivo);
    } catch {
      setItens((lista) => lista.map((x) => (x.id === c.id ? { ...x, ...antes } : x)));
      setAviso(t("Não deu para reagir agora. Confira a internet e toque de novo."));
    }
  }

  async function remover(id: string, como: "apagar" | "esconder") {
    if (ocupado) return;
    const ok = await dlg.confirmar({
      titulo: como === "apagar" ? t("Apagar este comentário?") : t("Esconder este comentário?"),
      mensagem: como === "apagar" ? t("Ele sai do mural para todo mundo.") : t("Ele sai do mural para todo mundo. O autor não é avisado."),
      acao: como === "apagar" ? t("Apagar") : t("Esconder"), perigo: true,
    });
    if (!ok) return;
    setOcupado(true); setAviso("");
    try {
      const r = await removerComentario(id);
      if (!r.ok && r.motivo !== "indisponivel") { setAviso(t(avisoDoMural(r.motivo))); return; }
      await carregar();
    } catch { setAviso(t("Não deu para apagar agora. Confira a internet e toque de novo.")); }
    finally { setOcupado(false); }
  }

  const quando = (iso: string) => { const d = diaDoComentario(iso); if (!d) return ""; const p = partesDaData(d); return `${p.dia} ${t("de")} ${t(p.mes)}`; };
  const nomeDoModulo = estado?.modulos.find((m) => m.id === moduloAtivo)?.nome ?? "";
  const semModulo = !!estado && !moduloAtivo;

  return <SafeAreaView style={s.safe} edges={["left", "right"]}>
    <Stack.Screen options={{ headerShown: false }} />
    <KeyboardAvoidingView style={s.safe} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView style={s.safe} contentContainerStyle={s.conteudo} keyboardShouldPersistTaps="handled">
        <Text style={s.sobretitulo}>{t("DEVOCIONAL AMI")}</Text>
        <Text style={s.titulo}>{t("Mural do devocional")}</Text>
        <Text style={s.subtitulo}>{t("O que a leitura tem falado com quem está lendo junto.")}</Text>

        {abertos.length > 1 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips} style={s.chipsFaixa}>
          {abertos.map((m) => <Pressable key={m.id} onPress={() => trocarModulo(m.id)} accessibilityRole="button" accessibilityState={{ selected: moduloAtivo === m.id }} style={[s.chip, moduloAtivo === m.id && s.chipAtivo]}>
            <Text style={[s.chipTexto, moduloAtivo === m.id && s.chipTextoAtivo]}>{m.nome}</Text>
          </Pressable>)}
        </ScrollView>}
        {abertos.length <= 1 && !!nomeDoModulo && <Text style={s.moduloUnico}>{nomeDoModulo.toUpperCase()}</Text>}

        {!recusa && !erro && !semModulo && (escrevendo ? <View style={s.cartao}>
          <TextInput value={texto} onChangeText={setTexto} multiline maxLength={LIMITE_COMENTARIO} autoFocus={params.escrever === "1"}
            placeholder={t("O que essa leitura falou com você?")} placeholderTextColor="#8FA8B0" style={s.campo} />
          <Pressable style={s.anonimo} onPress={() => setAnonimo((v) => !v)} accessibilityRole="checkbox" accessibilityState={{ checked: anonimo }} hitSlop={6}>
            <Ionicons name={anonimo ? "checkbox" : "square-outline"} size={22} color={anonimo ? AMI.botaoClaro : "#A9BDC3"} />
            <View style={s.flex}>
              <Text style={s.anonimoTitulo}>{t("Anônimo")}</Text>
              <Text style={s.anonimoTexto}>{t("Em caso de abuso a CBRio pode rastrear o comentário")}</Text>
            </View>
          </Pressable>
          <View style={s.acoes}>
            <Pressable style={s.botaoSecundario} onPress={() => { setEscrevendo(false); setAviso(""); }} disabled={ocupado} accessibilityRole="button"><Text style={s.botaoSecundarioTexto}>{t("Cancelar")}</Text></Pressable>
            <Pressable style={({ pressed }) => [s.botao, s.flex, (pressed || ocupado) && s.apertado]} onPress={publicar} disabled={ocupado} accessibilityRole="button">
              <Text style={s.botaoTexto}>{ocupado ? t("Publicando...") : t("Publicar")}</Text>
            </Pressable>
          </View>
        </View> : <Pressable style={({ pressed }) => [s.botao, pressed && s.apertado]} onPress={() => { setEscrevendo(true); setAviso(""); }} accessibilityRole="button">
          <Text style={s.botaoTexto}>{t("Comentar")}</Text>
        </Pressable>)}

        {!!aviso && <Text style={s.aviso}>{aviso}</Text>}
        {(carregando || (!estado && !moduloAtivo)) && !erro && <ActivityIndicator color={AMI.botao} style={{ marginTop: 40 }} />}
        {!carregando && erro && <View style={s.cartao}>
          <Text style={s.cartaoTexto}>{t("Não foi possível carregar. Confira a internet e tente de novo.")}</Text>
          <Pressable style={s.botaoSecundario} onPress={() => { setCarregando(true); carregar(); }} accessibilityRole="button"><Text style={s.botaoSecundarioTexto}>{t("Tentar de novo")}</Text></Pressable>
        </View>}
        {!carregando && !erro && !!recusa && <View style={s.cartao}><Text style={s.cartaoTexto}>{t(avisoDoMural(recusa === "erro" || recusa === "sem_rodada" ? "modulo_fechado" : recusa))}</Text></View>}
        {semModulo && <View style={s.cartao}><Text style={s.cartaoTexto}>{t(avisoDoMural("modulo_fechado"))}</Text></View>}
        {!carregando && !erro && !recusa && !semModulo && itens.length === 0 && <View style={s.cartao}>
          <Text style={s.cartaoTexto}>{t("Ninguém comentou neste módulo ainda. Que tal começar?")}</Text>
        </View>}

        {!carregando && !erro && !recusa && itens.map((c) => {
          const acoes = acoesDoComentario(c, moderador), autor = t(autorNoMural(c));
          return <View key={c.id} style={s.cartao}>
            <View style={s.cabecalho}>
              <View style={[s.avatar, c.anonimo && s.avatarAnonimo]}>
                {c.anonimo ? <Ionicons name="person-outline" size={16} color="#C9DADF" /> : <Text style={s.avatarTexto}>{autor.charAt(0).toUpperCase()}</Text>}
              </View>
              <View style={s.flex}>
                <Text style={s.autor}>{autor}{c.meu ? ` · ${t("você")}` : ""}</Text>
                <Text style={s.quando}>{quando(c.quando)}</Text>
              </View>
            </View>
            <Text style={s.texto}>{c.texto}</Text>
            <View style={s.reacoes}>{REACOES.map((r) => {
              const n = c.reacoes?.[r.tipo] ?? 0, minha = c.minhas?.includes(r.tipo) ?? false;
              return <Pressable key={r.tipo} onPress={() => reagir(c, r.tipo)} hitSlop={4} style={[s.reacao, minha && s.reacaoAtiva]} accessibilityRole="button" accessibilityState={{ selected: minha }} accessibilityLabel={t(r.rotulo) + (n ? `, ${n}` : "")}>
                <Text style={s.emoji}>{r.emoji}</Text>{n > 0 && <Text style={[s.reacaoN, minha && s.reacaoNAtiva]}>{n}</Text>}
              </Pressable>;
            })}</View>

            {c.respostas.map((r) => <View key={r.id} style={s.resposta}>
              <Text style={s.respostaAutor}>{t(autorNoMural(r))} · {quando(r.quando)}</Text>
              <Text style={s.texto}>{r.texto}</Text>
              {moderador && <Pressable onPress={() => remover(r.id, r.meu ? "apagar" : "esconder")} hitSlop={8} accessibilityRole="button" style={s.link}>
                <Text style={s.linkTexto}>{r.meu ? t("Apagar") : t("Esconder")}</Text>
              </Pressable>}
            </View>)}

            {respondendo === c.id && <View style={s.resposta}>
              <TextInput value={resposta} onChangeText={setResposta} multiline autoFocus maxLength={LIMITE_COMENTARIO} placeholder={t("Escreva a resposta")} placeholderTextColor="#8FA8B0" style={[s.campo, s.campoResposta]} />
              <View style={s.acoes}>
                <Pressable style={s.botaoSecundario} onPress={() => { setRespondendo(null); setResposta(""); }} disabled={ocupado} accessibilityRole="button"><Text style={s.botaoSecundarioTexto}>{t("Cancelar")}</Text></Pressable>
                <Pressable style={({ pressed }) => [s.botao, s.flex, (pressed || ocupado) && s.apertado]} onPress={() => responder(c)} disabled={ocupado} accessibilityRole="button"><Text style={s.botaoTexto}>{t("Enviar")}</Text></Pressable>
              </View>
            </View>}

            {(acoes.responder || acoes.remover) && respondendo !== c.id && <View style={s.links}>
              {acoes.responder && <Pressable onPress={() => { setRespondendo(c.id); setResposta(""); setAviso(""); }} hitSlop={8} accessibilityRole="button"><Text style={s.linkTexto}>{t("Responder")}</Text></Pressable>}
              {acoes.remover && <Pressable onPress={() => remover(c.id, acoes.remover!)} hitSlop={8} accessibilityRole="button"><Text style={s.linkTexto}>{acoes.remover === "apagar" ? t("Apagar") : t("Esconder")}</Text></Pressable>}
            </View>}
          </View>;
        })}

        {!carregando && !erro && !recusa && temMais && itens.length > 0 && <Pressable style={s.botaoSecundario} onPress={() => carregar(true, itens[itens.length - 1].quando)} accessibilityRole="button">
          <Text style={s.botaoSecundarioTexto}>{t("Ver mais")}</Text>
        </Pressable>}
      </ScrollView>
    </KeyboardAvoidingView>
    {dlg.conteudo}
  </SafeAreaView>;
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: AMI.fundo },
  flex: { flex: 1 },
  conteudo: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 36, gap: 12 },
  sobretitulo: { color: "#A9BDC3", fontSize: 12, fontWeight: "600", letterSpacing: 1.4 },
  titulo: { color: AMI.titulo, fontSize: 27, lineHeight: 33, fontWeight: "600", letterSpacing: -0.5 },
  subtitulo: { color: "#C9DADF", fontSize: 14, lineHeight: 20 },
  moduloUnico: { color: "#A9BDC3", fontSize: 12, fontWeight: "600", letterSpacing: 1.2 },
  aviso: { color: AMI.botaoClaro, fontSize: 13, lineHeight: 19 },
  chipsFaixa: { marginHorizontal: -20, flexGrow: 0 },
  chips: { paddingHorizontal: 20, gap: 8 },
  chip: { minHeight: 38, borderRadius: 19, borderWidth: 1, borderColor: AMI.borda, paddingHorizontal: 14, alignItems: "center", justifyContent: "center" },
  chipAtivo: { backgroundColor: AMI.botaoClaro, borderColor: AMI.botaoClaro },
  chipTexto: { color: "#C9DADF", fontSize: 13, fontWeight: "600" },
  chipTextoAtivo: { color: AMI.textoBotao },
  cartao: { backgroundColor: AMI.cartao, borderRadius: 16, borderWidth: 1, borderColor: AMI.borda, padding: 16, gap: 10 },
  cartaoTexto: { color: "#C9DADF", fontSize: 14, lineHeight: 21 },
  campo: { minHeight: 96, borderRadius: 12, borderWidth: 1, borderColor: AMI.borda, backgroundColor: AMI.fundo, color: AMI.texto, padding: 12, fontSize: 15, lineHeight: 22, textAlignVertical: "top", fontFamily: "Poppins-Regular" },
  campoResposta: { minHeight: 72 },
  anonimo: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  anonimoTitulo: { color: AMI.texto, fontSize: 14, fontWeight: "600" },
  anonimoTexto: { color: "#A9BDC3", fontSize: 12, lineHeight: 17 },
  acoes: { flexDirection: "row", gap: 8 },
  botao: { minHeight: 46, borderRadius: 23, backgroundColor: AMI.botaoClaro, alignItems: "center", justifyContent: "center", paddingHorizontal: 18 },
  botaoTexto: { color: AMI.textoBotao, fontSize: 15, fontWeight: "700" },
  botaoSecundario: { minHeight: 46, borderRadius: 23, borderWidth: 1, borderColor: AMI.borda, alignItems: "center", justifyContent: "center", paddingHorizontal: 18 },
  botaoSecundarioTexto: { color: AMI.texto, fontSize: 14, fontWeight: "700" },
  apertado: { opacity: 0.7 },
  cabecalho: { flexDirection: "row", alignItems: "center", gap: 10 },
  avatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: AMI.cartaoForte, alignItems: "center", justifyContent: "center" },
  avatarAnonimo: { backgroundColor: "transparent", borderWidth: 1, borderColor: AMI.borda },
  avatarTexto: { color: AMI.texto, fontSize: 14, fontWeight: "700" },
  autor: { color: AMI.texto, fontSize: 14, fontWeight: "600" },
  quando: { color: "#A9BDC3", fontSize: 12 },
  texto: { color: AMI.texto, fontSize: 14, lineHeight: 21 },
  reacoes: { flexDirection: "row", gap: 7 },
  reacao: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: AMI.borda },
  reacaoAtiva: { borderColor: AMI.botaoClaro, backgroundColor: "rgba(159,220,238,0.16)" },
  emoji: { fontSize: 15 },
  reacaoN: { color: "#C9DADF", fontSize: 12, fontWeight: "700" },
  reacaoNAtiva: { color: AMI.botaoClaro },
  resposta: { borderLeftWidth: 2, borderLeftColor: AMI.cartaoForte, paddingLeft: 12, gap: 6 },
  respostaAutor: { color: AMI.botaoClaro, fontSize: 12, fontWeight: "600" },
  links: { flexDirection: "row", gap: 20 },
  link: { alignSelf: "flex-start" },
  linkTexto: { color: AMI.botaoClaro, fontSize: 13, fontWeight: "600" },
});
