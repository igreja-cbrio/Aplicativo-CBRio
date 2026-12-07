import { Modal, ScrollView } from "@/components/navigation/DockContent";
import { agruparTimesPorArea, areaComecaAberta } from "@/lib/timesPorArea";
import { Text, TextInput } from "@/components/ui/Typography";
// ⚠️ PESSOAS DO SERVIR · só pra ADMIN (24/09/2026 · pedido do Marcos)
//
// "para as pessoas que forem admin, uma opção na aba de servir de buscar as
// pessoas que tem no app, clicar no perfil, vincular ele em um time, selecionar
// quais cultos ele vai servir naquele time para aparecer na seleção".
//
// É a parte "gerencia pessoas e estruturas" do papel admin, que antes só a web
// fazia. Mesmas tabelas e leis do servidor (`/app/voluntariado/admin/*`):
//   · "em quais cultos serve" é por (PESSOA, TIME) — marcar todos = qualquer culto;
//   · tirar do time é reversível (is_active=false), por isso confirma e não avisa duas vezes;
//   · a preferência de domingo é da pessoa, não do time.
// A porta (card na aba Servir) aparece com `gere_pessoas` (admin OU líder de time/área
// sem recorte · 24/09). O LÍDER vê e mexe só nos times que lidera; a trava é o servidor (403).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Image, Linking, Pressable, Share, StyleSheet, View } from "react-native";
import { SkeletonLista } from "@/components/anim/Skeleton";
import * as Clipboard from "expo-clipboard";
import QRCode from "react-native-qrcode-svg";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "@/contexts/ThemeContext";
import { subirUmNivel } from "@/lib/hierarquia";
import { font, radius, spacing, type Palette } from "@/constants/theme";
import { TecladoSeguro } from "@/components/ui/TecladoSeguro";
import { useT } from "@/lib/i18n";
import { fundoDaFolha } from "@/lib/folha";
import { useDialogo } from "@/components/ui/Dialogo";
import {
  buscarPessoasServir, getPessoaServir, vincularAoTime, atualizarVinculo, tirarDoTime, salvarDisponibilidadeDe,
  tornarLider, tirarLideranca, tornarEditorDeCulto, tirarEditorDeCulto, conviteServir,
  type AdminPessoa, type AdminPessoaDetalhe, type AdminVinculo,
} from "@/lib/api";

import { alternar, normalizarSemanas, rotuloDoBloqueio, SEMANAS_DO_MES } from "@/lib/disponibilidadeSemanas";
import { rotuloPreferenciaTurno } from "@/lib/volTurno";
import { alternarChaveSupervisao, operacoesDoRascunho, RASCUNHO_VAZIO, type FichaAtual, type OperacaoFicha, type RascunhoFicha } from "@/lib/fichaServirRascunho";

function iniciais(nome: string): string {
  return (nome || "").split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]?.toUpperCase() ?? "").join("");
}

// Linha da inscrição na busca: etapa da fila e, se a pessoa escolheu, o turno de
// PREFERÊNCIA de domingo (07/12/2026 · "Prefere manhã"/"Prefere noite"; sem turno,
// nada). É só preferência: não restringe escala.
function linhaInscricao(insc: NonNullable<AdminPessoa["inscricao"]>, t: (s: string) => string): string {
  const etapa = `${t("Inscrição")} · ${t(ETAPA_INSCRICAO[insc.status] ?? insc.status)}`;
  const turno = rotuloPreferenciaTurno(insc.turno_preferencia);
  return turno ? `${etapa} · ${t(turno)}` : etapa;
}

// Etapas da fila de inscrição do voluntariado (vocabulário do ERP).
const ETAPA_INSCRICAO: Record<string, string> = {
  inscrito: "Inscrita, aguardando contato",
  enviado_ministerio: "Enviada ao ministério",
  integrado: "Integrada",
};

export default function ServirPessoasScreen() {
  const colors = useColors();
  const t = useT();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const dlg = useDialogo();

  // ── Busca ──
  const [busca, setBusca] = useState("");
  const [resultados, setResultados] = useState<AdminPessoa[]>([]);
  const [totalBusca, setTotalBusca] = useState(0);
  const [buscando, setBuscando] = useState(false);
  const [buscaErro, setBuscaErro] = useState(false);
  const buscaTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const buscaSeq = useRef(0);
  function onBusca(q: string) {
    setBusca(q); setBuscaErro(false);
    if (buscaTimer.current) clearTimeout(buscaTimer.current);
    if (q.trim().length < 2) { setResultados([]); setBuscando(false); return; }
    setBuscando(true);
    const seq = ++buscaSeq.current;
    buscaTimer.current = setTimeout(async () => {
      try {
        const r = await buscarPessoasServir(q.trim());
        if (seq === buscaSeq.current) { setResultados(r.itens); setTotalBusca(r.total); setBuscaErro(false); }
      } catch {
        if (seq === buscaSeq.current) { setResultados([]); setBuscaErro(true); }
      } finally {
        if (seq === buscaSeq.current) setBuscando(false);
      }
    }, 300);
  }

  // ── Convite (busca sem resultado) ──
  // O link leva à ficha de inscrição do voluntariado com o nome preenchido; quem
  // se inscreve aparece nesta busca e, ao ser vinculado a um time, avança na fila.
  const [convite, setConvite] = useState<{ nome: string; url: string; texto: string } | null>(null);
  const [conviteCarregando, setConviteCarregando] = useState(false);
  const [qrAberto, setQrAberto] = useState(false);
  async function pegarConvite(): Promise<{ url: string; texto: string } | null> {
    const nome = busca.trim();
    if (convite && convite.nome === nome) return convite;
    setConviteCarregando(true);
    try { const c = await conviteServir(nome); setConvite({ nome, ...c }); return c; }
    catch (e: any) { void dlg.avisar(t("Erro"), e?.message || t("Erro ao gerar o convite")); return null; }
    finally { setConviteCarregando(false); }
  }
  async function convidar(como: "copiar" | "whatsapp" | "qr") {
    const c = await pegarConvite();
    if (!c) return;
    if (como === "copiar") { await Clipboard.setStringAsync(c.url); void dlg.avisar(t("Link copiado"), t("Cole na conversa com a pessoa.")); return; }
    if (como === "qr") { setQrAberto(true); return; }
    const wa = `https://wa.me/?text=${encodeURIComponent(c.texto)}`;
    try { await Linking.openURL(wa); } catch { await Share.share({ message: c.texto }); }
  }

  // ── Ficha (modal) ──
  const [aberta, setAberta] = useState<AdminPessoa | null>(null);
  const [det, setDet] = useState<AdminPessoaDetalhe | null>(null);
  // Turno de PREFERÊNCIA de domingo da inscrição (07/12/2026); sem turno → null.
  const turnoInscricao = rotuloPreferenciaTurno(det?.inscricao?.turno_preferencia);
  const [detErro, setDetErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);   // chave da ação em andamento
  const [timeNovo, setTimeNovo] = useState<string>("");          // time escolhido pra vincular
  const [buscaTime, setBuscaTime] = useState("");                // busca dentro de "Vincular a um time"
  const [areasAbertas, setAreasAbertas] = useState<Record<string, boolean>>({});
  const [funcaoNova, setFuncaoNova] = useState<string>("");
  // Salvar AO FECHAR (07/12/2026): cultos, semanas e supervisão viram rascunho.
  const [rascunho, setRascunho] = useState<RascunhoFicha>(RASCUNHO_VAZIO);
  const [salvando, setSalvando] = useState(false);
  const salvandoRef = useRef(false);

  // `recarga`: depois de vincular/tirar, troca a ficha sem piscar o esqueleto.
  const carregarDet = useCallback(async (id: string, recarga = false) => {
    if (!recarga) setDet(null);
    setDetErro(null);
    try { setDet(await getPessoaServir(id)); }
    catch (e: any) { setDetErro(e?.message || t("Erro ao carregar a pessoa")); }
  }, [t]);

  function abrir(p: AdminPessoa) {
    setAberta(p); setTimeNovo(""); setFuncaoNova(""); setBuscaTime(""); setAreasAbertas({});
    setRascunho(RASCUNHO_VAZIO);
    void carregarDet(p.id);
  }

  // Reflete na lista da busca o que mudou na ficha (times), sem nova busca.
  useEffect(() => {
    if (!det || !aberta) return;
    const nomes = [...new Set(det.vinculos.map(v => v.team_name).filter(Boolean))] as string[];
    setResultados(prev => prev.map(p => p.id === aberta.id ? { ...p, times: nomes.sort(), rodizio_semana: det.pessoa.rodizio_semana } : p));
  }, [det, aberta]);

  // Vínculos agrupados por time: o time é o card; as funções são linhas dentro.
  const porTime = useMemo(() => {
    const m = new Map<string, { team_id: string; nome: string; linhas: AdminVinculo[]; tipos: string[] | null; permitidos: string[] | null }>();
    for (const v of det?.vinculos ?? []) {
      // `tipos_permitidos`: cultos que o TIME oferece (Kids: domingo e quarta · 11/11).
      const g = m.get(v.team_id) ?? { team_id: v.team_id, nome: v.team_name || t("Sem nome"), linhas: [], tipos: v.service_type_ids, permitidos: v.tipos_permitidos ?? null };
      g.linhas.push(v);
      m.set(v.team_id, g);
    }
    return [...m.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [det, t]);

  async function agir(chave: string, fn: () => void | Promise<void>, erroPadrao: string) {
    if (ocupado) return;
    setOcupado(chave);
    try { await fn(); if (aberta) await carregarDet(aberta.id, true); }
    catch (e: any) { void dlg.avisar(t("Erro"), e?.message || erroPadrao); }
    finally { setOcupado(null); }
  }

  function tiposDoGrupo(grupo: { permitidos: string[] | null }) {
    const lista = det?.tipos ?? [];
    return grupo.permitidos ? lista.filter(x => grupo.permitidos!.includes(x.id)) : lista;
  }

  function alternarCulto(grupo: { linhas: AdminVinculo[]; tipos: string[] | null; permitidos: string[] | null }, tipoId: string) {
    const todos = tiposDoGrupo(grupo).map(x => x.id);
    const atual = cultosNaTela(grupo) ?? todos;               // null = serve em todos
    const novo = atual.includes(tipoId) ? atual.filter(x => x !== tipoId) : [...atual, tipoId];
    // ⚠️ Desmarcar o ÚLTIMO voltaria a NULL no servidor (= todos) — o oposto do
    // que a pessoa quis. A tela não deixa: avisa e mantém.
    if (novo.length === 0) { void dlg.avisar(t("Pelo menos um culto"), t("Pra tirar a pessoa do time, use o × ao lado da função.")); return; }
    const teamId = grupo.linhas[0].team_id;
    setRascunho(r => ({ ...r, cultos: { ...r.cultos, [teamId]: novo } }));
  }
  function cultosNaTela(grupo: { linhas: AdminVinculo[]; tipos: string[] | null }): string[] | null {
    return rascunho.cultos[grupo.linhas[0].team_id] ?? grupo.tipos;
  }

  async function tirar(v: AdminVinculo) {
    const ok = await dlg.confirmar({
      titulo: t("Tirar do time"),
      mensagem: `${t("Tirar")} ${aberta?.full_name ?? ""} ${t("de")} ${v.team_name ?? ""}${v.position_name ? ` (${v.position_name})` : ""}?`,
      acao: t("Tirar"),
      perigo: true,
    });
    if (!ok) return;
    void agir(`tirar:${v.id}`, () => tirarDoTime(v.id).then(() => {}), t("Erro ao tirar do time"));
  }

  function vincular() {
    if (!aberta || !timeNovo) return;
    // Fase 2 do Servir (01/12/2026): ninguém entra no time sem função.
    if (!funcaoNova) { void dlg.avisar(t("Escolha a função"), t("Toque na função da pessoa neste time antes de vincular.")); return; }
    void agir("vincular", async () => {
      const r = await vincularAoTime({ volunteer_profile_id: aberta.id, team_id: timeNovo, position_id: funcaoNova || undefined });
      setTimeNovo(""); setFuncaoNova("");
      // Inscrição sem perfil: o servidor criou o perfil. Daqui em diante a ficha é dele.
      if (r.volunteer_profile_id && r.volunteer_profile_id !== aberta.id) {
        const novoId = r.volunteer_profile_id, velhoId = aberta.id;
        setAberta(a => a ? { ...a, id: novoId, inscricao: undefined } : a);
        setResultados(prev => prev.map(p => p.id === velhoId ? { ...p, id: novoId, inscricao: undefined } : p));
      }
      if (r.inscricao) {
        void dlg.avisar(t("A inscrição avançou"), r.inscricao.para === "integrado"
          ? t("A inscrição de voluntário foi marcada como integrada no sistema.")
          : t("A inscrição foi enviada ao ministério. Para Kids e Bridge, ela só é integrada depois da triagem de antecedentes."));
      }
    }, t("Erro ao vincular ao time"));
  }

  // LIDERANÇA (29/10/2026): a mesma concessão de "líder do time" da web. O líder
  // vê e monta a escala do time e gerencia as pessoas dele. O servidor decide quem
  // pode (admin ou outro líder do time) e não deixa ninguém tirar a própria.
  // Card do time aberto no seletor de cultos da liderança.
  const [liderAberto, setLiderAberto] = useState<string | null>(null);
  const rotuloCulto = (chave: string) => t(det?.opcoes_culto?.find(o => o.chave === chave)?.rotulo ?? chave);
  // Sem diálogo de confirmação (07/12/2026): o toque muda o rascunho e grava ao fechar.
  // No iPhone, o diálogo por cima da ficha + a recarga da ficha davam erro.
  const liderancaNaTela = (tm: { id: string; lideranca?: string[] }) => rascunho.lideranca[tm.id] ?? tm.lideranca ?? [];
  const editorNaTela = () => rascunho.editor ?? det?.editor_culto ?? [];
  function alternarLider(tm: { id: string; lideranca?: string[] }, chave: string) {
    const novo = alternarChaveSupervisao(liderancaNaTela(tm), chave);
    setRascunho(r => ({ ...r, lideranca: { ...r.lideranca, [tm.id]: novo } }));
  }
  function alternarEditor(chave: string) {
    const novo = alternarChaveSupervisao(editorNaTela(), chave);
    setRascunho(r => ({ ...r, editor: novo }));
  }

  function fichaAtual(d: AdminPessoaDetalhe): FichaAtual {
    return {
      semanas: normalizarSemanas(d.pessoa.rodizio_semanas, d.pessoa.rodizio_semana),
      times: porTime.map(g => ({ teamId: g.team_id, vinculoId: g.linhas[0].id, cultos: g.tipos, permitidos: tiposDoGrupo(g).map(x => x.id) })),
      lideranca: Object.fromEntries(d.times.map(tm => [tm.id, tm.lideranca ?? []])),
      editor: d.editor_culto ?? [],
    };
  }
  const pendentes = det ? operacoesDoRascunho(fichaAtual(det), rascunho).length : 0;

  async function gravar(op: OperacaoFicha, perfilId: string, pessoaId: string) {
    if (op.tipo === "culto") await atualizarVinculo(op.vinculoId, { service_type_ids: op.service_type_ids });
    else if (op.tipo === "semana") await salvarDisponibilidadeDe(perfilId, op.corpo);
    else if (op.tipo === "lider") await (op.por ? tornarLider(pessoaId, op.teamId, op.chave) : tirarLideranca(pessoaId, op.teamId, op.chave));
    else await (op.por ? tornarEditorDeCulto(pessoaId, op.chave) : tirarEditorDeCulto(pessoaId, op.chave));
  }

  // Fechar a ficha (X, tocar fora, voltar do Android) grava o rascunho, um pedido
  // por vez, sem confirmação. Se algo falhar, a ficha fica aberta com o que está
  // gravado de verdade e o aviso diz o que não foi.
  async function fechar() {
    if (salvandoRef.current || ocupado) return;
    const ops = aberta && det ? operacoesDoRascunho(fichaAtual(det), rascunho) : [];
    if (!aberta || !det || ops.length === 0) { setAberta(null); setDet(null); setRascunho(RASCUNHO_VAZIO); return; }
    const perfilId = aberta.id, pessoaId = det.pessoa.id;
    salvandoRef.current = true; setSalvando(true);
    const erros: string[] = [];
    for (const op of ops) {
      try { await gravar(op, perfilId, pessoaId); }
      catch (e: any) { erros.push(e?.message || t("Erro ao salvar")); }
    }
    salvandoRef.current = false; setSalvando(false); setRascunho(RASCUNHO_VAZIO);
    if (erros.length === 0) { setAberta(null); setDet(null); return; }
    await carregarDet(perfilId, true);
    void dlg.avisar(t("Nem tudo foi salvo"), [...new Set(erros)].join("\n"));
  }

  // Semanas da PESSOA (09/11/2026, 1..5, várias): as mesmas que ela marca no
  // app; fora delas o automático não escala. Cultos são por time (abaixo).
  const semanasDet = det ? rascunho.semanas ?? normalizarSemanas(det.pessoa.rodizio_semanas, det.pessoa.rodizio_semana) : [];
  function mudarSemana(n: number) {
    if (!aberta || !det || det.pode_rodizio === false) return;
    // Ao fechar, cada semana mudada vai como um toque: o servidor aplica sobre o gravado.
    setRascunho(r => ({ ...r, semanas: alternar(semanasDet, n) }));
  }

  const timeEscolhido = det?.times.find(x => x.id === timeNovo);
  // Vincular por ÁREA, com busca (Fase 5 · 03/12/2026): a fila única de times explodia.
  const areasParaVincular = agruparTimesPorArea(det?.times ?? [], buscaTime);
  const abertaPorPadrao = areaComecaAberta(areasParaVincular, buscaTime);

  return (
    <SafeAreaView style={styles.safe} edges={["left", "right"]}>
      <View style={styles.header}>
        <Pressable onPress={() => subirUmNivel()} hitSlop={12} accessibilityRole="button" accessibilityLabel={t("Voltar")}>
          <Ionicons name="chevron-back" size={26} color={colors.text} />
        </Pressable>
        <Text style={styles.title}>{t("Pessoas do Servir")}</Text>
        <View style={{ width: 26 }} />
      </View>

      <View style={{ paddingHorizontal: spacing.md }}>
        <Text style={styles.muted}>{t("Busque alguém pra ver os times dela nos times que você supervisiona, vincular e dizer em quais cultos ela serve.")}</Text>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={18} color={colors.textMuted} />
          <TextInput style={styles.searchInput} placeholder={t("Buscar pessoa pelo nome…")} placeholderTextColor={colors.textMuted}
            value={busca} onChangeText={onBusca} autoFocus autoCorrect={false} />
          {buscando && <ActivityIndicator color={colors.primary} />}
        </View>
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.md, paddingBottom: spacing.xl }} keyboardShouldPersistTaps="handled">
        {busca.trim().length < 2 ? (
          <Text style={[styles.muted, { padding: spacing.md, textAlign: "center" }]}>{t("Digite ao menos 2 letras do nome.")}</Text>
        ) : buscaErro ? (
          <Pressable style={{ padding: spacing.md, alignItems: "center" }} onPress={() => onBusca(busca)} accessibilityRole="button">
            <Text style={[styles.muted, { textAlign: "center" }]}>{t("Falha ao buscar. Toque pra tentar de novo.")}</Text>
          </Pressable>
        ) : (!buscando && resultados.length === 0) ? (
          <View style={styles.cardTime}>
            <Text style={styles.cardTimeNome}>{t("Ninguém com esse nome")}</Text>
            <Text style={[styles.pequeno, { color: colors.textMuted }]}>
              {t("Convide {nome} para preencher a ficha de voluntário. Depois da inscrição, a pessoa aparece aqui para você vincular a um time.").replace("{nome}", busca.trim())}
            </Text>
            <View style={[styles.chips, { marginTop: spacing.sm }]}>
              {([["copiar", "copy-outline", "Copiar link"], ["whatsapp", "logo-whatsapp", "WhatsApp"], ["qr", "qr-code-outline", "QR code"]] as const).map(([como, icone, rotulo]) => (
                <Pressable key={como} onPress={() => convidar(como)} disabled={conviteCarregando} accessibilityRole="button"
                  style={[styles.chip, { flexDirection: "row", alignItems: "center", gap: 6 }]}>
                  <Ionicons name={icone} size={16} color={colors.primary} />
                  <Text style={styles.chipTxt}>{t(rotulo)}</Text>
                </Pressable>
              ))}
              {conviteCarregando && <ActivityIndicator color={colors.primary} />}
            </View>
          </View>
        ) : (<>
        {totalBusca > resultados.length && (
          <Text style={[styles.pequeno, { color: colors.textMuted, textAlign: "center", paddingVertical: 6 }]}>
            {t("Mostrando")} {resultados.length} {t("de")} {totalBusca}. {t("Digite mais do nome pra achar quem falta.")}
          </Text>
        )}
        {resultados.map(p => (
          <Pressable key={p.id} style={styles.linha} onPress={() => abrir(p)} accessibilityRole="button" accessibilityLabel={`${t("Abrir")} ${p.full_name}`}>
            {p.avatar_url ? (
              <Image source={{ uri: p.avatar_url }} style={styles.avatar} accessibilityIgnoresInvertColors />
            ) : (
              <View style={[styles.avatar, { backgroundColor: colors.primary + "22" }]}>
                <Text style={[styles.avatarTxt, { color: colors.primary }]}>{iniciais(p.full_name)}</Text>
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={styles.pessoaNome} numberOfLines={1}>{p.full_name}</Text>
              <Text style={[styles.pequeno, { color: colors.textMuted }]} numberOfLines={p.inscricao ? 2 : 1}>
                {p.inscricao ? linhaInscricao(p.inscricao, t) : p.times.length ? p.times.join(" · ") : t("Sem time")}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>
        ))}
        </>)}
      </ScrollView>

      {/* Ficha da pessoa */}
      <Modal visible={!!aberta} animationType="slide" transparent statusBarTranslucent onRequestClose={fechar}>
        <TecladoSeguro style={styles.modalWrap}>
          {/* Tocar fora da ficha fecha e salva, igual ao X. */}
          <Pressable style={StyleSheet.absoluteFill} onPress={fechar} accessible={false} />
          <View style={[styles.sheet, { paddingBottom: fundoDaFolha(insets.bottom), maxHeight: "92%" }]}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle} numberOfLines={1}>{aberta?.full_name}</Text>
              {salvando ? <ActivityIndicator color={colors.primary} accessibilityLabel={t("Salvando…")} /> : (
                <Pressable onPress={fechar} hitSlop={12} accessibilityRole="button" accessibilityLabel={pendentes ? t("Fechar e salvar") : t("Fechar")}>
                  <Ionicons name="close" size={24} color={colors.text} />
                </Pressable>
              )}
            </View>
            {pendentes > 0 && !salvando && (
              <Text style={[styles.pequeno, { color: colors.primary, marginBottom: 6 }]}>{t("As mudanças são salvas quando você fecha a ficha.")}</Text>
            )}
            {salvando && <Text style={[styles.pequeno, { color: colors.textMuted, marginBottom: 6 }]}>{t("Salvando…")}</Text>}

            {!det && !detErro ? (
              <SkeletonLista itens={3} alturaItem={84} style={{ marginTop: 16 }} />
            ) : detErro ? (
              <Pressable style={styles.center} onPress={() => aberta && carregarDet(aberta.id)} accessibilityRole="button">
                <Text style={[styles.muted, { textAlign: "center" }]}>{detErro}</Text>
                <Text style={[styles.pequeno, { color: colors.primary, marginTop: 8 }]}>{t("Tentar de novo")}</Text>
              </Pressable>
            ) : det && (
              <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} pointerEvents={salvando ? "none" : "auto"}>
                {det.pessoa.telefone ? <Text style={[styles.pequeno, { color: colors.textMuted }]}>{det.pessoa.telefone}</Text> : null}
                {det.inscricao && (
                  <View style={[styles.cardTime, { marginTop: spacing.sm }]}>
                    <Text style={[styles.pequeno, { color: colors.text, fontWeight: "700" }]}>
                      {t("Inscrição de voluntário")} · {t(ETAPA_INSCRICAO[det.inscricao.status] ?? det.inscricao.status)}
                    </Text>
                    {!!turnoInscricao && (
                      <Text style={[styles.pequeno, { color: colors.text }]}>{t(turnoInscricao)}</Text>
                    )}
                    <Text style={[styles.pequeno, { color: colors.textMuted }]}>{t("Ao vincular a um time, a inscrição avança na fila do sistema.")}</Text>
                  </View>
                )}

                {/* Disponibilidade da pessoa (09/11/2026 · era o domingo de preferência) */}
                <Text style={styles.secao}>{t("Quando pode servir")}</Text>
                {det.pode_rodizio === false && (
                  <Text style={[styles.muted, { marginBottom: 6 }]}>{t("Vincule a pessoa a um time seu pra poder ajustar a disponibilidade dela.")}</Text>
                )}
                <View style={[styles.chips, det.pode_rodizio === false && { opacity: 0.45 }]} pointerEvents={det.pode_rodizio === false ? "none" : "auto"}>
                  {SEMANAS_DO_MES.map(n => {
                    const ativo = semanasDet.includes(n);
                    return (
                      <Pressable key={n} onPress={() => mudarSemana(n)} accessibilityRole="checkbox" accessibilityState={{ checked: ativo }} accessibilityLabel={`${n}ª ${t("semana")}`}
                        style={[styles.chip, ativo && styles.chipAtivo]}>
                        <Text style={[styles.chipTxt, ativo && styles.chipTxtAtivo]}>{n}ª</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={[styles.pequeno, { color: colors.textMuted, marginTop: 6 }]}>
                  {semanasDet.length === 0
                    ? t("Nada marcado: disponível em todas as semanas.")
                    : t("Fora do que está marcado, a escala automática não coloca esta pessoa.")}
                </Text>

                {/* Datas que a pessoa bloqueou (03/12/2026): o supervisor vê o mesmo que ela. */}
                {det.indisponibilidades !== undefined && (
                  <>
                    <Text style={styles.secao}>{t("Datas bloqueadas")}</Text>
                    {det.indisponibilidades.length === 0 && <Text style={styles.muted}>{t("Nenhuma data bloqueada.")}</Text>}
                    {det.indisponibilidades.map(b => (
                      <Text key={b.id} style={[styles.pequeno, { color: colors.text, marginBottom: 4 }]}>
                        {rotuloDoBloqueio(b)}
                      </Text>
                    ))}
                  </>
                )}

                {/* Times atuais */}
                <Text style={styles.secao}>{t("Times")}</Text>
                {porTime.length === 0 && (
                  <Text style={styles.muted}>{det.escopo === "lider" ? t("Ainda não está em nenhum time seu.") : t("Ainda não está em nenhum time.")}</Text>
                )}
                {/* Recorte do LÍDER: os outros times dela ficam escondidos, mas DITOS —
                    sumir em silêncio pareceria "ela não serve em mais nada". */}
                {(det.vinculos_fora ?? 0) > 0 && (
                  <Text style={[styles.pequeno, { color: colors.textMuted, marginBottom: 6 }]}>
                    {(det.vinculos_fora === 1 ? t("Serve também em 1 função de outro time, que você não supervisiona.") : t("Serve também em {n} funções de outros times, que você não supervisiona.")).replace("{n}", String(det.vinculos_fora))}
                  </Text>
                )}
                {porTime.map(g => (
                  <View key={g.team_id} style={styles.cardTime}>
                    <Text style={styles.cardTimeNome}>{g.nome}</Text>
                    {g.linhas.map(v => (
                      <View key={v.id} style={styles.funcaoLinha}>
                        <Text style={[styles.pequeno, { color: colors.text, flex: 1 }]}>{v.position_name || t("Sem função definida")}</Text>
                        {ocupado === `tirar:${v.id}` ? <ActivityIndicator color={colors.textMuted} /> : (
                          <Pressable onPress={() => tirar(v)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`${t("Tirar")} ${t("de")} ${g.nome}`}>
                            <Ionicons name="close-circle" size={20} color={colors.textMuted} />
                          </Pressable>
                        )}
                      </View>
                    ))}
                    <Text style={[styles.pequeno, { color: colors.textMuted, marginTop: 6 }]}>
                      {cultosNaTela(g) === null ? t("Serve em todos os cultos") : t("Serve só nestes cultos:")}
                    </Text>
                    <View style={styles.chips}>
                      {tiposDoGrupo(g).map(tp => {
                        const naTela = cultosNaTela(g);
                        const marcado = naTela === null || naTela.includes(tp.id);
                        return (
                          <Pressable key={tp.id} onPress={() => alternarCulto(g, tp.id)} disabled={!!ocupado} accessibilityRole="checkbox" accessibilityState={{ checked: marcado }}
                            style={[styles.chip, marcado && styles.chipAtivo]}>
                            <Text style={[styles.chipTxt, marcado && styles.chipTxtAtivo]}>{tp.name}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    {/* Liderança do time (servidor novo manda `opcoes_culto`). */}
                    {det.opcoes_culto && (() => {
                      const tm = det.times.find(x => x.id === g.team_id);
                      if (!tm) return null;
                      const lid = liderancaNaTela(tm);
                      const aberto = liderAberto === g.team_id;
                      return (
                        <View style={styles.liderBox}>
                          <Pressable style={styles.funcaoLinha} onPress={() => setLiderAberto(aberto ? null : g.team_id)} accessibilityRole="button" accessibilityState={{ expanded: aberto }}>
                            <Ionicons name={lid.length ? "star" : "star-outline"} size={16} color={lid.length ? colors.primary : colors.textMuted} />
                            <Text style={[styles.pequeno, { color: lid.length ? colors.primary : colors.text, flex: 1, fontWeight: "700" }]}>
                              {lid.length ? `${t("Supervisor do time")} · ${lid.includes("todos") ? t("todos os cultos") : lid.map(rotuloCulto).join(", ")}` : t("Tornar supervisor do time")}
                            </Text>
                            <Ionicons name={aberto ? "chevron-up" : "chevron-down"} size={16} color={colors.textMuted} />
                          </Pressable>
                          {aberto && (!det.tem_cadastro ? (
                            <Text style={styles.muted}>{t("Ainda não tem o cadastro da igreja ligado ao perfil de voluntário. Ligue em Voluntariado › Supervisores, no sistema, para poder dar a supervisão.")}</Text>
                          ) : (
                            <>
                              <Text style={[styles.pequeno, { color: colors.textMuted, marginBottom: 4 }]}>{t("Supervisor em quais cultos? Toque de novo para tirar.")}</Text>
                              <View style={styles.chips}>
                                {det.opcoes_culto.map(o => {
                                  const marcado = lid.includes(o.chave);
                                  // "Todos" já cobre os avulsos: eles ficam apagados enquanto "Todos" estiver marcado.
                                  const coberto = o.chave !== "todos" && lid.includes("todos");
                                  return (
                                    <Pressable key={o.chave} onPress={() => alternarLider(tm, o.chave)} disabled={!!ocupado || coberto} accessibilityRole="checkbox" accessibilityState={{ checked: marcado || coberto, disabled: coberto }}
                                      style={[styles.chip, (marcado || coberto) && styles.chipAtivo, coberto && { opacity: 0.45 }]}>
                                      <Text style={[styles.chipTxt, (marcado || coberto) && styles.chipTxtAtivo]}>{t(o.rotulo)}</Text>
                                    </Pressable>
                                  );
                                })}
                              </View>
                            </>
                          ))}
                        </View>
                      );
                    })()}
                  </View>
                ))}

                {/* Líder da área (01/12/2026): só funcionário e só pelo ERP. Aqui só aparece. */}
                {(det.lider_areas?.length ?? 0) > 0 && (
                  <View style={[styles.liderBox, { flexDirection: "row", alignItems: "center", gap: 8 }]}>
                    <Ionicons name="shield-checkmark" size={16} color={colors.primary} />
                    <Text style={[styles.pequeno, { color: colors.text, flex: 1 }]}>
                      {t("Líder da área")} · {det.lider_areas!.join(", ")} · {t("definido no sistema")}
                    </Text>
                  </View>
                )}

                {/* Supervisor de culto (só admin; a rota ainda se chama editor-culto): monta a escala de TODOS os times daquele culto. */}
                {det.pode_editor_culto && det.opcoes_culto && (
                  <>
                    <Text style={styles.secao}>{t("Supervisor de culto")}</Text>
                    <Text style={[styles.pequeno, { color: colors.textMuted, marginBottom: 6 }]}>{t("Monta a escala de todos os times no culto marcado.")}</Text>
                    <View style={styles.chips}>
                      {det.opcoes_culto.map(o => {
                        const ed = editorNaTela();
                        const marcado = ed.includes(o.chave);
                        // "Todos os cultos" (01/12): o servidor grava um por culto e devolve ["todos"];
                        // os avulsos ficam apagados enquanto ele estiver marcado, como no supervisor de time.
                        const coberto = o.chave !== "todos" && ed.includes("todos");
                        return (
                          <Pressable key={o.chave} onPress={() => alternarEditor(o.chave)} disabled={!!ocupado || coberto} accessibilityRole="checkbox" accessibilityState={{ checked: marcado || coberto, disabled: coberto }}
                            style={[styles.chip, (marcado || coberto) && styles.chipAtivo, coberto && { opacity: 0.45 }]}>
                            <Text style={[styles.chipTxt, (marcado || coberto) && styles.chipTxtAtivo]}>{t(o.rotulo)}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </>
                )}

                {/* Vincular a um time */}
                <Text style={styles.secao}>{det.escopo === "lider" ? t("Vincular a um time seu") : t("Vincular a um time")}</Text>
                {det.times.length > 6 && (
                  <View style={styles.searchBox}>
                    <Ionicons name="search" size={18} color={colors.textMuted} />
                    <TextInput style={styles.searchInput} placeholder={t("Buscar time ou função…")} placeholderTextColor={colors.textMuted}
                      value={buscaTime} onChangeText={setBuscaTime} autoCorrect={false} accessibilityLabel={t("Buscar time ou função…")} />
                  </View>
                )}
                {det.times.length === 0 && <Text style={styles.muted}>{t("Você não supervisiona nenhum time.")}</Text>}
                {det.times.length > 0 && areasParaVincular.length === 0 && <Text style={styles.muted}>{t("Nenhum time com esse nome.")}</Text>}
                {areasParaVincular.map(g => {
                  const chave = g.area ?? "";
                  const temEscolhido = g.times.some(tm => tm.id === timeNovo);
                  const areaAberta = areasAbertas[chave] ?? (abertaPorPadrao || temEscolhido);
                  return (
                    <View key={chave} style={{ marginBottom: 6 }}>
                      <Pressable onPress={() => setAreasAbertas(prev => ({ ...prev, [chave]: !areaAberta }))} accessibilityRole="button" accessibilityState={{ expanded: areaAberta }}
                        accessibilityLabel={`${g.area ?? t("Sem área")}, ${g.times.length}`}
                        style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 8 }}>
                        <Text style={[styles.pequeno, { color: colors.text, fontWeight: "700" }]}>{g.area ?? t("Sem área")} · {g.times.length}</Text>
                        <Ionicons name={areaAberta ? "chevron-up" : "chevron-down"} size={18} color={colors.textMuted} />
                      </Pressable>
                      {areaAberta && (
                        <View style={styles.chips}>
                          {g.times.map(tm => {
                            const ativo = timeNovo === tm.id;
                            return (
                              <Pressable key={tm.id} onPress={() => { setTimeNovo(ativo ? "" : tm.id); setFuncaoNova(""); }} accessibilityRole="button" accessibilityState={{ selected: ativo }}
                                style={[styles.chip, ativo && styles.chipAtivo]}>
                                <Text style={[styles.chipTxt, ativo && styles.chipTxtAtivo]}>{tm.name}</Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      )}
                    </View>
                  );
                })}
                {timeEscolhido && (
                  <>
                    <Text style={[styles.pequeno, { color: colors.textMuted, marginTop: 6, marginBottom: 4 }]}>{t("Função em")} {timeEscolhido.name}</Text>
                    <View style={styles.chips}>
                      {timeEscolhido.posicoes.map(p => {
                        const ativo = funcaoNova === p.id;
                        return (
                          <Pressable key={p.id} onPress={() => setFuncaoNova(ativo ? "" : p.id)} accessibilityRole="button" accessibilityState={{ selected: ativo }}
                            style={[styles.chip, ativo && styles.chipAtivo]}>
                            <Text style={[styles.chipTxt, ativo && styles.chipTxtAtivo]}>{p.name}</Text>
                          </Pressable>
                        );
                      })}
                      {timeEscolhido.posicoes.length === 0 && (
                        <Text style={styles.muted}>
                          {timeEscolhido.todas_ocupadas ? t("Já está em todas as funções desta equipe.") : t("Sem funções definidas nesta equipe.")}
                        </Text>
                      )}
                    </View>
                    <Pressable style={[styles.botao, (!!ocupado || !funcaoNova) && { opacity: 0.6 }]} onPress={vincular} disabled={!!ocupado || !funcaoNova} accessibilityRole="button" accessibilityState={{ disabled: !!ocupado || !funcaoNova }}>
                      {ocupado === "vincular" ? <ActivityIndicator color="#fff" /> : (
                        <>
                          <Ionicons name="person-add" size={18} color="#fff" />
                          <Text style={styles.botaoTxt}>{t("Vincular a")} {timeEscolhido.name}</Text>
                        </>
                      )}
                    </Pressable>
                  </>
                )}
                <View style={{ height: spacing.lg }} />
              </ScrollView>
            )}
          </View>
        </TecladoSeguro>
      </Modal>
      <Modal visible={qrAberto && !!convite} animationType="fade" transparent statusBarTranslucent onRequestClose={() => setQrAberto(false)}>
        <Pressable style={[styles.modalWrap, { justifyContent: "center", padding: spacing.lg }]} onPress={() => setQrAberto(false)} accessibilityRole="button" accessibilityLabel={t("Fechar")}>
          <View style={[styles.sheet, { borderRadius: radius.lg, alignItems: "center" }]}>
            <Text style={styles.sheetTitle}>{t("Aponte a câmera do celular")}</Text>
            <Text style={[styles.pequeno, { color: colors.textMuted, textAlign: "center", marginVertical: spacing.sm }]}>{t("Abre a ficha de voluntário com o nome já preenchido.")}</Text>
            {convite && <View style={{ padding: 12, backgroundColor: "#fff", borderRadius: radius.md }}><QRCode value={convite.url} size={220} /></View>}
          </View>
        </Pressable>
      </Modal>
      <dlg.Dialogo />
    </SafeAreaView>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: c.background },
    header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
    title: { color: c.text, fontSize: font.size.lg, fontWeight: "700" },
    center: { alignItems: "center", justifyContent: "center", padding: spacing.lg },
    muted: { color: c.textMuted, fontSize: font.size.sm },
    pequeno: { fontSize: font.size.sm },
    searchBox: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: c.surfaceAlt, borderRadius: radius.md, paddingHorizontal: 12, marginTop: spacing.sm, marginBottom: spacing.sm, borderWidth: 1, borderColor: c.border },
    searchInput: { flex: 1, color: c.text, paddingVertical: 10, fontSize: font.size.md },
    linha: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.border },
    avatar: { height: 36, width: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
    avatarTxt: { fontSize: font.size.sm - 1, fontWeight: "700" },
    pessoaNome: { color: c.text, fontSize: font.size.md, fontWeight: "600" },
    modalWrap: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.45)" },
    sheet: { backgroundColor: c.background, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.md },
    sheetHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.sm, gap: 12 },
    sheetTitle: { color: c.text, fontSize: font.size.lg, fontWeight: "800", flex: 1 },
    secao: { color: c.text, fontSize: font.size.sm, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.4, marginTop: spacing.md, marginBottom: 6 },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.full, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
    chipAtivo: { borderColor: c.primary, backgroundColor: c.primary + "18" },
    chipTxt: { color: c.text, fontSize: font.size.sm, fontWeight: "600" },
    chipTxtAtivo: { color: c.primary },
    cardTime: { borderWidth: 1, borderColor: c.border, borderRadius: radius.md, padding: spacing.sm, marginBottom: spacing.sm, backgroundColor: c.surface },
    cardTimeNome: { color: c.text, fontSize: font.size.md, fontWeight: "800", marginBottom: 4 },
    funcaoLinha: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 4 },
    botao: { marginTop: spacing.sm, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: c.primary, borderRadius: radius.md, paddingVertical: 12 },
    botaoTxt: { color: "#fff", fontWeight: "800", fontSize: font.size.md, flexShrink: 1 },
    liderBox: { marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: c.border },
  });
