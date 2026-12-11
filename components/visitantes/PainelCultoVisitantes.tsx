// Visitantes de hoje por culto: quantos vieram, quantos já pegaram a caneca e
// quantos faltam (07/12/2026 · pedido do Marcos). O voluntário acompanha a
// lista no momento de visitantes, marca a entrega pelo nome ou lê o QR.
// A lista e os números vêm prontos do ERP (`GET /voluntarios/visitantes/culto`);
// quem decide se a entrega vale é o servidor.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Text } from '@/components/ui/Typography';
import { useColors } from '@/contexts/ThemeContext';
import { useT } from '@/lib/i18n';
import { visitantes } from '@/lib/visitantes';
import { hojeBRT } from '@/lib/dataBRT';
import { ROTULO_STATUS, filtrarPessoasCulto, type EntregaDoDia, type PessoaCulto } from '@/lib/visitantesCulto';
import type { ErroApi } from '@/lib/api';
import type { Palette } from '@/constants/theme';
import { LeitorQrVisitante } from './LeitorQrVisitante';

type Confirmou = Promise<boolean>;
type Confirmar = (o: { titulo: string; mensagem: string; acao: string }) => Confirmou;
const ATUALIZA_MS = 60000;

export function PainelCultoVisitantes({ ativo, confirmar }: { ativo: boolean; confirmar: Confirmar }) {
  const c = useColors(), t = useT();
  const s = useMemo(() => styles(c), [c]);
  const [dados, setDados] = useState<EntregaDoDia | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState(''), [aviso, setAviso] = useState('');
  const [leitor, setLeitor] = useState(false);
  const [busca, setBusca] = useState('');
  const geracao = useRef(0), trava = useRef(false);

  const carregar = useCallback(async () => {
    const g = ++geracao.current;
    setCarregando(true);
    try {
      const r = await visitantes.porCulto(hojeBRT());
      if (g === geracao.current) { setDados(r); setErro(''); }
    } catch (e) {
      // Erro nunca vira lista vazia: a lista anterior some e o aviso aparece.
      if (g === geracao.current) { setDados(null); setErro(e instanceof Error ? e.message : t('Não foi possível carregar os visitantes.')); }
    } finally {
      if (g === geracao.current) setCarregando(false);
    }
  }, [t]);

  useEffect(() => {
    if (!ativo) { geracao.current++; return; }
    void carregar();
    const id = setInterval(() => { if (!trava.current) void carregar(); }, ATUALIZA_MS);
    return () => { clearInterval(id); geracao.current++; };
  }, [ativo, carregar]);

  async function registrar(codigo: string, nomeEsperado?: string) {
    if (trava.current) return;
    trava.current = true; setOcupado(true); setErro(''); setAviso('');
    try {
      const r = await visitantes.entregar(codigo);
      if (!r.resgatado_agora || r.visita?.voucher_status !== 'resgatado') throw new Error(t('Não foi possível confirmar. Atualize a lista antes de entregar.'));
      setAviso(`${r.visita.nome || nomeEsperado || ''}: ${t('entrega registrada.')}`);
    } catch (e) {
      const err = e as ErroApi;
      if (err?.status === 409) {
        const nome = (err.corpo?.visita as { nome?: string } | undefined)?.nome || nomeEsperado || '';
        setErro(`${nome}: ${t('esta caneca já tinha sido entregue. Não faça outra entrega.')}`);
      } else setErro(e instanceof Error ? e.message : t('Não foi possível concluir.'));
    } finally {
      trava.current = false; setOcupado(false);
      await carregar();
    }
  }

  async function marcar(p: PessoaCulto) {
    if (!p.codigo || trava.current) return;
    const ok = await confirmar({ titulo: t('Confirmar entrega?'), mensagem: p.nome + '\n' + t('Confira o nome com a pessoa antes de entregar a caneca.'), acao: t('Entregou') });
    if (ok) await registrar(p.codigo, p.nome);
  }

  const numero = (valor: number, rotulo: string, cor?: string) => (
    <View style={s.numero}><Text style={[s.numeroValor, cor ? { color: cor } : null]}>{valor}</Text><Text style={s.numeroRotulo} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{rotulo}</Text></View>
  );
  const botao = (label: string, onPress: () => void, secundario = false) => (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: ocupado }} disabled={ocupado} onPress={onPress} style={[s.button, secundario ? s.secondary : s.primary, ocupado && s.disabled]}>
      <Text style={[s.buttonText, { color: secundario ? c.text : '#fff' }]}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={s.wrap}>
      <View style={s.card}>
        <Text style={s.subtitle}>{t('Visitantes de hoje')}</Text>
        {dados && <View style={s.numeros}>
          {numero(dados.totais.total, t('vieram'))}
          {numero(dados.totais.receberam, t('receberam'), c.success)}
          {numero(dados.totais.faltam, t('faltam'), dados.totais.faltam > 0 ? c.danger : undefined)}
        </View>}
        <View style={s.acoes}>
          {botao(t('Ler QR code'), () => { setErro(''); setAviso(''); setLeitor(true); })}
          {botao(t('Atualizar'), () => void carregar(), true)}
        </View>
        <TextInput accessibilityLabel={t('Buscar por nome ou código')} placeholder={t('Buscar por nome ou código')} placeholderTextColor={c.textMuted} value={busca} onChangeText={setBusca} autoCapitalize="none" autoCorrect={false} returnKeyType="search" style={s.busca} />
        <Text style={s.body}>{t('A lista se atualiza sozinha a cada minuto.')}</Text>
      </View>

      {(carregando || ocupado) && <ActivityIndicator accessibilityLabel={t('Aguarde')} color={c.primary} />}
      {!!erro && <Text accessibilityRole="alert" style={s.error}>{erro}</Text>}
      {!!aviso && <Text accessibilityRole="alert" style={s.success}>{aviso}</Text>}

      {dados && dados.cultos.length === 0 && <Text style={s.body}>{t('Nenhum visitante registrado hoje até agora.')}</Text>}
      {dados?.cultos.map((culto) => { const pessoas = filtrarPessoasCulto(culto.pessoas, busca); return (
        <View key={culto.culto_id || 'sem'} style={s.card}>
          <Text style={s.subtitle}>{culto.nome}</Text>
          <View style={s.numeros}>
            {numero(culto.total, t('vieram'))}
            {numero(culto.receberam, t('receberam'), c.success)}
            {numero(culto.faltam, t('faltam'), culto.faltam > 0 ? c.danger : undefined)}
          </View>
          {culto.ja_tinham > 0 && <Text style={s.body}>{culto.ja_tinham} {t('já tinham recebido em outra visita.')}</Text>}
          {!!busca.trim() && pessoas.length === 0 && <Text style={s.body}>{t('Nenhum visitante encontrado.')}</Text>}
          {pessoas.map((p) => (
            <View key={p.id} style={s.pessoa}>
              <View style={s.pessoaTexto}>
                <Text style={s.nome}>{p.nome}</Text>
                <Text style={[s.status, p.status === 'pendente' ? { color: c.danger } : p.status === 'recebeu' ? { color: c.success } : null]}>
                  {t(ROTULO_STATUS[p.status])}{p.status === 'recebeu' && p.recebido_por ? ` · ${p.recebido_por}` : ''}
                </Text>
              </View>
              {p.status === 'pendente' && p.codigo && (
                <Pressable accessibilityRole="button" accessibilityLabel={`${t('Entregou')}: ${p.nome}`} disabled={ocupado} onPress={() => void marcar(p)} style={[s.entregou, ocupado && s.disabled]}>
                  <Text style={s.entregouTexto}>{t('Entregou')}</Text>
                </Pressable>
              )}
            </View>
          ))}
        </View>
      ); })}

      <LeitorQrVisitante aberto={leitor} onFechar={() => setLeitor(false)} onLido={(codigo) => { setLeitor(false); void registrar(codigo); }} />
    </View>
  );
}

const styles = (c: Palette) => StyleSheet.create({
  wrap: { gap: 18 },
  card: { backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 18, padding: 20, gap: 14 },
  subtitle: { fontSize: 20, fontWeight: '600', color: c.text },
  body: { fontSize: 15, lineHeight: 22, color: c.textMuted },
  numeros: { flexDirection: 'row', gap: 10 },
  numero: { flex: 1, backgroundColor: c.background, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  numeroValor: { fontSize: 30, fontWeight: '700', color: c.text },
  numeroRotulo: { fontSize: 14, color: c.textMuted },
  acoes: { flexDirection: 'row', gap: 12 },
  button: { flex: 1, minHeight: 52, borderRadius: 12, padding: 14, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: c.primary },
  secondary: { backgroundColor: c.surfaceAlt, borderWidth: 1, borderColor: c.border },
  buttonText: { fontSize: 16, fontWeight: '600' },
  disabled: { opacity: 0.45 },
  error: { fontSize: 16, lineHeight: 24, color: c.danger },
  success: { fontSize: 17, lineHeight: 24, color: c.success, fontWeight: '600' },
  busca: { minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: c.border, backgroundColor: c.background, paddingHorizontal: 14, fontSize: 16, color: c.text },
  pessoa: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 12, borderTopWidth: 1, borderColor: c.border },
  pessoaTexto: { flex: 1, gap: 2 },
  nome: { fontSize: 17, fontWeight: '600', color: c.text },
  status: { fontSize: 14, color: c.textMuted },
  entregou: { minHeight: 44, borderRadius: 10, paddingHorizontal: 16, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' },
  entregouTexto: { fontSize: 15, fontWeight: '600', color: '#fff' },
});
