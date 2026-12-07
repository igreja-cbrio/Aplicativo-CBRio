import { Text } from "@/components/ui/Typography";
import { useEffect, useMemo, useRef, useState } from "react";
import { Image, Linking, Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Input } from "@/components/ui/Input";
import { Checkbox } from "@/components/ui/Checkbox";
import { Button } from "@/components/ui/Button";
import { FormScaffold } from "@/components/inscricoes/FormScaffold";
import { apiGet, apiPost, apiUpload } from "@/lib/api";
import { escolherImagem, type ArquivoImagem } from "@/lib/escolherImagem";
import { useColors } from "@/contexts/ThemeContext";
import { useT } from "@/lib/i18n";
import { useDialogo } from "@/components/ui/Dialogo";
import { mascaraDataBR, maskCPF, isValidCPF, nascimentoBRParaISO } from "@/lib/validators";
import { formatProximoBatismo } from "@/lib/proximoBatismo";
import { font, radius, spacing, type Palette } from "@/constants/theme";

/**
 * Batismo de OUTRA pessoa, em tela nativa (07/12/2026 · pedido do Matheus:
 * "Inscrever outra pessoa" abria o formulário do site num WebView).
 *
 * ⚠️ Posta na porta PÚBLICA (`POST /public/batismo`, a mesma do formulário do
 * site), sem sessão: a rota autenticada vincula o titular da conta, e aqui os
 * dados são de quem vai se batizar. Nunca usa `useMembro()`/ficha do titular.
 * A foto do telão é OPCIONAL (07/12/2026); sem ela a pessoa é avisada de que
 * a foto dela não aparece no telão.
 */
type HorarioBatismo = { horario: string; label: string; vagas_restantes: number | null };
type DataAberta = { data_batismo: string; horarios: HorarioBatismo[] };

const CAMISAS = ["PP", "P", "M", "G", "GG", "XG", "XGG"];

function isoParaDataLocal(iso: string): Date | null {
  const [a, m, d] = String(iso || "").trim().split("-").map((n) => Number(n));
  if (!a || !m || !d) return null;
  return new Date(a, m - 1, d, 12, 0, 0, 0);
}

export default function InscricaoBatismoOutra() {
  const colors = useColors();
  const s = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  const dlg = useDialogo();
  const [dados, setDados] = useState({ nome: "", cpf: "", telefone: "", email: "", nascimento: "" });
  const [sexo, setSexo] = useState("");
  const [camisa, setCamisa] = useState("");
  const [fezNext, setFezNext] = useState("");
  const [limitacao, setLimitacao] = useState(false);
  const [limitacaoDesc, setLimitacaoDesc] = useState("");
  const [obs, setObs] = useState("");
  const [termos, setTermos] = useState(false);
  const [imagem, setImagem] = useState(false);
  const [optin, setOptin] = useState(false);
  const [datas, setDatas] = useState<DataAberta[]>([]);
  const [dataEscolhida, setDataEscolhida] = useState<string | null>(null);
  const [horarios, setHorarios] = useState<HorarioBatismo[]>([]);
  const [horarioSel, setHorarioSel] = useState<string | null>(null);
  const [grupoUrl, setGrupoUrl] = useState<string | null>(null);
  const [foto, setFoto] = useState<ArquivoImagem | null>(null);
  const [fotoPath, setFotoPath] = useState<string | null>(null);
  const [fotoEnviando, setFotoEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const ocupado = useRef(false);
  const mudar = (campo: keyof typeof dados, v: string) => setDados((d) => ({ ...d, [campo]: v }));

  function carregarHorarios() {
    return apiGet<{ grupo_url?: string | null; data_batismo?: string | null; horarios?: HorarioBatismo[]; datas?: DataAberta[] }>(
      "/public/batismo/horarios", { auth: false },
    ).then((r) => {
      setGrupoUrl(r?.grupo_url ?? null);
      const lista: DataAberta[] = Array.isArray(r?.datas) && r.datas.length ? r.datas
        : r?.data_batismo ? [{ data_batismo: r.data_batismo, horarios: Array.isArray(r?.horarios) ? r.horarios : [] }] : [];
      setDatas(lista);
      setDataEscolhida((atual) => (atual && lista.some((d) => d.data_batismo === atual) ? atual : lista[0]?.data_batismo || null));
      const hs = (lista.find((d) => d.data_batismo === (dataEscolhidaRef.current || lista[0]?.data_batismo)) || lista[0])?.horarios || [];
      setHorarios(hs);
      setHorarioSel((sel) => (sel && hs.some((h) => h.horario === sel) ? sel : null));
    }).catch(() => {});
  }
  const dataEscolhidaRef = useRef<string | null>(null);
  dataEscolhidaRef.current = dataEscolhida;
  useEffect(() => { void carregarHorarios(); }, []);

  function escolherData(d: DataAberta) {
    setDataEscolhida(d.data_batismo);
    const hs = d.horarios || [];
    setHorarios(hs);
    setHorarioSel((sel) => (sel && hs.some((h) => h.horario === sel) ? sel : null));
  }

  async function escolherFoto(origem: "camera" | "galeria") {
    const arq = await escolherImagem(origem, t);
    if (!arq) return;
    setFoto(arq); setFotoPath(null); setFotoEnviando(true); setErro(null);
    try {
      const r = await apiUpload<{ foto_path?: string }>("/public/batismo/foto", "foto", arq);
      if (!r?.foto_path) throw new Error(t("Não conseguimos guardar a foto. Tente de novo."));
      setFotoPath(r.foto_path);
    } catch (e) {
      setFoto(null);
      setErro(e instanceof Error ? e.message : t("Não conseguimos guardar a foto. Tente de novo."));
    } finally { setFotoEnviando(false); }
  }
  function removerFoto() { setFoto(null); setFotoPath(null); }

  function validar(): string {
    const partes = dados.nome.trim().split(/\s+/).filter(Boolean);
    if (partes.length < 2) return t("Informe o nome completo, sem abreviar.");
    if (!isValidCPF(dados.cpf)) return t("CPF é obrigatório e precisa ser válido.");
    const tel = dados.telefone.replace(/\D/g, "");
    if (tel.length < 10) return t("Informe um telefone válido (com DDD).");
    if (!/^\S+@\S+\.\S+$/.test(dados.email.trim())) return t("Informe um e-mail válido.");
    if (!nascimentoBRParaISO(dados.nascimento)) return t("Informe uma data de nascimento válida (DD/MM/AAAA).");
    if (!sexo) return t("Selecione o sexo.");
    if (!camisa) return t("Escolha o tamanho da camisa.");
    if (limitacao && !limitacaoDesc.trim()) return t("Conte qual é a limitação, para a equipe se preparar.");
    if (fotoEnviando) return t("Aguarde a foto terminar de enviar.");
    if (!termos) return t("É preciso aceitar os termos para se inscrever.");
    return "";
  }

  async function confirmarEnviar() {
    setErro(null);
    const msg = validar();
    if (msg) { setErro(msg); return; }
    const dt = dataEscolhida ? isoParaDataLocal(dataEscolhida) : null;
    const quando = dt ? `\n\n${t("Batismo")}: ${formatProximoBatismo(dt)}` : "";
    const semFoto = fotoPath ? "" : `\n\n${t("Sem a foto, não vamos mostrar a foto dessa pessoa no telão.")}`;
    const ok = await dlg.confirmar({
      titulo: t("Confirmar a inscrição no batismo?"),
      mensagem: `${t("A equipe vai falar com a pessoa inscrita sobre os próximos passos.")}${quando}${semFoto}`,
      acao: t("Confirmar inscrição"),
    });
    if (ok) await enviar();
  }

  async function enviar() {
    if (ocupado.current) return;
    ocupado.current = true; setEnviando(true);
    try {
      const resp = await apiPost<{ duplicado?: boolean; mensagem?: string; grupo_url?: string | null }>("/public/batismo", {
        nome_completo: dados.nome.trim(),
        cpf: dados.cpf,
        telefone: dados.telefone.trim(),
        email: dados.email.trim(),
        data_nascimento: nascimentoBRParaISO(dados.nascimento),
        sexo,
        tamanho_camisa: camisa,
        fez_next: fezNext === "sim" ? true : fezNext === "nao" ? false : null,
        limitacao_mobilidade: limitacao ? "sim" : null,
        deficiencia_descricao: limitacao ? limitacaoDesc.trim() || null : null,
        observacoes: obs.trim() || null,
        data_batismo: dataEscolhida,
        horario_culto: horarioSel,
        foto_path: fotoPath,
        aceita_termos: termos,
        consent_imagem: imagem,
        whatsapp_optin: optin,
        website: "",
      }, { auth: false });
      if (resp?.duplicado) {
        setErro(resp.mensagem || t("Essa pessoa já tem uma inscrição de batismo em andamento. A equipe vai entrar em contato."));
      } else {
        if (resp?.grupo_url) setGrupoUrl(resp.grupo_url);
        setEnviado(true);
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : t("Não foi possível enviar."));
      if ((e as { status?: number })?.status === 409) void carregarHorarios();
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

  return (
    <FormScaffold
      title={t("Batismo")}
      subtitle={t("Inscrever outra pessoa para ser batizada na CBRio.")}
      icon="water"
      submitLabel={t("Inscrever no batismo")}
      onSubmit={() => void confirmarEnviar()}
      submitting={enviando || fotoEnviando}
      enviado={enviado}
      enviadoTexto={grupoUrl ? t("Inscrição confirmada! Entre no grupo do batismo para receber os próximos passos.") : undefined}
      successExtra={grupoUrl ? <Button title={t("Entrar no grupo do batismo")} onPress={() => Linking.openURL(grupoUrl)} /> : undefined}
      error={erro}
      overlay={<dlg.Dialogo />}
    >
      <Text style={s.hint}>{t("Nome, CPF e nascimento devem ser de quem vai ser batizado(a). Seu cadastro permanece igual.")}</Text>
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
        <Text style={s.label}>{t("Tamanho da camisa")}</Text>
        {pills(CAMISAS.map((c) => ({ v: c, l: c })), camisa, setCamisa)}
      </View>
      {datas.length > 1 ? (
        <View style={s.bloco}>
          <Text style={s.label}>{t("Data do batismo")}</Text>
          <View style={s.lista}>
            {datas.map((d) => {
              const ativo = dataEscolhida === d.data_batismo;
              const dt = isoParaDataLocal(d.data_batismo);
              const semVaga = d.horarios.length === 0;
              return (
                <Pressable key={d.data_batismo} disabled={semVaga} onPress={() => escolherData(d)} accessibilityRole="radio"
                  accessibilityState={{ selected: ativo, disabled: semVaga }}
                  style={[s.chip, ativo && s.chipAtivo, semVaga && { opacity: 0.5 }]}>
                  <Text style={[s.chipTxt, ativo && s.chipTxtAtivo]}>{dt ? formatProximoBatismo(dt) : d.data_batismo}{semVaga ? ` · ${t("sem vaga")}` : ""}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : dataEscolhida ? (
        <Text style={s.hint}>{`${t("Batismo")}: ${formatProximoBatismo(isoParaDataLocal(dataEscolhida) || new Date())}`}</Text>
      ) : null}
      {horarios.length > 0 ? (
        <View style={s.bloco}>
          <Text style={s.label}>{t("Horário do culto")}</Text>
          {pills(horarios.map((h) => ({ v: h.horario, l: h.label || h.horario })), horarioSel || "", (v) => setHorarioSel(v || null))}
        </View>
      ) : null}
      <View style={s.bloco}>
        <Text style={s.label}>{t("Já fez o NEXT? (opcional)")}</Text>
        {pills([{ v: "sim", l: t("Sim") }, { v: "nao", l: t("Não") }], fezNext, setFezNext)}
      </View>
      <View style={s.bloco}>
        <Text style={s.label}>{t("Foto para o telão (opcional)")}</Text>
        <Text style={s.hint}>{t("No dia do batismo, a foto aparece no telão. Tire a foto deitada (com o celular na horizontal): foto em pé aparece pequena e com tarjas.")}</Text>
        {foto ? (
          <View style={s.fotoBox}>
            <Image source={{ uri: foto.uri }} style={s.fotoPreview} accessibilityLabel={t("Foto para o telão")} />
            <View style={{ flex: 1, gap: spacing.xs }}>
              <Text style={s.hint}>{fotoEnviando ? t("Enviando foto...") : fotoPath ? t("Foto enviada ✓") : t("Não enviada, escolha de novo.")}</Text>
              <Pressable onPress={() => void escolherFoto("galeria")} disabled={fotoEnviando} accessibilityRole="button">
                <Text style={[s.label, { color: colors.primary }]}>{t("Trocar foto")}</Text>
              </Pressable>
              <Pressable onPress={removerFoto} disabled={fotoEnviando} accessibilityRole="button">
                <Text style={[s.label, { color: colors.danger }]}>{t("Remover")}</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={s.lista}>
            <Pressable style={s.chip} onPress={() => void escolherFoto("camera")} accessibilityRole="button"><Text style={s.chipTxt}>{t("📷 Tirar foto")}</Text></Pressable>
            <Pressable style={s.chip} onPress={() => void escolherFoto("galeria")} accessibilityRole="button"><Text style={s.chipTxt}>{t("Escolher da galeria")}</Text></Pressable>
          </View>
        )}
        {!fotoPath && !fotoEnviando ? (
          <View style={s.aviso}>
            <Ionicons name="warning-outline" size={18} color="#b45309" />
            <Text style={s.avisoTxt}>{t("Sem a foto da pessoa, não vamos mostrar a foto dela no telão.")}</Text>
          </View>
        ) : null}
      </View>
      <Checkbox checked={limitacao} onChange={setLimitacao} label={t("Possui alguma deficiência ou limitação física?")} />
      {limitacao ? <Input label={t("Descreva a limitação")} value={limitacaoDesc} onChangeText={setLimitacaoDesc} placeholder={t("Conte como podemos ajudar")} /> : null}
      <Input label={t("Observações (opcional)")} value={obs} onChangeText={setObs} />
      <Checkbox checked={termos} onChange={setTermos} label={t("Concordo com o uso dos dados para esta inscrição (LGPD).")} />
      <Checkbox checked={imagem} onChange={setImagem} label={t("Autorizo o uso de fotos do batismo nas mídias da Igreja CBRio.")} />
      <Checkbox checked={optin} onChange={setOptin} label={t("Aceito receber mensagens da CBRio no WhatsApp (lembretes e avisos do batismo).")} />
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
  fotoBox: { flexDirection: "row", gap: spacing.md, alignItems: "center", marginTop: spacing.xs },
  fotoPreview: { width: 120, height: 90, borderRadius: radius.md, backgroundColor: c.surface },
  aviso: { flexDirection: "row", gap: spacing.sm, alignItems: "flex-start", padding: spacing.sm, borderRadius: radius.md, backgroundColor: "rgba(245,158,11,0.12)", borderWidth: 1, borderColor: "rgba(245,158,11,0.35)", marginTop: spacing.xs },
  avisoTxt: { flex: 1, color: "#b45309", fontSize: font.size.sm, lineHeight: 20 },
});
