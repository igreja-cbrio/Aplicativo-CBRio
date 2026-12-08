import { usePendenciasLiturgia } from "@/lib/usePendenciasLiturgia";
import { temPendencia } from "@/lib/liturgia";
import { ConvitesSupervisor } from '@/components/voluntariado/ConvitesSupervisor';
import { Modal, ScrollView } from "@/components/navigation/DockContent";
import { ValorHeader } from "@/components/ui/ValorHeader";
import { Text } from "@/components/ui/Typography";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { SkeletonLista } from "@/components/anim/Skeleton";
import { Ionicons } from "@expo/vector-icons";
import { Icone, ICONE_SERVIR } from "@/components/ui/Icone";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/contexts/AuthContext";
import { useColors } from "@/contexts/ThemeContext";
import { useMembro } from "@/lib/useMembro";
import { SeusDados, fichaCompleta } from "@/components/inscricoes/SeusDados";
import { apiGet, apiPost, criarInscricaoApi, getVoluntariadoOpcoes, getSupervisorInfo, getEscalaServicos, type VoluntariadoOpcao } from "@/lib/api";
import { Checkbox } from "@/components/ui/Checkbox";
import { cultosDeHoje } from "@/lib/janelaCheckin";
import { useFocusEffect, useRouter } from "expo-router";
import { useVoluntariadoSync } from "@/lib/useVoluntariadoSync";
import { estadoVoluntariado, volEncerrado } from "@/lib/volStatus";
import { type MinhaEscala } from "@/lib/escalas";
import { fmtDataHoraBRT, quandoDaEscala } from "@/lib/escalaQuando";
import { Disponibilidade } from "@/components/voluntariado/Disponibilidade";
import { MinhaDisponibilidade } from "@/components/voluntariado/MinhaDisponibilidade";
import { MeusTimes } from "@/components/voluntariado/MeusTimes";
import { isValidCPF, maskCPF, onlyDigits } from "@/lib/validators";
import { useT } from "@/lib/i18n";
import { font, radius, spacing, type Palette } from "@/constants/theme";
import { TecladoSeguro } from "@/components/ui/TecladoSeguro";
import { SecaoRecolhivel } from "@/components/ui/SecaoRecolhivel";
import { escalaPendeResposta } from "@/lib/resumoEscalas";
import { avisoTurnoDoServidor, turnosDoServidor, AVISO_TURNO, TURNOS_DOMINGO, type TurnoOpcao, type TurnoValor } from "@/lib/volTurno";
import { cachePapelInclusao } from "@/lib/cachePapelInclusao";
import { trackEvento } from "@/lib/telemetria";

type EscalaApi = {
  id: string;
  service_id?: string | null;
  team_name: string | null;
  position_name: string | null;
  confirmation_status: string | null;
  data_brt?: string | null;
  hora_brt?: string | null;
  horas_brt?: string[] | null;
  tem_liturgia?: boolean;
  service?: { name: string | null; service_type_name: string | null; scheduled_at: string | null } | null;
};
type CheckinHist = { id: string; checked_in_at: string | null; servico: string | null; data: string | null };
type EscalasResp = { escalas: EscalaApi[]; historico: CheckinHist[]; vol_profile_id: string | null };

const MAX_AREAS = 2;

// ⚠️ (01/12/2026) Recortava o HH:MM do ISO em UTC: todo card mostrava +3h
// (09:30 virava 12:30). Agora converte para Brasília (`lib/escalas`).
function fmtDataIso(iso: string) {
  return fmtDataHoraBRT(iso);
}

export default function VoluntariadoScreen() {
  const { user } = useAuth();
  const { membro, loading } = useMembro();
  const router = useRouter();
  const [ehSupervisor, setEhSupervisor] = useState(false);
  // LEITOR (24/09): abre a Montar escala e só lê — o card diz isso e o check-in some.
  const [soLeitura, setSoLeitura] = useState(false);
  // ADMIN (24/09): gerencia pessoas × times × cultos pelo app (`/servir-pessoas`).
  const [ehAdmin, setEhAdmin] = useState(false);
  // ⚠️ O card de check-in só existe se HOJE tem culto — a régua é a MESMA do
  // servidor (`lib/janelaCheckin`, no portão), porque o backend responde 403
  // fora da janela. Mostrar o card sempre faria o supervisor tocar e levar erro.
  const [temCultoHoje, setTemCultoHoje] = useState(false);
  // ⚠️ Confere o acesso TODA VEZ que a aba ganha foco (29/10/2026 · Marcos):
  // quem acabou de ser tornado líder só via "Montar escala"/"Pessoas" depois de
  // fechar o app, porque isto rodava uma vez, na montagem da tela.
  useFocusEffect(useCallback(() => {
    getSupervisorInfo()
      .then(async (r) => {
        const sup = !!r?.supervisor;
        setEhSupervisor(sup);
        setSoLeitura(!!r?.somente_leitura);
        // Admin OU líder de time (24/09): a tela recorta aos times dele.
        setEhAdmin(r?.gere_pessoas === true || r?.papel === "admin");
        if (!sup) return;
        // Só pergunta os cultos se a pessoa é supervisora — pra não gastar
        // requisição na abertura da aba de quem não usa isso.
        try {
          const s = await getEscalaServicos();
          setTemCultoHoje(cultosDeHoje(s.servicos || []).length > 0);
        } catch {
          // Sem a lista, o card não aparece: melhor faltar botão do que
          // oferecer um que o servidor vai recusar.
        }
      })
      .catch(() => {});
  }, []));
  // Equipe de inclusão do Kids (07/12/2026): lista do admin + escaladas do time
  // Inclusão Kids. Quem decide é o SERVIDOR; falha esconde o cartão (a tela em si
  // mostra o erro, nunca uma lista vazia). A resposta fica 5 minutos em memória
  // por conta (`lib/cachePapelInclusao`): o foco da aba não pergunta toda vez.
  const [equipeInclusao, setEquipeInclusao] = useState(false);
  const uid = user?.id ?? null;
  useFocusEffect(useCallback(() => {
    let vivo = true;
    cachePapelInclusao
      .obter(uid, () => apiGet<unknown>("/app/kids/inclusao/papel", uid ? { expectedUserId: uid } : undefined))
      .then((p) => { if (vivo) setEquipeInclusao(p.equipe); })
      .catch(() => { if (vivo) setEquipeInclusao(false); });
    return () => { vivo = false; };
  }, [uid]));
  const colors = useColors();
  const t = useT();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  // ---- Sync de status (fonte da verdade do voluntariado) ----
  // Só dispara o sync quando membro já carregou. Sem isso, useVoluntariadoSync(null)
  // resolve na hora com { inscricao: null } e a tela mostra o form por um frame
  // antes do estado real (flash).
  const { me } = useVoluntariadoSync(loading ? undefined : membro?.membroId ?? null);
  const [volProfileId, setVolProfileId] = useState<string | null>(null);
  const statusIns = me?.inscricao?.status ?? null;
  const semInscricao = me !== null && me.inscricao === null;
  // ⚠️ Régua ÚNICA em lib/volStatus.ts (a MESMA do hub de Inscrições). O ERP tem
  // 7 status e esta tela tratava 3 — `nao_responde`/`nao_pode_ou_duplicata`/
  // `kids` caíam no `else` (formulário) enquanto o hub dizia "Pendente".
  const estadoVol = estadoVoluntariado(statusIns, me?.voluntario_ativo);
  const inscrito = statusIns === "inscrito";
  const enviadoMinisterio = statusIns === "enviado_ministerio";
  const integrado = estadoVol === "ativo";
  // A equipe encerrou a fila desta pessoa: o formulário é reoferecido (o dedup do
  // backend permite), mas dizendo o que aconteceu — em vez de fingir que ela
  // nunca se inscreveu.
  const filaEncerrada = volEncerrado(statusIns);

  // ---- Minhas escalas + histórico de check-in (via backend · service_role) ----
  const [escalas, setEscalas] = useState<MinhaEscala[]>([]);
  const [historico, setHistorico] = useState<CheckinHist[]>([]);
  const [carregandoEscalas, setCarregandoEscalas] = useState(false);
  const [confirmandoId, setConfirmandoId] = useState<string | null>(null);

  const carregarEscalas = useCallback(async () => {
    setCarregandoEscalas(true);
    try {
      const r = await apiGet<EscalasResp>("/app/voluntariado/escalas");
      setEscalas(
        (r.escalas || []).map((e) => ({
          id: e.id,
          // O servidor já mandava o culto da escala; antes ficava null aqui.
          // É ele que abre a liturgia (25/11/2026).
          service_id: e.service_id ?? null,
          team_name: e.team_name,
          position_name: e.position_name,
          confirmation_status: e.confirmation_status,
          data: e.service?.scheduled_at ?? null,
          culto: e.service?.name ?? e.service?.service_type_name ?? null,
          quando: quandoDaEscala({ data_brt: e.data_brt, hora_brt: e.hora_brt, horas_brt: e.horas_brt, scheduled_at: e.service?.scheduled_at }),
          // Servidor antigo não manda: segue mostrando (comportamento de antes).
          tem_liturgia: e.tem_liturgia !== false,
        }))
      );
      setHistorico(r.historico || []);
      if (r.vol_profile_id) setVolProfileId(r.vol_profile_id);
    } catch {
      // mantém o que tem
    } finally {
      setCarregandoEscalas(false);
    }
  }, []);

  useEffect(() => {
    carregarEscalas();
  }, [carregarEscalas]);

  // O que o cabeçalho da seção recolhida diz (régua em lib/resumoEscalas.ts).
  const [abaServir, setAbaServir] = useState<"escalas" | "disp" | "times">("escalas");
  const agoraEsc = new Date();
  const pendentesLista = escalas.filter((e) => escalaPendeResposta(e, agoraEsc));
  const escalasOutras = escalas.filter((e) => !escalaPendeResposta(e, agoraEsc));

  // Ponto vermelho no relógio quando falta liturgia no culto (25/11/2026).
  const pendenciasLiturgia = usePendenciasLiturgia(escalas.map((e) => e.service_id));

  const [recusaId, setRecusaId] = useState<string | null>(null); // escala abrindo o modal de motivo
  const [recusandoId, setRecusandoId] = useState<string | null>(null); // em envio
  const MOTIVOS_RECUSA = ["Viagem", "Estou doente", "Saí da igreja", "Troquei de área", "Outros"];

  async function recusar(id: string, motivo?: string) {
    setRecusandoId(id);
    try {
      await apiPost(`/app/voluntariado/escalas/${id}/responder`, { status: "declined", motivo: motivo || undefined });
      setEscalas((prev) => prev.map((e) => (e.id === id ? { ...e, confirmation_status: "declined" } : e)));
      setRecusaId(null);
    } catch {
      Alert.alert(t("Não foi possível recusar"), t("Verifique sua conexão e tente novamente."));
    } finally {
      setRecusandoId(null);
    }
  }

  async function confirmar(id: string) {
    setConfirmandoId(id);
    try {
      await apiPost(`/app/voluntariado/escalas/${id}/responder`, { status: "confirmed" });
      setEscalas((prev) =>
        prev.map((e) => (e.id === id ? { ...e, confirmation_status: "confirmed" } : e))
      );
    } catch {
      // ⚠️ Nunca falhar em silêncio: sem isso o usuário achava que confirmou
      // a escala quando o POST falhou (rede/servidor) e ninguém ficava sabendo.
      Alert.alert(
        t("Não foi possível confirmar"),
        t("Verifique sua conexão e tente novamente.")
      );
    } finally {
      setConfirmandoId(null);
    }
  }

  // ---- Inscrição de voluntariado ----
  const [opcoes, setOpcoes] = useState<VoluntariadoOpcao[]>([]);
  const [opcoesLoading, setOpcoesLoading] = useState(true);
  const [opcoesErro, setOpcoesErro] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  const [telefone, setTelefone] = useState("");
  const [email, setEmail] = useState("");
  const [areas, setAreas] = useState<string[]>([]);
  // Turno de PREFERÊNCIA aos domingos (07/12/2026 · decisão do Matheus): vem
  // ANTES da área, é obrigatório na inscrição nova e não restringe a escala.
  // Catálogo e aviso vêm do servidor (`/public/voluntariado/textos`); o
  // fallback local é idêntico (`lib/volTurno.ts`).
  const [turnos, setTurnos] = useState<TurnoOpcao[]>(() => TURNOS_DOMINGO.map((o) => ({ ...o })));
  const [avisoTurno, setAvisoTurno] = useState<string>(AVISO_TURNO);
  const [turno, setTurno] = useState<TurnoValor | null>(null);
  const [cpf, setCpf] = useState("");
  // Consentimento WhatsApp (Matheus, 30/11/2026): a inscrição pelo app não
  // criava o aceite que alimenta Comunicação > Contatos — a pessoa ficava
  // incomunicável sem saber. O texto canônico vem do backend (mesmo que o
  // formulário público grava como prova em inscricao_consentimentos).
  const [whatsappOptin, setWhatsappOptin] = useState(false);
  const [avisoOptin, setAvisoOptin] = useState<string | null>(null);
  // Checkbox só pra quem não tem aceite (membro?.whatsappOptin vem do
  // MembroContext; membro ainda carregando = mostra, esconde ao carregar).
  const mostrarOptin = !membro?.whatsappOptin;
  const [nomeMae, setNomeMae] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [sucessoMsg, setSucessoMsg] = useState<string | null>(null);


  useEffect(() => {
    if (membro) {
      setNome((v) => v || membro.nome);
      setTelefone((v) => v || membro.telefone);
      setEmail((v) => v || membro.email);
      setCpf((v) => v || (membro.cpf ? maskCPF(membro.cpf) : ""));
    }
  }, [membro]);

  useEffect(() => {
    let alive = true;
    setOpcoesLoading(true);
    getVoluntariadoOpcoes()
      .then((data) => {
        if (alive) setOpcoes(data);
      })
      .catch((e) => {
        if (alive) setOpcoesErro(e instanceof Error ? e.message : t("Falha ao carregar áreas."));
      })
      .finally(() => {
        if (alive) setOpcoesLoading(false);
      });
    apiGet<{ termos_lgpd?: string; aviso_optin?: string; turnos?: unknown; aviso_turno?: unknown }>("/public/voluntariado/textos", { auth: false })
      .then((tx) => {
        if (!alive) return;
        if (tx?.aviso_optin) setAvisoOptin(tx.aviso_optin);
        // Servidor antigo (sem `turnos`/`aviso_turno`) fica no fallback idêntico.
        setTurnos(turnosDoServidor(tx?.turnos));
        setAvisoTurno(avisoTurnoDoServidor(tx?.aviso_turno));
      })
      .catch(() => {
        /* sem o texto canônico o checkbox usa o fallback fixo abaixo */
      });
    return () => {
      alive = false;
    };
  }, []);

  function toggleArea(a: string) {
    setAreas((prev) =>
      prev.includes(a)
        ? prev.filter((x) => x !== a)
        : prev.length >= MAX_AREAS || (opcoes.find(o => o.label === a)?.ministerio && prev.some(x => opcoes.find(o => o.label === x)?.ministerio === opcoes.find(o => o.label === a)?.ministerio))
        ? prev
        : [...prev, a]
    );
  }

  const opcoesAntecedentes = (Array.isArray(opcoes) ? opcoes : []).filter(
    (o) => areas.includes(o.label) && o.exige_dados_menor
  );
  const precisaAntecedentes = opcoesAntecedentes.length > 0;

  async function enviar() {
    setError(null);
    if (me?.inscricao) {
      setError(t("Você já tem uma inscrição em andamento."));
      return;
    }
    if (!nome || !telefone) {
      setError(t("Preencha pelo menos nome e telefone."));
      return;
    }
    if (!turno) {
      setError(t("Escolha o turno de preferência aos domingos."));
      return;
    }
    if (areas.length === 0) {
      setError(t("Escolha pelo menos uma área para servir."));
      return;
    }
    if (areas.length > MAX_AREAS) {
      setError(`${t("Escolha no máximo")} ${MAX_AREAS} ${t("áreas.")}`);
      return;
    }
    if (precisaAntecedentes) {
      if (!isValidCPF(cpf)) {
        setError(t("Para Kids/Bridge, informe um CPF válido."));
        return;
      }
      if (!nomeMae.trim()) {
        setError(t("Para Kids/Bridge, informe o nome da mãe."));
        return;
      }
    }
    setEnviando(true);
    try {
      const partes = nome.trim().split(/\s+/);
      const cpfDigits = precisaAntecedentes
        ? onlyDigits(cpf)
        : membro?.cpf
        ? onlyDigits(membro.cpf)
        : "";
      const resp = await criarInscricaoApi({
        tipo: "voluntariado",
        nome: partes[0],
        sobrenome: partes.slice(1).join(" "),
        nome_completo: nome.trim(),
        telefone: telefone.trim(),
        email: email.trim(),
        cpf: cpfDigits,
        nome_mae: precisaAntecedentes ? nomeMae.trim() : null,
        areas,
        turno_preferencia: turno,
        membro_id: membro?.membroId ?? null,
        // Só envia quando o checkbox apareceu (membro SEM aceite). Com aceite
        // prévio o campo fica oculto e o payload omite a chave — enviar false
        // aqui bloquearia o reuso do aceite que a pessoa já tem.
        ...(mostrarOptin ? { whatsapp_optin: whatsappOptin } : {}),
      });
      setSucessoMsg(resp.message || t("Inscrição recebida! Nossa equipe entrará em contato."));
      setEnviado(true);
    } catch (e) {
      const err = e as Error & { status?: number };
      if (err.status === 409) {
        // Já tem inscrição em análise — força sincronização e mostra status.
        setError(t("Você já tem uma inscrição em análise. Acompanhe o status acima."));
        setEnviado(false);
      } else {
        setError(err.message || t("Não foi possível enviar."));
      }
    } finally {
      setEnviando(false);
    }
  }

  // Cartão de uma escala (usado pelo bloco "Aguardam você" e pela aba Escalas).
  const renderEscala = (e: MinhaEscala, compacta = false) => {
        const confirmado = e.confirmation_status === "confirmed";
        const passou = e.data ? new Date(e.data).getTime() < Date.now() : false;
        const titulo = e.culto ?? e.team_name ?? t("Escala");
        const detalhes = [
          e.quando ?? (e.data ? fmtDataIso(e.data) : null),
          e.team_name && e.culto ? e.team_name : null,
          e.position_name,
        ]
          .filter(Boolean)
          .join(" · ");
        // ⚠️ Escala esperando resposta leva DOIS botões. Lado a lado com o
        // texto, com a letra grande do aparelho, eles tomavam a largura
        // toda e o nome do culto quebrava letra por letra (relato de um
        // voluntário do Kids · 29/10/2026). Aqui o texto fica em cima,
        // com a largura inteira, e os botões embaixo.
        const aguardando = !passou && !confirmado && e.confirmation_status !== "declined";
        // A confirmada que ainda dá pra recusar tem o mesmo aperto (o
        // botão "Recusar" ao lado do texto) e empilha igual.
        const empilhada = aguardando || (!passou && confirmado);
        return (
          <View key={e.id} style={[styles.escala, empilhada && styles.escalaEmpilhada, compacta && styles.escalaCompacta]}>
            <View style={empilhada ? styles.escalaInfoEmpilhada : styles.escalaInfo}>
              <Text style={styles.escalaMin}>{titulo}</Text>
              {!!detalhes && <Text style={styles.escalaMeta}>{detalhes}</Text>}
              {!!e.service_id && e.tem_liturgia !== false && (
                // Liturgia do culto, só leitura (25/11/2026). Quem
                // decide se a pessoa vê é o servidor.
                <Pressable
                  onPress={() => router.push({ pathname: "/liturgia", params: { id: e.service_id as string } } as any)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={temPendencia(pendenciasLiturgia, e.service_id) ? t("Ver liturgia do culto (falta completar)") : t("Ver liturgia do culto")}
                  style={({ pressed }) => [styles.liturgiaBtn, pressed && { opacity: 0.6 }]}
                >
                  <View>
                    <Ionicons name="time-outline" size={15} color={colors.primary} />
                    {temPendencia(pendenciasLiturgia, e.service_id) && <View style={styles.pontoPendente} />}
                  </View>
                  <Text style={styles.liturgiaTxt}>{t("Liturgia")}</Text>
                </Pressable>
              )}
            </View>
            {passou ? (
              // Culto já passou: sem ações (não dá pra recusar depois).
              confirmado ? (
                <View style={styles.confirmado}>
                  <Ionicons name="checkmark-circle" size={18} color={colors.success} />
                  <Text style={styles.confirmadoTxt}>{t("Confirmada")}</Text>
                </View>
              ) : e.confirmation_status === "declined" ? (
                <View style={styles.recusadaTag}>
                  <Ionicons name="close-circle" size={18} color={colors.danger} />
                  <Text style={styles.recusadaTxt}>{t("Recusada")}</Text>
                </View>
              ) : (
                <Text style={styles.encerradoTxt}>{t("Encerrado")}</Text>
              )
            ) : confirmado ? (
              // ⚠️ "Recusar" era um link cinza sublinhado ao lado do
              // "Confirmada" e ninguém achava (relato do Matheus ·
              // 13/08/2026). Virou botão de verdade, na linha do
              // status: quem não pode ir precisa avisar a coordenação,
              // e avisar tarde custa a vaga do domingo.
              <View style={styles.escalaAcoesConfirmada}>
                <View style={styles.confirmado}>
                  <Ionicons name="checkmark-circle" size={18} color={colors.success} />
                  <Text style={styles.confirmadoTxt}>{t("Confirmada")}</Text>
                </View>
                <Pressable
                  onPress={() => setRecusaId(e.id)}
                  hitSlop={8}
                  disabled={recusandoId === e.id}
                  accessibilityRole="button"
                  accessibilityLabel={t("Recusar")}
                  style={({ pressed }) => [styles.recusarBtn, pressed && { opacity: 0.6 }]}
                >
                  <Ionicons name="close-circle-outline" size={15} color={colors.danger} />
                  <Text style={styles.recusarTxt}>{t("Recusar")}</Text>
                </Pressable>
              </View>
            ) : e.confirmation_status === "declined" ? (
              <Pressable style={styles.recusadaTag} onPress={() => confirmar(e.id)} disabled={confirmandoId === e.id}>
                <Ionicons name="close-circle" size={18} color={colors.danger} />
                <Text style={styles.recusadaTxt}>{confirmandoId === e.id ? "..." : t("Recusada")}</Text>
              </Pressable>
            ) : (
              <View style={styles.escalaAcoes}>
                <Pressable
                  style={({ pressed }) => [styles.recusarBtn, styles.acaoLarga, compacta && styles.btnCompacto, pressed && { opacity: 0.6 }]}
                  onPress={() => setRecusaId(e.id)}
                  disabled={recusandoId === e.id}
                  accessibilityRole="button"
                >
                  <Ionicons name="close-circle-outline" size={15} color={colors.danger} />
                  <Text style={styles.recusarTxt}>{t("Recusar")}</Text>
                </Pressable>
                <Pressable
                  style={[styles.confirmarBtn, styles.acaoLarga, compacta && styles.btnCompacto]}
                  onPress={() => confirmar(e.id)}
                  disabled={confirmandoId === e.id}
                  accessibilityRole="button"
                >
                  <Text style={styles.confirmarTxt}>{confirmandoId === e.id ? "..." : t("Confirmar")}</Text>
                </Pressable>
              </View>
            )}
          </View>
        );
  };

  return (
    <SafeAreaView style={styles.safe} edges={["left", "right"]}>
      <TecladoSeguro        style={styles.flex}>
        <ScrollView
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <ValorHeader />
          {/* Integrado: sem o ícone grande, a lista de escalas sobe (pedido do Matheus · 01/12/2026). */}
          {!integrado && (
            <View style={styles.header}>
              <View style={styles.badge}>
                <Icone name={ICONE_SERVIR} size={20} color={colors.brandPale} />
              </View>
            </View>
          )}

          <ConvitesSupervisor />
          {ehSupervisor && (
            <Pressable style={styles.supervisorCard} onPress={() => router.push("/escala-supervisor" as any)}>
              <Ionicons name="calendar" size={22} color={colors.brandPale} />
              <View style={{ flex: 1 }}>
                <Text style={styles.supervisorTitulo}>{soLeitura ? t("Ver escalas") : t("Montar escala")}</Text>
                <Text style={styles.supervisorTxt}>{soLeitura ? t("Você acompanha as escalas do seu time, sem alterar.") : t("Você é supervisor · monte e veja as escalas da sua área.")}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
            </Pressable>
          )}

          {ehAdmin && (
            <Pressable style={styles.supervisorCard} onPress={() => router.push("/servir-pessoas" as any)}>
              <Ionicons name="people" size={22} color={colors.brandPale} />
              <View style={{ flex: 1 }}>
                <Text style={styles.supervisorTitulo}>{t("Pessoas do Servir")}</Text>
                <Text style={styles.supervisorTxt}>{t("Vincule pessoas aos seus times e diga em quais cultos elas servem.")}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
            </Pressable>
          )}

          {equipeInclusao && (
            <Pressable
              style={styles.supervisorCard}
              onPress={() => router.push("/kids-inclusao" as any)}
              accessibilityRole="button"
              accessibilityLabel={t("Inclusão Kids")}
            >
              <Ionicons name="heart-circle" size={22} color={colors.brandPale} />
              <View style={{ flex: 1 }}>
                <Text style={styles.supervisorTitulo}>{t("Inclusão Kids")}</Text>
                <Text style={styles.supervisorTxt}>{t("Veja as crianças de inclusão que vêm aos próximos cultos e se prepare para recebê-las.")}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
            </Pressable>
          )}

          {/* ⚠️ Aparece SÓ no dia do culto (pedido do Matheus, 25/08: "só podem
              mexer nessa funcionalidade nos dias de culto"). Fora da janela o
              card não existe — e o servidor recusa de todo jeito, então isto é
              cortesia, não a trava. */}
          {ehSupervisor && !soLeitura && temCultoHoje && (
            <Pressable style={styles.supervisorCard} onPress={() => router.push("/checkin-voluntarios" as any)}>
              <Ionicons name="checkmark-done" size={22} color={colors.brandPale} />
              <View style={{ flex: 1 }}>
                <Text style={styles.supervisorTitulo}>{t("Check-in dos voluntários")}</Text>
                <Text style={styles.supervisorTxt}>{t("Hoje tem culto · marque quem chegou, da sua área.")}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
            </Pressable>
          )}


          {inscrito ? (
            <View style={styles.section}>
              <View style={styles.statusCard}>
                <Ionicons name="hourglass-outline" size={22} color={colors.brandMid} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.statusTitulo}>{t("Inscrição em análise")}</Text>
                  <Text style={styles.statusTxt}>
                    {t("Nossa equipe está revisando sua inscrição e em breve te encaminha pro ministério certo. Você recebe um aviso aqui quando avançar.")}
                  </Text>
                </View>
              </View>
            </View>
          ) : enviadoMinisterio ? (
            <View style={styles.section}>
              <View style={styles.statusCard}>
                <Ionicons name="paper-plane-outline" size={22} color={colors.brandMid} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.statusTitulo}>{t("Encaminhada ao ministério")}</Text>
                  <Text style={styles.statusTxt}>
                    {me?.inscricao?.area
                      ? `${t("Sua inscrição foi enviada pro ministério de")} ${me.inscricao.area}. `
                      : t("Sua inscrição foi enviada pro ministério. ")}
                    {t("A supervisão do time vai te chamar em breve.")}
                  </Text>
                </View>
              </View>
            </View>
          ) : integrado ? (
            <View style={styles.section}>
              {/* Aba Servir em sub-abas (pedido do Matheus · 01/12/2026, opção 1 do
                  protótipo): o que pede resposta fica SEMPRE no topo, fora das
                  abas; o resto (escalas, disponibilidade, times) vira aba. */}
              {carregandoEscalas ? (
                <SkeletonLista itens={2} alturaItem={56} />
              ) : (
                pendentesLista.length > 0 && (
                  <SecaoRecolhivel
                    titulo={pendentesLista.length === 1 ? t("Aguarda você") : t("Aguardam você")}
                    resumo={String(pendentesLista.length)}
                    destaque
                  >
                    {pendentesLista.map((e) => renderEscala(e, true))}
                  </SecaoRecolhivel>
                )
              )}

              {/* Atalho para o QR do cartão de membro (08/12/2026). O check-in dos
                  voluntários aceita esse QR (ERP · `resolverVoluntarioPorQr`), mas o
                  caminho era menu → nome → Meu perfil → Cartão de Membro. Fica
                  DEPOIS do que pede resposta (que segue no topo) e antes das abas.
                  Só para quem o servidor já trata como voluntário (`integrado`):
                  quem está com a inscrição em análise ainda não tem time, e o
                  leitor da equipe recusa o QR dele (o totem resolve na hora, mas
                  pedindo à equipe a área, por cima da análise do ministério).
                  `origem: "servir"` faz a seta do cartão voltar para cá
                  (`lib/hierarquia.ts`), e não para o Meu perfil. */}
              <Pressable
                style={[styles.supervisorCard, styles.atalhoQr]}
                onPress={() => {
                  trackEvento("servir_qr_atalho");
                  router.push({ pathname: "/cartoes", params: { origem: "servir" } });
                }}
                accessibilityRole="button"
                accessibilityLabel={t("Mostrar meu QR")}
              >
                <Ionicons name="qr-code" size={22} color={colors.brandPale} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.supervisorTitulo}>{t("Mostrar meu QR")}</Text>
                  <Text style={styles.supervisorTxt}>{t("Mostre o QR do seu cartão de membro no check-in dos voluntários.")}</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
              </Pressable>

              <View style={styles.abasRow} accessibilityRole="tablist">
                {([
                  ["escalas", t("Escalas")],
                  ["disp", t("Disponibilidade")],
                  ["times", t("Meus times")],
                ] as const).map(([k, rotulo]) => (
                  <Pressable
                    key={k}
                    onPress={() => setAbaServir(k)}
                    accessibilityRole="tab"
                    accessibilityLabel={rotulo}
                    accessibilityState={{ selected: abaServir === k }}
                    style={[styles.aba, abaServir === k && styles.abaAtiva]}
                  >
                    <Text style={[styles.abaTxt, abaServir === k && styles.abaTxtAtiva]} numberOfLines={2}>{rotulo}</Text>
                  </Pressable>
                ))}
              </View>

              {abaServir === "escalas" && (
                <>
                  {carregandoEscalas ? null : escalas.length === 0 ? (
                    <View style={styles.emptyCard}>
                      <Ionicons name="calendar-outline" size={28} color={colors.textMuted} />
                      <Text style={styles.muted}>{t("Você não tem escalas futuras no momento.")}</Text>
                    </View>
                  ) : (
                    escalasOutras.map((e) => renderEscala(e))
                  )}
                    {historico.length > 0 && (
                      <SecaoRecolhivel titulo={t("Histórico de check-in")} resumo={String(historico.length)}>
                        {historico.map((h) => {
                          const det = [h.servico, h.data ? fmtDataIso(h.data) : null].filter(Boolean).join(" · ");
                          return (
                            <View key={h.id} style={styles.escala}>
                              <View style={styles.escalaInfo}>
                                <Text style={styles.escalaMin}>{h.servico ?? t("Culto")}</Text>
                                {!!det && <Text style={styles.escalaMeta}>{det}</Text>}
                              </View>
                              <View style={styles.confirmado}>
                                <Ionicons name="checkmark-circle" size={18} color={colors.success} />
                                <Text style={styles.confirmadoTxt}>{t("Presente")}</Text>
                              </View>
                            </View>
                          );
                        })}
                      </SecaoRecolhivel>
                    )}
                </>
              )}

              {/* Preserva seleção, envio e erro das semanas entre sub-abas.
                  O sincronismo do pai não recarrega ao trocar só esta aba.
                  `undefined` = servidor antigo, sem rodizio_semanas. */}
              <View
                style={abaServir === "disp" ? styles.painelDisponibilidade : styles.painelOculto}
                accessibilityElementsHidden={abaServir !== "disp"}
                importantForAccessibility={abaServir === "disp" ? "auto" : "no-hide-descendants"}
              >
                {volProfileId && me?.rodizio_semanas !== undefined && (
                  <MinhaDisponibilidade semanasIniciais={me.rodizio_semanas} />
                )}
                {/* O formulário tem Modal nativo: desmonta ao ocultar o painel. */}
                {abaServir === "disp" && volProfileId && <Disponibilidade volProfileId={volProfileId} />}
              </View>
              {abaServir === "times" && volProfileId && <MeusTimes />}
            </View>
          ) : enviado ? (
            <View style={styles.emptyCard}>
              <Ionicons name="checkmark-circle" size={40} color={colors.success} />
              <Text style={styles.title}>{t("Inscrição enviada!")}</Text>
              <Text style={styles.muted}>
                {sucessoMsg ?? t("Recebemos sua inscrição de voluntariado. Em breve a equipe fala com você. 💙")}
              </Text>
            </View>
          ) : me === null ? (
            <View style={styles.emptyCard}>
              <Text style={styles.muted}>{t("Carregando…")}</Text>
            </View>
          ) : me.inscricao ? (
            <View style={styles.section}>
              <View style={styles.statusCard}>
                <Ionicons name="information-circle-outline" size={22} color={colors.brandMid} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.statusTitulo}>
                    {t("Você já tem uma inscrição")} ({me.inscricao.status})
                  </Text>
                  <Text style={styles.statusTxt}>
                    {t("Para evitar duplicatas, só uma inscrição ativa por membro. Acompanhe o status aqui — quando avançar, a tela atualiza sozinha.")}
                  </Text>
                </View>
              </View>
            </View>
          ) : (
            <View style={styles.section}>
              {/* A equipe encerrou a fila desta pessoa (`nao_responde` /
                  `nao_pode_ou_duplicata` / `desistente`). O formulário volta a
                  aparecer — o dedup do backend permite —, mas dizendo o que
                  aconteceu: antes o app mostrava "Pendente" no hub e o
                  formulário aqui, sem explicar nada. */}
              {filaEncerrada && (
                <View style={styles.statusCard}>
                  <Ionicons name="refresh-outline" size={22} color={colors.brandMid} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.statusTitulo}>{t("Sua inscrição anterior foi encerrada")}</Text>
                    <Text style={styles.statusTxt}>
                      {t("Não conseguimos concluir o processo da última vez. Se quiser servir, pode se inscrever de novo abaixo.")}
                    </Text>
                  </View>
                </View>
              )}
              {/* ⚠⚠ O BLOCO "Já sirvo — informe seu CPF" SAIU DAQUI (11/08/2026).
                  Dois motivos, e o primeiro basta: ele chamava
                  `POST /app/voluntariado/vincular-cpf`, um endpoint que **nunca
                  existiu no backend**. Era o ÚNICO caminho de saída desta tela pra
                  quem já serve, e devolvia 404 — a pessoa lia "não foi possível
                  cruzar o CPF" e concluia que o problema era o CPF dela.
                  ⚠️ Segundo motivo: quem resolve isso agora é o SERVIDOR, sozinho
                  (`backend/utils/perfilVoluntarioApp.js` · auth_user_id →
                  membresia_id → e-mail, com self-heal da coluna). Medido: cobre
                  as 8 contas escaladas que caiam aqui, sem ninguém digitar nada.
                  ⚠️ E não reintroduzir busca por CPF DIGITADO: "CPF identifica, não
                  autentica" é lei do projeto — aqui ela daria as escalas, o
                  telefone e o e-mail de quem tivesse o CPF conhecido. */}

              <Text style={styles.subtitle}>
                {fichaCompleta(membro)
                  ? t("Sirva com a gente na CBRio. Escolha as áreas onde quer servir.")
                  : t("Sirva com a gente na CBRio. Escolha as áreas e preencha seus dados.")}
              </Text>
              {fichaCompleta(membro) ? (
                <SeusDados nome={nome} telefone={telefone} email={email} />
              ) : (
                <>
                  <Input label={t("Nome completo")} value={nome} onChangeText={setNome} autoCapitalize="words" />
                  <Input label={t("Telefone")} value={telefone} onChangeText={setTelefone} keyboardType="phone-pad" placeholder="+55 21 99999-9999" />
                  <Input label={t("E-mail")} value={email} onChangeText={setEmail} keyboardType="email-address" />
                </>
              )}

              {/* Turno ANTES da área (07/12/2026): as áreas só aparecem depois
                  dele. É preferência — o aviso diz isso ao escolher. */}
              <Text style={styles.fieldLabel}>{t("Turno de preferência aos domingos")}</Text>
              <View style={styles.turnos} accessibilityRole="radiogroup">
                {turnos.map((o) => {
                  const sel = turno === o.valor;
                  return (
                    <Pressable
                      key={o.valor}
                      onPress={() => setTurno(o.valor)}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: sel }}
                      accessibilityLabel={t(o.rotulo)}
                      style={[styles.turno, sel && styles.turnoSel]}
                    >
                      <Text style={[styles.turnoRotulo, sel && styles.turnoTxtSel]}>{t(o.rotulo)}</Text>
                      {!!o.detalhe && <Text style={[styles.turnoDetalhe, sel && styles.turnoTxtSel]}>{t(o.detalhe)}</Text>}
                    </Pressable>
                  );
                })}
              </View>
              {!!turno && (
                <View style={styles.aviso}>
                  <Text style={styles.avisoTexto}>{t(avisoTurno)}</Text>
                </View>
              )}

              {!turno ? (
                <Text style={styles.muted}>{t("Escolha primeiro o turno de preferência para ver as áreas.")}</Text>
              ) : (
                <>
                  <Text style={styles.fieldLabel}>
                    {t("Escolha seu primeiro e segundo interesse")}
                  </Text>
                  {opcoesLoading ? (
                    <Text style={styles.muted}>{t("Carregando áreas…")}</Text>
                  ) : opcoesErro ? (
                    <Text style={styles.error}>{opcoesErro}</Text>
                  ) : (
                    <View style={styles.chips}>
                      {opcoes.map((o) => {
                        const sel = areas.includes(o.label);
                        const disabled = !sel && (areas.length >= MAX_AREAS || (!!o.ministerio && areas.some(a => opcoes.find(x => x.label === a)?.ministerio === o.ministerio)));
                        return (
                          <Pressable
                            key={o.label}
                            style={[
                              styles.chip,
                              sel && styles.chipSel,
                              disabled && { opacity: 0.4 },
                            ]}
                            onPress={() => !disabled && toggleArea(o.label)}
                          >
                            <Text style={[styles.chipTxt, sel && styles.chipTxtSel]}>{sel ? `${areas.indexOf(o.label) + 1}º · ` : ""}{o.label}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  )}

                  <Text style={styles.muted}>{t("O segundo interesse é opcional e deve ser de outro ministério. A coordenação fará o primeiro contato.")}</Text>
                  {areas.map((a, i) => <Text key={a} style={styles.fieldLabel}>{i + 1}º {t("interesse")}: {a}</Text>)}
                  {areas.length === 2 && <Button title={t("Inverter interesses")} onPress={() => setAreas(([a,b]) => [b,a])} />}
                </>
              )}

              {/* Antecedentes (Kids/Bridge — vem do form-opcoes) */}
              {opcoesAntecedentes.map((o) => (
                <View key={o.label} style={styles.aviso}>
                  {!!o.aviso_titulo && <Text style={styles.avisoTitulo}>{o.aviso_titulo}</Text>}
                  {!!o.aviso_texto && <Text style={styles.avisoTexto}>{o.aviso_texto}</Text>}
                </View>
              ))}
              {precisaAntecedentes && (
                <>
                  <Input
                    label={t("CPF")}
                    value={cpf}
                    onChangeText={(v) => setCpf(maskCPF(v))}
                    placeholder="000.000.000-00"
                    keyboardType="number-pad"
                    maxLength={14}
                  />
                  <Input
                    label={t("Nome da mãe")}
                    value={nomeMae}
                    onChangeText={setNomeMae}
                    placeholder={t("Nome completo da mãe")}
                    autoCapitalize="words"
                  />
                </>
              )}

              {/* Aceite explícito, só pra quem AINDA não tem (Matheus, 30/11/2026).
                  Desmarcado grava whatsapp_optin=false; ausência = comportamento antigo. */}
              {mostrarOptin && (
                <Checkbox
                  label={avisoOptin || t("Aceito receber mensagens da CBRio no WhatsApp (avisos, escalas, lembretes e felicitações). Se você não marcar, não conseguiremos te enviar confirmações, lembretes e avisos pelo WhatsApp. Você pode cancelar quando quiser. Seus dados são tratados conforme a LGPD.")}
                  checked={whatsappOptin}
                  disabled={enviando || loading}
                  onChange={setWhatsappOptin}
                />
              )}

              {error && <Text style={styles.error}>{error}</Text>}
              <Button title={t("Quero ser voluntário")} onPress={enviar} loading={enviando || loading} />
            </View>
          )}
        </ScrollView>
      </TecladoSeguro>

      {/* Recusar escala · motivo opcional */}
      <Modal visible={!!recusaId} animationType="slide" transparent statusBarTranslucent onRequestClose={() => setRecusaId(null)}>
        <View style={styles.modalWrap}>
          <View style={styles.sheet}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>{t("Recusar escala")}</Text>
              <Pressable onPress={() => setRecusaId(null)} hitSlop={12} accessibilityRole="button" accessibilityLabel={t("Fechar")}>
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </View>
            <Text style={styles.muted2}>{t("Quer dizer o motivo? (opcional)")}</Text>
            <View style={styles.chips}>
              {MOTIVOS_RECUSA.map((m) => (
                <Pressable key={m} style={styles.chip} disabled={!!recusandoId} onPress={() => recusaId && recusar(recusaId, m)}>
                  <Text style={styles.chipTxt}>{t(m)}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable style={styles.recusarSemMotivo} disabled={!!recusandoId} onPress={() => recusaId && recusar(recusaId)}>
              <Text style={styles.recusarSemMotivoTxt}>{recusandoId ? "..." : t("Recusar sem dizer o motivo")}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    flex: { flex: 1 },
    content: { padding: spacing.lg, paddingBottom: 40, gap: spacing.md },
    header: { alignItems: "center", gap: spacing.sm, marginTop: spacing.xs },
    badge: {
      width: 44,
      height: 44,
      borderRadius: radius.full,
      backgroundColor: colors.glass,
      borderWidth: 1,
      borderColor: colors.glassBorder,
      alignItems: "center",
      justifyContent: "center",
    },
    title: { color: colors.text, fontSize: font.size.xl, fontWeight: "800", textAlign: "center" },
    subtitle: { color: colors.textMuted, fontSize: font.size.md, textAlign: "center", lineHeight: 22 },
    section: { gap: spacing.md },
    sectionTitle: { color: colors.text, fontSize: font.size.lg, fontWeight: "700" },
    statusCard: {
      flexDirection: "row",
      gap: spacing.md,
      padding: spacing.md,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.glassBorder,
      backgroundColor: colors.surface,
      alignItems: "flex-start",
    },
    supervisorCard: {
      flexDirection: "row",
      gap: spacing.md,
      padding: spacing.md,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.primary,
      backgroundColor: colors.primary + "18",
      alignItems: "center",
      marginBottom: spacing.md,
    },
    // Dentro da seção (que já tem `gap`), sem a margem de baixo dos atalhos do topo.
    atalhoQr: { marginBottom: 0 },
    painelDisponibilidade: { gap: spacing.md },
    painelOculto: { display: "none" },
    escalaCompacta: { padding: 14, gap: 10 },
    btnCompacto: { paddingVertical: 9, minHeight: 40 },
    abasRow: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: colors.border, marginBottom: spacing.sm },
    aba: { flex: 1, minHeight: 44, paddingHorizontal: spacing.xs, paddingVertical: spacing.xs, alignItems: "center", justifyContent: "center", borderBottomWidth: 3, borderBottomColor: "transparent" },
    abaAtiva: { borderBottomColor: colors.primary },
    abaTxt: { color: colors.textMuted, fontSize: font.size.sm, fontWeight: "600", textAlign: "center" },
    abaTxtAtiva: { color: colors.text, fontWeight: "800" },
    supervisorTitulo: { color: colors.text, fontSize: font.size.md, fontWeight: "800" },
    supervisorTxt: { color: colors.textMuted, fontSize: font.size.sm, lineHeight: 18 },
    statusTitulo: { color: colors.text, fontSize: font.size.md, fontWeight: "800", marginBottom: 4 },
    statusTxt: { color: colors.textMuted, fontSize: font.size.sm, lineHeight: 20 },
    muted: { color: colors.textMuted, fontSize: font.size.md, textAlign: "center", lineHeight: 22 },
    error: { color: colors.danger, fontSize: font.size.sm },
    fieldLabel: { color: colors.textMuted, fontSize: font.size.sm, fontWeight: "600" },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    chip: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceAlt,
    },
    chipSel: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipTxt: { color: colors.text, fontSize: font.size.sm },
    chipTxtSel: { color: "#fff", fontWeight: "700" },
    turnos: { flexDirection: "row", gap: spacing.sm },
    turno: {
      flex: 1,
      minHeight: 64,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceAlt,
      justifyContent: "center",
      gap: 2,
    },
    turnoSel: { backgroundColor: colors.primary, borderColor: colors.primary },
    turnoRotulo: { color: colors.text, fontSize: font.size.md, fontWeight: "800" },
    turnoDetalhe: { color: colors.textMuted, fontSize: font.size.sm },
    turnoTxtSel: { color: "#fff" },
    aviso: {
      backgroundColor: colors.surface,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.brandMid,
      padding: spacing.md,
      gap: spacing.xs,
    },
    avisoTitulo: { color: colors.text, fontSize: font.size.md, fontWeight: "700" },
    avisoTexto: { color: colors.textMuted, fontSize: font.size.sm, lineHeight: 20 },
    emptyCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.glassBorder,
      padding: spacing.lg,
      alignItems: "center",
      gap: spacing.sm,
    },
    escala: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.md,
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.glassBorder,
      padding: spacing.lg,
    },
    escalaInfo: { flex: 1, gap: 2 },
    pontoPendente: { position: "absolute", top: -2, right: -3, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.danger, borderWidth: 1, borderColor: colors.background },
    liturgiaBtn: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", marginTop: 6, paddingVertical: 2 },
    liturgiaTxt: { color: colors.primary, fontSize: font.size.sm, fontWeight: "700" },
    // Escala com ação (aguardando resposta ou confirmada): empilhada, texto em
    // cima e botões embaixo.
    // Sem `flex: 1` no texto: numa coluna de altura livre ele encolheria a zero.
    escalaEmpilhada: { flexDirection: "column", alignItems: "stretch" },
    escalaInfoEmpilhada: { gap: 2 },
    acaoLarga: { flex: 1, justifyContent: "center", alignItems: "center" },
    escalaMin: { color: colors.text, fontSize: font.size.md, fontWeight: "700" },
    escalaMeta: { color: colors.textMuted, fontSize: font.size.sm },
    confirmarBtn: {
      backgroundColor: colors.primary,
      borderRadius: radius.full,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    confirmarTxt: { color: "#fff", fontSize: font.size.sm, fontWeight: "700" },
    confirmado: { flexDirection: "row", alignItems: "center", gap: 4 },
    confirmadoTxt: { color: colors.success, fontSize: font.size.sm, fontWeight: "600" },
    escalaAcoes: { flexDirection: "row", alignItems: "center", gap: 8 },
    // Escala confirmada: embaixo do texto, status à esquerda e botão de recusar
    // à direita (o link discreto ao lado do "Confirmada" passava despercebido).
    escalaAcoesConfirmada: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
    recusarBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      borderRadius: radius.full,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderWidth: 1,
      borderColor: colors.danger,
      backgroundColor: colors.danger + "14",
    },
    recusarTxt: { color: colors.danger, fontSize: font.size.sm, fontWeight: "700" },
    recusadaTag: { flexDirection: "row", alignItems: "center", gap: 4 },
    recusadaTxt: { color: colors.danger, fontSize: font.size.sm, fontWeight: "600" },
    encerradoTxt: { color: colors.textMuted, fontSize: font.size.sm, fontStyle: "italic" },
    modalWrap: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.45)" },
    sheet: { backgroundColor: colors.background, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
    sheetHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    sheetTitle: { color: colors.text, fontSize: font.size.lg, fontWeight: "800" },
    muted2: { color: colors.textMuted, fontSize: font.size.sm },
    recusarSemMotivo: { alignItems: "center", paddingVertical: spacing.sm },
    recusarSemMotivoTxt: { color: colors.textMuted, fontSize: font.size.sm, fontWeight: "600", textDecorationLine: "underline" },
    soon: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      backgroundColor: colors.surface,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.glassBorder,
      padding: spacing.md,
    },
    soonText: { flex: 1, color: colors.textMuted, fontSize: font.size.sm },
  });
