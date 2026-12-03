import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, AppState, Pressable, StyleSheet, View } from 'react-native';
import { temAudioNativo, carregarAudio } from '@/lib/audioNativo';
import { useFocusEffect } from 'expo-router';
import { File } from 'expo-file-system';
import Svg, { Path, Rect } from 'react-native-svg';
import { Text } from '@/components/ui/Typography';
import { useColors } from '@/contexts/ThemeContext';
import { useT } from '@/lib/i18n';
import type { ArquivoImagem } from '@/lib/escolherImagem';

function tempo(segundos: number) {
  const s = Number.isFinite(segundos) ? Math.max(0, Math.floor(segundos)) : 0;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

let gravacaoEmUso = false;
const disponivel = temAudioNativo;
const emEnvio = new Map<string, number>(), apagarDepois = new Set<string>();
export function reterAudio(uri: string) { emEnvio.set(uri, (emEnvio.get(uri) || 0) + 1); return () => { const n = (emEnvio.get(uri) || 1) - 1; if (n) emEnvio.set(uri, n); else { emEnvio.delete(uri); if (apagarDepois.delete(uri)) apagarAudio(uri); } }; }
export function apagarAudio(uri: string) { if (emEnvio.has(uri)) { apagarDepois.add(uri); return; } try { const f = new File(uri); if (f.exists) f.delete(); } catch { /* Arquivo temporário já removido. */ } }
function IconeMicrofone({ parar = false }: { parar?: boolean }) {
  return <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
    {parar ? <Rect x={6} y={6} width={12} height={12} rx={2} fill="#fff" /> : <>
      <Rect x={9} y={2.5} width={6} height={12} rx={3} stroke="#fff" strokeWidth={1.7} />
      <Path d="M5.5 10.5v1.5a6.5 6.5 0 0 0 13 0v-1.5M12 18.5v3M8.5 21.5h7" stroke="#fff" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
    </>}
  </Svg>;
}
type Props = { disabled: boolean; iniciar: () => void; ativo: (v: boolean) => void; pronto: (a: ArquivoImagem) => void; erro: (s: string) => void };
export function GravadorMensagem(p: Props) {
  const c = useColors(), t = useT();
  if (disponivel) return <GravadorNativo {...p} />;
  return <Pressable disabled={p.disabled} accessibilityRole="button" accessibilityLabel={t('Gravar áudio')}
    onPress={() => p.erro(t('Atualize o app na loja para gravar mensagens de áudio.'))}
    style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: c.brandMid, alignItems: 'center', justifyContent: 'center' }}>
    <IconeMicrofone />
  </Pressable>;
}
function GravadorNativo(p: Props) {
  // O entrypoint exige módulo nativo. Só carregar após a guarda acima:
  // os binários antigos continuam recebendo OTA no runtime 1.0.0.
  const A = carregarAudio();
  const recorder = A.useAudioRecorder({ ...A.RecordingPresets.HIGH_QUALITY, sampleRate: 24000, numberOfChannels: 1, bitRate: 64000 }, evento => {
    if (evento.hasError) { if (alive.current) props.current.erro(t('A gravação foi interrompida. Grave novamente.')); void terminar(false, evento.isFinished); }
    else if (evento.isFinished) void terminar(true, true);
  });
  const status = A.useAudioRecorderState(recorder, 200);
  const c = useColors(), t = useT(), props = useRef(p); props.current = p;
  const alive = useRef(true), sessao = useRef<{ cancelada: boolean; preparada: boolean; parando: boolean; inicio: number; uri: string | null } | null>(null);
  const [fase, setFase] = useState<'parado' | 'preparando' | 'gravando' | 'parando'>('parado');
  const [leitorDeTela, setLeitorDeTela] = useState(false);
  useEffect(() => {
    let vigente = true;
    AccessibilityInfo.isScreenReaderEnabled().then(v => { if (vigente) setLeitorDeTela(v); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setLeitorDeTela);
    return () => { vigente = false; sub.remove(); };
  }, []);
  function soltar() {
    const s = sessao.current;
    if (!s) return;
    // Soltou durante a permissão/preparo: não começar a gravar depois que o
    // dedo já saiu. O preparo pendente termina e faz a própria limpeza.
    void terminar(s.preparada && s.inicio > 0);
  }
  async function terminar(enviar: boolean, encerrada = false) {
    const s = sessao.current;
    if (!s) return;
    if (!enviar) s.cancelada = true;
    if (s.parando) return;
    if (!s.preparada) return; // Quem aguarda permissão/preparo fará a limpeza.
    s.parando = true;
    if (alive.current) setFase('parando');
    let uri: string | null = s.uri, entregue = false;
    try {
      if (!encerrada) await recorder.stop(); uri = recorder.uri;
      await A.setAudioModeAsync({ allowsRecording: false });
      if (!alive.current || s.cancelada || props.current.disabled) return;
      if (!uri || Date.now() - s.inicio < 600) throw new Error(t('Grave por pelo menos um segundo.'));
      if (new File(uri).size > 1024 * 1024) throw new Error(t('Áudio muito grande. Grave uma mensagem mais curta.'));
      props.current.ativo(false); // A prévia desmonta o gravador; limpar estado ANTES do callback.
      props.current.pronto({ uri, name: `audio-${Date.now()}.m4a`, type: 'audio/mp4' }); entregue = true;
    } catch (e) { if (alive.current && !s.cancelada) props.current.erro(e instanceof Error ? e.message : t('Não foi possível gravar o áudio.')); }
    finally {
      await A.setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      if (!entregue && uri) apagarAudio(uri);
      if (sessao.current === s) sessao.current = null;
      gravacaoEmUso = false;
      if (alive.current) { setFase('parado'); props.current.ativo(false); }
    }
  }
  async function iniciar() {
    if (sessao.current || props.current.disabled) return;
    if (gravacaoEmUso) { props.current.erro(t('Aguarde a gravação anterior terminar.')); return; }
    gravacaoEmUso = true;
    const s = { cancelada: false, preparada: false, parando: false, inicio: 0, uri: null as string | null }; sessao.current = s;
    setFase('preparando'); props.current.iniciar(); props.current.ativo(true);
    try {
      const perm = await A.requestRecordingPermissionsAsync();
      if (s.cancelada || !alive.current) return;
      if (!perm.granted) throw new Error(t('Permita o acesso ao microfone nos ajustes do celular.'));
      await A.setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true, shouldPlayInBackground: false });
      if (s.cancelada || !alive.current) return;
      await recorder.prepareToRecordAsync(); s.preparada = true; s.uri = recorder.uri;
      if (s.cancelada || !alive.current) { await terminar(false); return; }
      s.inicio = Date.now(); recorder.record({ forDuration: 120 }); setFase('gravando');
    } catch (e) {
      if (alive.current && !s.cancelada) props.current.erro(e instanceof Error ? e.message : t('Não foi possível gravar o áudio.'));
      s.cancelada = true;
    } finally {
      if (!s.preparada) {
        await A.setAudioModeAsync({ allowsRecording: false }).catch(() => {});
        gravacaoEmUso = false;
        if (sessao.current === s) sessao.current = null;
        if (alive.current) { setFase('parado'); props.current.ativo(false); }
      } else if (s.cancelada) await terminar(false);
    }
  }
  useEffect(() => {
    alive.current = true;
    const sub = AppState.addEventListener('change', state => { if (state === 'background') void terminar(false); });
    return () => { alive.current = false; if (sessao.current) sessao.current.cancelada = true; void terminar(false); sub.remove(); };
  }, []);
  useFocusEffect(useCallback(() => () => { void terminar(false); }, []));
  useEffect(() => { if (p.disabled) void terminar(false); }, [p.disabled]);
  useEffect(() => { if (fase === 'gravando' && status.durationMillis >= 119500) void terminar(true); }, [fase, status.durationMillis]);
  const ocupado = fase === 'preparando' || fase === 'parando';
  return <View style={[estilos.gravador, fase !== 'parado' && estilos.expandido]}>
    {fase !== 'parado' ? <View style={estilos.gravacao}>
      <View style={[estilos.ponto, { backgroundColor: c.danger }]} />
      <View style={estilos.informacao}>
        <Text style={[estilos.tempo, { color: c.text }]}>{tempo(status.durationMillis / 1000)}</Text>
        <Text style={[estilos.legenda, { color: c.textMuted }]}>{ocupado ? t('Preparando áudio…') : leitorDeTela ? t('Toque para parar') : t('Solte para ouvir')}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Cancelar gravação')} onPress={() => void terminar(false)} style={estilos.controle}>
        <Svg width={22} height={22} viewBox="0 0 24 24" fill="none"><Path d="M6 6l12 12M18 6L6 18" stroke={c.textMuted} strokeWidth={1.8} strokeLinecap="round" /></Svg>
      </Pressable>
    </View> : null}
    <Pressable disabled={p.disabled} accessibilityRole="button" accessibilityLabel={fase === 'gravando' ? t('Parar gravação') : t('Gravar áudio')}
      accessibilityHint={leitorDeTela ? t('Toque para gravar e toque novamente para ouvir antes de enviar.') : t('Segure para gravar. Solte para ouvir antes de enviar.')}
      onPressIn={() => { if (!leitorDeTela) void iniciar(); }}
      onPressOut={() => { if (!leitorDeTela) soltar(); }}
      onPress={() => { if (leitorDeTela) void (fase === 'gravando' ? terminar(true) : iniciar()); }}
      style={[estilos.microfone, { backgroundColor: fase === 'gravando' ? c.danger : c.brandMid, opacity: p.disabled ? 0.4 : 1 }]}>
      {ocupado ? <ActivityIndicator color="#fff" /> : <IconeMicrofone parar={fase === 'gravando'} />}
    </Pressable>
  </View>;
}

/**
 * Pausa sem derrubar a tela. Quando a prévia desmonta (ao ENVIAR o áudio), o
 * `useAudioPlayer` do expo-audio libera o player ANTES das nossas limpezas,
 * porque foi declarado antes, e `pause()` num player liberado LANÇA
 * NativeSharedObjectNotFoundException. Erro em limpeza de efeito sobe até o
 * ErrorBoundary e a pessoa vê "Algo deu errado". Medido em 24/11/2026 na
 * telemetria (`render_crash` em PreviaNativa, iOS 1.0.5 build 53): o primeiro
 * binário do iPhone com o módulo de áudio. Todo `pause()` da prévia passa por aqui.
 */
function pausarSemQuebrar(player: { pause(): void }) {
  try { player.pause(); } catch { /* player já liberado pelo expo-audio */ }
}

export function PreviaAudio({ uri, busy }: { uri: string; busy: boolean }) {
  return disponivel ? <PreviaNativa key={uri} uri={uri} busy={busy} /> : null;
}
function PreviaNativa({ uri, busy }: { uri: string; busy: boolean }) {
  const A = carregarAudio();
  const player = A.useAudioPlayer(uri), status = A.useAudioPlayerStatus(player);
  const c = useColors(), t = useT();
  const [erro, setErro] = useState(false);
  const focada = useRef(true), vivo = useRef(true), revisao = useRef(0), ocupado = useRef(busy); ocupado.current = busy;
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; revisao.current++; }; }, []);
  useFocusEffect(useCallback(() => { focada.current = true; return () => { focada.current = false; revisao.current++; pausarSemQuebrar(player); }; }, [player]));
  useEffect(() => { if (busy) { revisao.current++; pausarSemQuebrar(player); } }, [busy, player]);
  useEffect(() => { const sub = AppState.addEventListener('change', s => { if (s !== 'active') { revisao.current++; pausarSemQuebrar(player); } }); return () => sub.remove(); }, [player]);
  const duracao = Number.isFinite(status.duration) ? status.duration : 0;
  const atual = Number.isFinite(status.currentTime) ? status.currentTime : 0;
  return <View style={estilos.previa}>
    <Pressable disabled={busy || !status.isLoaded} accessibilityRole="button" accessibilityLabel={status.playing ? t('Pausar áudio') : t('Ouvir áudio')} onPress={async () => {
    const r = ++revisao.current;
    const vigente = () => vivo.current && focada.current && revisao.current === r && !ocupado.current;
    try {
    setErro(false);
    if (status.playing) { pausarSemQuebrar(player); return; }
    await A.setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true, shouldPlayInBackground: false });
    if (!vigente()) return;
    if (status.didJustFinish || (duracao > 0 && atual >= duracao)) await player.seekTo(0);
    if (vigente()) player.play();
    } catch { if (vigente()) setErro(true); }
  }} style={[estilos.controle, { opacity: busy ? 0.4 : 1 }]}>
    {!status.isLoaded ? <ActivityIndicator color={c.brandMid} /> : <Svg width={25} height={25} viewBox="0 0 24 24" fill={c.brandMid}>
      {status.playing ? <><Rect x={5} y={4} width={5} height={16} rx={1.5} /><Rect x={14} y={4} width={5} height={16} rx={1.5} /></> : <Path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5Z" />}
    </Svg>}
    </Pressable>
    <View style={estilos.informacao}>
      <View accessible={false} style={[estilos.trilho, { backgroundColor: c.border }]}>
        <View style={[estilos.progresso, { backgroundColor: c.brandMid, width: `${duracao > 0 ? Math.min(100, Math.max(0, atual / duracao * 100)) : 0}%` }]} />
      </View>
      <View style={estilos.tempos}>
        <Text style={[estilos.legenda, { color: c.textMuted }]}>{tempo(atual)}</Text>
        <Text style={[estilos.legenda, { color: c.textMuted }]}>{tempo(duracao)}</Text>
      </View>
      {erro ? <Text accessibilityRole="alert" style={[estilos.legenda, { color: c.danger }]}>{t('Não foi possível ouvir. Toque para tentar novamente.')}</Text> : null}
    </View>
  </View>;
}

const estilos = StyleSheet.create({
  gravador: { flexDirection: 'row', alignItems: 'center' },
  expandido: { flex: 1 },
  gravacao: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingLeft: 12, gap: 10 },
  ponto: { width: 8, height: 8, borderRadius: 4 },
  informacao: { flex: 1, minWidth: 0 },
  tempo: { fontSize: 17, fontVariant: ['tabular-nums'] },
  legenda: { fontSize: 12, fontVariant: ['tabular-nums'] },
  controle: { width: 44, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  microfone: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  previa: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 4 },
  trilho: { height: 4, borderRadius: 2, overflow: 'hidden', marginTop: 10 },
  progresso: { height: 4, borderRadius: 2 },
  tempos: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 5 },
});
