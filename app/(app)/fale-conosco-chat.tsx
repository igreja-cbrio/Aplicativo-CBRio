import { AnexoChatEquipe } from "@/components/AnexoChatEquipe";
import { Text, TextInput } from "@/components/ui/Typography";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, ActivityIndicator, FlatList, Image, Keyboard, Linking, Pressable, StyleSheet, View, type TextInput as NativeTextInput } from "react-native";
import * as Crypto from "expo-crypto";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAuth } from "@/contexts/AuthContext";
import { Stack, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useMembro } from "@/contexts/MembroContext";
import { HistoricoAssistente, type ConversaAssistente } from "@/components/HistoricoAssistente";
import { ConfirmacaoAssistente } from "@/components/chat/AcaoAssistente";
import { CABECALHO_CAPACIDADES, destinoDaAcao, lerAcaoAssistente, podeConfirmarAcao, type AcaoAssistente } from "@/lib/assistenteAcao";
import { PreviaMensagemAudio } from "@/components/chat/PreviaMensagemAudio";
import { GravadorMensagem, apagarAudio, reterAudio } from "@/components/chat/GravadorMensagem";
import { TecladoSeguro } from "@/components/ui/TecladoSeguro";
import { StatusBar } from "expo-status-bar";
import { useTheme } from "@/contexts/ThemeContext";
import { useT } from "@/lib/i18n";
import { linkify } from "@/lib/linkify";
import { subirUmNivel } from "@/lib/hierarquia";
import { apiGet, apiPost, enviarAnexoAssistente, enviarAudioAssistente } from "@/lib/api";
import { escolherImagem, type ArquivoImagem } from "@/lib/escolherImagem";
import {
  FRASE_PEDIR_HUMANO,
  LIMITE_DIGITANDO_MS,
  LIMITE_SEM_RESPOSTA_MS,
  conversaParada,
  idadeUltimaMs,
  chaveConversa,
  ehLocal,
  restaurarConversa,
  serializarConversa,
  aguardandoResposta,
  maiorCriadoEm,
  maiorSequencia,
  menorSequencia,
  idConversaValido,
  mensagemLocal,
  mesclarMensagens,
  limparMensagensTransitorias,
  proximoIntervalo,
  type MensagemChat,
} from "@/lib/assistenteChat";
import { criarCicloChat, persistirChat } from "@/lib/assistenteChatCiclo";
import { font, radius, spacing, type Palette } from "@/constants/theme";


type RespostaEnvio = { conversa_id: string | null; resposta: string | null; escalado: boolean; limitado?: boolean; persistido?: boolean; acao?: unknown };
type RespostaLista = { mensagens: MensagemChat[]; status?: string; tem_anteriores?: boolean; acao?: unknown };

/**
 * Chat "Fale conosco" com o assistente automático. É a porta PRINCIPAL, mas:
 *  - "Falar com uma pessoa" fica SEMPRE visível (não depende de o bot falhar);
 *  - os canais diretos (WhatsApp, e-mail, Instagram, mapa) e a porta pastoral
 *    seguem em /fale-conosco ("Outros canais").
 * Atualização por POLLING adaptativo só com a tela focada (nada de websocket).
 */
export default function FaleConoscoChatScreen() {
  const { colors, mode } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  const { user } = useAuth();
  const { membro } = useMembro();
  const [audioAtivo, setAudioAtivo] = useState<string | null>(null);
  useFocusEffect(useCallback(() => () => setAudioAtivo(null), []));
  useEffect(() => {
    const sub = AppState.addEventListener("change", estado => { if (estado !== "active") setAudioAtivo(null); });
    return () => sub.remove();
  }, []);
  const [historico, setHistorico] = useState(false);
  const [carregandoConversa, setCarregandoConversa] = useState(false);
  const [erroConversa, setErroConversa] = useState(false);
  const [temAnteriores, setTemAnteriores] = useState(false);
  const [carregandoAnteriores, setCarregandoAnteriores] = useState(false);
  const anterioresRef = useRef<symbol | null>(null);
  const acompanharFim = useRef(true);
  const [acao, setAcao] = useState<AcaoAssistente | null>(null);
  const acaoRef = useRef<AcaoAssistente | null>(null);
  const revisaoAcao = useRef(0);
  const aplicarAcao = useCallback((valor: unknown) => {
    const proxima = lerAcaoAssistente(valor);
    acaoRef.current = proxima; setAcao(proxima);
  }, []);
  const chave = user?.id ? chaveConversa(user.id) : null;
  const usuarioRef = useRef(user?.id);
  usuarioRef.current = user?.id;
  const parametros = useLocalSearchParams<{ conversa_id?: string }>();
  const destino = idConversaValido(parametros.conversa_id) ? parametros.conversa_id : null;
  const escopo = `${chave || ''}:${destino || ''}`;
  const escopoRef = useRef(escopo);
  escopoRef.current = escopo;
  const ciclo = useRef(criarCicloChat()).current;
  const restaurandoRef = useRef(true);
  const [restaurando, setRestaurando] = useState(true);

  const [msgs, setMsgs] = useState<MensagemChat[]>([]);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [escalado, setEscalado] = useState(false);
  const [demorou, setDemorou] = useState(false);
  const [semResposta, setSemResposta] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [anexo, setAnexo] = useState<ArquivoImagem | null>(null);
  const [falhouFoto, setFalhouFoto] = useState(false);
  const [falhouErro, setFalhouErro] = useState<string | null>(null);

  // client_id da foto pendente: o MESMO no retry (o servidor casa a otimista por ele)
  const [vozAtiva, setVozAtiva] = useState(false);
  const [gravadorKey, setGravadorKey] = useState(0);
  const cancelarVoz = useCallback(() => { setGravadorKey(n => n + 1); setVozAtiva(false); }, []);
  useEffect(() => {
    if (!anexo?.type.startsWith('audio/')) return;
    return () => apagarAudio(anexo.uri);
  }, [anexo]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state === 'background') { cancelarVoz(); if (!enviando) setAnexo(a => a?.type.startsWith('audio/') ? null : a); }
    });
    return () => sub.remove();
  }, [cancelarVoz, enviando]);
  const clientIdFoto = useRef<string | null>(null);
  const msgsRef = useRef<MensagemChat[]>([]);
  const conversaRef = useRef<string | null>(null);
  const desdeRef = useRef<string | null>(null);
  const semNovidade = useRef(0);
  const seq = useRef(0);
  const focada = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lista = useRef<FlatList<MensagemChat>>(null);
  const campoMensagem = useRef<NativeTextInput>(null);
  const enviandoRef = useRef(false);
  const escaladoRef = useRef(false);
  escaladoRef.current = escalado;

  const aplicar = useCallback((recebidas: MensagemChat[]) => {
    const r = mesclarMensagens(msgsRef.current, recebidas, desdeRef.current);
    msgsRef.current = r.mensagens;
    desdeRef.current = r.desde;
    semNovidade.current = r.houveNovidade ? 0 : semNovidade.current + 1;
    setMsgs(r.mensagens);
  }, []);

  const buscar = useCallback(async () => {
    const id = conversaRef.current;
    const revisao = ciclo.atual();
    const origem = escopoRef.current;
    const usuario = usuarioRef.current;
    const versaoAcao = revisaoAcao.current;
    const duranteEnvio = enviandoRef.current;
    if (!id || !usuario) return;
    const token = ciclo.iniciarConsulta();
    if (!token) return;
    const vigente = () => ciclo.vigente(revisao) && escopoRef.current === origem && conversaRef.current === id;
    try {
      const apos = maiorSequencia(msgsRef.current);
      const q = apos !== null ? `?apos=${apos}` : "";
      const r = await apiGet<RespostaLista>(`/app/assistente/${encodeURIComponent(id)}/mensagens${q}`, { expectedUserId: usuario, headers: CABECALHO_CAPACIDADES });
      if (!vigente()) return;
      aplicar(Array.isArray(r?.mensagens) ? r.mensagens : []);
      if (apos === null) setTemAnteriores(r.tem_anteriores === true);
      if (versaoAcao === revisaoAcao.current && !duranteEnvio && !enviandoRef.current && r.acao !== undefined) aplicarAcao(r.acao);
      if (versaoAcao === revisaoAcao.current && !duranteEnvio && (r.status === "humano" || r.status === "bot")) {
        escaladoRef.current = r.status === "humano"; setEscalado(escaladoRef.current);
        if (escaladoRef.current) aplicarAcao(null);
      }
      setErroConversa(false);
    } catch (e: any) {
      if (!vigente()) return;
      if (e?.status === 404 || e?.status === 403) return "morta" as const;
      semNovidade.current += 1;
      return "falha" as const;
    } finally {
      ciclo.terminarConsulta(token);
    }
  }, [aplicar, aplicarAcao, ciclo]);

  const buscarAnteriores = useCallback(async () => {
    const id = conversaRef.current;
    const usuario = usuarioRef.current;
    const antes = menorSequencia(msgsRef.current);
    if (!id || !usuario || antes === null || anterioresRef.current || restaurandoRef.current) return;
    const token = Symbol('anteriores');
    anterioresRef.current = token;
    const revisao = ciclo.atual();
    const origem = escopoRef.current;
    const vigente = () => ciclo.vigente(revisao) && escopoRef.current === origem && conversaRef.current === id;
    setCarregandoAnteriores(true); setErro(null);
    acompanharFim.current = false;
    try {
      const r = await apiGet<RespostaLista>(`/app/assistente/${encodeURIComponent(id)}/mensagens?antes=${antes}`, { expectedUserId: usuario, headers: CABECALHO_CAPACIDADES });
      if (!vigente()) return;
      aplicar(Array.isArray(r.mensagens) ? r.mensagens : []);
      setTemAnteriores(r.tem_anteriores === true);
    } catch {
      if (vigente()) setErro(t("Não foi possível carregar as mensagens. Tente novamente."));
    } finally {
      if (anterioresRef.current === token) anterioresRef.current = null;
      if (vigente()) setCarregandoAnteriores(false);
    }
  }, [aplicar, ciclo, t]);

  const agendar = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    if (!focada.current || !conversaRef.current || restaurandoRef.current) return;
    const revisao = ciclo.atual();
    const origem = escopoRef.current;
    const espera = proximoIntervalo(semNovidade.current, aguardandoResposta(msgsRef.current, enviandoRef.current));
    timer.current = setTimeout(async () => {
      await buscar();
      if (ciclo.vigente(revisao) && escopoRef.current === origem) agendar();
    }, espera);
  }, [buscar, ciclo]);

  const guardar = useCallback((escaladoAgora: boolean) => {
    const id = conversaRef.current;
    if (!chave || !id) return;
    persistirChat(() => AsyncStorage.setItem(chave, serializarConversa({ conversa_id: id, escalado: escaladoAgora }))).catch(() => {});
  }, [chave]);

  useEffect(() => {
    const revisao = ciclo.reiniciar();
    anterioresRef.current = null; acompanharFim.current = true;
    revisaoAcao.current++; aplicarAcao(null);
    setTemAnteriores(false); setCarregandoAnteriores(false);
    cancelarVoz(); setHistorico(false); setErroConversa(false); setCarregandoConversa(false);
    const vigente = () => ciclo.vigente(revisao) && escopoRef.current === escopo;
    if (timer.current) clearTimeout(timer.current);
    conversaRef.current = null; desdeRef.current = null; msgsRef.current = [];
    semNovidade.current = 0; enviandoRef.current = false; escaladoRef.current = false;
    restaurandoRef.current = true;
    setAnexo(null); setFalhouFoto(false); setFalhouErro(null); clientIdFoto.current = null;
    setMsgs([]); setTexto(""); setEscalado(false); setErro(null); setEnviando(false); setRestaurando(true);
    (async () => {
      try {
        if (!chave) return;
        const raw = await persistirChat(() => AsyncStorage.getItem(chave));
        if (!vigente()) return;
        const c = destino ? { conversa_id: destino, escalado: false } : restaurarConversa(raw);
        if (!c) return;
        conversaRef.current = c.conversa_id;
        escaladoRef.current = c.escalado; setEscalado(c.escalado);
        setCarregandoConversa(true);
        const ok = await buscar();
        if (!vigente()) return;
        setErroConversa(ok === "falha");
        // Conversa com o bot parada há mais de 24 h começa limpa (nada é apagado:
        // segue em "Conversas anteriores"). Abrir uma conversa pela notificação não conta.
        const parada = !destino && ok !== "falha" && conversaParada(msgsRef.current, escaladoRef.current, Date.now());
        if (ok === "morta" || parada) {
          conversaRef.current = null; escaladoRef.current = false; setEscalado(false);
          if (parada) {
            desdeRef.current = null; msgsRef.current = []; setMsgs([]);
            revisaoAcao.current++; aplicarAcao(null); setTemAnteriores(false);
          }
          await persistirChat(() => AsyncStorage.removeItem(chave));
        } else guardar(escaladoRef.current);
      } finally {
        if (vigente()) { restaurandoRef.current = false; setRestaurando(false); setCarregandoConversa(false); agendar(); }
      }
    })().catch(() => {});
    return () => { ciclo.reiniciar(); if (timer.current) clearTimeout(timer.current); };
  }, [chave, destino, escopo, buscar, agendar, guardar, ciclo, cancelarVoz, aplicarAcao]);

  // "Digitando…" não dura para sempre: passado o limite, troca por uma dica.
  const ultimaId = msgs[msgs.length - 1]?.id;
  // Passado LIMITE_SEM_RESPOSTA_MS (contado da própria mensagem, então vale ao
  // reabrir o chat dias depois), a mensagem é dada como não respondida.
  useEffect(() => {
    setDemorou(false); setSemResposta(false);
    if (!aguardandoResposta(msgsRef.current, enviando) || escalado) return;
    const idade = enviando ? 0 : idadeUltimaMs(msgsRef.current, Date.now()) ?? 0;
    const falta = Math.max(0, LIMITE_SEM_RESPOSTA_MS - idade);
    if (falta === 0) { setSemResposta(true); return; }
    const h = setTimeout(() => setDemorou(true), Math.min(LIMITE_DIGITANDO_MS, falta));
    const h2 = setTimeout(() => setSemResposta(true), falta);
    return () => { clearTimeout(h); clearTimeout(h2); };
  }, [ultimaId, enviando, escalado]);

  const novaConversa = useCallback(() => {
    if (enviandoRef.current || restaurandoRef.current) return;
    ciclo.reiniciar(); escaladoRef.current = false;
    anterioresRef.current = null; acompanharFim.current = true;
    revisaoAcao.current++; aplicarAcao(null);
    setTemAnteriores(false); setCarregandoAnteriores(false);
    cancelarVoz(); setHistorico(false); setErroConversa(false); setCarregandoConversa(false);
    if (timer.current) clearTimeout(timer.current);
    conversaRef.current = null; desdeRef.current = null; msgsRef.current = [];
    semNovidade.current = 0;
    setMsgs([]); setEscalado(false); setErro(null);
    setAnexo(null); setFalhouFoto(false); setFalhouErro(null); setTexto(""); clientIdFoto.current = null;
    if (chave) persistirChat(() => AsyncStorage.removeItem(chave)).catch(() => {});
  }, [chave, ciclo, cancelarVoz, aplicarAcao]);

  const selecionarConversa = useCallback(async (c: ConversaAssistente) => {
    if (enviandoRef.current || restaurandoRef.current || !usuarioRef.current) return;
    novaConversa();
    conversaRef.current = c.id;
    escaladoRef.current = c.status === "humano";
    setEscalado(escaladoRef.current); guardar(escaladoRef.current);
    const revisao = ciclo.atual();
    const origem = escopoRef.current;
    restaurandoRef.current = true; setRestaurando(true); setCarregandoConversa(true);
    const resultado = await buscar();
    if (!ciclo.vigente(revisao) || escopoRef.current !== origem) return;
    restaurandoRef.current = false; setRestaurando(false);
    setCarregandoConversa(false); setErroConversa(resultado === "falha");
    if (resultado === "morta") { novaConversa(); setErro(t("Conversa não encontrada.")); }
    else { if (resultado === "falha") setErro(t("Não foi possível carregar as mensagens. Tente novamente.")); agendar(); }
  }, [novaConversa, guardar, buscar, agendar, t, ciclo]);

  const anexar = useCallback(async (origem: "camera" | "galeria") => {
    if (enviandoRef.current || restaurandoRef.current) return;
    cancelarVoz(); Keyboard.dismiss();
    const revisao = ciclo.atual();
    const escopoInicial = escopoRef.current;
    const vigente = () => ciclo.vigente(revisao) && escopoRef.current === escopoInicial && !enviandoRef.current && !restaurandoRef.current;
    try {
      const f = await escolherImagem(origem, t);
      if (!f || !vigente()) return;
      clientIdFoto.current = Crypto.randomUUID();
      setFalhouFoto(false); setErro(null); setAnexo(f);
    } catch { if (vigente()) setErro(t("Não foi possível abrir a foto. Tente novamente.")); }
  }, [t, cancelarVoz, ciclo]);

  useFocusEffect(
    useCallback(() => {
      focada.current = true;
      if (conversaRef.current) { buscar().then(agendar); }
      return () => {
        focada.current = false; cancelarVoz();
        if (timer.current) clearTimeout(timer.current);
      };
    }, [buscar, agendar, cancelarVoz]),
  );

  const enviar = useCallback(async (corpo: string) => {
    const limpo = corpo.trim();
    const usuario = usuarioRef.current;
    if (!usuario || !limpo || enviandoRef.current || restaurandoRef.current || !chave) return;
    const revisao = ciclo.atual();
    const origem = escopoRef.current;
    const vigente = () => ciclo.vigente(revisao) && escopoRef.current === origem;
    enviandoRef.current = true;
    acompanharFim.current = true;
    revisaoAcao.current++;
    setEnviando(true);
    setErro(null);
    // otimista: o "agora" herda o cursor (sem relógio) para cair no fim da lista
    const marca = maiorCriadoEm(msgsRef.current) ?? "1970-01-01T00:00:00Z";
    seq.current += 1;
    const local = mensagemLocal(seq.current, "membro", limpo, marca);
    msgsRef.current = [...msgsRef.current, local];
    setMsgs(msgsRef.current);
    try {
      const r = await apiPost<RespostaEnvio>("/app/assistente", {
        texto: limpo,
        ...(conversaRef.current ? { conversa_id: conversaRef.current } : {}),
      }, { expectedUserId: usuario, headers: CABECALHO_CAPACIDADES });
      if (!vigente()) return;
      if (idConversaValido(r.conversa_id)) conversaRef.current = r.conversa_id;
      if (r.acao !== undefined) aplicarAcao(r.acao);
      if (r.escalado) { escaladoRef.current = true; setEscalado(true); }
      if (r.escalado) aplicarAcao(null);
      guardar(!!r.escalado || escaladoRef.current);
      if ((r.limitado || r.persistido === false) && r.resposta) {
        seq.current += 1;
        msgsRef.current = msgsRef.current.map(m => m.id === local.id ? { ...m, transitoria: true } : m);
        aplicar([{ ...mensagemLocal(seq.current, "assistente", r.resposta, marca), transitoria: true }]);
      } else if (!r.limitado && r.persistido !== false) {
        msgsRef.current = limparMensagensTransitorias(msgsRef.current);
        setMsgs(msgsRef.current);
      }
      semNovidade.current = 0;
      await buscar();
    } catch (e: any) {
      if (!vigente()) return;
      msgsRef.current = msgsRef.current.filter((m) => m.id !== local.id);
      setMsgs(msgsRef.current);
      setTexto((atual) => atual || limpo);
      setErro(e?.message || t("Não foi possível enviar. Tente de novo."));
    } finally {
      if (!vigente()) return;
      enviandoRef.current = false;
      setEnviando(false);
      agendar();
    }
  }, [aplicar, buscar, agendar, guardar, t, chave, ciclo, aplicarAcao]);

  // Foto (com ou sem legenda). Caminho separado do texto puro, que segue por /app/assistente.
  const enviarComFoto = useCallback(async (arquivo: ArquivoImagem, corpo: string) => {
    const usuario = usuarioRef.current;
    if (!usuario || !chave || enviandoRef.current || restaurandoRef.current) return;
    const revisao = ciclo.atual();
    const origem = escopoRef.current;
    const vigente = () => ciclo.vigente(revisao) && escopoRef.current === origem;
    enviandoRef.current = true;
    acompanharFim.current = true;
    revisaoAcao.current++;
    setEnviando(true);
    setTexto("");
    setErro(null);
    setFalhouFoto(false);
    setFalhouErro(null);
    const limpo = corpo.trim();
    if (!clientIdFoto.current) clientIdFoto.current = Crypto.randomUUID();
    const client_id = clientIdFoto.current;
    const marca = maiorCriadoEm(msgsRef.current) ?? "1970-01-01T00:00:00Z";
    seq.current += 1;
    const local = mensagemLocal(seq.current, "membro", limpo, marca, { client_id, anexo_url: arquivo.uri, anexo_mime: arquivo.type });
    msgsRef.current = [...msgsRef.current, local];
    setMsgs(msgsRef.current);
    const liberarAudio = arquivo.type.startsWith("audio/") ? reterAudio(arquivo.uri) : () => {};
    try {
      const r = await (arquivo.type.startsWith("audio/") ? enviarAudioAssistente : enviarAnexoAssistente)(arquivo, {
        texto: limpo || undefined,
        conversa_id: conversaRef.current || undefined,
        client_id,
        expectedUserId: usuario,
      });
      if (!vigente()) return;
      if (idConversaValido(r.conversa_id)) conversaRef.current = r.conversa_id;
      if (r.escalado) { escaladoRef.current = true; setEscalado(true); }
      if (r.escalado) aplicarAcao(null);
      if (r.acao !== undefined) aplicarAcao(r.acao);
      if (r.persistido === false || r.limitado) throw new Error(r.resposta || t("Não foi possível enviar. Tente de novo."));
      msgsRef.current = limparMensagensTransitorias(msgsRef.current);
      setMsgs(msgsRef.current);
      guardar(!!r.escalado || escaladoRef.current);
      setAnexo(null);
      clientIdFoto.current = null;
      semNovidade.current = 0;
      await buscar();
    } catch (e: any) {
      if (!vigente()) return;
      // mantém a foto e o texto para reenviar; tira só a bolha otimista
      msgsRef.current = msgsRef.current.filter((m) => m.id !== local.id);
      setMsgs(msgsRef.current);
      setTexto(atual => atual || corpo);
      setFalhouFoto(true);
      setFalhouErro(e?.message || null);
    } finally {
      liberarAudio();
      if (!vigente()) return;
      enviandoRef.current = false;
      setEnviando(false);
      agendar();
    }
  }, [buscar, agendar, guardar, chave, ciclo, aplicarAcao]);

  const confirmarAcao = useCallback(async (confirmar: boolean, campos: Record<string, string>) => {
    const proposta = acaoRef.current;
    const id = conversaRef.current;
    const usuario = usuarioRef.current;
    if (!proposta || proposta.tipo === 'abrir_formulario' || proposta.tipo === 'abrir_tela' || !id || !usuario || enviandoRef.current || restaurandoRef.current || escaladoRef.current) return;
    if (confirmar && !podeConfirmarAcao(proposta, true, campos, Date.now())) return;
    const revisao = ciclo.atual(); const origem = escopoRef.current;
    const vigente = () => ciclo.vigente(revisao) && escopoRef.current === origem && conversaRef.current === id;
    enviandoRef.current = true; revisaoAcao.current++; acompanharFim.current = true;
    setEnviando(true); setErro(null); cancelarVoz();
    try {
      const r = await apiPost<RespostaEnvio>('/app/assistente/acao', {
        conversa_id: id, acao_id: proposta.id, confirmar, termos_aceitos: confirmar, campos,
      }, { expectedUserId: usuario });
      if (!vigente()) return;
      aplicarAcao(r.acao ?? null);
      if (r.escalado) { escaladoRef.current = true; setEscalado(true); aplicarAcao(null); }
      guardar(escaladoRef.current);
      if (r.persistido === false && r.resposta) {
        seq.current++;
        aplicar([mensagemLocal(seq.current, 'assistente', r.resposta, maiorCriadoEm(msgsRef.current) ?? '1970-01-01T00:00:00Z', { transitoria: true })]);
      }
      await buscar();
    } catch (e: any) {
      if (vigente()) setErro(e?.message || t('Não foi possível confirmar o resultado. Consulte as mensagens antes de tentar novamente.'));
    } finally {
      if (vigente()) { enviandoRef.current = false; setEnviando(false); agendar(); }
    }
  }, [aplicar, aplicarAcao, buscar, agendar, guardar, ciclo, cancelarVoz, t]);

  const campoBloqueado = restaurando || carregandoConversa || erroConversa || !user?.id;
  const bloqueado = enviando || campoBloqueado;
  const aguardando = aguardandoResposta(msgs, enviando) && !escalado;
  const digitando = aguardando && !demorou && !semResposta;

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style={mode === "dark" ? "light" : "dark"} />
      <TecladoSeguro style={{ flex: 1 }}>
        <View style={styles.header}>
          <Pressable onPress={() => subirUmNivel()} hitSlop={8} style={styles.back} accessibilityRole="button" accessibilityLabel={t("Voltar")}>
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </Pressable>
          <Text style={styles.title}>{escalado ? t("Equipe CBRio") : t("Pedrinho")}</Text>
          <Pressable onPress={() => { cancelarVoz(); Keyboard.dismiss(); setHistorico(true); }} disabled={enviando || restaurando}
            style={styles.back} accessibilityRole="button" accessibilityLabel={t("Histórico de conversas")}>
            <Ionicons name="time-outline" size={26} color={colors.brandMid} />
          </Pressable>
        </View>

        <View style={styles.apoio}>
          <Pressable style={[styles.apoioPrincipal, !escalado && bloqueado && styles.desabilitado]}
            onPress={() => {
              cancelarVoz();
              if (escalado) {
                acompanharFim.current = true;
                lista.current?.scrollToEnd({ animated: true });
                campoMensagem.current?.focus();
              } else enviar(FRASE_PEDIR_HUMANO);
            }}
            disabled={(escalado ? campoBloqueado : bloqueado) || vozAtiva} accessibilityRole="button"
            accessibilityLabel={escalado ? t("Escrever para a Equipe CBRio") : t("Falar com uma pessoa")}>
            <Ionicons name="chatbubbles-outline" size={22} color={colors.brandMid} />
            <View style={styles.apoioRotulos}>
              <Text style={styles.apoioTexto}>{escalado ? t("Equipe CBRio") : t("Falar com uma pessoa")}</Text>
              {escalado ? <Text style={styles.apoioLegenda}>{t("Escrever neste chat")}</Text> : null}
            </View>
          </Pressable>
          <Pressable onPress={() => { cancelarVoz(); Keyboard.dismiss(); router.navigate("/fale-conosco"); }}
            style={styles.apoioPrincipal} accessibilityRole="button" accessibilityLabel={t("Outros canais")}>
            <Ionicons name="call-outline" size={22} color={colors.brandMid} />
            <Text style={styles.apoioTexto}>{t("Outros canais")}</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
          </Pressable>
        </View>

        {escalado && (
          <View style={styles.aviso} accessibilityLiveRegion="polite">
            <Text style={styles.avisoTxt}>{t("A pessoa certa vai te responder aqui. Pode fechar a tela: a resposta fica guardada.")}</Text>
          </View>
        )}

        <FlatList
          ref={lista}
          data={msgs}
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.lista}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
          onScroll={({ nativeEvent: e }) => { acompanharFim.current = e.contentSize.height - e.layoutMeasurement.height - e.contentOffset.y < 80; }}
          scrollEventThrottle={100}
          onContentSizeChange={() => { if (acompanharFim.current && !anterioresRef.current) lista.current?.scrollToEnd({ animated: true }); }}
          ListHeaderComponent={temAnteriores ? <Pressable accessibilityRole="button" disabled={carregandoAnteriores}
            onPress={buscarAnteriores} style={styles.outros}>
            {carregandoAnteriores ? <ActivityIndicator color={colors.brandMid} accessibilityLabel={t("Carregando")} />
              : <Text style={styles.link}>{t("Carregar mensagens anteriores")}</Text>}
          </Pressable> : null}
          ListEmptyComponent={
            conversaRef.current ? <View style={styles.boasVindas}>
              {carregandoConversa || !erroConversa ? <ActivityIndicator color={colors.brandMid} accessibilityLabel={t("Carregando")} /> : <Pressable
                accessibilityRole="button" onPress={() => selecionarConversa({ id: conversaRef.current!, status: escalado ? "humano" : "bot", titulo: "", created_at: "" })}>
                <Text style={styles.link}>{t("Não foi possível carregar as mensagens. Tente novamente.")}</Text>
              </Pressable>}
            </View> : <View style={styles.boasVindas}>
              <Text style={styles.saudacao}>{membro?.nome ? t("Olá, {nome}!").replace("{nome}", membro.nome.trim()) : t("Olá!")}</Text>
              <Text style={styles.apresentacao}>{t("Sou o Pedrinho, assistente virtual da CBRio.")}</Text>
              <Text style={styles.vazio}>{t("Como posso te ajudar?")}</Text>
            </View>
          }
          renderItem={({ item }) => <Bolha conversa={conversaRef.current || ""} identidade={escopo} ativo={audioAtivo === `${escopo}:${conversaRef.current}:${item.id}`} ativar={() => setAudioAtivo(`${escopo}:${conversaRef.current}:${item.id}`)} m={item} styles={styles} t={t} subindo={enviando && ehLocal(item)} />}
          ListFooterComponent={<View style={{ gap: 12 }}>
            {acao && !escalado ? acao.tipo === 'abrir_formulario' || acao.tipo === 'abrir_tela' ? <View style={styles.aviso}>
              {acao.resumo ? <Text style={styles.avisoTxt}>{acao.resumo}</Text> : null}
              <Pressable accessibilityRole="button" disabled={bloqueado} style={styles.outros}
                onPress={() => { if (acao.tipo === 'abrir_formulario' || acao.tipo === 'abrir_tela') router.navigate(destinoDaAcao(acao)); }}>
                <Text style={styles.link}>{acao.titulo || t('Completar inscrição')}</Text>
              </Pressable>
            </View> : <ConfirmacaoAssistente key={acao.id} acao={acao} bloqueado={bloqueado || vozAtiva} confirmar={confirmarAcao} /> : null}
            {digitando ? <Text style={styles.digitando} accessibilityLiveRegion="polite">{t("Digitando…")}</Text> : null}
          </View>}
        />

        {aguardando && semResposta ? (
          <Text style={styles.digitando} accessibilityLiveRegion="polite">
            {t("Essa eu não consegui te responder. Toque em “Falar com uma pessoa” que alguém da equipe te responde aqui mesmo.")}
          </Text>
        ) : aguardando && demorou ? (
          <Text style={styles.digitando} accessibilityLiveRegion="polite">
            {t("Está demorando mais que o normal. Se preferir, toque em “Falar com uma pessoa”.")}
          </Text>
        ) : null}
        {falhouFoto && anexo ? (
          <Pressable disabled={bloqueado || vozAtiva} onPress={() => enviarComFoto(anexo, texto)} accessibilityRole="button" hitSlop={6}>
            <Text style={styles.erro} accessibilityRole="alert">{falhouErro ? `${t("Não enviou")}: ${falhouErro}. ${(anexo.type.startsWith("audio/") ? t("Toque para reenviar ou descarte o áudio") : t("Toque para reenviar ou escolha outra foto"))}` : t("Não enviou. Toque para reenviar")}</Text>
          </Pressable>
        ) : erro ? <Text style={styles.erro} accessibilityRole="alert">{erro}</Text> : null}

        {anexo && !anexo.type.startsWith('audio/') ? (
          <View style={styles.previa}>
            <Image source={{ uri: anexo.uri }} style={styles.miniatura} resizeMode="cover" accessibilityIgnoresInvertColors />
            <Pressable
              style={styles.removerAnexo}
              onPress={() => { setAnexo(null); setFalhouFoto(false); clientIdFoto.current = null; }}
              disabled={enviando || restaurando}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t("Remover foto")}
            >
              <Ionicons name="close" size={14} color="#fff" />
            </Pressable>
          </View>
        ) : null}

        {anexo?.type.startsWith('audio/') ? <PreviaMensagemAudio uri={anexo.uri} bloqueado={bloqueado} enviando={enviando} falhou={falhouFoto}
          descartar={() => { setAnexo(null); setFalhouFoto(false); clientIdFoto.current = null; }}
          regravar={() => { setAnexo(null); setFalhouFoto(false); setErro(null); clientIdFoto.current = null; }}
          enviar={() => enviarComFoto(anexo, texto)} /> : <View style={styles.compor}>
          {/* Manter o campo montado conserva o teclado enquanto o dedo está
              pressionado; fechar o teclado aqui deslocaria o microfone. */}
          <View style={[styles.camposCompor, vozAtiva && styles.camposDuranteAudio]}
            pointerEvents={vozAtiva ? 'none' : 'auto'} accessibilityElementsHidden={vozAtiva}
            importantForAccessibility={vozAtiva ? 'no-hide-descendants' : 'auto'}>
          <Pressable style={styles.clipe} onPress={() => anexar("galeria")} disabled={bloqueado || vozAtiva}
            accessibilityRole="button" accessibilityLabel={t("Escolher da galeria")}>
            <Ionicons name="add" size={28} color={colors.text} />
          </Pressable>
          <TextInput ref={campoMensagem} style={styles.input} value={texto} onChangeText={v => { if (!vozAtiva) setTexto(v); }}
            editable={!campoBloqueado} placeholder={t("Pergunte algo")}
            placeholderTextColor={colors.textMuted} multiline maxLength={1000} accessibilityLabel={t("Sua mensagem")} />
          <Pressable style={styles.clipe} onPress={() => anexar("camera")} disabled={bloqueado || vozAtiva}
            accessibilityRole="button" accessibilityLabel={t("Tirar foto")}>
            <Ionicons name="camera-outline" size={25} color={colors.text} />
          </Pressable>
          </View>
          {texto.trim() || anexo ? <Pressable style={[styles.enviar, enviando && { opacity: 0.4 }]} disabled={bloqueado || vozAtiva}
            onPress={() => {
              if (anexo) { enviarComFoto(anexo, texto); return; }
              const c = texto; campoMensagem.current?.focus(); setTexto(""); enviar(c);
            }} accessibilityRole="button" accessibilityLabel={t("Enviar")}>
            {enviando ? <ActivityIndicator color="#fff" /> : <Ionicons name="arrow-up" size={25} color="#fff" />}
          </Pressable> : <GravadorMensagem key={`${escopo}:${gravadorKey}`} disabled={bloqueado}
            iniciar={() => { setErro(null); setAudioAtivo(null); }} ativo={setVozAtiva}
            pronto={arquivo => { Keyboard.dismiss(); clientIdFoto.current = null; setAnexo(arquivo); setFalhouFoto(false); }} erro={setErro} />}

        </View>}
        <HistoricoAssistente aberto={historico} identidade={chave} fechar={() => setHistorico(false)} selecionar={selecionarConversa}
          nova={novaConversa} />
      </TecladoSeguro>
    </SafeAreaView>
  );
}

function Bolha({ m, styles, t, subindo, conversa, identidade, ativo, ativar }: { conversa: string; identidade: string; ativo: boolean; ativar: () => void; m: MensagemChat; styles: ReturnType<typeof makeStyles>; t: (s: string) => string; subindo?: boolean }) {
  const meu = m.autor === "membro";
  const rotulo = m.autor === "assistente" ? t("Pedrinho") : m.autor === "equipe" ? t("Equipe CBRio") : null;
  return (
    <View style={[styles.linha, meu ? styles.linhaMeu : styles.linhaOutro]}>
      {rotulo ? <Text style={styles.rotulo}>{rotulo}</Text> : null}
      <View style={[styles.bolha, meu ? styles.bolhaMeu : styles.bolhaOutro, subindo && !!m.anexo_url && { opacity: 0.6 }]}>
        {m.anexo_mime && !m.anexo_mime.startsWith("image/") ? (
          ehLocal(m) ? <Text style={styles.subindo}>{t("Enviando áudio…")}</Text> : <AnexoChatEquipe key={`${identidade}:${conversa}:${m.id}`} conversa={conversa} mensagem={m.id} mime={m.anexo_mime} meu={meu} ativo={ativo} ativar={ativar} />
        ) : m.anexo_url ? (
          <Image
            source={{ uri: m.anexo_url }}
            style={[styles.foto, !!m.corpo && { marginBottom: 6 }]}
            resizeMode="cover"
            accessibilityIgnoresInvertColors
            accessibilityLabel={t("Foto enviada")}
          />
        ) : null}
        {m.corpo ? <Text style={meu ? styles.txtMeu : styles.txtOutro}>
          {linkify(m.corpo).map((p, i) =>
            p.tipo === "link" ? (
              <Text
                key={i}
                style={meu ? styles.linkMeu : styles.linkBolha}
                accessibilityRole="link"
                onPress={() => { Promise.resolve(Linking.openURL(p.url)).catch(() => {}); }}
              >
                {p.texto}
              </Text>
            ) : (
              p.texto
            ),
          )}
        </Text> : null}
        {m.anexo_mime?.startsWith("audio/") && !ehLocal(m) && Number.isFinite(Date.parse(m.created_at)) ? <Text style={{ color: meu ? "#ffffff" : styles.txtOutro.color, opacity: 0.65, fontSize: 11, textAlign: "right", marginTop: 2 }}>
          {new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
        </Text> : null}
        {subindo && !!m.anexo_url ? <Text style={styles.subindo}>{t("Enviando…")}</Text> : null}
      </View>
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
    back: { width: 48, height: 48, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: colors.surfaceAlt },
    title: { color: colors.text, fontSize: 22, fontWeight: "700" },
    link: { color: colors.brandMid, fontSize: font.size.sm, fontWeight: "600" },
    aviso: { marginHorizontal: spacing.lg, marginTop: spacing.sm, padding: spacing.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.glassBorder, borderRadius: radius.lg },
    avisoTxt: { color: colors.text, fontSize: font.size.sm, lineHeight: 19 },
    lista: { padding: spacing.lg, gap: spacing.sm, flexGrow: 1 },
    boasVindas: { paddingTop: 30, gap: 4 },
    saudacao: { fontSize: 29, lineHeight: 38, fontWeight: "700", color: colors.text },
    apresentacao: { fontSize: 20, lineHeight: 28, color: colors.text, marginTop: 8 },
    apoio: { flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
    apoioPrincipal: { flex: 1, minHeight: 60, flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderRadius: 18, backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border },
    apoioRotulos: { flex: 1, gap: 3 },
    apoioLegenda: { color: colors.textMuted, fontSize: 12 },
    desabilitado: { opacity: 0.5 },
    apoioTexto: { flexShrink: 1, color: colors.text, fontSize: 14, fontWeight: "600" },
    outros: { alignSelf: "center", minHeight: 36, justifyContent: "center" },
    voz: { flexDirection: "row", alignItems: "center", paddingHorizontal: 20, gap: 8 },
    vozTexto: { flex: 1, color: colors.textMuted, fontSize: 13 },
    vazio: { color: colors.textMuted, fontSize: font.size.md, lineHeight: 21, textAlign: "left", marginTop: 16 },
    linha: { maxWidth: "85%", gap: 2 },
    linhaMeu: { alignSelf: "flex-end", alignItems: "flex-end" },
    linhaOutro: { alignSelf: "flex-start", alignItems: "flex-start" },
    rotulo: { color: colors.textMuted, fontSize: font.size.sm, fontWeight: "600" },
    bolha: { borderRadius: radius.lg, paddingHorizontal: 14, paddingVertical: 10 },
    bolhaMeu: { backgroundColor: colors.brandMid },
    bolhaOutro: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
    txtMeu: { color: "#fff", fontSize: font.size.md, lineHeight: 21 },
    txtOutro: { color: colors.text, fontSize: font.size.md, lineHeight: 21 },
    linkBolha: { color: colors.brandMid, textDecorationLine: "underline" },
    linkMeu: { color: "#fff", textDecorationLine: "underline" },
    digitando: { color: colors.textMuted, fontSize: font.size.sm, fontStyle: "italic", marginTop: spacing.xs },
    erro: { color: colors.danger, fontSize: font.size.sm, paddingHorizontal: spacing.lg },
    compor: { flexDirection: "row", alignItems: "flex-end", gap: 2, marginHorizontal: 16, marginBottom: 10, padding: 6, borderWidth: 1, borderColor: colors.border, borderRadius: 32, backgroundColor: colors.surface },
    camposCompor: { flex: 1, flexDirection: 'row', alignItems: 'flex-end' },
    camposDuranteAudio: { position: 'absolute', left: 6, right: 56, bottom: 6, opacity: 0 },
    input: {
      flex: 1, minWidth: 0, minHeight: 48,
      paddingHorizontal: 4, paddingVertical: 13, color: colors.text, fontSize: font.size.md, maxHeight: 120,
    },
    clipe: { width: 44, height: 48, alignItems: "center", justifyContent: "center" },
    previa: { marginHorizontal: spacing.lg, marginTop: spacing.sm, width: 64, height: 64 },
    miniatura: { width: 64, height: 64, borderRadius: radius.md, backgroundColor: colors.surface },
    removerAnexo: { position: "absolute", top: -6, right: -6, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.danger, alignItems: "center", justifyContent: "center" },
    foto: { width: 220, aspectRatio: 4 / 3, borderRadius: radius.md, backgroundColor: colors.surface },
    subindo: { color: "#fff", fontSize: font.size.sm, marginTop: 4, opacity: 0.85 },
    enviar: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.brandMid, alignItems: "center", justifyContent: "center" },
  });
