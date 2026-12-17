import { Text } from "@/components/ui/Typography";
import { useEffect, useMemo, useState } from "react";
import { Image, Linking, Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Input } from "@/components/ui/Input";
import { Checkbox } from "@/components/ui/Checkbox";
import { Button } from "@/components/ui/Button";
import { FormScaffold } from "@/components/inscricoes/FormScaffold";
import { apiGet, apiUpload } from "@/lib/api";
import { escolherImagem, type ArquivoImagem } from "@/lib/escolherImagem";
import { useAuth } from "@/contexts/AuthContext";
import { useColors } from "@/contexts/ThemeContext";
import { useMembro } from "@/lib/useMembro";
import { SeusDados, fichaCompleta } from "@/components/inscricoes/SeusDados";
import { jaTemNaFicha } from "@/lib/ficha";
import { useT } from "@/lib/i18n";
import { useDialogo } from "@/components/ui/Dialogo";
import { criarInscricao } from "@/lib/inscricoes";
import { dateBRToISO, isValidDateBR, maskDateBR } from "@/lib/validators";
import {
  proximoBatismo,
  formatProximoBatismo,
  diasAteProximoBatismo,
} from "@/lib/proximoBatismo";
import { font, radius, spacing, type Palette } from "@/constants/theme";

/** Espelho do que `GET /public/batismo/horarios` devolve (utils/batismoHorario no ERP). */
const CAMISAS = ["PP", "P", "M", "G", "GG", "XG", "XGG"];
type HorarioBatismo = { horario: string; label: string; vagas_restantes: number | null };

/** ⚠️ Uma DATA aberta pra batismo, com os horários dela. Campo `datas` do endpoint
 *  (25/09/2026 · web PR #3063). Servidor antigo não devolve — a tela recua para
 *  a data única do topo (`data_batismo`), como sempre foi. */
type DataAberta = { data_batismo: string; horarios: HorarioBatismo[] };

// ⚠️ 'YYYY-MM-DD' → Date LOCAL. `new Date('2026-09-27')` é meia-noite UTC = 21h
// do dia anterior no Rio, e o banner mostraria "sábado, 26 de setembro" para a
// data de domingo 27. É o mesmo bug de fuso do web (`formatDataLonga` no
// `InscricaoBatismo.tsx`) — quem lida com data de calendário monta com componentes.
function isoParaDataLocal(iso: string): Date | null {
  const s = String(iso || "").trim();
  const [a, m, d] = s.split("-").map((n) => Number(n));
  if (!a || !m || !d) return null;
  return new Date(a, m - 1, d, 12, 0, 0, 0);
}

export default function InscricaoBatismoScreen() {
  const { user } = useAuth();
  const { membro, loading } = useMembro();
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  const dlg = useDialogo();
  const proxDtCliente = useMemo(() => proximoBatismo(), []);
  // ⚠️⚠️ As DATAS abertas de batismo vindas do SERVIDOR (25/09/2026 · web PR #3063).
  // Antes o app calculava sozinho pela fórmula do 4º domingo e usava sempre a
  // "próxima" — quem queria o mês seguinte não tinha caminho. Agora o servidor
  // devolve as 3 próximas e a pessoa escolhe.
  // ⚠️ `proxDtCliente` fica como REDE: se o servidor não devolver `datas` (bundle
  // antigo do backend, offline, timeout), o banner ainda mostra alguma data em
  // vez de ficar em branco.
  const [datas, setDatas] = useState<DataAberta[]>([]);
  const [dataEscolhida, setDataEscolhida] = useState<string | null>(null);
  const dataEscolhidaDt = useMemo(
    () => (dataEscolhida ? isoParaDataLocal(dataEscolhida) : null),
    [dataEscolhida]
  );
  // A data que o banner e a mensagem de confirmação usam: a escolhida se veio
  // do servidor; senão a calculada no cliente.
  const proxDt = dataEscolhidaDt || proxDtCliente;
  const diasFalta = useMemo(() => diasAteProximoBatismo(proxDt), [proxDt]);
  const [nome, setNome] = useState("");
  const [telefone, setTelefone] = useState("");
  const [email, setEmail] = useState("");
  const [nascimento, setNascimento] = useState("");
  const [camisa, setCamisa] = useState("");
  const [deficiencia, setDeficiencia] = useState(false);
  const [deficienciaDesc, setDeficienciaDesc] = useState("");
  const [obs, setObs] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [grupoUrl, setGrupoUrl] = useState<string | null>(null);
  const [horarios, setHorarios] = useState<HorarioBatismo[]>([]);
  const [horarioSel, setHorarioSel] = useState<string | null>(null);
  // ⚠️ FOTO PRO TELÃO — OBRIGATÓRIA (30/11/2026 · pedido do Matheus, espelho
  // do formulário público de 19/11). Sobe NA HORA da escolha (esperar o
  // upload depois do "Confirmar" é onde as pessoas desistem); o que viaja na
  // inscrição é só o CAMINHO devolvido pelo POST /public/batismo/foto — e o
  // backend RECUSA a inscrição sem ele (mesma régua do público).
  const [foto, setFoto] = useState<ArquivoImagem | null>(null);
  const [fotoPath, setFotoPath] = useState<string | null>(null);
  const [fotoEnviando, setFotoEnviando] = useState(false);

  // ⚠️ A lista de horários vem do SERVIDOR (`GET /public/batismo/horarios`, a
  // MESMA que o formulário público consome). O app NÃO decide o que está aberto
  // nem quanta vaga sobra — é a lei "quem decide o que é válido é o backend".
  // A resposta já esconde fechado e lotado; se falhar, o seletor simplesmente
  // não aparece e a inscrição segue sem horário (o campo é opcional no
  // servidor), em vez de travar a pessoa.
  useEffect(() => {
    apiGet<{
      grupo_url?: string | null;
      data_batismo?: string | null;
      horarios?: HorarioBatismo[];
      datas?: DataAberta[];
    }>("/public/batismo/horarios", { auth: false })
      .then((r) => {
        setGrupoUrl(r?.grupo_url ?? null);
        // ⚠️⚠️ Servidor NOVO (>= 25/09/2026) devolve `datas: [...]` com 3 datas
        // abertas. Servidor antigo devolve só `data_batismo`/`horarios` no topo —
        // aí a tela cai em UMA data só e o seletor de datas não aparece. Isto é
        // fallback para BUNDLE + BACKEND antigos, não para o caso feliz.
        const listaDatas: DataAberta[] = Array.isArray(r?.datas) && r!.datas!.length
          ? r!.datas!
          : r?.data_batismo
          ? [{
              data_batismo: r.data_batismo,
              horarios: Array.isArray(r?.horarios) ? r.horarios! : [],
            }]
          : [];
        setDatas(listaDatas);
        // Pré-seleciona a primeira data — que é o que a igreja anuncia no
        // púlpito e no WhatsApp. Um seletor vazio pedindo escolha dissolveria
        // esse anúncio.
        const primeira = listaDatas[0]?.data_batismo || null;
        setDataEscolhida(primeira);
        const lista = listaDatas[0]?.horarios || [];
        setHorarios(lista);
        // Se o horário escolhido saiu da lista (fechou ou lotou entre a abertura
        // da tela e agora), a seleção some — senão a pessoa envia algo que o
        // servidor vai recusar com 409.
        setHorarioSel((sel) => (sel && lista.some((h) => h.horario === sel) ? sel : null));
      })
      .catch(() => {});
  }, []);

  // ⚠️ Trocar a data TROCA os horários e limpa o que estava escolhido: "09:30"
  // de setembro não é o mesmo slot de novembro, e a ocupação (que o backend
  // conta) é por data. Se o horário atual existir na data nova, mantém.
  function escolherData(d: DataAberta) {
    setDataEscolhida(d.data_batismo);
    const hs = d.horarios || [];
    setHorarios(hs);
    setHorarioSel((sel) => (sel && hs.some((h) => h.horario === sel) ? sel : null));
  }

  // ⚠️⚠️ PRÉ-PREENCHE O NASCIMENTO DA FICHA (10/08/2026 · apontamento 4).
  // A tela SEMPRE mostrava o campo, mesmo tendo o dado em `useMembro()`.
  // Palavras do Marcos: *"no batismo ele pediu data de nascimento, sendo que
  // supostamente já tem no sistema, deveria ter apenas o pedido do tamanho da
  // camisa."* A regra dele de 05/08 já dizia isso (topo de `lib/ficha.ts`):
  // nas inscrições só se pergunta campo A MAIS.
  // ⚠️ Pré-preencher, e não só esconder: o payload continua carregando a data
  // (`data_nascimento` mais abaixo), então o servidor e o fanout não mudam.
  useEffect(() => {
    if (membro) {
      setNome((v) => v || membro.nome);
      setTelefone((v) => v || membro.telefone);
      setEmail((v) => v || membro.email);
      if (membro.dataNascimento) {
        // ISO (AAAA-MM-DD) → DD/MM/AAAA, que é o formato do campo e do parser.
        const [a, m, d] = String(membro.dataNascimento).slice(0, 10).split("-");
        if (a && m && d) setNascimento((v) => v || `${d}/${m}/${a}`);
      }
    }
  }, [membro]);

  // ⚠️⚠️ CONFIRMAÇÃO ANTES DE ENVIAR (10/08/2026). O formulário disparava direto
  // e a inscrição de batismo é ato pastoral — não um toque a mais numa lista.
  // ⚠️ A pergunta cita a DATA do próximo batismo, que a tela já calculou
  // (`proximoBatismo()`): confirmar sem saber pra quando é não é confirmar.
  async function escolherFoto(origem: "camera" | "galeria") {
    const arq = await escolherImagem(origem, t);
    if (!arq) return;
    setFoto(arq);
    setFotoPath(null);
    setFotoEnviando(true);
    setError(null);
    try {
      const r = await apiUpload<{ foto_path?: string }>("/public/batismo/foto", "foto", arq);
      if (!r?.foto_path) throw new Error(t("Não conseguimos guardar a foto. Tente de novo."));
      setFotoPath(r.foto_path);
    } catch (e) {
      // Falhou o upload: zera os DOIS estados — uma miniatura bonita com
      // caminho nulo deixaria a pessoa travada sem saber por quê.
      setFoto(null);
      setError(e instanceof Error ? e.message : t("Não conseguimos guardar a foto. Tente de novo."));
    } finally {
      setFotoEnviando(false);
    }
  }

  function confirmarEnviar() {
    // A foto é o ÚNICO campo obrigatório que não é texto: sem ela nem abre o
    // diálogo de confirmação (espelho do público: "a etapa não avança sem
    // ela"). Upload em curso também segura — apertar no meio mandaria sem
    // caminho e o backend recusaria DEPOIS da confirmação.
    if (fotoEnviando || !fotoPath) {
      setError(t("Envie sua foto para continuar — ela aparece no telão no momento do seu batismo."));
      return;
    }
    if (!camisa) {
      setError(t("Escolha o tamanho da camisa."));
      return;
    }
    const quando = proxDt ? `

${t("Próximo batismo")}: ${formatProximoBatismo(proxDt)}` : "";
    // Diálogo da casa (11/08).
    void dlg.confirmar({
      titulo: t("Confirmar sua inscrição no batismo?"),
      mensagem: `${t("A equipe vai falar com você sobre os próximos passos.")}${quando}`,
      acao: t("Confirmar inscrição"),
    }).then((ok: boolean) => { if (ok) void enviar(); });
  }

  async function enviar() {
    setError(null);
    if (!nome || !telefone) {
      setError(t("Preencha pelo menos nome e telefone."));
      return;
    }
    if (nascimento && !isValidDateBR(nascimento)) {
      setError(t("Data de nascimento inválida (DD/MM/AAAA)."));
      return;
    }
    setEnviando(true);
    try {
      const partes = nome.trim().split(/\s+/);
      await criarInscricao(
        "batismo",
        {
          nome: partes[0],
          sobrenome: partes.slice(1).join(" "),
          telefone: telefone.trim(),
          email: email.trim() || null,
          data_nascimento: nascimento ? dateBRToISO(nascimento) : null,
          tamanho_camisa: camisa,
          possui_deficiencia: deficiencia,
          deficiencia_descricao: deficiencia ? deficienciaDesc.trim() || null : null,
          observacoes: obs.trim() || null,
          // ⚠️⚠️ A DATA ESCOLHIDA PASSA A VALER (25/09/2026 · web PR #3063). Sem
          // isto, o seletor renderiza mas o gatilho `fn_app_inscricoes_fanout`
          // grava a primeira data assim mesmo — que é o defeito da versão
          // anterior. O backend recusa data fora da janela; ausência (`null`)
          // cai na primeira aberta (regra dele, não do app).
          data_batismo: dataEscolhida,
          horario_culto: horarioSel,
          cpf: membro?.cpf || null,
          membro_id: membro?.membroId ?? null,
          // O caminho que o upload devolveu — o backend valida (mesma régua
          // do público) e o fan-out grava em foto_telao_path.
          foto_path: fotoPath,
        },
        user?.id
      );
      setEnviado(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("Não foi possível enviar."));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <FormScaffold
      title={t("Batismo")}
      subtitle={t("Inscreva-se para ser batizado(a) na CBRio.")}
      icon="water"
      submitLabel={t("Quero me batizar")}
      onSubmit={confirmarEnviar}
      submitting={enviando || loading || fotoEnviando}
      enviado={enviado}
      enviadoTexto={grupoUrl ? t("Inscrição confirmada! Entre no grupo do batismo pra receber os próximos passos.") : undefined}
      successExtra={
        grupoUrl ? (
          <Button title={t("Entrar no grupo do batismo")} onPress={() => Linking.openURL(grupoUrl)} />
        ) : undefined
      }
      error={error}
    
      // Diálogo da casa · FORA do ScrollView e de todos os ramos
      overlay={<dlg.Dialogo />}
    >
      <View style={styles.banner}>
        <View style={styles.bannerIcon}>
          <Ionicons name="water" size={22} color="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.bannerLabel}>{t("Próximo batismo")}</Text>
          <Text style={styles.bannerData}>{formatProximoBatismo(proxDt)}</Text>
          <Text style={styles.bannerSub}>
            {diasFalta === 0
              ? t("É hoje! 🙌")
              : diasFalta === 1
              ? t("Amanhã")
              : `${t("Em")} ${diasFalta} ${t("dias")}`}
            {/* ⚠️ "Sempre" virou "Geralmente" (26/09/2026): as datas vêm do
                cadastro (`batismo_eventos`) desde o #177 e PODEM não ser o 4º
                domingo — em dez/2024 o batismo foi antecipado para o 3º.
                Afirmar uma regra que o próprio sistema já não segue é o tipo
                de frase que faz alguém aparecer no domingo errado. */}
            {"  ·  "}{t("Geralmente no 4º domingo do mês.")}
          </Text>
        </View>
      </View>

      {/* ⚠️ Nome/telefone/e-mail NÃO são repedidos quando a ficha já está
          fechada (regra do Marcos, 05/08/2026: nas inscrições só se preenche
          campo A MAIS). Os valores continuam indo no payload — só não são
          digitados de novo. Instalação antiga, com ficha pela metade, ainda vê
          o formulário: senão não conseguiria se inscrever. */}
      {fichaCompleta(membro) ? (
        <SeusDados nome={nome} telefone={telefone} email={email} />
      ) : (
        <>
          <Input label={t("Nome completo")} value={nome} onChangeText={setNome} autoCapitalize="words" />
          <Input label={t("Telefone")} value={telefone} onChangeText={setTelefone} keyboardType="phone-pad" placeholder="+55 21 99999-9999" />
          <Input label={t("E-mail")} value={email} onChangeText={setEmail} keyboardType="email-address" />
        </>
      )}
      {/* ⚠️ Só aparece quando a ficha NÃO tem — a régua é `jaTemNaFicha`, a
          MESMA de `faltaNaFicha` (telefone de 8 dígitos e CPF de 9 contam como
          faltando, porque o servidor recusa). Quem já tem nascimento no cadastro
          vê apenas o tamanho da camisa, que é o campo A MAIS do batismo. */}
      {!jaTemNaFicha(membro, "dataNascimento") && (
        <Input
          label={t("Data de nascimento")}
          value={nascimento}
          onChangeText={(v) => setNascimento(maskDateBR(v))}
          placeholder="DD/MM/AAAA"
          keyboardType="number-pad"
          maxLength={10}
        />
      )}
      {/* ⚠️⚠️ ESCOLHER A DATA (25/09/2026 · pedido do Matheus: inscrição para o
          próximo batismo E os dos meses seguintes). Só aparece com MAIS DE UMA
          data — com uma só, um seletor de um item é ruído, e o banner
          "Próximo batismo: X" no topo já diz tudo. */}
      {datas.length > 1 && (
        <View style={styles.horariosBox}>
          <Text style={styles.horariosLabel}>{t("Data do batismo")}</Text>
          <Text style={styles.horariosHint}>
            {t("Escolha em qual mês você quer ser batizado(a).")}
          </Text>
          <View style={styles.horariosLista}>
            {datas.map((d) => {
              const ativo = dataEscolhida === d.data_batismo;
              const dt = isoParaDataLocal(d.data_batismo);
              // Vagas do mês inteiro. `null` (sem teto configurado) não soma:
              // fica como "vaga aberta" sem número.
              const vagas = d.horarios.reduce(
                (t2, h) => (h.vagas_restantes == null ? t2 : t2 + h.vagas_restantes),
                0
              );
              const semVaga = d.horarios.length === 0;
              return (
                <Pressable
                  key={d.data_batismo}
                  onPress={() => !semVaga && escolherData(d)}
                  disabled={semVaga}
                  style={[
                    styles.dataChip,
                    ativo && styles.dataChipAtivo,
                    semVaga && styles.dataChipDesab,
                  ]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: ativo, disabled: semVaga }}
                >
                  <Text style={[styles.dataChipTitulo, ativo && styles.dataChipTituloAtivo]}>
                    {dt ? formatProximoBatismo(dt) : d.data_batismo}
                  </Text>
                  <Text style={[styles.dataChipSub, ativo && styles.dataChipSubAtivo]}>
                    {semVaga
                      ? t("sem vaga")
                      : vagas > 0
                      ? `${vagas} ${t("vaga(s)")}`
                      : t("vagas abertas")}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      {/* Horário do culto · só aparece quando o servidor devolveu opção aberta.
          Lista vazia (tudo fechado/lotado, ou falha de rede) = sem seletor: a
          inscrição continua valendo, e a equipe combina o horário depois. */}
      {horarios.length > 0 && (
        <View style={styles.horariosBox}>
          <Text style={styles.horariosLabel}>{t("Horário do culto")}</Text>
          <Text style={styles.horariosHint}>
            {t("Escolha em qual culto você quer ser batizado(a).")}
          </Text>
          <View style={styles.horariosLista}>
            {horarios.map((h) => {
              const ativo = horarioSel === h.horario;
              return (
                <Pressable
                  key={h.horario}
                  onPress={() => setHorarioSel(ativo ? null : h.horario)}
                  style={[styles.chip, ativo && styles.chipAtivo]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: ativo }}
                >
                  <Text style={[styles.chipTexto, ativo && styles.chipTextoAtivo]}>
                    {h.label || h.horario}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}
      {/* ⚠️ FOTO PRO TELÃO — OBRIGATÓRIA (30/11/2026 · pedido do Matheus).
          O texto explica PRA QUE serve antes dos botões (espelho do público):
          sem saber que a foto aparece no telão, pedir foto parece invasivo. */}
      <View style={styles.horariosBox}>
        <Text style={styles.horariosLabel}>{t("Foto para o telão")}</Text>
        <Text style={styles.horariosHint}>
          {t("No dia do seu batismo, essa foto vai aparecer no telão. Tire a foto deitada (com o celular na horizontal): o telão é deitado e foto em pé aparece pequena e com tarjas.")}
        </Text>
        {foto ? (
          <View style={styles.fotoBox}>
            <Image source={{ uri: foto.uri }} style={styles.fotoPreview} accessibilityLabel={t("Sua foto para o telão")} />
            <View style={{ flex: 1, gap: spacing.xs }}>
              <Text style={styles.horariosHint}>
                {fotoEnviando
                  ? t("Enviando foto...")
                  : fotoPath
                  ? t("Foto enviada ✓")
                  : t("Não enviada — escolha de novo.")}
              </Text>
              <Pressable
                onPress={() => void escolherFoto("galeria")}
                disabled={fotoEnviando}
                accessibilityRole="button"
              >
                <Text style={[styles.horariosLabel, { color: colors.primary }]}>{t("Trocar foto")}</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={styles.horariosLista}>
            <Pressable
              style={styles.chip}
              onPress={() => void escolherFoto("camera")}
              accessibilityRole="button"
            >
              <Text style={styles.chipTexto}>{t("📷 Tirar foto")}</Text>
            </Pressable>
            <Pressable
              style={styles.chip}
              onPress={() => void escolherFoto("galeria")}
              accessibilityRole="button"
            >
              <Text style={styles.chipTexto}>{t("Escolher da galeria")}</Text>
            </Pressable>
          </View>
        )}
      </View>
      {/* Camisa OBRIGATÓRIA (17/12/2026 · Marcos: "como é na inscrição online").
          Mesma lista fechada do formulário público; o backend também recusa. */}
      <View style={styles.horariosBox}>
        <Text style={styles.horariosLabel}>{t("Tamanho da camisa")}</Text>
        <View style={styles.horariosLista}>
          {CAMISAS.map((c) => {
            const ativo = camisa === c;
            return (
              <Pressable
                key={c}
                onPress={() => setCamisa(ativo ? "" : c)}
                style={[styles.chip, ativo && styles.chipAtivo]}
                accessibilityRole="radio"
                accessibilityState={{ selected: ativo }}
              >
                <Text style={[styles.chipTexto, ativo && styles.chipTextoAtivo]}>{c}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      <Checkbox
        checked={deficiencia}
        onChange={setDeficiencia}
        label={t("Possui alguma deficiência ou limitação física?")}
      />
      {deficiencia && (
        <Input
          label={t("Descreva a limitação")}
          value={deficienciaDesc}
          onChangeText={setDeficienciaDesc}
          placeholder={t("Conte como podemos te ajudar")}
        />
      )}
      <Input label={t("Observações (opcional)")} value={obs} onChangeText={setObs} />
    </FormScaffold>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    banner: {
      flexDirection: "row",
      gap: spacing.md,
      padding: spacing.md,
      borderRadius: radius.lg,
      backgroundColor: colors.primary,
    },
    bannerIcon: {
      width: 44,
      height: 44,
      borderRadius: radius.md,
      backgroundColor: "rgba(255,255,255,0.18)",
      alignItems: "center",
      justifyContent: "center",
    },
    bannerLabel: {
      color: "rgba(255,255,255,0.9)",
      fontSize: 11,
      fontWeight: "800",
      textTransform: "uppercase",
      letterSpacing: 0.8,
    },
    bannerData: { color: "#fff", fontSize: font.size.lg, fontWeight: "900", marginTop: 2 },
    bannerSub: { color: "rgba(255,255,255,0.92)", fontSize: font.size.sm, marginTop: 2 },
    horariosBox: { gap: spacing.xs },
    horariosLabel: { color: colors.text, fontSize: font.size.sm, fontWeight: "700" },
    horariosHint: { color: colors.textMuted, fontSize: font.size.sm },
    horariosLista: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.xs },
    chip: {
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.md,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.glassBorder,
      backgroundColor: colors.surface,
    },
    chipAtivo: { borderColor: colors.primary, backgroundColor: colors.primary },
    chipTexto: { color: colors.text, fontSize: font.size.sm, fontWeight: "600" },
    chipTextoAtivo: { color: "#fff" },
    // ⚠️ Cartão de escolha de DATA (mais alto que o chip de horário porque leva
    // 2 linhas). Segue o padrão visual dos chips: outline no repouso, fill na
    // cor primary quando ativo.
    dataChip: {
      minWidth: 150,
      flexGrow: 1,
      paddingVertical: spacing.sm + 2,
      paddingHorizontal: spacing.md,
      borderRadius: radius.md,
      borderWidth: 1.5,
      borderColor: colors.glassBorder,
      backgroundColor: colors.surface,
      gap: 2,
    },
    dataChipAtivo: { borderColor: colors.primary, backgroundColor: colors.primary },
    dataChipDesab: { opacity: 0.5 },
    dataChipTitulo: { color: colors.text, fontSize: font.size.sm, fontWeight: "700" },
    dataChipTituloAtivo: { color: "#fff" },
    dataChipSub: { color: colors.textMuted, fontSize: font.size.sm - 1 },
    dataChipSubAtivo: { color: "rgba(255,255,255,0.9)" },
    fotoBox: {
      flexDirection: "row",
      gap: spacing.md,
      alignItems: "center",
      marginTop: spacing.xs,
    },
    // Miniatura DEITADA (4:3): é a proporção do telão — mostrar em pé ensina
    // errado.
    fotoPreview: {
      width: 120,
      height: 90,
      borderRadius: radius.md,
      backgroundColor: colors.surface,
    },
    jaBatizadoBox: {
      padding: spacing.md,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.glassBorder,
      backgroundColor: colors.surface,
      gap: spacing.sm,
    },
    jaBatizadoHint: { color: colors.textMuted, fontSize: font.size.sm, lineHeight: 20 },
  });
