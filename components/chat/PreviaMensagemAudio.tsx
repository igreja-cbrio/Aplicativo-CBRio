import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '@/components/ui/Typography';
import { useColors } from '@/contexts/ThemeContext';
import { useT } from '@/lib/i18n';
import { PreviaAudio } from './GravadorMensagem';

type Props = {
  uri: string; bloqueado: boolean; enviando: boolean; falhou: boolean;
  descartar: () => void; regravar: () => void; enviar: () => void;
};

export function PreviaMensagemAudio(p: Props) {
  const c = useColors(), t = useT();
  return <View style={[s.cartao, { borderColor: c.border, backgroundColor: c.surface }]}>
    <View style={s.cabecalho}>
      <Text style={[s.legenda, { color: c.textMuted }]}>{t('Ouça antes de enviar')}</Text>
      <Pressable disabled={p.bloqueado} accessibilityRole="button" accessibilityLabel={t('Gravar novamente')}
        onPress={p.regravar} style={s.regravar}>
        <Ionicons name="refresh-outline" size={17} color={c.brandMid} />
        <Text style={[s.legenda, { color: c.brandMid }]}>{t('Gravar novamente')}</Text>
      </Pressable>
    </View>
    <View style={s.linha}>
      <Pressable disabled={p.bloqueado} accessibilityRole="button" accessibilityLabel={t('Descartar áudio')}
        onPress={p.descartar} style={s.descartar}>
        <Ionicons name="trash-outline" size={22} color={c.textMuted} />
      </Pressable>
      <PreviaAudio uri={p.uri} busy={p.bloqueado} />
      <Pressable style={[s.enviar, { backgroundColor: c.brandMid, opacity: p.bloqueado ? 0.4 : 1 }]} disabled={p.bloqueado}
        accessibilityRole="button" accessibilityLabel={p.falhou ? t('Reenviar áudio') : t('Enviar áudio')}
        onPress={p.enviar}>
        {p.enviando ? <ActivityIndicator color="#fff" /> : <Ionicons name="send" size={21} color="#fff" />}
      </Pressable>
    </View>
  </View>;
}

const s = StyleSheet.create({
  cartao: { marginHorizontal: 16, marginBottom: 10, padding: 8, borderRadius: 24, borderWidth: 1 },
  cabecalho: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', paddingHorizontal: 8 },
  legenda: { fontSize: 12 },
  regravar: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  descartar: { width: 44, height: 48, alignItems: 'center', justifyContent: 'center' },
  enviar: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
