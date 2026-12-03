import { useAuth } from "@/contexts/AuthContext";
import { Text } from "@/components/ui/Typography";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Platform, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import * as Linking from "expo-linking";

import { createRecoveryClient } from "@/lib/supabase";
import { preparePasswordRecovery, preparePasswordRecoveryByCode } from "@/lib/passwordRecovery";
import { escolherLinkRecuperacao, marcarLinkUsado } from "@/lib/recoveryLink";
import { useColors } from "@/contexts/ThemeContext";
import { useT } from "@/lib/i18n";
import { codigoErroAuth, mensagemErroAuth } from "@/lib/erroAuth";
import { ForcaSenha } from "@/components/auth/ForcaSenha";
import { avaliarSenha, chaveMensagemSenha } from "@/lib/forcaSenha";
import { useSenhaVazada } from "@/lib/useSenhaVazada";
import { trackEvento, trackEventoJa } from "@/lib/telemetria";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { CbrioHeart } from "@/components/brand/CbrioHeart";
import { TecladoSeguro } from "@/components/ui/TecladoSeguro";

type Estado = "validando" | "pronto" | "invalido" | "concluido";

/** Último link que o aparelho recebeu, mesmo que tenha chegado antes desta tela nascer. */
function ultimoLinkDoAparelho(): string | null {
  try { return Linking.getLinkingURL() ?? null; } catch { return null; }
}

/**
 * O link que abriu esta tela. `Linking.useURL()` sozinho não serve: no iPhone com o
 * app já aberto o evento passa antes de a tela nascer (ver lib/recoveryLink.ts).
 */
function useLinkRecuperacao(): string | null {
  const [url, setUrl] = useState<string | null>(() => escolherLinkRecuperacao([ultimoLinkDoAparelho()]));
  useEffect(() => {
    let vivo = true;
    const ouvinte = Linking.addEventListener("url", (evento) => setUrl(evento.url));
    void Linking.getInitialURL()
      .then((inicial) => { if (vivo) setUrl((atual) => atual ?? escolherLinkRecuperacao([ultimoLinkDoAparelho(), inicial])); })
      .catch(() => {});
    return () => { vivo = false; ouvinte.remove(); };
  }, []);
  return url;
}

export default function RedefinirSenha() {
  const { signOut } = useAuth();
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  const attempt = useRef<Awaited<ReturnType<typeof preparePasswordRecovery>> | null>(null);
  const activeUrl = useRef<string | null>(null);
  const url = useLinkRecuperacao();

  const [estado, setEstado] = useState<Estado>("validando");
  const [senha, setSenha] = useState("");
  const [confirma, setConfirma] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [emailCodigo, setEmailCodigo] = useState("");
  const [codigo, setCodigo] = useState("");
  const [validandoCodigo, setValidandoCodigo] = useState(false);

  // Revoga de imediato uma autorização quando chega outro link.
  if (activeUrl.current !== url) { attempt.current?.invalidate(); attempt.current = null; activeUrl.current = url; }
  useEffect(() => {
    let active = true;
    setEstado("validando");
    setSenha(""); setConfirma("");
    const client = createRecoveryClient();
    if (url) void preparePasswordRecovery(url, client).then((value) => {
      if (!active) { value.invalidate(); return; }
      attempt.current = value;
      setEstado("pronto");
    }).catch(() => { if (active) setEstado("invalido"); });
    return () => { active = false; attempt.current?.invalidate(); attempt.current = null; client.auth.stopAutoRefresh(); };
  }, [url]);

  // Link nunca chegou (tela aberta sem deep link): expira pro estado inválido.
  useEffect(() => {
    if (estado !== "validando") return;
    const timer = setTimeout(() => setEstado((e) => (e === "validando" ? "invalido" : e)), 6000);
    return () => clearTimeout(timer);
  }, [estado]);

  // Mesma barra do cadastro (02/12/2026): vermelho não passa.
  const { vazada, conferir } = useSenhaVazada(senha, 8);
  const forca = avaliarSenha(senha, { minimo: 8, vazada });

  async function salvar() {
    if (estado !== "pronto" || !attempt.current || salvando) return;
    if (senha.length < 8) {
      Alert.alert(t("Senha curta"), t("Use pelo menos 8 caracteres."));
      return;
    }
    if (senha !== confirma) {
      Alert.alert(t("Confira a senha"), t("As senhas digitadas não são iguais."));
      return;
    }
    const currentAttempt = attempt.current;
    setSalvando(true);
    const forcaNoEnvio = avaliarSenha(senha, { minimo: 8, vazada: await conferir(senha) });
    if (!forcaNoEnvio.passa) {
      setSalvando(false);
      trackEvento("senha_barrada", { reason: forcaNoEnvio.motivos[0], label: "redefinir" });
      Alert.alert(t("Senha fraca"), t(chaveMensagemSenha(forcaNoEnvio.motivos)));
      return;
    }
    try {
      await currentAttempt.save(senha);
      if (attempt.current !== currentAttempt) return;
      attempt.current = null;
      marcarLinkUsado(activeUrl.current);
      setEstado("concluido");
      try { await signOut("local"); } catch {
        Alert.alert(t("Senha redefinida ✅"), t("A senha foi alterada. Saia da conta pelo menu e entre novamente."));
        router.replace("/");
        return;
      }
      Alert.alert(t("Senha redefinida ✅"), t("Entre novamente usando sua nova senha."));
      router.replace("/(auth)/login");
    } catch (e) {
      // "Link de recuperação inválido." já vem em português de lib/passwordRecovery
      // (link vencido ou trocado): mantém, para a pessoa saber que precisa de outro link.
      // Até 02/12/2026 a recusa por senha fraca nesta tela não era contada.
      if (codigoErroAuth(e) === "senha_fraca") trackEventoJa("senha_fraca", { reason: "senha_fraca", label: "redefinir" });
      const propria = e instanceof Error && e.message === "Link de recuperação inválido." ? e.message : null;
      Alert.alert(t("Erro"), t(propria ?? mensagemErroAuth(e, "Não foi possível redefinir.")));
    }
    finally { setSalvando(false); }
  }

  // Alternativa ao link (03/12/2026): scanners de e-mail consomem o link de uso único
  // antes do clique e a pessoa vê "link expirado". O código de 6 dígitos do e-mail
  // só é validado quando a própria pessoa digita aqui.
  async function validarCodigo() {
    if (validandoCodigo || !emailCodigo.trim() || codigo.trim().length !== 6) return;
    setValidandoCodigo(true);
    attempt.current?.invalidate(); attempt.current = null;
    const client = createRecoveryClient();
    try {
      const value = await preparePasswordRecoveryByCode(emailCodigo, codigo, client);
      attempt.current = value;
      setSenha(""); setConfirma("");
      setEstado("pronto");
    } catch (e) {
      client.auth.stopAutoRefresh();
      const propria = e instanceof Error && e.message === "Código inválido ou expirado." ? e.message : null;
      Alert.alert(t("Erro"), t(propria ?? mensagemErroAuth(e, "Não foi possível validar o código.")));
    } finally { setValidandoCodigo(false); }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <TecladoSeguro  style={{ flex: 1 }}>
        <ScrollView
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.logo}>
            <CbrioHeart size={56} />
          </View>
          <Text style={styles.title}>{t("Redefinir senha")}</Text>

          {estado === "concluido" && <Text style={styles.texto}>{t("Senha redefinida ✅")} {t("Entre novamente usando sua nova senha.")}</Text>}

          {estado === "validando" && (
            <Text style={styles.texto}>{t("Validando seu link de redefinição…")}</Text>
          )}

          {estado === "invalido" && (
            <>
              <Text style={styles.texto}>
                {t("Esse link expirou ou já foi usado. Se o e-mail mostrou um código de 6 dígitos, digite aqui em vez de abrir o link:")}
              </Text>
              <Input
                label={t("Seu e-mail")}
                value={emailCodigo}
                onChangeText={setEmailCodigo}
                autoCapitalize="none"
                keyboardType="email-address"
                textContentType="emailAddress"
              />
              <Input
                label={t("Código de 6 dígitos")}
                value={codigo}
                onChangeText={setCodigo}
                keyboardType="number-pad"
                maxLength={6}
                autoCapitalize="none"
              />
              <Button
                title={validandoCodigo ? t("Validando…") : t("Validar código")}
                onPress={validarCodigo}
                disabled={validandoCodigo || codigo.trim().length !== 6 || !emailCodigo.trim()}
                style={{ marginTop: 8 }}
              />
              <Text style={styles.texto}>{t("Sem código no e-mail? Peça um novo e abra pelo celular com o app instalado.")}</Text>
              <Button
                title={t("Pedir novo link")}
                onPress={() => router.replace("/(auth)/recuperar-senha")}
                style={{ marginTop: 4 }}
              />
            </>
          )}

          {estado === "pronto" && (
            <>
              <Text style={styles.texto}>{t("Escolha sua nova senha.")}</Text>
              <Input
                label={t("Nova senha")}
                value={senha}
                onChangeText={setSenha}
                ajuda={t("Pelo menos 8 caracteres, com letra maiúscula, minúscula e número.")}
                secureTextEntry
                autoCapitalize="none"
                textContentType="newPassword"
              />
              <ForcaSenha avaliacao={forca} minimo={8} />
              <Input
                label={t("Confirmar nova senha")}
                value={confirma}
                onChangeText={setConfirma}
                secureTextEntry
                autoCapitalize="none"
                textContentType="newPassword"
              />
              <Button
                title={salvando ? t("Salvando…") : t("Salvar nova senha")}
                onPress={salvar}
                disabled={salvando}
                style={{ marginTop: 8 }}
              />
            </>
          )}
        </ScrollView>
      </TecladoSeguro>
    </SafeAreaView>
  );
}

function makeStyles(colors: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    content: { padding: 24, paddingTop: 48, gap: 12 },
    logo: { alignItems: "center", marginBottom: 8 },
    title: { fontSize: 26, fontWeight: "800", color: colors.text, textAlign: "center", marginBottom: 4 },
    texto: { fontSize: 14, color: colors.textMuted, textAlign: "center", lineHeight: 20, marginBottom: 8 },
  });
}
