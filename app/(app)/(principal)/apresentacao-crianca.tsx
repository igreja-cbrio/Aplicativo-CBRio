import { ScrollView } from "@/components/navigation/DockContent";
import { Text } from "@/components/ui/Typography";
// ============================================================================
// APRESENTAÇÃO DE CRIANÇA · a porta nativa (11/08/2026)
//
// Pedido do Marcos: *"Apresentação de Bebês está fora do app, quero que tudo seja
// dentro do app. Quando a pessoa marcar que quer apresentar bebê, já que já temos
// os dados dela dentro do app, tem que perguntar se o filho é dela; se sim,
// indicar o vínculo, completar os dados se a criança não existir como família já.
// Se for outra pessoa, ela tem que preencher os dados completos dos responsáveis
// e criança, tudo dentro do app e não em link externo."*
//
// ⚠️⚠️ O que existia era um LINK MORTO: `cbrio.org/apresentacao-criancas` não tem
// rota no ERP e devolvia 200 só pelo catch-all do SPA. `apresentacao_bebes` tinha
// 0 linhas — ninguém nunca conseguiu se inscrever.
// ============================================================================
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from '@/contexts/AuthContext';
import { FilhosInscricao, useFilhosInscricao } from '@/components/kids/FilhosInscricao';
import { detalheFilhoInscricao, nascimentoBR, type FilhoDetalhe } from '@/lib/kidsFilhosInscricao';
import { Pressable, StyleSheet, View } from "react-native";
import { SkeletonCard, SkeletonText } from "@/components/anim/Skeleton";
import { Stack, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { TecladoSeguro } from "@/components/ui/TecladoSeguro";
import { useColors } from "@/contexts/ThemeContext";
import { useT } from "@/lib/i18n";
import { useDialogo } from "@/components/ui/Dialogo";
import { subirUmNivel } from "@/lib/hierarquia";
import { ConsentimentosCerimonia, useConsentimentosCerimonia } from '@/components/kids/ConsentimentosCerimonia';
import { apiGet, apiPost } from "@/lib/api";
import { maskCPF, maskDateBR } from "@/lib/validators";
import { acaoAoFechar } from "@/lib/descartarRascunho";
import {
  avisoDoVinculo,
  faltaNoPedido,
  nascimentoParaISO,
  podeEnviarPedido,
  outroEmBranco,
  VAZIO_OUTRO,
  VAZIO_SAUDE,
  PERGUNTAS_SAUDE,
  saudeParaPayload,
  avisaPagerInclusao,
  type SaudeForm,
  type CriancaForm,
  type OutroResponsavelForm,
  type QuemApresenta,
  type ResponsavelForm,
} from "@/lib/apresentacaoCrianca";
import { font, radius, spacing, type Palette } from "@/constants/theme";

// ⚠️⚠️ `crianca_nome`, NÃO `bebe_nome`. Este tipo dizia `bebe_nome` — coluna da
// tabela ANTIGA (`apresentacao_bebes`) — e a porta passou a escrever em
// `apresentacao_criancas` em 11/08/2026. O card "Você já pediu" vinha mostrando
// **`undefined · 13 de setembro`** em produção, e o TypeScript não pega: a
// resposta da API não é validada em runtime. Conferido no catálogo do banco.
type PedidoApresentacao = {
  id: string;
  crianca_nome: string;
  data_apresentacao: string;
  status: string | null;
  /** Como a apresentação foi atribuída a mim: vinculo | cpf | ficha_kids. */
  via?: string | null;
};

type Resp = {
  proxima_data: string;
  familia: { nome: string | null; membros: string[] } | null;
  pedidos: PedidoApresentacao[];
  /** Apresentações que JÁ aconteceram (mais recente primeiro). Opcional: bundle
   *  novo pode falar com backend antigo, e aí simplesmente não há histórico. */
  historico?: PedidoApresentacao[];
  /** true = alguma consulta da cadeia falhou. A tela DIZ que a lista pode estar
   *  incompleta — "não consegui perguntar" nunca vira "você nunca apresentou". */
  historico_incompleto?: boolean;
  pode_indicar_vinculo: boolean;
};

const VAZIA: CriancaForm = { nome: "", nascimento: "", sexo: null };
const VAZIO_RESP: ResponsavelForm = { nome: "", telefone: "", email: "" };

function dataBonita(iso: string): string {
  const s = String(iso ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const [a, m, d] = s.split("-");
  return `${d}/${m}/${a}`;
}

export default function ApresentacaoCriancaScreen() {
  const { user } = useAuth();
  return <ApresentacaoCriancaForm key={user?.id || 'sem-conta'} />;
}
function ApresentacaoCriancaForm() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  const dlg = useDialogo();
  const filhos = useFilhosInscricao();
  const [filhoSelecionado, setFilhoSelecionado] = useState<FilhoDetalhe | null>(null);
  const [escolhendo, setEscolhendo] = useState(false);
  const escolhaAtual = useRef(0);
  useEffect(() => () => { escolhaAtual.current++; }, []);

  const [dados, setDados] = useState<Resp | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erroCarga, setErroCarga] = useState<string | null>(null);

  const [quem, setQuem] = useState<QuemApresenta | null>(null);
  const [crianca, setCrianca] = useState<CriancaForm>(VAZIA);
  const [saude, setSaude] = useState<SaudeForm>(VAZIO_SAUDE);
  const [resp, setResp] = useState<ResponsavelForm>(VAZIO_RESP);
  const [outro, setOutro] = useState<OutroResponsavelForm>(VAZIO_OUTRO);
  const [abriuOutro, setAbriuOutro] = useState(false);
  const [obs, setObs] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pronto, setPronto] = useState<{
    data: string;
    familia: string | null;
    propria: boolean;
    extra: { entrou: boolean; em_outra_familia: boolean; falhou: boolean } | null;
  } | null>(null);

  const carregar = useCallback(async () => {
    try {
      const r = await apiGet<Resp>("/app/apresentacao-crianca");
      setDados(r);
      setErroCarga(null);
    } catch (e) {
      // ⚠️ Falha de rede NÃO pode virar "não há apresentação" — é a mentira que a
      // Onda 2 tirou do `meu-grupo` e do `evento`.
      setErroCarga(e instanceof Error ? e.message : t("Não foi possível carregar agora."));
    } finally {
      setCarregando(false);
    }
  }, [t]);

  useFocusEffect(useCallback(() => { carregar(); }, [carregar]));

  const consentimentos = useConsentimentosCerimonia('apresentacao', JSON.stringify([quem, filhoSelecionado?.chave, crianca.nome, crianca.nascimento]));
  const envioAtual = useRef(false);
  const ativo = useRef(true);
  useEffect(() => { ativo.current = true; return () => { ativo.current = false; }; }, []);
  const falta = quem ? faltaNoPedido(quem, crianca, resp, outro) : [];
  const podeEnviar = consentimentos.pronto && !!quem && podeEnviarPedido(quem, crianca, resp, outro);
  const aviso = quem ? avisoDoVinculo(quem, dados?.familia?.nome ?? null) : null;

  async function escolherFilho(chave: string) {
    const v = ++escolhaAtual.current; setEscolhendo(true); setErro(null);
    try {
      const f = await detalheFilhoInscricao(chave);
      if (v !== escolhaAtual.current) return;
      setFilhoSelecionado(f); setQuem('propria');
      setCrianca({ nome: f.nome, nascimento: nascimentoBR(f.data_nascimento), sexo: f.sexo });
      setSaude({ ...VAZIO_SAUDE, ...f.saude }); setOutro(VAZIO_OUTRO); setAbriuOutro(false); setObs('');
    } catch (e) { if (v === escolhaAtual.current) setErro(e instanceof Error ? e.message : t('Não foi possível consultar seus filhos.')); }
    finally { if (v === escolhaAtual.current) setEscolhendo(false); }
  }
  function escolherManual(q: QuemApresenta) {
    escolhaAtual.current++; setFilhoSelecionado(null); setCrianca(VAZIA); setSaude(VAZIO_SAUDE); setErro(null); setQuem(q);
  }

  async function voltar() {
    const campos = [crianca.nome, crianca.nascimento, resp.nome, resp.telefone, outro.nome, outro.cpf, obs];
    const acao = acaoAoFechar({ campos, salvando: enviando });
    if (acao === "aguardar") return;
    if (acao === "fechar") { quem ? setQuem(null) : subirUmNivel(); return; }
    // Diálogo da casa (11/08). A régua de QUANDO perguntar continua em
    // `lib/descartarRascunho.ts` — só a caixa mudou.
    const descartar = await dlg.confirmar({
      titulo: t("Descartar o que você preencheu?"),
      mensagem: t("Os dados da criança não foram enviados."),
      cancelar: t("Continuar preenchendo"),
      acao: t("Descartar"),
      perigo: true,
    });
    if (!descartar) return;
    setCrianca(VAZIA); setResp(VAZIO_RESP); setOutro(VAZIO_OUTRO); setSaude(VAZIO_SAUDE);
    setAbriuOutro(false); setObs(""); setErro(null); setQuem(null);
  }

  async function enviar() {
    if (!quem || !podeEnviar || envioAtual.current) return;
    envioAtual.current = true;
    setErro(null);
    setEnviando(true);
    try {
      const r = await apiPost<{
        data_apresentacao: string;
        familia: string | null;
        ja_inscrito?: boolean;
        responsavel_extra?: { entrou: boolean; em_outra_familia: boolean; falhou: boolean } | null;
      }>(
        "/app/apresentacao-crianca",
        {
          ...(filhoSelecionado ? { filho: filhoSelecionado.chave } : {}),
          consentimentos_kids: consentimentos.payload,
          propria: quem === "propria",
          crianca: {
            nome: crianca.nome.trim(),
            data_nascimento: nascimentoParaISO(crianca.nascimento),
            sexo: crianca.sexo,
            // ⚠️ Só o que foi RESPONDIDO entra. Pergunta em branco fica de fora do
            // payload — no banco, `null` é "ninguém perguntou" e `false` é "a
            // família disse que não", e confundir os dois quebra a régua do pager.
            ...saudeParaPayload(saude),
          },
          ...(quem === "outra"
            ? { responsavel: { nome: resp.nome.trim(), telefone: resp.telefone, email: resp.email || null } }
            : {}),
          // ⚠️ Só vai quando a pessoa preencheu de verdade — bloco em branco não
          // pode virar `{nome:"",cpf:""}` no servidor (ele recusaria o pedido
          // inteiro por causa de um campo que ninguém quis usar).
          ...(quem === "propria" && !outroEmBranco(outro)
            ? {
                responsavel_extra: {
                  nome: outro.nome.trim(),
                  cpf: outro.cpf,
                  telefone: outro.telefone || null,
                  sexo: outro.sexo,
                },
              }
            : {}),
          observacoes: obs.trim() || null,
        },
      );
      if (!ativo.current) return;
      setPronto({
        data: r.data_apresentacao, familia: r.familia ?? null, propria: quem === "propria",
        extra: r.responsavel_extra ?? null,
      });
      carregar();
    } catch (e) {
      if (ativo.current) { consentimentos.tratarErro(e); setErro(e instanceof Error ? e.message : t("Não foi possível registrar agora.")); }
    } finally {
      envioAtual.current = false;
      if (ativo.current) setEnviando(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={["left", "right"]}>
      <Stack.Screen options={{ headerShown: false }} />
      <TecladoSeguro style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.topRow}>
            <Pressable onPress={voltar} hitSlop={8} style={styles.back} accessibilityRole="button" accessibilityLabel={t("Voltar")}>
              <Ionicons name="chevron-back" size={24} color={colors.text} />
            </Pressable>
            <Text style={styles.title}>{t("Apresentação de crianças")}</Text>
            <View style={{ width: 24 }} />
          </View>

          {carregando ? (
            <View style={{ gap: 14, marginTop: 24 }}>
            <SkeletonText width="50%" height={18} />
            <SkeletonCard height={52} />
            <SkeletonCard height={52} />
            <SkeletonCard height={90} />
          </View>
          ) : pronto ? (
            <View style={styles.ok}>
              <Ionicons name="checkmark-circle" size={44} color={colors.success} />
              <Text style={styles.okTitulo}>{t("Apresentação registrada")}</Text>
              <Text style={styles.okTxt}>
                {t("A cerimônia é no culto de domingo, dia")} {dataBonita(pronto.data)}.
              </Text>
              {pronto.propria && !filhoSelecionado && (
                <Text style={styles.okTxt}>
                  {pronto.familia
                    ? `${t("A criança entrou na sua família")} (${pronto.familia}) — ${t("veja em Minha família")}.`
                    : t("A criança já aparece em Minha família.")}
                </Text>
              )}
              {/* ⚠⚠ A tela DIZ o que aconteceu com o outro responsável. Fingir que
                  entrou quando ele ficou na família dele (ou quando falhou) faria
                  a pessoa esperar uma "família alinhada" que não vai aparecer. */}
              {!!pronto.extra && (
                <Text style={[styles.okTxt, !pronto.extra.entrou && styles.okAviso]}>
                  {pronto.extra.entrou
                    ? t("O outro responsável também entrou na família — quando ele baixar o app, já vai ver vocês lá.")
                    : pronto.extra.em_outra_familia
                      ? t("O outro responsável já está em outra família no sistema. Registramos o parentesco com a criança e a equipe vai alinhar.")
                      : t("Não conseguimos incluir o outro responsável agora — a equipe vai completar.")}
                </Text>
              )}
              <Text style={styles.okTxt}>{t("A equipe entra em contato pra combinar os detalhes.")}</Text>
            </View>
          ) : erroCarga ? (
            <Pressable style={styles.erroCard} onPress={carregar} accessibilityRole="button">
              <Text style={styles.erroTxt}>{erroCarga}</Text>
              <Text style={styles.erroLink}>{t("Toque pra tentar de novo")}</Text>
            </Pressable>
          ) : !quem ? (
            <>
              <View style={styles.dataCard}>
                <Ionicons name="calendar" size={18} color={colors.primary} />
                <Text style={styles.dataTxt}>
                  {t("Próxima cerimônia")}: <Text style={styles.dataForte}>{dataBonita(dados?.proxima_data ?? "")}</Text>
                  {"\n"}
                  <Text style={styles.dataSub}>{t("Geralmente no 2º domingo do mês")}</Text>
                </Text>
              </View>

              {!!dados?.pedidos?.length && (
                <View style={styles.jaCard}>
                  <Text style={styles.jaTitulo}>{t("Você já pediu")}</Text>
                  {dados.pedidos.map((p) => (
                    <Text key={p.id} style={styles.jaTxt}>
                      {p.crianca_nome} · {dataBonita(p.data_apresentacao)}
                    </Text>
                  ))}
                </View>
              )}

              {/* Histórico — pedido do Matheus (20/08/2026): quem já apresentou
                  um filho vê aqui. ⚠️ O bloco só existe quando HÁ histórico:
                  "nenhuma apresentação anterior" ocuparia espaço afirmando algo
                  sobre quem nunca apresentou, que é a maioria. */}
              {!!dados?.historico?.length && (
                <View style={styles.histCard}>
                  <Text style={styles.jaTitulo}>{t("Você já apresentou")}</Text>
                  {dados.historico.map((p) => (
                    <View key={p.id} style={styles.histLinha}>
                      <Ionicons name="checkmark-circle" size={15} color={colors.primary} />
                      <Text style={[styles.jaTxt, { flex: 1 }]}>
                        {p.crianca_nome} · {dataBonita(p.data_apresentacao)}
                      </Text>
                    </View>
                  ))}
                  {/* ⚠️ Lista possivelmente incompleta é DECLARADA. Sem isto, uma
                      consulta que falhou se leria como "só apresentei esses". */}
                  {dados.historico_incompleto ? (
                    <Text style={styles.histAviso}>
                      {t("Pode faltar alguma — não conseguimos conferir tudo agora.")}
                    </Text>
                  ) : null}
                </View>
              )}

              <Text style={styles.intro}>{t("Quem você quer apresentar?")}</Text>
              <FilhosInscricao consulta={filhos} escolher={escolherFilho} ocupado={escolhendo} />
              {erro ? <Text style={{ color: colors.textMuted }} accessibilityRole="alert">{erro}</Text> : null}

              {dados?.pode_indicar_vinculo ? (
                <Pressable style={styles.opcao} disabled={escolhendo} onPress={() => escolherManual("propria")} accessibilityRole="button">
                  <View style={styles.opcaoIcone}>
                    <Ionicons name="happy" size={20} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.opcaoTitulo}>{t("Inscrever uma criança ainda não cadastrada")}</Text>
                    <Text style={styles.opcaoAjuda}>
                      {t("Já temos seus dados — você só preenche os da criança.")}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                </Pressable>
              ) : (
                // ⚠️ Sem cadastro fechado não há a quem ligar a criança. A tela DIZ
                // isso em vez de esconder a opção sem explicar.
                <View style={styles.avisoCard}>
                  <Ionicons name="information-circle" size={18} color={colors.primary} />
                  <Text style={styles.avisoTxt}>
                    {t("Pra indicar o vínculo com seu filho, complete seu cadastro primeiro.")}
                  </Text>
                </View>
              )}

              <Pressable style={styles.opcao} disabled={escolhendo} onPress={() => escolherManual("outra")} accessibilityRole="button">
                <View style={styles.opcaoIcone}>
                  <Ionicons name="people" size={20} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.opcaoTitulo}>{t("É filho de outra pessoa")}</Text>
                  <Text style={styles.opcaoAjuda}>
                    {t("Você preenche os dados dos responsáveis e da criança.")}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </Pressable>
            </>
          ) : (
            <>
              {!!aviso && !filhoSelecionado && (
                <View style={styles.avisoCard}>
                  <Ionicons name="people-circle" size={18} color={colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.avisoTxt}>{t(aviso)}</Text>
                    {!!dados?.familia?.membros?.length && (
                      <Text style={styles.avisoSub}>
                        {t("Com")}: {dados.familia.membros.join(", ")}
                      </Text>
                    )}
                  </View>
                </View>
              )}

              <Text style={styles.secao}>{t("Dados da criança")}</Text>
              {filhoSelecionado ? <Text style={styles.intro}>{t('Os dados já cadastrados foram preenchidos. Complete apenas os campos que faltam.')}</Text> : null}
              <Input
                label={t("Nome completo da criança")}
                editable={!filhoSelecionado?.nome}
                value={crianca.nome}
                onChangeText={(v) => setCrianca((c) => ({ ...c, nome: v }))}
                autoCapitalize="words"
              />
              <Input
                label={t("Data de nascimento")}
                editable={!filhoSelecionado?.data_nascimento}
                value={crianca.nascimento}
                onChangeText={(v) => setCrianca((c) => ({ ...c, nascimento: maskDateBR(v) }))}
                keyboardType="number-pad"
                placeholder="DD/MM/AAAA"
              />
              <View style={styles.sexoRow}>
                {(["F", "M"] as const).map((sx) => (
                  <Pressable
                    key={sx}
                    disabled={!!filhoSelecionado?.sexo}
                    onPress={() => setCrianca((c) => ({ ...c, sexo: c.sexo === sx ? null : sx }))}
                    style={[styles.sexoBtn, crianca.sexo === sx && styles.sexoBtnOn]}
                    accessibilityRole="button"
                  >
                    <Text style={[styles.sexoTxt, crianca.sexo === sx && styles.sexoTxtOn]}>
                      {sx === "F" ? t("Menina") : t("Menino")}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {/* ⚠️ NÃO EXISTE CAMPO DE CPF AQUI, e é regra: "sem CPF,
                  identificamos pelo pai" (Marcos · 11/08). O servidor recusa o
                  envio se o campo chegar. */}

              {/* ── Saúde e inclusão ──────────────────────────────────────
                  ⚠️ São as MESMAS 3 perguntas do formulário do Kids — é o
                  desalinhamento que o Marcos mandou consertar ("não quero ter
                  crianças com dados faltando porque em um lugar pede uma coisa e
                  no outro pede outra"). Duas delas decidem o PAGER no totem.
                  ⚠️ Nenhuma é obrigatória: quem não responde deixa o campo NULO,
                  que é a verdade. Travar o envio aqui empurraria a família a
                  responder qualquer coisa pra passar. */}
              <Text style={styles.secao}>{t("Saúde e inclusão")}</Text>
              <Text style={styles.saudeIntro}>
                {t("Ajuda a equipe do Kids a receber sua criança do jeito certo. Pode pular o que não se aplica.")}
              </Text>

              {PERGUNTAS_SAUDE.map((p) => {
                const valor = saude[p.campo] as boolean | null;
                return (
                  <View key={p.campo} style={styles.saudeBloco}>
                    <Text style={styles.saudeTitulo}>{t(p.titulo)}</Text>
                    <Text style={styles.saudeAjuda}>{t(p.ajuda)}</Text>
                    <View style={styles.sexoRow}>
                      {([true, false] as const).map((op) => (
                        <Pressable
                          key={String(op)}
                          disabled={filhoSelecionado?.saude[p.campo] !== null && filhoSelecionado?.saude[p.campo] !== undefined}
                          onPress={() =>
                            setSaude((sd) => ({
                              ...sd,
                              // Tocar de novo na mesma resposta VOLTA pra "não
                              // respondi" — é como a pessoa desfaz um toque errado
                              // sem ficar presa a um "não" que ela não quis dar.
                              [p.campo]: valor === op ? null : op,
                              ...(op === false ? { [p.detalhe]: "" } : {}),
                            }))
                          }
                          style={[styles.sexoBtn, valor === op && styles.sexoBtnOn]}
                          accessibilityRole="button"
                        >
                          <Text style={[styles.sexoTxt, valor === op && styles.sexoTxtOn]}>
                            {op ? t("Sim") : t("Não")}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                    {valor === true && (
                      <Input
                        label={t(p.placeholder)}
                        editable={!filhoSelecionado?.saude[p.detalhe]}
                        value={String(saude[p.detalhe] ?? "")}
                        onChangeText={(v) => setSaude((sd) => ({ ...sd, [p.detalhe]: v }))}
                        autoCapitalize="sentences"
                      />
                    )}
                  </View>
                );
              })}

              {avisaPagerInclusao(saude) && (
                <View style={styles.avisoCard}>
                  <Text style={styles.avisoTxt}>
                    {t("No domingo vocês vão receber um pager: a equipe chama a família na hora que precisar.")}
                  </Text>
                </View>
              )}

              {quem === "outra" && (
                <>
                  <Text style={styles.secao}>{t("Dados do responsável")}</Text>
                  <Input
                    label={t("Nome completo do responsável")}
                    value={resp.nome}
                    onChangeText={(v) => setResp((r) => ({ ...r, nome: v }))}
                    autoCapitalize="words"
                  />
                  <Input
                    label={t("Telefone do responsável")}
                    value={resp.telefone}
                    onChangeText={(v) => setResp((r) => ({ ...r, telefone: v }))}
                    keyboardType="phone-pad"
                  />
                  <Input
                    label={t("E-mail (opcional)")}
                    value={resp.email}
                    onChangeText={(v) => setResp((r) => ({ ...r, email: v }))}
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                  <View style={styles.avisoCard}>
                    <Ionicons name="information-circle" size={18} color={colors.primary} />
                    <Text style={styles.avisoTxt}>
                      {t("A equipe confere os dados e fala com os responsáveis antes da cerimônia.")}
                    </Text>
                  </View>
                </>
              )}

              {quem === "propria" && !filhoSelecionado && (
                <>
                  {!abriuOutro ? (
                    <Pressable
                      style={styles.addResp}
                      onPress={() => setAbriuOutro(true)}
                      accessibilityRole="button"
                    >
                      <Ionicons name="person-add" size={18} color={colors.primary} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.addRespTxt}>{t("Adicionar o outro responsável")}</Text>
                        <Text style={styles.addRespSub}>
                          {t("A família fica montada no sistema e ele já vê vocês ao baixar o app.")}
                        </Text>
                      </View>
                    </Pressable>
                  ) : (
                    <>
                      <View style={styles.secaoRow}>
                        <Text style={styles.secao}>{t("Outro responsável")}</Text>
                        <Pressable
                          onPress={() => { setOutro(VAZIO_OUTRO); setAbriuOutro(false); }}
                          hitSlop={8}
                          accessibilityRole="button"
                          accessibilityLabel={t("Remover o outro responsável")}
                        >
                          <Text style={styles.remover}>{t("Remover")}</Text>
                        </Pressable>
                      </View>
                      <Input
                        label={t("Nome completo")}
                        value={outro.nome}
                        onChangeText={(v) => setOutro((o) => ({ ...o, nome: v }))}
                        autoCapitalize="words"
                      />
                      {/* ⚠⚠ O CPF AQUI É OBRIGATÓRIO, e é o oposto da criança de
                          propósito: é ADULTO. É o CPF que faz o cadastro dele ser
                          REENCONTRADO quando baixar o app, em vez de nascer um
                          segundo — "tem que ter CPF" (Marcos · 11/08). */}
                      <Input
                        label={t("CPF")}
                        value={outro.cpf}
                        onChangeText={(v) => setOutro((o) => ({ ...o, cpf: maskCPF(v) }))}
                        keyboardType="number-pad"
                        placeholder="000.000.000-00"
                      />
                      <Input
                        label={t("Telefone (opcional)")}
                        value={outro.telefone}
                        onChangeText={(v) => setOutro((o) => ({ ...o, telefone: v }))}
                        keyboardType="phone-pad"
                      />
                      <View style={styles.sexoRow}>
                        {(["F", "M"] as const).map((sx) => (
                          <Pressable
                            key={sx}
                            onPress={() => setOutro((o) => ({ ...o, sexo: o.sexo === sx ? null : sx }))}
                            style={[styles.sexoBtn, outro.sexo === sx && styles.sexoBtnOn]}
                            accessibilityRole="button"
                          >
                            <Text style={[styles.sexoTxt, outro.sexo === sx && styles.sexoTxtOn]}>
                              {sx === "F" ? t("Mãe") : t("Pai")}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    </>
                  )}
                </>
              )}

              <Input
                label={t("Algo que a equipe precisa saber? (opcional)")}
                value={obs}
                onChangeText={setObs}
                multiline
              />

              <ConsentimentosCerimonia consentimentos={consentimentos} disabled={enviando} />

              {!!falta.length && (
                <Text style={styles.faltaTxt}>
                  {t("Falta preencher")}: {falta.map((f) => t(f)).join(" · ")}
                </Text>
              )}
              {!!erro && <Text style={styles.erroInline}>{erro}</Text>}

              <Button
                title={t("Registrar apresentação")}
                onPress={enviar}
                loading={enviando}
                disabled={!podeEnviar || enviando}
              />
            </>
          )}
        </ScrollView>
      </TecladoSeguro>
          {/* Diálogo da casa · IRMÃO do conteúdo (ver components/ui/Dialogo.tsx) */}
      <dlg.Dialogo />
    </SafeAreaView>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: c.background },
    content: { padding: spacing.lg, paddingBottom: 48, gap: spacing.md },
    topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    back: { width: 24 },
    title: { flex: 1, textAlign: "center", color: c.text, fontSize: font.size.lg, fontWeight: "800" },
    intro: { color: c.textMuted, fontSize: font.size.md, marginTop: spacing.sm },
    secao: { color: c.text, fontSize: font.size.md, fontWeight: "700", marginTop: spacing.sm },
    dataCard: {
      flexDirection: "row", alignItems: "flex-start", gap: spacing.sm,
      backgroundColor: c.primary + "14", borderRadius: radius.lg, padding: spacing.md,
    },
    dataTxt: { color: c.text, fontSize: font.size.sm, flex: 1, lineHeight: 20 },
    dataForte: { fontWeight: "800" },
    dataSub: { color: c.textMuted, fontSize: font.size.sm },
    jaCard: {
      backgroundColor: c.surface, borderRadius: radius.lg, padding: spacing.md,
      borderWidth: 1, borderColor: c.glassBorder, gap: 4,
    },
    jaTitulo: { color: c.text, fontSize: font.size.sm, fontWeight: "700" },
    jaTxt: { color: c.textMuted, fontSize: font.size.sm },
    // Histórico: mesma caixa do "já pediu", com um fundo levemente distinto —
    // são coisas diferentes (o que VEM × o que já ACONTECEU) e ficam vizinhas.
    histCard: {
      backgroundColor: c.surfaceAlt, borderRadius: radius.lg, padding: spacing.md,
      borderWidth: 1, borderColor: c.glassBorder, gap: 6,
    },
    histLinha: { flexDirection: "row", alignItems: "center", gap: 6 },
    histAviso: { color: c.textMuted, fontSize: 11, fontStyle: "italic", marginTop: 2 },
    opcao: {
      flexDirection: "row", alignItems: "center", gap: spacing.md,
      backgroundColor: c.surface, borderRadius: radius.lg, padding: spacing.md,
      borderWidth: 1, borderColor: c.glassBorder,
    },
    opcaoIcone: {
      width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center",
      backgroundColor: c.primary + "18",
    },
    opcaoTitulo: { color: c.text, fontSize: font.size.md, fontWeight: "700" },
    opcaoAjuda: { color: c.textMuted, fontSize: font.size.sm, marginTop: 2 },
    avisoCard: {
      flexDirection: "row", alignItems: "flex-start", gap: spacing.sm,
      backgroundColor: c.surface, borderRadius: radius.lg, padding: spacing.md,
      borderWidth: 1, borderColor: c.glassBorder,
    },
    avisoTxt: { color: c.text, fontSize: font.size.sm, flex: 1, lineHeight: 19 },
    avisoSub: { color: c.textMuted, fontSize: font.size.sm, marginTop: 2 },
    saudeIntro: { color: c.textMuted, fontSize: font.size.sm, lineHeight: 18 },
    saudeBloco: { gap: spacing.xs },
    saudeTitulo: { color: c.text, fontSize: font.size.md, fontWeight: "700" },
    saudeAjuda: { color: c.textMuted, fontSize: font.size.sm, lineHeight: 18 },
    sexoRow: { flexDirection: "row", gap: spacing.sm },
    sexoBtn: {
      flex: 1, paddingVertical: spacing.md, borderRadius: radius.lg, alignItems: "center",
      borderWidth: 1, borderColor: c.glassBorder, backgroundColor: c.surface,
    },
    sexoBtnOn: { borderColor: c.primary, backgroundColor: c.primary + "18" },
    sexoTxt: { color: c.textMuted, fontSize: font.size.md, fontWeight: "600" },
    sexoTxtOn: { color: c.text, fontWeight: "800" },
    addResp: {
      flexDirection: "row", alignItems: "center", gap: spacing.sm,
      backgroundColor: c.primary + "0F", borderRadius: radius.lg, padding: spacing.md,
      borderWidth: 1, borderColor: c.primary + "33", borderStyle: "dashed",
    },
    addRespTxt: { color: c.text, fontSize: font.size.md, fontWeight: "700" },
    addRespSub: { color: c.textMuted, fontSize: font.size.sm, marginTop: 2 },
    secaoRow: {
      flexDirection: "row", alignItems: "center", justifyContent: "space-between",
      marginTop: spacing.sm,
    },
    remover: { color: c.danger, fontSize: font.size.sm, fontWeight: "700" },
    okAviso: { color: c.text },
    faltaTxt: { color: c.textMuted, fontSize: font.size.sm },
    erroInline: { color: "#ef4444", fontSize: font.size.sm },
    erroCard: {
      backgroundColor: c.surface, borderRadius: radius.lg, padding: spacing.md,
      borderWidth: 1, borderColor: c.glassBorder, gap: 4,
    },
    erroTxt: { color: c.text, fontSize: font.size.sm },
    erroLink: { color: c.primary, fontSize: font.size.sm, fontWeight: "700" },
    ok: { alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xl },
    okTitulo: { color: c.text, fontSize: font.size.lg, fontWeight: "800" },
    okTxt: { color: c.textMuted, fontSize: font.size.sm, textAlign: "center", lineHeight: 19 },
  });
