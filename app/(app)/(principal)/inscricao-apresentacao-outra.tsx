import { Text } from "@/components/ui/Typography";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Input } from "@/components/ui/Input";
import { Checkbox } from "@/components/ui/Checkbox";
import { FormScaffold } from "@/components/inscricoes/FormScaffold";
import { apiGet, apiPost, type ErroApi } from "@/lib/api";
import { useColors } from "@/contexts/ThemeContext";
import { useT } from "@/lib/i18n";
import { mascaraDataBR, maskCPF, isValidCPF, nascimentoBRParaISO } from "@/lib/validators";
import { font, radius, spacing, type Palette } from "@/constants/theme";

/**
 * Apresentação de criança de OUTRA família, em tela nativa (07/12/2026 · o
 * formulário do site abria num WebView).
 *
 * ⚠️ Posta na porta PÚBLICA (`POST /public/apresentacao-criancas`, a do site),
 * sem sessão: nunca usa a ficha do titular nem os filhos dele. Nesta versão
 * não pergunta saúde nem envia foto (ambos opcionais no servidor): a equipe
 * colhe no check-in.
 */
type Crianca = { nome: string; nascimento: string; sexo: string };
const VAZIA: Crianca = { nome: "", nascimento: "", sexo: "" };

function dataBR(iso: string) { return iso.split("-").reverse().join("/"); }

export default function InscricaoApresentacaoOutra() {
  const colors = useColors();
  const s = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  const [pai, setPai] = useState("");
  const [mae, setMae] = useState("");
  const [cpf, setCpf] = useState("");
  const [cpfDe, setCpfDe] = useState("");
  const [telefone, setTelefone] = useState("");
  const [email, setEmail] = useState("");
  const [criancas, setCriancas] = useState<Crianca[]>([{ ...VAZIA }]);
  const [termos, setTermos] = useState(false);
  const [imagem, setImagem] = useState(false);
  const [optin, setOptin] = useState(false);
  const [paisIguais, setPaisIguais] = useState(false);
  const [pedirConfirmacao, setPedirConfirmacao] = useState(false);
  const [proxima, setProxima] = useState<{ data?: string; horario?: string | null } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState<string | null>(null);
  const ocupado = useRef(false);

  useEffect(() => {
    apiGet<{ data_apresentacao?: string; horario_previsto_rotulo?: string | null }>("/public/apresentacao-criancas/proxima-data", { auth: false })
      .then((r) => setProxima({ data: r?.data_apresentacao, horario: r?.horario_previsto_rotulo ?? null }))
      .catch(() => {});
  }, []);

  const mudarCrianca = (i: number, campo: keyof Crianca, v: string) =>
    setCriancas((l) => l.map((c, k) => (k === i ? { ...c, [campo]: v } : c)));
  const nomeOk = (n: string) => { const p = n.trim().split(/\s+/).filter(Boolean); return p.length >= 2 && n.trim().length >= 5; };

  function validar(): string {
    const p = pai.trim(), m = mae.trim();
    if (!p && !m) return t("Informe o nome do pai ou da mãe.");
    if ((p && !nomeOk(p)) || (m && !nomeOk(m))) return t("Escreva o nome completo do pai/mãe, sem abreviar.");
    if (p && m && !cpfDe) return t("Diga de quem é o CPF informado.");
    if (!isValidCPF(cpf)) return t("CPF é obrigatório e precisa ser válido.");
    const tel = telefone.replace(/\D/g, "");
    if (tel.length < 10 || tel.length > 11) return t("Informe um telefone válido (com DDD).");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return t("Informe um e-mail válido.");
    for (const c of criancas) {
      if (!nomeOk(c.nome)) return t("Escreva o nome completo da criança, sem abreviar.");
      if (!nascimentoBRParaISO(c.nascimento)) return t("Informe uma data de nascimento válida (DD/MM/AAAA).");
      if (!c.sexo) return t("Selecione o sexo da criança.");
    }
    if (!termos) return t("É preciso aceitar a autorização de responsável para inscrever a criança.");
    return "";
  }

  async function enviar() {
    setErro(null);
    const msg = validar();
    if (msg) { setErro(msg); return; }
    if (ocupado.current) return;
    ocupado.current = true; setEnviando(true);
    try {
      const r = await apiPost<{ data_apresentacao?: string; horario_rotulo?: string | null; ja_inscritas?: unknown[] }>("/public/apresentacao-criancas", {
        nome_pai: pai.trim() || null,
        nome_mae: mae.trim() || null,
        cpf_responsavel: cpf,
        cpf_de: pai.trim() && mae.trim() ? cpfDe : undefined,
        telefone: telefone.trim(),
        email: email.trim(),
        criancas: criancas.map((c) => ({ nome: c.nome.trim(), data_nascimento: nascimentoBRParaISO(c.nascimento), sexo: c.sexo })),
        aceita_termos_menor: termos,
        consent_imagem: imagem,
        whatsapp_optin: optin,
        pais_iguais_confirmado: paisIguais,
        website: "",
      }, { auth: false });
      const quando = r?.data_apresentacao ? ` ${t("Apresentação")}: ${dataBR(r.data_apresentacao)}${r.horario_rotulo ? ` · ${r.horario_rotulo}` : ""}.` : "";
      setEnviado(`${t("Inscrição recebida! A equipe do Kids vai falar com a família.")}${quando}`);
    } catch (e) {
      const err = e as ErroApi;
      if (err.corpo?.codigo === "pais_iguais") { setPedirConfirmacao(true); setErro(err.message); }
      else setErro(err.message || t("Não foi possível enviar."));
    } finally { ocupado.current = false; setEnviando(false); }
  }

  const pills = (lista: { v: string; l: string }[], valor: string, mudarV: (v: string) => void) => (
    <View style={s.lista}>
      {lista.map((o) => {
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

  return (
    <FormScaffold
      title={t("Apresentação de criança")}
      subtitle={t("Inscrever a criança de outra família na apresentação.")}
      icon="happy"
      submitLabel={t("Inscrever na apresentação")}
      onSubmit={() => void enviar()}
      submitting={enviando}
      enviado={enviado !== null}
      enviadoTexto={enviado || undefined}
      error={erro}
    >
      <Text style={s.hint}>{t("Os dados devem ser da família que vai apresentar a criança. Seu cadastro e seus filhos permanecem iguais.")}</Text>
      {proxima?.data ? <Text style={s.hint}>{`${t("Próxima apresentação")}: ${dataBR(proxima.data)}${proxima.horario ? ` · ${proxima.horario}` : ""}`}</Text> : null}
      <Input label={t("Nome completo do pai")} value={pai} onChangeText={setPai} autoCapitalize="words" autoComplete="off" />
      <Input label={t("Nome completo da mãe")} value={mae} onChangeText={setMae} autoCapitalize="words" autoComplete="off" />
      <Text style={s.hint}>{t("Informe o pai, a mãe ou os dois.")}</Text>
      <Input label={t("CPF do responsável")} value={cpf} onChangeText={(v) => setCpf(maskCPF(v))} keyboardType="number-pad" maxLength={14} autoComplete="off" />
      {pai.trim() && mae.trim() ? (
        <View style={s.bloco}>
          <Text style={s.label}>{t("De quem é esse CPF?")}</Text>
          {pills([{ v: "pai", l: t("Do pai") }, { v: "mae", l: t("Da mãe") }], cpfDe, setCpfDe)}
        </View>
      ) : null}
      <Input label={t("Celular (com DDD)")} value={telefone} onChangeText={setTelefone} keyboardType="phone-pad" autoComplete="off" />
      <Input label={t("E-mail")} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="off" />
      {criancas.map((c, i) => (
        <View key={i} style={s.card}>
          <Text style={s.label}>{`${t("Criança")} ${i + 1}`}</Text>
          <Input label={t("Nome completo da criança")} value={c.nome} onChangeText={(v) => mudarCrianca(i, "nome", v)} autoCapitalize="words" autoComplete="off" />
          <Input label={t("Data de nascimento")} value={c.nascimento} onChangeText={(v) => mudarCrianca(i, "nascimento", mascaraDataBR(v))} placeholder="DD/MM/AAAA" keyboardType="number-pad" maxLength={10} />
          {pills([{ v: "masculino", l: t("Masculino") }, { v: "feminino", l: t("Feminino") }], c.sexo, (v) => mudarCrianca(i, "sexo", v))}
          {criancas.length > 1 ? (
            <Pressable onPress={() => setCriancas((l) => l.filter((_, k) => k !== i))} accessibilityRole="button">
              <Text style={[s.label, { color: colors.danger }]}>{t("Remover criança")}</Text>
            </Pressable>
          ) : null}
        </View>
      ))}
      {criancas.length < 8 ? (
        <Pressable onPress={() => setCriancas((l) => [...l, { ...VAZIA }])} accessibilityRole="button">
          <Text style={[s.label, { color: colors.primary }]}>{t("+ Adicionar outra criança")}</Text>
        </Pressable>
      ) : null}
      {pedirConfirmacao ? (
        <Checkbox checked={paisIguais} onChange={setPaisIguais} label={t("Confirmo que o nome do pai e o da mãe são da mesma pessoa.")} />
      ) : null}
      <Checkbox checked={termos} onChange={setTermos} label={t("Declaro que sou responsável legal pela criança e autorizo a inscrição dela na apresentação (LGPD).")} />
      <Checkbox checked={imagem} onChange={setImagem} label={t("Autorizo o uso de fotos da apresentação nas mídias da Igreja CBRio.")} />
      <Checkbox checked={optin} onChange={setOptin} label={t("Aceito receber mensagens da CBRio no WhatsApp (avisos da apresentação).")} />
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
  card: { padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: c.glassBorder, backgroundColor: c.surface, gap: 2 },
  cardAtivo: { borderColor: c.primary },
});
