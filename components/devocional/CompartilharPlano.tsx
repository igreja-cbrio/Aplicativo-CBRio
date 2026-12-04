import React, { useRef, useState } from 'react';
import { Alert, Image, Linking, Modal, Pressable, ScrollView, Share, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Sharing from 'expo-sharing';
import * as Clipboard from 'expo-clipboard';
import * as FileSystem from 'expo-file-system/legacy';
import { Text } from '@/components/ui/Typography';
import { Button } from '@/components/ui/Button';
import { useColors } from '@/contexts/ThemeContext';
import { useT } from '@/lib/i18n';
import { apiGet } from '@/lib/api';
import { validarConvitePlano, textoConvitePlano, type ConvitePlano } from '@/lib/devocionalPlanoLink';
import { gerarImagemPlano } from '@/lib/devocionalPlanoImagem';

export function CompartilharPlano({ planoId }: { planoId: string }) {
  const c = useColors(), t = useT();
  const [aberto, setAberto] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [imagem, setImagem] = useState<string | null>(null);
  const [convite, setConvite] = useState<ConvitePlano | null>(null);
  const [copiado, setCopiado] = useState(false);
  const lock = useRef(false);
  async function executar(tipo: string, acao: { (): Promise<void> }) {
    if (lock.current) return;
    lock.current = true; setBusy(tipo);
    try { await acao(); }
    catch { Alert.alert(t("Não foi possível compartilhar"), t("Tente novamente em instantes.")); }
    finally { lock.current = false; setBusy(null); }
  }
  async function dados() {
    return validarConvitePlano(await apiGet<ConvitePlano>(`/public/devocional/planos/${encodeURIComponent(planoId)}`, { auth: false }), planoId);
  }
  function fechar() {
    if (lock.current) return;
    setAberto(false); setCopiado(false); setConvite(null);
    if (imagem) void FileSystem.deleteAsync(imagem, { idempotent: true }).catch(() => {});
    setImagem(null);
  }
  return <>
    <Pressable onPress={() => setAberto(true)} accessibilityRole="button" accessibilityLabel={t("Compartilhar plano completo")}
      style={({ pressed }) => ({ flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', padding: 14, minHeight: 48, opacity: pressed ? .65 : 1 })}>
      <Ionicons name="share-outline" size={19} color={c.primary} /><Text style={{ color: c.primary, fontWeight: '700' }}>{t("Compartilhar plano")}</Text>
    </Pressable>
    <Modal visible={aberto} animationType="slide" onRequestClose={fechar}>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
        <ScrollView contentContainerStyle={{ padding: 24, gap: 16 }}>
          <Text accessibilityRole="header" style={{ color: c.text, fontSize: 26, fontWeight: '800' }}>{t("Compartilhar plano completo")}</Text>
          <Text style={{ color: c.textMuted, lineHeight: 23 }}>{t("Convide alguém para acompanhar todas as leituras deste plano.")}</Text>
          <Button title={t("WhatsApp")} disabled={!!busy} loading={busy === 'whatsapp'} onPress={() => executar('whatsapp', async () => {
            const d = await dados();
            const message = textoConvitePlano(d);
            try { await Linking.openURL(`whatsapp://send?text=${encodeURIComponent(message)}`); }
            catch { await Share.share({ message }); }
          })} />
          <Button title={t("Outros aplicativos")} variant="ghost" disabled={!!busy} loading={busy === 'outros'} onPress={() => executar('outros', async () => {
            const d = await dados(); await Share.share({ message: textoConvitePlano(d) });
          })} />
          <Button title={t("Criar imagem para Stories")} variant="ghost" disabled={!!busy} loading={busy === 'imagem'} onPress={() => executar('imagem', async () => {
            const d = await dados(); const nova = await gerarImagemPlano(d);
            if (imagem) void FileSystem.deleteAsync(imagem, { idempotent: true }).catch(() => {});
            setConvite(d); setImagem(nova); setCopiado(false);
          })} />
          {imagem && convite && <>
            <Text style={{ color: c.textMuted, lineHeight: 22 }}>{t("No Instagram, adicione a figurinha Link e cole o endereço do plano. A imagem sozinha não tem um link clicável.")}</Text>
            <Image accessibilityLabel={t("Prévia do convite do plano")} source={{ uri: imagem }} resizeMode="contain" style={{ width: '100%', aspectRatio: 9 / 16, borderRadius: 18 }} />
            <Button title={t("Copiar link e compartilhar imagem")} disabled={!!busy} loading={busy === 'story'} onPress={() => executar('story', async () => {
              if (!await Sharing.isAvailableAsync()) throw new Error('Compartilhamento indisponível');
              await Clipboard.setStringAsync(convite.url); setCopiado(true);
              await Sharing.shareAsync(imagem, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: t("Compartilhar plano") });
            })} />
          </>}
          <Button title={t("Copiar link do plano")} variant="ghost" disabled={!!busy} loading={busy === 'copiar'} onPress={() => executar('copiar', async () => {
            const d = await dados(); await Clipboard.setStringAsync(d.url); setCopiado(true);
          })} />
          {copiado && <Text accessibilityLiveRegion="polite" style={{ color: c.primary }}>{t("Link copiado!")}</Text>}
          <Button title={t("Fechar")} variant="ghost" disabled={!!busy} onPress={fechar} />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  </>;
}
