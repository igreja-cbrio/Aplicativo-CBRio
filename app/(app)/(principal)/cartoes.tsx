import { ScrollView } from "@/components/navigation/DockContent";
import { Text } from "@/components/ui/Typography";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Dimensions,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { SkeletonLista } from "@/components/anim/Skeleton";
import { Stack, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import QRCode from "react-native-qrcode-svg";
import { estadoDoQr, podeDesenharQr } from "@/lib/cartaoQr";
import { trackEvento } from "@/lib/telemetria";
import { Button } from "@/components/ui/Button";
import { CbrioHeart } from "@/components/brand/CbrioHeart";
import { HoloTicket } from "@/components/cartao/HoloTicket";
import { AddToWalletButton } from "@/components/cartao/AddToWalletButton";
import { useAuth } from "@/contexts/AuthContext";
import { useColors } from "@/contexts/ThemeContext";
import { supabase } from "@/lib/supabase";
import { adicionarCartaoNaCarteira } from "@/lib/wallet";
import { carteiraDe } from "@/lib/carteira";
import { onlyDigits } from "@/lib/validators";
import { brand, font, radius, spacing, type Palette } from "@/constants/theme";
import { useT } from "@/lib/i18n";
import { subirUmNivel } from "@/lib/hierarquia";

const CARD_RADIUS = 22;
const CARD_WIDTH = Dimensions.get("window").width - spacing.lg * 2;
const CARD_HEIGHT = 500;
// QR da frente: ocupa o espaço que sobra no cartão (até QR_MAX), com QR_PAD de margem branca.
const QR_MAX = 200;
const QR_PAD = spacing.sm;

function statusLabel(s?: string | null) {
  // Espelha o passe do ERP: "Ativo" ou "Cadastro pendente".
  return s === "membro_ativo" || s === "membro" ? "Ativo" : "Cadastro pendente";
}

function cartaoId(membroId?: string | null) {
  if (!membroId) return "";
  return `CBR-M-${membroId.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}

export default function CartoesScreen() {
  const { user } = useAuth();
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const router = useRouter();
  const t = useT();

  const [membroId, setMembroId] = useState<string | null>(null);
  const [nome, setNome] = useState<string | null>(null);
  const [cpf, setCpf] = useState<string | null>(null);
  const [nascimento, setNascimento] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [vinculado, setVinculado] = useState(true);
  // ⚠️ Separa "não consegui perguntar" de "a resposta é não" — ver lib/cartaoQr.ts.
  const [qrFalhou, setQrFalhou] = useState(false);
  const [qrLado, setQrLado] = useState(160);
  const [walletLoading, setWalletLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    if (!user?.id) {
      setLoading(false);
      return;
    }
    setErro(null);
    const { data: prof } = await supabase
      .from("profiles")
      .select("membro_id")
      .eq("id", user.id)
      .maybeSingle();
    if (!prof?.membro_id) {
      setVinculado(false);
      setLoading(false);
      return;
    }
    setMembroId(prof.membro_id);
    const { data: m } = await supabase
      .from("mem_membros")
      .select("nome, cpf, status, data_nascimento")
      .eq("id", prof.membro_id)
      // Cadastro soft-deletado não serve o app (mesma régua do backend).
      .is("deleted_at", null)
      .maybeSingle();
    if (m) {
      setNome(m.nome ?? null);
      setCpf(m.cpf ?? null);
      setStatus(m.status ?? null);
      setNascimento(m.data_nascimento ?? null);
    }
    // ⚠️⚠️ O ERRO DA RPC ERA DESCARTADO (10/08/2026). Era
    // `const { data: tk } = await supabase.rpc(...)` — sem `error`. Então falha
    // de rede, cota ou servidor virava a AFIRMAÇÃO "QR indisponível", que é a
    // mesma mensagem de quem não tem CPF. Três estados, uma frase, nenhum
    // caminho de saída.
    const { data: tk, error: eQr } = await supabase.rpc("app_meu_qrcode");
    setQrFalhou(!!eQr);
    if (eQr) {
      // Sem isto o defeito volta a ser invisível: NULL é resposta legítima da
      // RPC (ela devolve null quando não acha CPF), então só o erro distingue.
      trackEvento("qr_falhou", { message: String(eQr.message || eQr).slice(0, 200) });
    }
    setToken((tk as string) ?? null);
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  // ⚠️ A classificação vive em `lib/cartaoQr.ts` (pura, no portão) — a tela só
  // escolhe o que mostrar. `erro` vem antes de tudo: quem teve timeout não deve
  // ser mandado mexer num cadastro que já está certo.
  const qr = estadoDoQr({ token, membroId, cpf, falhou: qrFalhou });

  async function addWallet() {
    setErro(null);
    if (!cpf) {
      setErro(t("Cadastro sem CPF — atualize seu perfil para gerar o cartão."));
      return;
    }
    setWalletLoading(true);
    // Rótulo de enum NOSSO (apple/google) — nunca texto digitado por ninguém.
    trackEvento("cartao_wallet", { label: carteiraDe(Platform.OS) ?? "nenhuma" });
    try {
      await adicionarCartaoNaCarteira(onlyDigits(cpf), nascimento);
    } catch (e) {
      setErro(e instanceof Error ? e.message : t("Não foi possível abrir a Wallet."));
    } finally {
      setWalletLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={["left", "right"]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.topRow}>
          <Pressable onPress={() => subirUmNivel()} hitSlop={8} style={styles.back}>
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </Pressable>
          <Text style={styles.title}>{t("Meu cartão")}</Text>
          <View style={{ width: 24 }} />
        </View>

        {loading ? (
          <SkeletonLista itens={2} alturaItem={120} style={{ marginTop: 24 }} />
        ) : !vinculado ? (
          <View style={styles.empty}>
            <Ionicons name="card-outline" size={40} color={colors.textMuted} />
            <Text style={styles.emptyText}>
              {t("Sua conta ainda não está vinculada a um membro da CBRio. Informe seu CPF no perfil para liberar seu cartão.")}
            </Text>
            <Button title={t("Vincular pelo CPF")} onPress={() => router.navigate("/perfil")} />
          </View>
        ) : (
          <>
            {/* Cartão holográfico — toque para virar (efeito holo reage à
                inclinação do aparelho). Fundo teal #408097 desenhado em Skia. */}
            <View style={styles.cardWrap}>
              <HoloTicket
                width={CARD_WIDTH}
                height={CARD_HEIGHT}
                radius={CARD_RADIUS}
                color={brand.primary}
                frontSide={
                  <View style={styles.face}>
                    <Image
                      source={require("../../../assets/images/cbrio-wordmark.png")}
                      style={styles.wordmark}
                      resizeMode="contain"
                    />

                    <Text allowFontScaling={false} style={styles.label}>{t("MEMBRO")}</Text>
                    {/* A face tem altura fixa (o virar e o brilho dependem dela):
                        os textos do cartão não seguem o tamanho da letra, senão
                        o QR é empurrado pra fora e cortado. */}
                    <Text allowFontScaling={false} style={styles.nome} numberOfLines={1}>
                      {nome ?? t("Membro")}
                    </Text>

                    <View style={styles.row}>
                      <View>
                        <Text allowFontScaling={false} style={styles.label}>{t("IGREJA")}</Text>
                        <Text allowFontScaling={false} style={styles.value}>{"CB" + "Rio"}</Text>
                      </View>
                      <View style={{ alignItems: "flex-end" }}>
                        <Text allowFontScaling={false} style={styles.label}>{t("STATUS")}</Text>
                        <Text allowFontScaling={false} style={styles.value}>{t(statusLabel(status))}</Text>
                      </View>
                    </View>

                    <Text allowFontScaling={false} style={[styles.label, { marginTop: spacing.md }]}>{t("ID")}</Text>
                    <Text allowFontScaling={false} style={styles.value}>{cartaoId(membroId)}</Text>

                    {/* ⚠️⚠️ Três estados diferentes davam a MESMA frase ("QR
                        indisponível") e nenhum dizia o que fazer. O pior é que
                        o caso da MAIORIA é conserto de 1 minuto: medido em
                        10/08, **26 das 54 contas do app não têm CPF**, e sem
                        CPF não existe QR possível (ele mapeia token → CPF).
                        A régua vive em `lib/cartaoQr.ts`, com teste. */}
                    {/* ⚠️ O QR OCUPA O QUE SOBRA da face (flex:1), em vez de ter
                        tamanho fixo: com 200px fixos ele era cortado embaixo em
                        tela pequena (print do Matheus, Android, 07/12/2026).
                        Mede o espaço livre e desenha o maior QR que cabe, até
                        200px, sempre inteiro e com margem branca. */}
                    <View style={styles.qrArea} onLayout={(e) => {
                      const { width, height } = e.nativeEvent.layout;
                      const lado = Math.floor(Math.min(width, height) - QR_PAD * 2);
                      setQrLado(Math.max(96, Math.min(QR_MAX, lado)));
                    }}>
                    <View style={styles.qrBox}>
                      {podeDesenharQr(qr) ? (
                        <QRCode value={token!} size={qrLado} quietZone={Math.max(8, Math.round(qrLado * 0.07))} ecl="M" backgroundColor="#ffffff" color="#000000" />
                      ) : qr === "sem_cpf" ? (
                        <Pressable onPress={() => router.navigate("/completar-cadastro")} accessibilityRole="button">
                          <Text allowFontScaling={false} style={styles.qrMissing}>
                            {t("Seu cartão precisa do CPF no cadastro. Toque para completar.")}
                          </Text>
                        </Pressable>
                      ) : qr === "sem_vinculo" ? (
                        <Pressable onPress={() => router.navigate("/completar-cadastro")} accessibilityRole="button">
                          <Text allowFontScaling={false} style={styles.qrMissing}>
                            {t("Complete seu cadastro para ter o cartão de membro.")}
                          </Text>
                        </Pressable>
                      ) : (
                        <Pressable onPress={carregar} accessibilityRole="button">
                          <Text allowFontScaling={false} style={styles.qrMissing}>
                            {t("Não foi possível carregar o QR. Toque para tentar de novo.")}
                          </Text>
                        </Pressable>
                      )}
                    </View>
                    </View>
                  </View>
                }
                backSide={
                  <View style={styles.backFace}>
                    <CbrioHeart size={96} color={brand.sand} />
                    <Text allowFontScaling={false} style={styles.backTitle}>{t("CARTÃO DE MEMBRO")}</Text>
                    <Text allowFontScaling={false} style={styles.backNome} numberOfLines={1}>
                      {nome ?? t("Membro")}
                    </Text>
                    <Text allowFontScaling={false} style={styles.backId}>{cartaoId(membroId)}</Text>
                  </View>
                }
              />
            </View>
            <Text style={styles.hint}>{t("Toque no cartão para virar")}</Text>

            <AddToWalletButton onPress={addWallet} loading={walletLoading} />
            {erro && <Text style={styles.erro}>{erro}</Text>}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    content: { padding: spacing.lg, paddingBottom: 40, gap: spacing.lg },
    topRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginTop: spacing.sm,
    },
    back: { width: 24 },
    title: { color: colors.text, fontSize: font.size.lg, fontWeight: "800" },
    empty: { alignItems: "center", gap: spacing.sm, marginTop: spacing.xl, paddingHorizontal: spacing.lg },
    emptyText: { color: colors.textMuted, fontSize: font.size.md, textAlign: "center", lineHeight: 22 },

    cardWrap: { alignSelf: "center" },
    // Fundo (teal) é desenhado pelo HolographicCard em Skia; o conteúdo é transparente.
    face: { flex: 1, padding: spacing.lg },
    backFace: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      gap: spacing.sm,
      padding: spacing.lg,
    },
    backTitle: {
      color: "rgba(255,255,255,0.7)",
      fontSize: 12,
      fontWeight: "700",
      letterSpacing: 2,
      marginTop: spacing.md,
    },
    backNome: { color: "#FFFFFF", fontSize: 22, fontWeight: "700" },
    backId: { color: brand.sand, fontSize: font.size.md, letterSpacing: 1 },
    hint: {
      color: colors.textMuted,
      fontSize: font.size.sm,
      textAlign: "center",
      marginTop: -spacing.xs,
    },
    wordmark: {
      width: 92,
      height: 30,
      tintColor: brand.sand, // wordmark claro (#eae3da) sobre o fundo teal
      marginBottom: spacing.lg,
    },
    label: {
      color: "rgba(255,255,255,0.7)",
      fontSize: 12,
      fontWeight: "700",
      letterSpacing: 1,
    },
    nome: {
      color: "#FFFFFF",
      fontSize: 30,
      fontWeight: "700",
      marginTop: 2,
    },
    row: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginTop: spacing.xl,
    },
    value: { color: "#FFFFFF", fontSize: font.size.lg, marginTop: 2 },
    qrArea: { flex: 1, alignItems: "center", justifyContent: "center", marginTop: spacing.md, minHeight: 0 },
    qrBox: {
      backgroundColor: "#fff",
      padding: QR_PAD,
      borderRadius: radius.md,
    },
    qrMissing: { color: colors.textMuted, padding: spacing.xl },
    erro: { color: colors.danger, fontSize: font.size.sm, textAlign: "center" },
  });
