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
import { font, radius, spacing, type Palette } from "@/constants/theme";

/**
 * "Quero servir" para OUTRA pessoa, em tela nativa (07/12/2026 · o formulário
 * do site abria num WebView).
 *
 * ⚠️ Posta na porta PÚBLICA (`POST /public/voluntariado/inscrever-form`, a do
 * site), sem sessão: nunca usa a ficha do titular. A regra de Kids/Bridge
 * (nome da mãe + autorização de antecedentes) espelha o site e o servidor.
 */
type Opcao = { label: string; ministerio?: string | null; area_canonica: string; exige_dados_menor: boolean; aviso_titulo?: string | null; aviso_texto?: string | null };

const DONS = [
  "Encorajamento", "Hospitalidade", "Ensino", "Liderança", "Ajuda", "Generosidade", "Misericórdia", "Cura", "Fé",
  "Sabedoria", "Conhecimento", "Profecia", "Discernimento", "Serviço", "Administração", "Pastoreio", "Evangelismo",
  "Criatividade Artística", "Não sei ainda",
];

export default function InscricaoServirOutra() {
  const colors = useColors();
  const s = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  const [dados, setDados] = useState({ nome: "", cpf: "", telefone: "", email: "", nascimento: "", endereco: "", mae: "" });
  const [sexo, setSexo] = useState("");
  const [opcoes, setOpcoes] = useState<Opcao[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erroOpcoes, setErroOpcoes] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const [ministerios, setMinisterios] = useState<string[]>([]);
  const [participouNext, setParticipouNext] = useState("");
  const [dom, setDom] = useState("");
  const [antecedentes, setAntecedentes] = useState(false);
  const [termos, setTermos] = useState(false);
  const [optin, setOptin] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [jaInscrito, setJaInscrito] = useState<string | null>(null);
  const ocupado = useRef(false);
  const mudar = (campo: keyof typeof dados, v: string) => setDados((d) => ({ ...d, [campo]: v }));

  useEffect(() => {
    let ativo = true;
    setCarregando(true); setErroOpcoes(false);
    apiGet<{ opcoes?: Opcao[] }>("/public/voluntariado/form-opcoes", { auth: false })
      .then((r) => {
        const lista = Array.isArray(r?.opcoes) ? r.opcoes : [];
        if (!lista.length) throw new Error("vazio");
        if (ativo) setOpcoes(lista.map((o) => ({ ...o, area_canonica: o.area_canonica || "sede", exige_dados_menor: !!o.exige_dados_menor })));
      })
      .catch(() => { if (ativo) setErroOpcoes(true); })
      .finally(() => { if (ativo) setCarregando(false); });
    return () => { ativo = false; };
  }, [tentativa]);

  const selecionadas = opcoes.filter((o) => ministerios.includes(o.label));
  const area = (() => {
    const areas = selecionadas.map((o) => o.area_canonica);
    for (const a of ["kids", "bridge", "ami", "online"]) if (areas.includes(a)) return a;
    return "sede";
  })();
  const precisaDadosMenor = selecionadas.some((o) => o.exige_dados_menor) || ["kids", "bridge"].includes(area);
  const primeiro = ministerios[0] || "";
  const segundo = ministerios[1] || "";
  const minPrimeiro = opcoes.find((o) => o.label === primeiro)?.ministerio;
  const alternativas = opcoes.filter((o) => o.ministerio && o.ministerio !== minPrimeiro);
  const avisos = selecionadas.filter((o) => o.aviso_texto);

  function escolherPrimeiro(label: string) {
    const destino = opcoes.find((o) => o.label === label)?.ministerio;
    const destinoSegundo = opcoes.find((o) => o.label === segundo)?.ministerio;
    setMinisterios(!label ? [] : destino && destinoSegundo && destino !== destinoSegundo ? [label, segundo] : [label]);
  }
  function escolherSegundo(label: string) {
    setMinisterios(!primeiro ? [] : label ? [primeiro, label] : [primeiro]);
  }

  function validar(): string {
    if (carregando || erroOpcoes) return t("Aguarde o carregamento das áreas antes de enviar.");
    const partes = dados.nome.trim().split(/\s+/).filter(Boolean);
    if (partes.length < 2) return t("Informe o nome completo, sem abreviar.");
    if (!/^\S+@\S+\.\S+$/.test(dados.email.trim())) return t("Informe um e-mail válido.");
    const tel = dados.telefone.replace(/\D/g, "");
    if (tel.length < 10 || tel.length > 11) return t("Informe um telefone válido (com DDD).");
    if (!isValidCPF(dados.cpf)) return t("CPF é obrigatório e precisa ser válido.");
    if (!nascimentoBRParaISO(dados.nascimento)) return t("Informe uma data de nascimento válida (DD/MM/AAAA).");
    if (!sexo) return t("Selecione o sexo.");
    if (!ministerios.length) return t("Escolha ao menos uma área para servir.");
    if (!participouNext) return t("Conte se a pessoa já participou do NEXT.");
    if (precisaDadosMenor && dados.mae.trim().length < 2) return t("Nome da mãe obrigatório para Kids/Bridge.");
    if (precisaDadosMenor && !antecedentes) return t("Autorize a consulta de antecedentes criminais para servir no Kids/Bridge.");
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
      const r = await apiPost<{ ja_inscrito?: boolean; mensagem?: string }>("/public/voluntariado/inscrever-form", {
        nome_completo: dados.nome.trim(),
        email: dados.email.trim(),
        telefone: dados.telefone.trim(),
        cpf: dados.cpf,
        data_nascimento: nascimentoBRParaISO(dados.nascimento),
        sexo,
        endereco: dados.endereco.trim() || null,
        nome_mae: precisaDadosMenor ? dados.mae.trim() || null : null,
        area,
        participou_next: participouNext,
        dom_predominante: dom || null,
        ministerios_interesse: ministerios,
        consentimento_antecedentes: precisaDadosMenor ? antecedentes : false,
        aceita_termos: termos,
        whatsapp_optin: optin,
        website: "",
      }, { auth: false });
      if (r?.ja_inscrito) setJaInscrito(r.mensagem || t("Já recebemos a inscrição. A coordenação vai falar com a pessoa pelos contatos informados."));
      setEnviado(true);
    } catch (e) {
      setErro(e instanceof Error ? e.message : t("Não foi possível enviar."));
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
      title={t("Quero servir")}
      subtitle={t("Inscrever outra pessoa como voluntária na CBRio.")}
      icon="hand-left"
      submitLabel={t("Enviar inscrição")}
      onSubmit={() => void enviar()}
      submitting={enviando}
      enviado={enviado}
      enviadoTexto={jaInscrito || t("Inscrição recebida! A coordenação vai falar com a pessoa para conectar com a área certa.")}
      error={erro}
    >
      <Text style={s.hint}>{t("Os dados devem ser de quem vai servir. Seu cadastro permanece igual.")}</Text>
      <Input label={t("Nome completo (sem abreviar)")} value={dados.nome} onChangeText={(v) => mudar("nome", v)} autoCapitalize="words" autoComplete="off" />
      <Input label={t("E-mail")} value={dados.email} onChangeText={(v) => mudar("email", v)} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="off" />
      <Input label={t("Celular (com DDD)")} value={dados.telefone} onChangeText={(v) => mudar("telefone", v)} keyboardType="phone-pad" autoComplete="off" />
      <Input label={t("CPF")} value={dados.cpf} onChangeText={(v) => mudar("cpf", maskCPF(v))} keyboardType="number-pad" maxLength={14} autoComplete="off" />
      <Input label={t("Data de nascimento")} value={dados.nascimento} onChangeText={(v) => mudar("nascimento", mascaraDataBR(v))} placeholder="DD/MM/AAAA" keyboardType="number-pad" maxLength={10} />
      <View style={s.bloco}>
        <Text style={s.label}>{t("Sexo")}</Text>
        {pills([{ v: "masculino", l: t("Masculino") }, { v: "feminino", l: t("Feminino") }], sexo, setSexo)}
      </View>
      <Input label={t("Endereço (opcional)")} value={dados.endereco} onChangeText={(v) => mudar("endereco", v)} autoComplete="off" />
      <View style={s.bloco}>
        <Text style={s.label}>{t("1º interesse")}</Text>
        {carregando ? <Text style={s.hint}>{t("Carregando áreas...")}</Text> : erroOpcoes ? (
          <Pressable onPress={() => setTentativa((n) => n + 1)} accessibilityRole="button">
            <Text style={[s.label, { color: colors.primary }]}>{t("Não foi possível carregar as áreas. Toque para tentar de novo.")}</Text>
          </Pressable>
        ) : pills(opcoes.map((o) => ({ v: o.label, l: o.label })), primeiro, escolherPrimeiro)}
      </View>
      {primeiro && minPrimeiro ? (
        <View style={s.bloco}>
          <Text style={s.label}>{t("2º interesse (opcional)")}</Text>
          <Text style={s.hint}>{t("Escolha um ministério diferente do primeiro interesse.")}</Text>
          {pills(alternativas.map((o) => ({ v: o.label, l: o.label })), segundo, escolherSegundo)}
        </View>
      ) : null}
      {avisos.map((o) => (
        <View key={o.label} style={s.bloco}>
          {o.aviso_titulo ? <Text style={s.label}>{o.aviso_titulo}</Text> : null}
          <Text style={s.hint}>{o.aviso_texto}</Text>
        </View>
      ))}
      {precisaDadosMenor ? <Input label={t("Nome da mãe")} value={dados.mae} onChangeText={(v) => mudar("mae", v)} autoCapitalize="words" autoComplete="off" /> : null}
      {precisaDadosMenor ? (
        <Checkbox checked={antecedentes} onChange={setAntecedentes}
          label={t("Autorizo a CBRio a consultar os antecedentes criminais para a triagem de voluntariado no ministério infantil/adolescentes, conforme a LGPD.")} />
      ) : null}
      <View style={s.bloco}>
        <Text style={s.label}>{t("Já participou do NEXT?")}</Text>
        {pills([{ v: "Sim", l: t("Sim, já participou") }, { v: "Nao", l: t("Ainda não") }], participouNext, setParticipouNext)}
      </View>
      <View style={s.bloco}>
        <Text style={s.label}>{t("Dom predominante (opcional)")}</Text>
        {pills(DONS.map((d) => ({ v: d, l: d })), dom, setDom)}
      </View>
      <Checkbox checked={termos} onChange={setTermos} label={t("Concordo com o uso dos dados para esta inscrição (LGPD).")} />
      <Checkbox checked={optin} onChange={setOptin} label={t("Aceito receber mensagens da CBRio no WhatsApp (lembretes e felicitações).")} />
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
