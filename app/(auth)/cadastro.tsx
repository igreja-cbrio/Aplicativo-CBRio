import { Text } from "@/components/ui/Typography";
import { useEffect, useMemo, useState } from "react";
import {
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { Link, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PhoneInput } from "@/components/ui/PhoneInput";
import { CbrioHeart } from "@/components/brand/CbrioHeart";
import { useAuth } from "@/contexts/AuthContext";
import { useColors } from "@/contexts/ThemeContext";
import { useT } from "@/lib/i18n";
import { completarCadastroApp } from "@/lib/api";
import { iniciarCadastroNativo, terminarCadastroNativo } from "@/lib/cadastroEmAndamento";
import { DEFAULT_COUNTRY, type Country } from "@/constants/countries";
import {
  dateBRToISO,
  isValidCPF,
  isValidDateBR,
  maskCPF,
  maskDateBR,
  onlyDigits,
} from "@/lib/validators";
import { font, radius, spacing, type Palette } from "@/constants/theme";
import { TecladoSeguro } from "@/components/ui/TecladoSeguro";
import { FormularioRolavel } from "@/components/ui/FormularioRolavel";
import { useDialogo } from "@/components/ui/Dialogo";
import { codigoErroAuth, mensagemErroAuth } from "@/lib/erroAuth";
import { erroNomeCompleto } from "@/lib/nomeCompleto";
import { guardarFichaPendente, guardarRecusaCadastro, pedeConfirmacaoPorCodigo, recusaDoErro, type FichaPendente } from "@/lib/recusaCadastro";
import { trackEvento, trackEventoJa } from "@/lib/telemetria";
import { ForcaSenha } from "@/components/auth/ForcaSenha";
import { avaliarSenha, chaveMensagemSenha } from "@/lib/forcaSenha";
import { useSenhaVazada } from "@/lib/useSenhaVazada";
import { consumirCpfSemConta } from "@/lib/recuperarSenhaRegra";
import { primeiroCampoVazio } from "@/lib/abandonoCadastro";
import { useAbandonoCadastro } from "@/lib/useAbandonoCadastro";
import { abrirFichaCadastro, fecharFichaCadastro } from "@/lib/cadastroAberto";

export default function CadastroScreen() {
  const { signUp } = useAuth();
  const t = useT();
  // ⚠️ Lançamento (24/11/2026): o portão de atualização não pode reiniciar o app
  // no meio desta tela (apagaria o que a pessoa digitou). Mesma bandeira do
  // /completar-cadastro; enquanto o cadastro grava, o portão também espera
  // `lib/cadastroEmAndamento` (senão aplicaria quando a tela desmonta, no meio
  // do carimbo da ficha).
  useEffect(() => {
    abrirFichaCadastro();
    return () => { fecharFichaCadastro(); };
  }, []);

  // Em que campo a pessoa parou quando largou o formulário (27/11/2026): no
  // lançamento, 13 largaram e não havia como saber onde. Só o nome do campo.
  const abandono = useAbandonoCadastro("cadastro");

  const dlg = useDialogo();
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const router = useRouter();
  const [nome, setNome] = useState("");
  const [cpf, setCpf] = useState("");
  const [nascimento, setNascimento] = useState("");
  const [country, setCountry] = useState<Country>(DEFAULT_COUNTRY);
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // ⚠️ Sexo OBRIGATÓRIO (Matheus · 05/08: "em todos os formulários"). Canônico
  // `masculino|feminino`, NUNCA "outro" — lei do Contrato de Inscrição.
  const [sexo, setSexo] = useState<"masculino" | "feminino" | null>(null);
  const [frequentaArea, setFrequentaArea] = useState<"ami" | "bridge" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // Barra de força (02/12/2026): vermelho não passa. A consulta de senha vazada
  // roda enquanto a pessoa digita; a senha não sai do aparelho (lib/senhaVazada).
  const { vazada, conferir } = useSenhaVazada(password, 6);
  const dadosSenha = { minimo: 6, nome, email, nascimento, cpf };
  const forca = avaliarSenha(password, { ...dadosSenha, vazada });
  // Veio do "Esqueci a senha" com CPF que nunca teve conta (27/11/2026): o CPF
  // chega preenchido e a tela diz por que a pessoa está aqui.
  const [veioSemConta, setVeioSemConta] = useState(false);
  useEffect(() => {
    const cpfSemConta = consumirCpfSemConta();
    if (cpfSemConta) {
      setCpf(maskCPF(cpfSemConta));
      setVeioSemConta(true);
    }
  }, []);

  async function handleSignUp() {
    setError(null);
    if (!nome || !cpf || !nascimento || !phone || !email || !password) {
      abandono.invalido(primeiroCampoVazio([
        ["nome", nome], ["cpf", cpf], ["nascimento", nascimento], ["telefone", phone], ["email", email], ["senha", password],
      ]));
      setError(t("Preencha todos os campos."));
      return;
    }
    // ⚠️ ANTES do signUp (26/11/2026): o servidor recusa nome de uma palavra só
    // ou abreviado, e a recusa chegava DEPOIS de a conta existir. Mesma régua
    // do ERP (lib/nomeCompleto.ts).
    const erroNome = erroNomeCompleto(nome);
    if (erroNome) {
      abandono.invalido("nome");
      setError(t(erroNome));
      return;
    }
    if (!sexo) {
      abandono.invalido("sexo");
      setError(t("Selecione o sexo."));
      return;
    }
    if (!isValidCPF(cpf)) {
      abandono.invalido("cpf");
      setError(t("CPF inválido."));
      return;
    }
    if (!isValidDateBR(nascimento)) {
      abandono.invalido("nascimento");
      setError(t("Data de nascimento inválida (use DD/MM/AAAA)."));
      return;
    }
    if (password.length < 6) {
      abandono.invalido("senha");
      setError(t("A senha deve ter pelo menos 6 caracteres."));
      return;
    }
    setLoading(true);
    // Espera a resposta da senha que VAI SER enviada (curta, e "não sei" deixa
    // seguir): assim a recusa aparece aqui, antes de criar a conta, e não depois.
    const forcaNoEnvio = avaliarSenha(password, { ...dadosSenha, vazada: await conferir(password) });
    if (!forcaNoEnvio.passa) {
      setLoading(false);
      abandono.invalido("senha");
      // Só o NOME do motivo (enum nosso); nunca a senha nem o tamanho dela.
      trackEvento("senha_barrada", { reason: forcaNoEnvio.motivos[0], label: "cadastro" });
      setError(t(chaveMensagemSenha(forcaNoEnvio.motivos)));
      return;
    }
    // ⚠️ Levanta a bandeira ANTES do signUp: a sessão nasce lá dentro e o
    // `CadastroGate` monta na mesma hora. Sem isto ele pergunta o status
    // enquanto o carimbo ainda está sendo gravado e rebate a pessoa pra tela de
    // cadastro — foi o que aconteceu no 2º teste (ver lib/cadastroEmAndamento).
    iniciarCadastroNativo();
    // ⚠️ ANTES do signUp: com a sessão criada esta tela desmonta sozinha, e sem
    // isto todo cadastro que deu certo contaria como abandono.
    abandono.enviar();
    try {
      const { needsEmailConfirmation } = await signUp(email, password, {
        nome,
        cpf: onlyDigits(cpf),
        dataNascimento: dateBRToISO(nascimento)!,
        telefone: `+${country.dial}${onlyDigits(phone)}`,
        sexo,
        frequentaArea,
      });
      if (needsEmailConfirmation) {
        // Diálogo da casa (23/09). Sem sessão nova não há redirect automático,
        // então a tela fica montada até o OK — só então vai pro login.
        await dlg.avisar(
          t("Confirme seu e-mail"),
          t("Enviamos um link de confirmação para o seu e-mail. Confirme para entrar."),
        );
        router.replace("/(auth)/login");
      } else {
        // ⚠️⚠️ SEM ISTO, QUEM ACABOU DE SE CADASTRAR ERA MANDADO PRA TELA DE
        // CADASTRO DE NOVO (07/08 · relato do Marcos: "preenchi todos os dados,
        // mas quando entrei ele pediu novamente pra eu confirmar quem eu era").
        //
        // Desde 05/08 o portão exige `profiles.app_ficha_confirmada_em` — a
        // marca de que ESTA CONTA provou a ficha (dado herdado de vínculo não
        // libera acesso). Só que o carimbo é escrito em DOIS lugares, os dois
        // do fluxo de quem entra por login: `/identidade/completar` e
        // `/identidade/confirmar`. O cadastro nativo, que é justamente onde a
        // pessoa DIGITOU tudo, não passava por nenhum deles: nascia com a ficha
        // completa em `mem_membros` (o gatilho grava) e `confirmouFicha` false
        // ⇒ `completo: false` ⇒ o `CadastroGate` rebatia. Medido na conta de
        // teste: 3min19s preso na porta, e ele ainda recebeu um código por
        // e-mail pra provar que era quem tinha acabado de dizer que era.
        //
        // Aqui a pessoa já tem sessão (logo, JWT) e os dados na mão: mandamos
        // pela porta canônica, que faz o matcher, vincula o profile, manda par
        // duvidoso pra fila de /entradas em vez de fundir, e CARIMBA.
        //
        // ⚠️ Best-effort de propósito: falha de rede aqui NÃO derruba o cadastro
        // (a conta já existe) — cai no comportamento de hoje, com o gate
        // pedindo a ficha. Zero regressão no pior caso.
        // ⚠️ E NÃO relaxa nada no servidor: `completo` continua exigindo
        // `falta: []`, então o carimbo nunca vira atalho de acesso.
        const ficha: FichaPendente = {
          nome_completo: nome.trim().replace(/\s+/g, " "),
          telefone: `+${country.dial}${onlyDigits(phone)}`,
          data_nascimento: dateBRToISO(nascimento)!,
          email,
          cpf: onlyDigits(cpf),
          sexo,
        };
        try {
          await completarCadastroApp(ficha);
        } catch (err) {
          // ⚠️ A RECUSA VIAJA (26/11/2026). Esta tela já está desmontando (a
          // sessão nasceu), então mostrar o erro aqui não adianta: ele fica
          // guardado e a tela de completar cadastro o mostra ao abrir. Antes
          // era só `console.warn` e 7 de 84 contas caíram na tela de CPF sem
          // saber por quê. Falha de rede NÃO é recusa (não guarda nada).
          const recusa = recusaDoErro(err);
          if (recusa) {
            // CPF que já tem cadastro (27/11/2026): a próxima tela pede o código
            // e reenvia esta ficha depois, sem a pessoa digitar tudo de novo.
            if (pedeConfirmacaoPorCodigo(recusa)) guardarFichaPendente(ficha);
            guardarRecusaCadastro(recusa);
            trackEventoJa("cadastro_recusado", {
              reason: recusa.codigo,
              label: recusa.campo ?? "sem_campo",
              status_code: recusa.status,
            });
          } else {
            console.warn("[cadastro] não foi possível confirmar a ficha agora:", err);
          }
        }
      }
      // Com a sessão criada, o guard de rotas leva direto para a área logada.
    } catch (e) {
      // ⚠️ Nunca a mensagem crua do Supabase (inglês). "Já existe conta" NÃO
      // entra sozinho: família divide e-mail e repete senha, e entrar calado
      // colocaria a mãe na própria conta achando que criou a do filho. A
      // mensagem aponta Entrar / Esqueci minha senha (revisão de 24/11).
      const motivo = codigoErroAuth(e);
      // Sem a mensagem do Supabase: só o enum (pode vir e-mail no texto).
      trackEventoJa(motivo === "senha_fraca" ? "senha_fraca" : "cadastro_recusado", {
        reason: motivo,
        label: "signup",
      });
      setError(t(mensagemErroAuth(e, "Não foi possível criar a conta.")));
      // A conta não foi criada: a pessoa continua no formulário.
      abandono.reabrir();
    } finally {
      // Baixa a bandeira SEMPRE — inclusive quando deu erro. Aí o portão volta
      // a decidir normalmente (e é ele quem manda pra tela de cadastro, com
      // razão, se a ficha não fechou).
      terminarCadastroNativo();
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <TecladoSeguro        style={styles.flex}>
        {/* FormularioRolavel (23/09): o foco rola até o campo — ver o componente. */}
        <FormularioRolavel
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={styles.scroll}>
          <View style={styles.card}>
            <View style={styles.logoCircle}>
              <CbrioHeart size={40} color={colors.brandPale} />
            </View>
            <Text style={styles.title}>{t("Criar conta")}</Text>
            <Text style={styles.subtitle}>{t("Faça parte da comunidade CBRio")}</Text>
            {veioSemConta && (
              <Text style={styles.aviso}>
                {t("Este CPF ainda não tem conta no app. Preencha seus dados e crie sua senha aqui.")}
              </Text>
            )}

            <View style={styles.form}>
              <Input
                label={t("Nome completo")}
                value={nome}
                onChangeText={setNome}
                onFocus={() => abandono.tocar("nome")}
                placeholder={t("Seu nome completo")}
                autoCapitalize="words"
              />
              <Input
                label="CPF"
                value={cpf}
                onChangeText={(v) => setCpf(maskCPF(v))}
                onFocus={() => abandono.tocar("cpf")}
                placeholder="000.000.000-00"
                keyboardType="number-pad"
                maxLength={14}
              />
              <Input
                label={t("Data de nascimento")}
                value={nascimento}
                onChangeText={(v) => setNascimento(maskDateBR(v))}
                onFocus={() => abandono.tocar("nascimento")}
                placeholder="DD/MM/AAAA"
                keyboardType="number-pad"
                maxLength={10}
              />
              <PhoneInput
                label={t("Celular")}
                country={country}
                onChangeCountry={setCountry}
                number={phone}
                onChangeNumber={setPhone}
                onFocus={() => abandono.tocar("telefone")}
              />
              <Input
                label={t("E-mail")}
                value={email}
                onChangeText={setEmail}
                onFocus={() => abandono.tocar("email")}
                placeholder="voce@exemplo.com"
                keyboardType="email-address"
              />
              <Input
                label={t("Senha")}
                value={password}
                onChangeText={setPassword}
                onFocus={() => abandono.tocar("senha")}
                placeholder={t("Crie sua senha")}
                ajuda={t("Pelo menos 6 caracteres, com letra maiúscula, minúscula e número.")}
                secure
              />
              <ForcaSenha avaliacao={forca} minimo={6} />

              <View style={styles.areaBlock}>
                <Text style={styles.areaLabel}>{t("Sexo")}</Text>
                <View style={styles.areaRow}>
                  {([
                    { v: "masculino", label: t("Masculino") },
                    { v: "feminino", label: t("Feminino") },
                  ] as const).map((opt) => {
                    const ativo = sexo === opt.v;
                    return (
                      <Pressable
                        key={opt.v}
                        onPress={() => { abandono.tocar("sexo"); setSexo(opt.v); }}
                        style={[styles.areaPill, ativo && styles.areaPillOn]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: ativo }}
                      >
                        <Text style={[styles.areaPillTxt, ativo && styles.areaPillTxtOn]}>{opt.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.areaBlock}>
                <Text style={styles.areaLabel}>{t("Você frequenta o AMI ou o Bridge?")}</Text>
                <View style={styles.areaRow}>
                  {([
                    { v: "ami", label: "AMI" },
                    { v: "bridge", label: "Bridge" },
                    { v: null, label: t("Não frequento") },
                  ] as const).map((opt) => {
                    const ativo = frequentaArea === opt.v;
                    return (
                      <Pressable
                        key={opt.label}
                        onPress={() => { abandono.tocar("area"); setFrequentaArea(opt.v); }}
                        style={[styles.areaPill, ativo && styles.areaPillOn]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: ativo }}
                      >
                        <Text style={[styles.areaPillTxt, ativo && styles.areaPillTxtOn]}>{opt.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {error && <Text style={styles.error}>{error}</Text>}

              <Button
                title={t("Criar conta")}
                onPress={handleSignUp}
                loading={loading}
              />
            </View>
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>{t("Já tem conta?")}</Text>
            <Link href="/(auth)/login" style={styles.footerLink}>
              {t("Entrar")}
            </Link>
          </View>
        </FormularioRolavel>
      </TecladoSeguro>
      {/* Diálogo da casa · IRMÃO do conteúdo (ver components/ui/Dialogo.tsx) */}
      <dlg.Dialogo />
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  scroll: {
    flexGrow: 1,
    padding: spacing.lg,
    justifyContent: "center",
    gap: spacing.lg,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    padding: spacing.xl,
    alignItems: "center",
  },
  logoCircle: {
    width: 64,
    height: 64,
    borderRadius: radius.full,
    backgroundColor: colors.glass,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.md,
  },
  title: { color: colors.text, fontSize: font.size.xl, fontWeight: "800" },
  subtitle: {
    color: colors.textMuted,
    fontSize: font.size.md,
    marginTop: spacing.xs,
    marginBottom: spacing.lg,
  },
  aviso: {
    color: colors.text,
    fontSize: font.size.md,
    lineHeight: 21,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.lg,
    width: "100%",
  },
  form: { width: "100%", gap: spacing.md },
  areaBlock: { gap: spacing.xs },
  areaLabel: { color: colors.text, fontSize: font.size.sm, fontWeight: "600" },
  areaRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  // Largura pelo texto (não `flex: 1`): com a letra grande, a opção que não
  // cabe desce pra linha de baixo em vez de quebrar no meio da palavra.
  areaPill: {
    flexGrow: 1, paddingVertical: 10, paddingHorizontal: 10, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass,
    alignItems: "center", justifyContent: "center",
  },
  areaPillOn: { backgroundColor: colors.brandMid, borderColor: colors.brandMid },
  areaPillTxt: { color: colors.text, fontSize: font.size.sm, fontWeight: "600", textAlign: "center" },
  areaPillTxtOn: { color: "#ffffff" },
  error: { color: colors.danger, fontSize: font.size.sm },
  footer: {
    flexDirection: "row",
    justifyContent: "center",
    gap: spacing.xs,
  },
  footerText: { color: colors.textMuted, fontSize: font.size.md },
  footerLink: {
    color: colors.brandMid,
    fontSize: font.size.md,
    fontWeight: "700",
  },
});
