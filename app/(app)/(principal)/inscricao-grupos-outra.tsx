import { Text } from "@/components/ui/Typography";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { Input } from "@/components/ui/Input";
import { Checkbox } from "@/components/ui/Checkbox";
import { FormScaffold } from "@/components/inscricoes/FormScaffold";
import { apiPost, buscarGruposPublico, type GrupoPublico, type ErroApi } from "@/lib/api";
import { useColors } from "@/contexts/ThemeContext";
import { useT } from "@/lib/i18n";
import { mascaraDataBR, maskCPF, isValidCPF, nascimentoBRParaISO } from "@/lib/validators";
import { font, radius, spacing, type Palette } from "@/constants/theme";

/**
 * Grupo de conexão para OUTRA pessoa, em tela nativa (07/12/2026 · o formulário
 * do site abria num WebView).
 *
 * ⚠️ Posta na porta PÚBLICA (`POST /public/grupos/inscrever`, a do site), sem
 * sessão: nunca usa a ficha do titular. O líder continua aprovando o pedido.
 * Limite desta versão: grupo de casais recebe só a pessoa informada (o cônjuge
 * se inscreve em outro envio).
 */
const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const TEXTO_CONSENTIMENTO = "Ao enviar este formulário, você autoriza a CBRio a utilizar seus dados pessoais para fins de comunicação com a igreja e participação em grupo de conexão, conforme a LGPD.";

export default function InscricaoGruposOutra() {
  const colors = useColors();
  const s = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  const { grupo: grupoParam } = useLocalSearchParams<{ grupo?: string }>();
  const [grupos, setGrupos] = useState<GrupoPublico[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erroGrupos, setErroGrupos] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const [busca, setBusca] = useState("");
  const [grupoId, setGrupoId] = useState<string | null>(typeof grupoParam === "string" ? grupoParam : null);
  const [dados, setDados] = useState({ nome: "", cpf: "", telefone: "", email: "", nascimento: "", obs: "" });
  const [genero, setGenero] = useState("");
  const [termos, setTermos] = useState(false);
  const [optin, setOptin] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [duplicado, setDuplicado] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState<string | null>(null);
  const ocupado = useRef(false);
  const mudar = (campo: keyof typeof dados, v: string) => setDados((d) => ({ ...d, [campo]: v }));

  useEffect(() => {
    let ativo = true;
    setCarregando(true); setErroGrupos(false);
    buscarGruposPublico()
      .then((r) => { if (ativo) setGrupos(Array.isArray(r) ? r : []); })
      .catch(() => { if (ativo) setErroGrupos(true); })
      .finally(() => { if (ativo) setCarregando(false); });
    return () => { ativo = false; };
  }, [tentativa]);

  const escolhido = grupos.find((g) => g.id === grupoId) || null;
  const quando = (g: GrupoPublico) => [
    g.dia_semana != null && g.dia_semana >= 0 && g.dia_semana <= 6 ? DIAS[g.dia_semana] : "",
    g.horario ? String(g.horario).slice(0, 5) : "",
    g.bairro || "",
  ].filter(Boolean).join(" · ");
  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    const lista = q ? grupos.filter((g) => [g.nome, g.bairro, g.lider_nome, g.categoria, g.codigo].some((x) => String(x || "").toLowerCase().includes(q))) : grupos;
    return lista.slice(0, 30);
  }, [grupos, busca]);

  function validar(): string {
    if (!grupoId) return t("Escolha o grupo.");
    const partes = dados.nome.trim().split(/\s+/).filter(Boolean);
    if (partes.length < 2) return t("Informe o nome completo, sem abreviar.");
    const tel = dados.telefone.replace(/\D/g, "");
    if (tel.length < 10 || tel.length > 11) return t("Informe um telefone válido (com DDD).");
    if (!isValidCPF(dados.cpf)) return t("CPF é obrigatório e precisa ser válido.");
    if (!/^\S+@\S+\.\S+$/.test(dados.email.trim())) return t("Informe um e-mail válido.");
    if (!nascimentoBRParaISO(dados.nascimento)) return t("Informe uma data de nascimento válida (DD/MM/AAAA).");
    if (!genero) return t("Selecione o sexo.");
    if (!termos) return t("É preciso aceitar os termos para se inscrever.");
    return "";
  }

  async function enviar(extra?: { sou_eu?: boolean; confirmar_novo?: boolean }) {
    setErro(null);
    const msg = validar();
    if (msg) { setErro(msg); return; }
    if (ocupado.current) return;
    ocupado.current = true; setEnviando(true);
    try {
      const r = await apiPost<{ ja_membro?: boolean; ja_pedido?: boolean; mensagem?: string }>("/public/grupos/inscrever", {
        grupo_id: grupoId,
        nome: dados.nome.trim(),
        cpf: dados.cpf,
        email: dados.email.trim(),
        telefone: dados.telefone.trim(),
        data_nascimento: nascimentoBRParaISO(dados.nascimento),
        genero,
        observacao: dados.obs.trim() || null,
        aceita_termos: termos,
        consentimento_texto: TEXTO_CONSENTIMENTO,
        whatsapp_optin: optin,
        website: "",
        ...(extra || {}),
      }, { auth: false });
      setDuplicado(null);
      setEnviado(r?.mensagem || (r?.ja_membro || r?.ja_pedido ? t("Essa pessoa já está neste grupo ou já tem um pedido em andamento.") : t("Pedido enviado! O líder do grupo vai avaliar e entrar em contato.")));
    } catch (e) {
      const err = e as ErroApi;
      if (err.status === 409 && err.corpo?.codigo === "possivel_duplicado") {
        setDuplicado(err.message);
      } else {
        setDuplicado(null);
        setErro(err.message || t("Não foi possível enviar."));
      }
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
      title={t("Grupos")}
      subtitle={t("Inscrever outra pessoa em um grupo de conexão.")}
      icon="people"
      submitLabel={t("Pedir vaga no grupo")}
      onSubmit={() => void enviar()}
      submitting={enviando}
      enviado={enviado !== null}
      enviadoTexto={enviado || undefined}
      error={erro}
    >
      <Text style={s.hint}>{t("Os dados devem ser de quem vai participar do grupo. Seu cadastro permanece igual.")}</Text>
      <View style={s.bloco}>
        <Text style={s.label}>{t("Grupo")}</Text>
        {escolhido ? (
          <Pressable style={[s.card, s.cardAtivo]} onPress={() => setGrupoId(null)} accessibilityRole="button">
            <Text style={s.label}>{escolhido.nome}</Text>
            <Text style={s.hint}>{quando(escolhido)}</Text>
            <Text style={[s.hint, { color: colors.primary }]}>{t("Trocar grupo")}</Text>
          </Pressable>
        ) : carregando ? <Text style={s.hint}>{t("Carregando grupos...")}</Text>
          : erroGrupos ? (
            <Pressable onPress={() => setTentativa((n) => n + 1)} accessibilityRole="button">
              <Text style={[s.label, { color: colors.primary }]}>{t("Não foi possível carregar os grupos. Toque para tentar de novo.")}</Text>
            </Pressable>
          ) : (
            <>
              <Input label={t("Buscar por nome, bairro ou líder")} value={busca} onChangeText={setBusca} autoComplete="off" />
              {filtrados.length === 0 ? <Text style={s.hint}>{t("Nenhum grupo encontrado.")}</Text> : filtrados.map((g) => (
                <Pressable key={g.id} style={s.card} onPress={() => setGrupoId(g.id)} accessibilityRole="button">
                  <Text style={s.label}>{g.nome}</Text>
                  <Text style={s.hint}>{[quando(g), g.lider_nome].filter(Boolean).join(" · ")}</Text>
                </Pressable>
              ))}
            </>
          )}
      </View>
      <Input label={t("Nome completo (sem abreviar)")} value={dados.nome} onChangeText={(v) => mudar("nome", v)} autoCapitalize="words" autoComplete="off" />
      <Input label={t("CPF")} value={dados.cpf} onChangeText={(v) => mudar("cpf", maskCPF(v))} keyboardType="number-pad" maxLength={14} autoComplete="off" />
      <Input label={t("Celular (com DDD)")} value={dados.telefone} onChangeText={(v) => mudar("telefone", v)} keyboardType="phone-pad" autoComplete="off" />
      <Input label={t("E-mail")} value={dados.email} onChangeText={(v) => mudar("email", v)} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="off" />
      <Input label={t("Data de nascimento")} value={dados.nascimento} onChangeText={(v) => mudar("nascimento", mascaraDataBR(v))} placeholder="DD/MM/AAAA" keyboardType="number-pad" maxLength={10} />
      <View style={s.bloco}>
        <Text style={s.label}>{t("Sexo")}</Text>
        {pills([{ v: "masculino", l: t("Masculino") }, { v: "feminino", l: t("Feminino") }], genero, setGenero)}
      </View>
      <Input label={t("Observação (opcional)")} value={dados.obs} onChangeText={(v) => mudar("obs", v)} />
      <Checkbox checked={termos} onChange={setTermos} label={t("Concordo com o uso dos dados para esta inscrição (LGPD).")} />
      <Checkbox checked={optin} onChange={setOptin} label={t("Aceito receber mensagens da CBRio no WhatsApp (avisos do grupo).")} />
      {duplicado ? (
        <View style={s.card}>
          <Text style={s.label}>{duplicado}</Text>
          <Text style={s.hint}>{t("Já existe um cadastro parecido neste grupo. Esse cadastro é da mesma pessoa que você está inscrevendo?")}</Text>
          <View style={s.lista}>
            <Pressable style={s.chip} disabled={enviando} onPress={() => void enviar({ sou_eu: true })} accessibilityRole="button"><Text style={s.chipTxt}>{t("Sim, é a mesma pessoa")}</Text></Pressable>
            <Pressable style={s.chip} disabled={enviando} onPress={() => void enviar({ confirmar_novo: true })} accessibilityRole="button"><Text style={s.chipTxt}>{t("Não, é outra pessoa")}</Text></Pressable>
          </View>
        </View>
      ) : null}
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
