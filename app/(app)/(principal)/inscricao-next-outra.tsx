import { Text } from "@/components/ui/Typography";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Input } from "@/components/ui/Input";
import { Checkbox } from "@/components/ui/Checkbox";
import { FormScaffold } from "@/components/inscricoes/FormScaffold";
import { apiGet, apiPost } from "@/lib/api";
import { useColors } from "@/contexts/ThemeContext";
import { useT } from "@/lib/i18n";
import { mascaraDataBR, maskCPF, isValidCPF, nascimentoBRParaISO } from "@/lib/validators";
import { formatProximoBatismo } from "@/lib/proximoBatismo";
import { font, radius, spacing, type Palette } from "@/constants/theme";

/**
 * NEXT de OUTRA pessoa, em tela nativa (07/12/2026 · "Inscrever outra pessoa"
 * abria o formulário do site num WebView).
 *
 * ⚠️ Posta na porta PÚBLICA (`POST /public/next/inscrever`, a mesma do site),
 * sem sessão: a rota autenticada vincula o titular da conta. Nunca usa
 * `useMembro()`/ficha do titular. Ausência de turma_id = turma aberta mais
 * próxima (ou lista de espera), igual ao site.
 */
type Turma = { id: string; nome?: string | null; data: string | null };

function isoParaDataLocal(iso: string): Date | null {
  const [a, m, d] = String(iso || "").trim().split("-").map((n) => Number(n));
  if (!a || !m || !d) return null;
  return new Date(a, m - 1, d, 12, 0, 0, 0);
}

export default function InscricaoNextOutra() {
  const colors = useColors();
  const s = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  const [dados, setDados] = useState({ nome: "", cpf: "", telefone: "", email: "", nascimento: "" });
  const [sexo, setSexo] = useState("");
  const [modalidade, setModalidade] = useState<"presencial" | "online">("presencial");
  const [turmas, setTurmas] = useState<Turma[]>([]);
  const [turmaId, setTurmaId] = useState<string | null>(null);
  const [termos, setTermos] = useState(false);
  const [optin, setOptin] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [jaInscrito, setJaInscrito] = useState(false);
  const ocupado = useRef(false);
  const mudar = (campo: keyof typeof dados, v: string) => setDados((d) => ({ ...d, [campo]: v }));

  useEffect(() => {
    apiGet<{ turmas?: Turma[] }>("/public/next/turmas", { auth: false })
      .then((r) => {
        const lista = Array.isArray(r?.turmas) ? r.turmas : [];
        setTurmas(lista);
        if (lista.length === 1) setTurmaId(lista[0].id);
      })
      .catch(() => {});
  }, []);

  function validar(): string {
    const partes = dados.nome.trim().split(/\s+/).filter(Boolean);
    if (partes.length < 2) return t("Informe o nome completo, sem abreviar.");
    if (!isValidCPF(dados.cpf)) return t("CPF é obrigatório e precisa ser válido.");
    const tel = dados.telefone.replace(/\D/g, "");
    if (tel.length < 10 || tel.length > 11) return t("Informe um telefone válido (com DDD).");
    if (!/^\S+@\S+\.\S+$/.test(dados.email.trim())) return t("Informe um e-mail válido.");
    if (!nascimentoBRParaISO(dados.nascimento)) return t("Informe uma data de nascimento válida (DD/MM/AAAA).");
    if (!sexo) return t("Selecione o sexo.");
    if (modalidade === "presencial" && turmas.length > 1 && !turmaId) return t("Escolha o domingo do NEXT.");
    if (!termos) return t("É preciso aceitar os termos para se inscrever.");
    return "";
  }

  async function enviar() {
    setErro(null);
    const msg = validar();
    if (msg) { setErro(msg); return; }
    if (ocupado.current) return;
    ocupado.current = true; setEnviando(true);
    try {
      const r = await apiPost<{ ja_inscrito?: boolean }>("/public/next/inscrever", {
        nome_completo: dados.nome.trim(),
        cpf: dados.cpf,
        telefone: dados.telefone.trim(),
        email: dados.email.trim(),
        data_nascimento: nascimentoBRParaISO(dados.nascimento),
        sexo,
        modalidade,
        turma_id: modalidade === "online" ? null : turmaId,
        aceita_termos: termos,
        whatsapp_optin: optin,
        website: "",
      }, { auth: false });
      setJaInscrito(!!r?.ja_inscrito);
      setEnviado(true);
    } catch (e) {
      setErro(e instanceof Error ? e.message : t("Não foi possível enviar."));
    } finally { ocupado.current = false; setEnviando(false); }
  }

  const pills = (opcoes: { v: string; l: string }[], valor: string, mudarV: (v: string) => void) => (
    <View style={s.lista}>
      {opcoes.map((o) => {
        const ativo = valor === o.v;
        return (
          <Pressable key={o.v} onPress={() => mudarV(ativo ? "" : o.v)} accessibilityRole="radio"
            accessibilityState={{ selected: ativo }} style={[s.chip, ativo && s.chipAtivo]}>
            <Text style={[s.chipTxt, ativo && s.chipTxtAtivo]}>{o.l}</Text>
          </Pressable>
        );
      })}
    </View>
  );

  const rotuloTurma = (x: Turma) => {
    const d = x.data ? isoParaDataLocal(x.data) : null;
    return d ? formatProximoBatismo(d) : x.nome || x.id;
  };

  return (
    <FormScaffold
      title={t("NEXT")}
      subtitle={t("Inscrever outra pessoa no NEXT.")}
      icon="compass"
      submitLabel={t("Inscrever no NEXT")}
      onSubmit={() => void enviar()}
      submitting={enviando}
      enviado={enviado}
      enviadoTexto={jaInscrito ? t("Essa pessoa já estava inscrita no NEXT. A equipe entra em contato com os próximos passos.") : t("Inscrição confirmada! A equipe vai falar com a pessoa sobre os próximos passos.")}
      error={erro}
    >
      <Text style={s.hint}>{t("Nome, CPF e nascimento devem ser de quem vai fazer o NEXT. Seu cadastro permanece igual.")}</Text>
      <Input label={t("Nome completo (sem abreviar)")} value={dados.nome} onChangeText={(v) => mudar("nome", v)} autoCapitalize="words" autoComplete="off" />
      <Input label={t("CPF")} value={dados.cpf} onChangeText={(v) => mudar("cpf", maskCPF(v))} keyboardType="number-pad" maxLength={14} autoComplete="off" />
      <Input label={t("Celular (com DDD)")} value={dados.telefone} onChangeText={(v) => mudar("telefone", v)} keyboardType="phone-pad" autoComplete="off" />
      <Input label={t("E-mail")} value={dados.email} onChangeText={(v) => mudar("email", v)} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="off" />
      <Input label={t("Data de nascimento")} value={dados.nascimento} onChangeText={(v) => mudar("nascimento", mascaraDataBR(v))} placeholder="DD/MM/AAAA" keyboardType="number-pad" maxLength={10} />
      <View style={s.bloco}>
        <Text style={s.label}>{t("Sexo")}</Text>
        {pills([{ v: "masculino", l: t("Masculino") }, { v: "feminino", l: t("Feminino") }], sexo, setSexo)}
      </View>
      <View style={s.bloco}>
        <Text style={s.label}>{t("Modalidade")}</Text>
        {pills([{ v: "presencial", l: t("Presencial") }, { v: "online", l: t("Online") }], modalidade, (v) => setModalidade(v === "online" ? "online" : "presencial"))}
        <Text style={s.hint}>{modalidade === "online" ? t("Online: 3º domingo do mês, 9h30. A equipe envia o link por e-mail.") : t("Presencial: todo domingo, 9h30.")}</Text>
      </View>
      {modalidade === "presencial" && turmas.length > 1 ? (
        <View style={s.bloco}>
          <Text style={s.label}>{t("Domingo do NEXT")}</Text>
          {pills(turmas.map((x) => ({ v: x.id, l: rotuloTurma(x) })), turmaId || "", (v) => setTurmaId(v || null))}
        </View>
      ) : modalidade === "presencial" && turmas.length === 1 ? (
        <Text style={s.hint}>{`${t("NEXT")}: ${rotuloTurma(turmas[0])}`}</Text>
      ) : null}
      <Checkbox checked={termos} onChange={setTermos} label={t("Concordo com o uso dos dados para esta inscrição (LGPD).")} />
      <Checkbox checked={optin} onChange={setOptin} label={t("Aceito receber mensagens da CBRio no WhatsApp (lembretes e avisos do NEXT).")} />
    </FormScaffold>
  );
}

const makeStyles = (c: Palette) => StyleSheet.create({
  hint: { color: c.textMuted, fontSize: font.size.sm, lineHeight: 20 },
  bloco: { gap: spacing.xs },
  label: { color: c.text, fontSize: font.size.sm, fontWeight: "700" },
  lista: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.xs },
  chip: { paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: c.glassBorder, backgroundColor: c.surface },
  chipAtivo: { borderColor: c.primary, backgroundColor: c.primary },
  chipTxt: { color: c.text, fontSize: font.size.sm, fontWeight: "600" },
  chipTxtAtivo: { color: "#fff" },
});
