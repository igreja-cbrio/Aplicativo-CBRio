import { ScrollView } from "@/components/navigation/DockContent";
import { Text } from "@/components/devocional/TextoAmi";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useT } from "@/lib/i18n";
import { AMI } from "@/constants/amiTema";
import { LIVROS_BIBLIA } from "@/lib/bibliaLivre";
import { trackEvento } from "@/lib/telemetria";
import { apagarNota, carregarCaderno, carregarEstado, removerMarca, type Caderno } from "@/lib/devocionalAmiApi";
import { diaDaIgreja, livrosDoModulo, partesDaData, referenciaDaNota, type EstadoAmi, type NotaAmi } from "@/lib/devocionalAmi";

/**
 * Devocional AMI · Meu caderno (02/01/2027). As anotações e os versículos
 * marcados DENTRO do leitor do devocional. Abre filtrado no módulo em que a
 * pessoa está, com a opção de ver tudo; filtros de módulo e de livro, com a
 * contagem (a contagem é sempre do caderno inteiro, e vem do servidor).
 *
 * ⚠️ O que a pessoa anota na Bíblia comum do app não aparece aqui (decisão do
 * Marcos, 01/01/2027).
 */
const nomeDoLivro = (livro: number) => LIVROS_BIBLIA[livro - 1]?.nome ?? "";
const CORES: Record<string, string> = { amarelo: "#F8E59A", azul: "#BFDDEA", verde: "#CDE2C2", rosa: "#EAC6D2" };

export default function DevocionalAmiCaderno() {
  const t = useT();
  const params = useLocalSearchParams<{ modulo?: string }>();
  const [estado, setEstado] = useState<EstadoAmi | null>(null), [caderno, setCaderno] = useState<Caderno | null>(null);
  // undefined = ainda não escolheu (vale o módulo em que a pessoa está); null = tudo.
  const [modulo, setModulo] = useState<number | null | undefined>(() => { const n = Number(params.modulo); return Number.isInteger(n) && n >= 1 ? n : undefined; });
  const [livro, setLivro] = useState<number | null>(null);
  const [carregando, setCarregando] = useState(true), [erro, setErro] = useState(false), [ocupado, setOcupado] = useState<string | null>(null), [aviso, setAviso] = useState("");
  const geracao = useRef(0);

  const dias = estado?.dias ?? [], hoje = estado?.hoje ?? "";
  const moduloDaPessoa = diaDaIgreja(dias, hoje)?.modulo ?? dias[0]?.modulo ?? 1;
  const moduloAtivo = modulo === undefined ? (estado ? moduloDaPessoa : undefined) : modulo;

  useFocusEffect(useCallback(() => {
    trackEvento("devocional_ami_caderno");
    let vivo = true;
    // Sem o estado não dá para saber o módulo da pessoa: o caderno abre inteiro, em vez de ficar esperando.
    carregarEstado().then((r) => { if (vivo) setEstado(r.estado); }).catch(() => { if (vivo) setModulo((m) => (m === undefined ? null : m)); });
    return () => { vivo = false; };
  }, []));

  const carregar = useCallback(async () => {
    if (moduloAtivo === undefined) return;
    const g = ++geracao.current;
    setErro(false);
    try {
      const r = await carregarCaderno({ modulo: moduloAtivo, livro });
      if (g === geracao.current) setCaderno(r);
    } catch {
      if (g === geracao.current) setErro(true);
    } finally {
      if (g === geracao.current) setCarregando(false);
    }
  }, [moduloAtivo, livro]);
  useEffect(() => { carregar(); }, [carregar]);

  const contagemDoModulo = useMemo(() => new Map(caderno?.porModulo ?? []), [caderno]);
  const contagemDoLivro = useMemo(() => new Map(caderno?.porLivro ?? []), [caderno]);
  const livrosComNota = moduloAtivo ? livrosDoModulo(moduloAtivo).filter((l) => (contagemDoLivro.get(l) ?? 0) > 0) : [];

  async function apagar(nota: NotaAmi) {
    if (ocupado) return;
    setOcupado(nota.id); setAviso("");
    try {
      if (nota.cor) await removerMarca(nota.livro, nota.capitulo, nota.versiculos); else await apagarNota(nota.id);
      await carregar();
    } catch { setAviso(t("Não deu para apagar agora. Confira a internet e toque de novo.")); }
    finally { setOcupado(null); }
  }
  const quando = (dia: string) => { const p = partesDaData(dia); return `${p.dia} ${t("de")} ${t(p.mes)}`; };

  return <SafeAreaView style={s.safe} edges={["left", "right"]}>
    <Stack.Screen options={{ headerShown: false }} />
    <ScrollView style={s.safe} contentContainerStyle={s.conteudo}>
      <Text style={s.sobretitulo}>{t("DEVOCIONAL AMI")}</Text>
      <Text style={s.titulo}>{t("Meu caderno")}</Text>
      <Text style={s.subtitulo}>{t("O que você anotou e marcou durante a leitura. Só você vê.")}</Text>

      {!!estado && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips} style={s.chipsFaixa}>
        <Chip ativo={moduloAtivo === null} texto={`${t("Tudo")} (${caderno?.total ?? 0})`} onPress={() => { setModulo(null); setLivro(null); }} />
        {estado.modulos.filter((m) => m.id === moduloAtivo || (contagemDoModulo.get(m.id) ?? 0) > 0).map((m) =>
          <Chip key={m.id} ativo={moduloAtivo === m.id} texto={`${m.nome} (${contagemDoModulo.get(m.id) ?? 0})`} onPress={() => { setModulo(m.id); setLivro(null); }} />)}
      </ScrollView>}
      {livrosComNota.length > 1 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips} style={s.chipsFaixa}>
        <Chip pequeno ativo={livro === null} texto={t("Todos os livros")} onPress={() => setLivro(null)} />
        {livrosComNota.map((l) => <Chip pequeno key={l} ativo={livro === l} texto={`${nomeDoLivro(l)} (${contagemDoLivro.get(l) ?? 0})`} onPress={() => setLivro(l)} />)}
      </ScrollView>}

      {carregando && <ActivityIndicator color={AMI.botao} style={{ marginTop: 40 }} />}
      {!carregando && erro && <View style={s.cartao}>
        <Text style={s.cartaoTexto}>{t("Não foi possível carregar. Confira a internet e tente de novo.")}</Text>
        <Pressable style={s.botaoSecundario} onPress={() => { setCarregando(true); carregar(); }} accessibilityRole="button"><Text style={s.botaoSecundarioTexto}>{t("Tentar de novo")}</Text></Pressable>
      </View>}
      {!!aviso && <Text style={s.aviso}>{aviso}</Text>}

      {!carregando && !erro && caderno && caderno.itens.length === 0 && <View style={s.cartao}>
        <Text style={s.cartaoTexto}>{caderno.total === 0
          ? t("Seu caderno ainda está vazio. Durante a leitura, toque num versículo para marcar ou anotar.")
          : t("Nada anotado aqui ainda. Toque em Tudo para ver o caderno inteiro.")}</Text>
      </View>}

      {!carregando && !erro && caderno?.itens.map((n) => <View key={n.id} style={s.cartao}>
        <View style={s.cabecalho}>
          {!!n.cor && <View style={[s.cor, { backgroundColor: CORES[n.cor] ?? AMI.botaoClaro }]} />}
          <Text style={s.referencia}>{`${referenciaDaNota(nomeDoLivro(n.livro), n.capitulo, n.versiculos)} · ${quando(n.dia)}`.toUpperCase()}</Text>
        </View>
        {!!n.texto_biblico && <Text style={n.texto ? s.trecho : s.trechoMarcado}>{n.texto_biblico}</Text>}
        {!!n.texto && <Text style={s.nota}>{n.texto}</Text>}
        <Pressable onPress={() => apagar(n)} disabled={!!ocupado} hitSlop={8} accessibilityRole="button" style={s.apagar}>
          <Text style={[s.apagarTexto, ocupado === n.id && { opacity: .5 }]}>{n.cor ? t("Tirar a marcação") : t("Apagar")}</Text>
        </Pressable>
      </View>)}
    </ScrollView>
  </SafeAreaView>;
}

function Chip({ ativo, texto, onPress, pequeno }: { ativo: boolean; texto: string; onPress: () => void; pequeno?: boolean }) {
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: ativo }} style={[s.chip, pequeno && s.chipPequeno, ativo && s.chipAtivo]}>
    <Text style={[s.chipTexto, ativo && s.chipTextoAtivo]}>{texto}</Text>
  </Pressable>;
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: AMI.fundo },
  conteudo: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 36, gap: 12 },
  sobretitulo: { color: "#A9BDC3", fontSize: 12, fontWeight: "600", letterSpacing: 1.4 },
  titulo: { color: AMI.titulo, fontSize: 27, lineHeight: 33, fontWeight: "600", letterSpacing: -0.5 },
  subtitulo: { color: "#C9DADF", fontSize: 14, lineHeight: 20 },
  aviso: { color: AMI.botaoClaro, fontSize: 13, lineHeight: 19 },
  chipsFaixa: { marginHorizontal: -20, flexGrow: 0 },
  chips: { paddingHorizontal: 20, gap: 8 },
  chip: { minHeight: 38, borderRadius: 19, borderWidth: 1, borderColor: AMI.borda, paddingHorizontal: 14, alignItems: "center", justifyContent: "center" },
  chipPequeno: { minHeight: 34, borderRadius: 17, paddingHorizontal: 12 },
  chipAtivo: { backgroundColor: AMI.botaoClaro, borderColor: AMI.botaoClaro },
  chipTexto: { color: "#C9DADF", fontSize: 13, fontWeight: "600" },
  chipTextoAtivo: { color: AMI.textoBotao },
  cartao: { backgroundColor: AMI.cartao, borderRadius: 16, borderWidth: 1, borderColor: AMI.borda, padding: 16, gap: 8 },
  cartaoTexto: { color: "#C9DADF", fontSize: 14, lineHeight: 21 },
  botaoSecundario: { minHeight: 44, borderRadius: 22, borderWidth: 1, borderColor: AMI.borda, alignItems: "center", justifyContent: "center" },
  botaoSecundarioTexto: { color: AMI.texto, fontSize: 14, fontWeight: "700" },
  cabecalho: { flexDirection: "row", alignItems: "center", gap: 8 },
  cor: { width: 12, height: 12, borderRadius: 6 },
  referencia: { flex: 1, color: "#A9BDC3", fontSize: 12, fontWeight: "600", letterSpacing: 1.2 },
  trecho: { color: "#C9DADF", fontSize: 13, lineHeight: 20, fontStyle: "italic" },
  trechoMarcado: { color: AMI.texto, fontSize: 14, lineHeight: 21 },
  nota: { color: AMI.texto, fontSize: 14, lineHeight: 21 },
  apagar: { alignSelf: "flex-start", paddingTop: 2 },
  apagarTexto: { color: AMI.botaoClaro, fontSize: 13, fontWeight: "600" },
});
