import { KidsSerieAnual } from '@/components/kids/KidsSerieAnual';
import { ScrollView } from "@/components/navigation/DockContent";
import { Text, TextInput } from "@/components/ui/Typography";
import { useCallback, useMemo, useState } from "react";
import {
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import QRCode from "react-native-qrcode-svg";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { GlassCard } from "@/components/ui/GlassCard";
import { TecladoSeguro } from "@/components/ui/TecladoSeguro";
import { useColors } from "@/contexts/ThemeContext";
import { SkeletonLista } from "@/components/anim/Skeleton";
import { useT } from "@/lib/i18n";
import { subirUmNivel } from "@/lib/hierarquia";
import { apiGet, apiPost } from "@/lib/api";
import {
  cultoInicial,
  cultosParaSelecao,
  filhosDeInclusao,
  montarCorpoPreCheckin,
  normalizarMeusFilhos,
  primeiroNome,
  rotuloCulto,
  textoConsentimento,
  validadeBRT,
  type MeusFilhosApp,
  type PreCheckinApp,
} from "@/lib/kidsPreCheckin";
import { cachePapelInclusao } from "@/lib/cachePapelInclusao";
import { useAuth } from "@/contexts/AuthContext";
import { font, radius, spacing, type Palette } from "@/constants/theme";

// ════════════════════════════════════════════════════════════════════════════
//  Pré-check-in do Kids (07/12/2026 · decisões do Matheus)
//  - o responsável escolhe o CULTO (cultos com Kids dos próximos dias; um só já
//    vem marcado) e as crianças;
//  - no totem, ele mesmo toca em "Tenho um código" e digita: sai a etiqueta igual
//    a um check-in comum;
//  - criança de inclusão: caixa de autorização NUNCA pré-marcada. Sem ela o
//    pré-check-in vale igual; só a equipe de inclusão não é avisada.
//  A régua mora em `lib/kidsPreCheckin.ts` (pura, testada). Servidor antigo
//  degrada sem quebrar: sem escolha de culto e sem autorização.
// ════════════════════════════════════════════════════════════════════════════

type Solicitacao = {
  id: string;
  crianca_nome: string;
  status: "pendente" | "aprovado" | "rejeitado" | "cancelado";
  motivo_rejeicao: string | null;
  created_at: string;
};

function idadeLabel(nascimento: string | null): string {
  if (!nascimento) return "";
  const nasc = new Date(nascimento);
  if (isNaN(nasc.getTime())) return "";
  const agora = new Date();
  let meses =
    (agora.getFullYear() - nasc.getFullYear()) * 12 +
    (agora.getMonth() - nasc.getMonth());
  if (agora.getDate() < nasc.getDate()) meses -= 1;
  if (meses < 0) meses = 0;
  if (meses < 24) return `${meses} ${meses === 1 ? "mês" : "meses"}`;
  const anos = Math.floor(meses / 12);
  return `${anos} ${anos === 1 ? "ano" : "anos"}`;
}

export default function KidsScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  const { user } = useAuth();
  const uid = user?.id ?? null;

  const [carregando, setCarregando] = useState(true);
  const [dados, setDados] = useState<MeusFilhosApp | null>(null);
  const [modo, setModo] = useState<"lista" | "selecao">("selecao");
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const [cultoId, setCultoId] = useState<string | null>(null);
  // O código aberto em "Trocar crianças" (null = código novo / "outro culto").
  const [editandoId, setEditandoId] = useState<string | null>(null);
  // O pré-check-in que está sendo trocado tinha avisado a equipe? Sem marcar a
  // autorização de novo, o servidor retira o aviso: a tela diz isso antes.
  const [trocandoAvisado, setTrocandoAvisado] = useState(false);
  // ⚠️ NUNCA nasce marcado (nem ao trocar um pré-check-in que já avisou).
  const [consentimento, setConsentimento] = useState(false);
  const [nota, setNota] = useState("");
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [erroGerar, setErroGerar] = useState<string | null>(null);
  const [avisosEquipe, setAvisosEquipe] = useState<number | null>(null);
  const [equipeInclusao, setEquipeInclusao] = useState(false);
  const [solicitacoes, setSolicitacoes] = useState<Solicitacao[]>([]);
  const [solicitacoesFalhou, setSolicitacoesFalhou] = useState(false);

  const filhos = useMemo(() => dados?.filhos ?? [], [dados]);
  const preCheckins = dados?.preCheckins ?? [];
  const cultosKids = dados?.cultosKids ?? null;
  const consentimentoInclusao = dados?.consentimentoInclusao ?? null;

  // ⚠️ O servidor guarda UM código por responsável por dia: a seleção só oferece
  // cultos de dias SEM código (mais o dia do código que está sendo trocado), para
  // ninguém sobrescrever outro código sem saber (`cultosParaSelecao`).
  const editando = useMemo(() => preCheckins.find((p) => p.id === editandoId) ?? null, [preCheckins, editandoId]);
  const cultosSelecao = useMemo(() => cultosParaSelecao(cultosKids, preCheckins, editando), [cultosKids, preCheckins, editando]);

  function abrirSelecao(base: MeusFilhosApp, pre: PreCheckinApp | null) {
    const ids = new Set(base.filhos.map((f) => f.id));
    setSelecionados(new Set(pre ? pre.crianca_ids.filter((id) => ids.has(id)) : [...ids]));
    setEditandoId(pre?.id ?? null);
    setCultoId(cultoInicial(cultosParaSelecao(base.cultosKids, base.preCheckins, pre), pre?.culto?.id ?? null));
    setTrocandoAvisado(pre?.equipe_avisada === true);
    setConsentimento(false);
    setNota("");
    setErroGerar(null);
    setModo("selecao");
  }

  // `forcar`: atualização pedida pela pessoa ("Tentar de novo") ignora o cache do
  // papel da equipe; o foco da tela usa a memória de 5 minutos.
  const carregar = useCallback(async (opcoes?: { forcar?: boolean }) => {
    setErro(null);
    try {
      const novo = normalizarMeusFilhos(await apiGet<unknown>("/app/kids/meus-filhos"), Date.now());
      setDados(novo);
      // Com código válido abre na lista; sem nenhum, já abre na seleção.
      if (novo.preCheckins.length > 0) setModo("lista");
      else abrirSelecao(novo, null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : t("Não foi possível carregar."));
    } finally {
      setCarregando(false);
    }
    // Equipe de inclusão (lista do admin + escaladas do time Inclusão Kids): o
    // servidor decide; falha só esconde a entrada. 5 minutos em memória por
    // conta (`lib/cachePapelInclusao`).
    cachePapelInclusao
      .obter(uid, () => apiGet<unknown>("/app/kids/inclusao/papel", uid ? { expectedUserId: uid } : undefined), { forcar: opcoes?.forcar === true })
      .then((p) => setEquipeInclusao(p.equipe))
      .catch(() => setEquipeInclusao(false));
    // Solicitações de vínculo (best-effort · não bloqueia a tela) — mas a
    // falha precisa ser visível: quem tem vínculo em análise via a tela limpa
    // e achava que a solicitação tinha sumido.
    apiGet<{ solicitacoes: Solicitacao[] }>("/app/kids/minhas-solicitacoes")
      .then((r) => { setSolicitacoes(r.solicitacoes || []); setSolicitacoesFalhou(false); })
      .catch(() => setSolicitacoesFalhou(true));
  }, [t, uid]);

  useFocusEffect(
    useCallback(() => {
      carregar();
    }, [carregar])
  );

  function toggle(id: string) {
    // ⚠️ A autorização vale para as crianças de inclusão NOMEADAS no texto. Mudou
    // quem é de inclusão na seleção (entrou ou saiu uma), a caixa volta a ficar
    // desmarcada: marcar para a Laura não pode passar a valer para o irmão que
    // entrou depois, porque o servidor aplica a autorização a TODAS as crianças
    // de inclusão do pedido.
    if (filhos.some((f) => f.id === id && f.inclusao)) setConsentimento(false);
    setSelecionados((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const inclusaoSel = useMemo(() => filhosDeInclusao(filhos, selecionados), [filhos, selecionados]);
  const mostrarConsentimento = !!consentimentoInclusao && inclusaoSel.length > 0;
  const semCulto = cultosSelecao !== null && cultosSelecao.length === 0;
  // Culto marcado que saiu da lista oferecida conta como "falta escolher".
  const faltaCulto = cultosSelecao !== null && cultosSelecao.length > 0 && !cultosSelecao.some((c) => c.id === cultoId);

  async function gerar() {
    const ids = [...selecionados].filter((id) => filhos.some((f) => f.id === id));
    if (ids.length === 0 || semCulto) return;
    if (faltaCulto) {
      setErroGerar(t("Escolha o culto."));
      return;
    }
    setGerando(true);
    setErroGerar(null);
    try {
      const corpo = montarCorpoPreCheckin({
        criancaIds: ids,
        cultoId,
        temInclusao: mostrarConsentimento,
        consentimento,
        versao: consentimentoInclusao?.versao ?? null,
        nota,
      });
      const resp = await apiPost<{ avisos_equipe?: number }>("/app/kids/pre-checkin", corpo);
      setAvisosEquipe(typeof resp?.avisos_equipe === "number" ? resp.avisos_equipe : null);
      await carregar();
    } catch (e) {
      const err = e as Error & { corpo?: { code?: string } };
      if (err.corpo?.code === "kids_culto_invalido" || err.corpo?.code === "kids_sem_culto") {
        // O culto saiu da lista (terminou ou foi removido): recarrega os cultos.
        const generico = !err.message || /^Erro \d+$/.test(err.message);
        setErroGerar(generico ? t("Este culto não está mais disponível. Escolha outro.") : err.message);
        const novo = await apiGet<unknown>("/app/kids/meus-filhos")
          .then((raw) => normalizarMeusFilhos(raw, Date.now()))
          .catch(() => null);
        if (novo) {
          setDados(novo);
          const editandoNovo = novo.preCheckins.find((p) => p.id === editandoId) ?? null;
          setCultoId((atual) => cultoInicial(cultosParaSelecao(novo.cultosKids, novo.preCheckins, editandoNovo), atual));
        }
      } else {
        setErroGerar(err.message || t("Não foi possível gerar o check-in."));
      }
    } finally {
      setGerando(false);
    }
  }

  // "Para outro culto" só existe se sobra culto num dia SEM código: escolher um
  // dia que já tem código sobrescreveria aquele código (e poderia retirar o aviso
  // da equipe) sem dizer nada. Para mexer num dia com código, "Trocar crianças".
  const temCultoLivre = (cultosParaSelecao(cultosKids, preCheckins, null)?.length ?? 0) > 0;

  const renderPre = (pre: PreCheckinApp) => {
    const nomes = pre.crianca_ids
      .map((id) => filhos.find((f) => f.id === id)?.nome)
      .filter(Boolean) as string[];
    const validade = validadeBRT(pre.expira_em);
    return (
      <View key={pre.id} style={{ gap: spacing.sm }}>
        <GlassCard style={styles.qrCard}>
          {!!pre.culto && (
            <>
              <Text style={styles.cultoTitulo}>{rotuloCulto(pre.culto)}</Text>
              {!!pre.culto.nome && <Text style={styles.cultoNome}>{pre.culto.nome}</Text>}
            </>
          )}
          <Text style={styles.qrLabel}>{t("No totem do Kids, toque em “Tenho um código” e digite:")}</Text>
          <Text style={styles.codigo} accessibilityLabel={`${t("Código")} ${pre.codigo.split("").join(" ")}`}>{pre.codigo}</Text>
          <View style={styles.qrBox}>
            <QRCode value={pre.codigo} size={170} backgroundColor="#ffffff" color="#0B1F26" />
          </View>
          {!!validade && <Text style={styles.validade}>{t("Válido até")} {validade}</Text>}
          {pre.equipe_avisada && (
            <View style={styles.avisadaRow}>
              <Ionicons name="heart-circle" size={18} color={colors.success} />
              <Text style={styles.avisadaTxt}>{t("A equipe de inclusão do Kids foi avisada.")}</Text>
            </View>
          )}
        </GlassCard>

        <GlassCard style={styles.card}>
          <Text style={styles.cardTitle}>
            {nomes.length === 1 ? t("Criança no check-in") : t("Crianças no check-in")}
          </Text>
          {nomes.map((nome) => (
            <View key={nome} style={styles.nomeRow}>
              <Ionicons name="checkmark-circle" size={18} color={colors.brandMid} />
              <Text style={styles.nomeTxt}>{nome}</Text>
            </View>
          ))}
          <Button title={t("Trocar crianças")} variant="ghost" onPress={() => dados && abrirSelecao(dados, pre)} />
        </GlassCard>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={["left", "right"]}>
      <Stack.Screen options={{ headerShown: false }} />
      {/* Campo da nota do dia: no Android (edge-to-edge) a janela não encolhe
          com o teclado, então a tela precisa do compensador padrão do app. */}
      <TecladoSeguro style={styles.flex}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <View style={styles.header}>
          <Pressable onPress={() => subirUmNivel()} hitSlop={8} style={styles.back} accessibilityRole="button" accessibilityLabel={t("Voltar")}>
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </Pressable>
          <Text style={styles.title}>{t("Check-in Kids")}</Text>
          <View style={{ width: 24 }} />
        </View>

        <Text style={styles.intro}>
          {t("Faça o pré-check-in dos seus filhos pelo celular. No dia, no totem do Kids, toque em “Tenho um código” e digite o código: as etiquetas saem como num check-in comum. A retirada continua presencial.")}
        </Text>

        {equipeInclusao && (
          <Pressable
            style={styles.equipeCard}
            onPress={() => router.navigate({ pathname: "/kids-inclusao", params: { origem: "kids" } } as any)}
            accessibilityRole="button"
            accessibilityLabel={t("Inclusão Kids")}
          >
            <Ionicons name="heart-circle" size={22} color={colors.brandMid} />
            <View style={{ flex: 1 }}>
              <Text style={styles.equipeTitulo}>{t("Inclusão Kids")}</Text>
              <Text style={styles.equipeTxt}>{t("Veja as crianças de inclusão que vêm aos próximos cultos e se prepare para recebê-las.")}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
          </Pressable>
        )}

        {filhos.map(f => <KidsSerieAnual key={f.id} criancaId={f.id} nome={f.nome} />)}

        {/* Solicitações de vínculo em análise / recusadas */}
        {solicitacoesFalhou && solicitacoes.length === 0 && (
          <View style={styles.solRow}>
            <Ionicons name="cloud-offline-outline" size={20} color={colors.textMuted} />
            <Text style={[styles.solStatus, { flex: 1 }]}>
              {t("Não foi possível verificar suas solicitações de vínculo. Puxe pra atualizar.")}
            </Text>
          </View>
        )}
        {solicitacoes
          .filter((s) => s.status === "pendente" || s.status === "rejeitado")
          .map((s) => (
            <View key={s.id} style={[styles.solRow, s.status === "rejeitado" && styles.solRowRej]}>
              <Ionicons
                name={s.status === "pendente" ? "time-outline" : "close-circle-outline"}
                size={20}
                color={s.status === "pendente" ? "#F59E0B" : "#EF4444"}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.solNome}>{s.crianca_nome}</Text>
                <Text style={styles.solStatus}>
                  {s.status === "pendente"
                    ? t("Em análise pela equipe Kids")
                    : s.motivo_rejeicao || t("Solicitação recusada. Procure a equipe Kids.")}
                </Text>
              </View>
            </View>
          ))}

        {carregando ? (
          <SkeletonLista itens={3} alturaItem={84} style={{ marginTop: spacing.md }} />
        ) : erro ? (
          <GlassCard style={styles.card}>
            <Text style={styles.cardText}>{erro}</Text>
            <Button title={t("Tentar de novo")} onPress={() => carregar({ forcar: true })} />
          </GlassCard>
        ) : filhos.length === 0 ? (
          <GlassCard style={styles.card}>
            <Ionicons name="happy-outline" size={32} color={colors.brandMid} />
            <Text style={styles.cardTitle}>{t("Nenhuma criança vinculada")}</Text>
            <Text style={styles.cardText}>
              {t("Você ainda não consta como responsável autorizado de nenhuma criança. Solicite o vínculo enviando os documentos — a equipe Kids confere e libera.")}
            </Text>
            <Button title={t("Solicitar vínculo de uma criança")} onPress={() => router.navigate("/kids-solicitar-vinculo")} />
          </GlassCard>
        ) : modo === "lista" && preCheckins.length > 0 ? (
          // ── Códigos ativos (pode haver mais de um dia) ──
          <>
            {avisosEquipe !== null && avisosEquipe > 0 && (
              <View style={styles.okRow}>
                <Ionicons name="checkmark-circle" size={20} color={colors.success} />
                <Text style={[styles.cardText, { flex: 1 }]}>
                  {t("A equipe de inclusão do Kids foi avisada e vai se preparar para receber vocês.")}
                </Text>
              </View>
            )}
            {preCheckins.map(renderPre)}
            {temCultoLivre && dados && (
              <Button title={t("Fazer pré-check-in para outro culto")} variant="ghost" onPress={() => abrirSelecao(dados, null)} />
            )}
          </>
        ) : (
          // ── Culto + crianças (+ autorização de inclusão) → gerar código ──
          <>
            {cultosSelecao !== null && (
              <GlassCard style={styles.card}>
                <Text style={styles.cardTitle}>{t("Para qual culto?")}</Text>
                {semCulto ? (
                  <Text style={styles.cardText}>{t("Não há culto com Kids nos próximos dias.")}</Text>
                ) : (
                  cultosSelecao.map((c) => {
                    const sel = c.id === cultoId;
                    return (
                      <Pressable
                        key={c.id}
                        onPress={() => setCultoId(c.id)}
                        style={({ pressed }) => [styles.cultoRow, sel && styles.cultoRowSel, pressed && styles.pressed]}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: sel }}
                        accessibilityLabel={rotuloCulto(c)}
                      >
                        <Ionicons name={sel ? "radio-button-on" : "radio-button-off"} size={20} color={sel ? colors.primary : colors.textMuted} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.filhoNome}>{rotuloCulto(c)}</Text>
                          {!!c.nome && <Text style={styles.filhoIdade}>{c.nome}</Text>}
                        </View>
                      </Pressable>
                    );
                  })
                )}
              </GlassCard>
            )}

            <GlassCard style={styles.card}>
              <Text style={styles.cardTitle}>{t("Quem vai?")}</Text>
              <Text style={styles.cardText}>{t("Marque as crianças que você vai levar.")}</Text>
              {filhos.map((f) => {
                const marcado = selecionados.has(f.id);
                const idade = idadeLabel(f.data_nascimento);
                return (
                  <Pressable
                    key={f.id}
                    style={({ pressed }) => [styles.filhoRow, pressed && styles.pressed]}
                    onPress={() => toggle(f.id)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: marcado }}
                    accessibilityLabel={f.nome}
                  >
                    <View style={[styles.check, marcado && styles.checkOn]}>
                      {marcado && <Ionicons name="checkmark" size={16} color="#ffffff" />}
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.filhoNome}>{f.nome}</Text>
                      {!!idade && <Text style={styles.filhoIdade}>{idade}</Text>}
                      {!!f.observacoes_medicas && (
                        <View style={styles.obsRow}>
                          <Ionicons name="alert-circle-outline" size={14} color={colors.warning} />
                          <Text style={styles.filhoObs} numberOfLines={2}>{f.observacoes_medicas}</Text>
                        </View>
                      )}
                    </View>
                    <Pressable
                      onPress={() => router.navigate({ pathname: "/kids-filho", params: { id: f.id } })}
                      hitSlop={10}
                      style={styles.filhoInfo}
                      accessibilityRole="button"
                      accessibilityLabel={t("Ver histórico")}
                    >
                      <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
                    </Pressable>
                  </Pressable>
                );
              })}
            </GlassCard>

            {mostrarConsentimento && consentimentoInclusao && (
              <GlassCard style={styles.card}>
                <Text style={styles.cardTitle}>{t("Equipe de inclusão do Kids")}</Text>
                <Checkbox
                  checked={consentimento}
                  onChange={setConsentimento}
                  disabled={gerando}
                  label={textoConsentimento(consentimentoInclusao, inclusaoSel.map((f) => primeiroNome(f.nome)))}
                />
                <Text style={styles.cardText}>
                  {t("Sem esta autorização, o pré-check-in vale do mesmo jeito; só a equipe de inclusão não é avisada antes do culto.")}
                </Text>
                {trocandoAvisado && !consentimento && (
                  <Text style={styles.avisoTroca}>
                    {t("A equipe de inclusão já tinha sido avisada. Para ela continuar avisada, marque a autorização de novo; sem ela, o aviso é retirado.")}
                  </Text>
                )}
                {consentimento && (
                  <View style={styles.notaBox}>
                    <Text style={styles.notaLabel}>{t("Algo que a equipe precise saber hoje? (opcional)")}</Text>
                    <TextInput
                      style={styles.input}
                      value={nota}
                      onChangeText={setNota}
                      placeholder={t("Sono, medo, remédio, o que acalma…")}
                      placeholderTextColor={colors.textMuted}
                      multiline
                      maxLength={500}
                    />
                  </View>
                )}
              </GlassCard>
            )}

            {!!erroGerar && <Text style={styles.erroTxt}>{erroGerar}</Text>}
            <Button
              title={t("Gerar código de pré-check-in")}
              onPress={gerar}
              loading={gerando}
              disabled={selecionados.size === 0 || semCulto || faltaCulto}
            />
            {preCheckins.length > 0 && (
              <Button title={t("Cancelar")} variant="ghost" onPress={() => setModo("lista")} />
            )}
          </>
        )}

        {/* Vincular outra criança (quando já há filhos ou código ativo) */}
        {!carregando && !erro && filhos.length > 0 && (
          <Pressable onPress={() => router.navigate("/kids-solicitar-vinculo")} style={styles.linkRow} accessibilityRole="button">
            <Ionicons name="add-circle-outline" size={18} color={colors.brandMid} />
            <Text style={styles.linkTxt}>{t("Solicitar vínculo de outra criança")}</Text>
          </Pressable>
        )}
      </ScrollView>
      </TecladoSeguro>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    flex: { flex: 1 },
    content: { padding: spacing.lg, paddingBottom: 40, gap: spacing.md },
    header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.xs },
    back: { width: 24 },
    title: { color: colors.text, fontSize: font.size.lg, fontWeight: "800" },
    intro: { color: colors.textMuted, fontSize: font.size.md, lineHeight: 21 },
    card: { gap: spacing.sm, marginTop: spacing.sm, padding: spacing.lg, alignItems: "flex-start" },
    cardTitle: { color: colors.text, fontSize: font.size.lg, fontWeight: "700" },
    cardText: { color: colors.textMuted, fontSize: font.size.sm, lineHeight: 19 },
    qrCard: { gap: spacing.sm, marginTop: spacing.sm, padding: spacing.lg, alignItems: "center" },
    cultoTitulo: { color: colors.text, fontSize: font.size.lg, fontWeight: "800", textAlign: "center" },
    cultoNome: { color: colors.textMuted, fontSize: font.size.sm, textAlign: "center", marginTop: -4 },
    qrLabel: { color: colors.text, fontSize: font.size.md, textAlign: "center", lineHeight: 21 },
    qrBox: { backgroundColor: "#ffffff", padding: spacing.md, borderRadius: radius.lg },
    codigo: { color: colors.text, fontSize: 40, fontWeight: "800", letterSpacing: 6, fontVariant: ["tabular-nums"] },
    validade: { color: colors.textMuted, fontSize: font.size.sm },
    avisadaRow: { flexDirection: "row", alignItems: "center", gap: 6 },
    avisadaTxt: { color: colors.success, fontSize: font.size.sm, fontWeight: "600", flexShrink: 1 },
    okRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.md, borderWidth: 1, borderColor: colors.success },
    nomeRow: { flexDirection: "row", alignItems: "center", gap: 8 },
    nomeTxt: { color: colors.text, fontSize: font.size.md, fontWeight: "600", flexShrink: 1 },
    cultoRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: "transparent", width: "100%" },
    cultoRowSel: { borderColor: colors.primary },
    filhoRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm, width: "100%" },
    pressed: { opacity: 0.6 },
    check: { width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: colors.glassBorder, alignItems: "center", justifyContent: "center" },
    checkOn: { backgroundColor: colors.brandMid, borderColor: colors.brandMid },
    filhoNome: { color: colors.text, fontSize: font.size.md, fontWeight: "700" },
    filhoIdade: { color: colors.textMuted, fontSize: font.size.sm },
    obsRow: { flexDirection: "row", alignItems: "flex-start", gap: 4 },
    filhoObs: { color: colors.warning, fontSize: font.size.sm, flexShrink: 1 },
    filhoInfo: { padding: 4 },
    notaBox: { gap: 6, width: "100%" },
    notaLabel: { color: colors.text, fontSize: font.size.sm, fontWeight: "700" },
    input: { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.sm, color: colors.text, fontSize: font.size.md, minHeight: 70, textAlignVertical: "top", width: "100%" },
    erroTxt: { color: colors.danger, fontSize: font.size.sm },
    avisoTroca: { color: colors.warning, fontSize: font.size.sm, lineHeight: 19, fontWeight: "600" },
    equipeCard: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.primary + "18" },
    equipeTitulo: { color: colors.text, fontSize: font.size.md, fontWeight: "800" },
    equipeTxt: { color: colors.textMuted, fontSize: font.size.sm, lineHeight: 18 },
    solRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: "rgba(245,158,11,0.10)", borderRadius: radius.md, padding: spacing.md, borderWidth: 1, borderColor: "rgba(245,158,11,0.30)" },
    solRowRej: { backgroundColor: "rgba(239,68,68,0.10)", borderColor: "rgba(239,68,68,0.30)" },
    solNome: { color: colors.text, fontSize: font.size.md, fontWeight: "700" },
    solStatus: { color: colors.textMuted, fontSize: font.size.sm, marginTop: 2 },
    linkRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: spacing.sm },
    linkTxt: { color: colors.brandMid, fontSize: font.size.md, fontWeight: "600", flexShrink: 1 },
  });
