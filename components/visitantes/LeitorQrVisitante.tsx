// Leitor do QR do visitante (07/12/2026 · pedido do Marcos).
//
// O visitante mostra o QR no celular; o voluntário aponta a câmera e a entrega
// da caneca é registrada na hora (quem decide é o servidor, que recusa código
// já usado com 409).
//
// ⚠️⚠️ OTA × módulo nativo: expo-camera entrou no app nesta mudança. Binário
// da loja anterior a ela NÃO tem o módulo, e este código chega a ele por OTA
// (runtime 1.0.0 em todos). Por isso a câmera é lida com
// `requireOptionalNativeModule` e o `require` acontece DENTRO da guarda, como
// em lib/conviteNatalAcoes.ts: import no topo derrubaria o app na abertura.
// Sem o módulo, a tela diz para atualizar o app e o código continua valendo.
import React, { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { Text } from '@/components/ui/Typography';
import { useT } from '@/lib/i18n';
import { codigoDoQr, pedirPermissaoCamera } from '@/lib/visitantesCulto';

type LeituraQr = { data: string };
type PropsCamera = {
  style?: object;
  facing?: 'back' | 'front';
  barcodeScannerSettings?: { barcodeTypes: string[] };
  onBarcodeScanned?: (r: LeituraQr) => void;
};
// ⚠️ No expo-camera 17 o pedido de permissão NÃO é export de topo: mora em `Camera`.
// Chamar `modulo.requestCameraPermissionsAsync()` dava "undefined is not a function"
// dentro do useEffect e caía no ErrorBoundary ("Algo deu errado") no iOS 1.0.8 (09/12/2026).
type ModuloCamera = {
  CameraView: React.ComponentType<PropsCamera>;
  Camera: { requestCameraPermissionsAsync(): Promise<{ granted: boolean; canAskAgain?: boolean }> };
};


export function cameraDisponivel(): boolean {
  return Platform.OS !== 'web' && !!requireOptionalNativeModule('ExpoCamera');
}
function moduloCamera(): ModuloCamera | null {
  if (!cameraDisponivel()) return null;
  return require('expo-camera') as ModuloCamera;
}

type Props = { aberto: boolean; onLido: (codigo: string) => void; onFechar: () => void };

export function LeitorQrVisitante({ aberto, onLido, onFechar }: Props) {
  const t = useT();
  const [estado, setEstado] = useState<'pedindo' | 'negado' | 'pronto' | 'sem_camera'>('pedindo');
  const [aviso, setAviso] = useState('');
  const lido = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mod = aberto ? moduloCamera() : null;

  useEffect(() => {
    if (!aberto) return;
    lido.current = false; setAviso('');
    const m = moduloCamera();
    if (!m) { setEstado('sem_camera'); return; }
    let vivo = true; setEstado('pedindo');
    pedirPermissaoCamera(m)
      .then((p) => { if (vivo) setEstado(p.granted ? 'pronto' : 'negado'); })
      .catch(() => { if (vivo) setEstado('negado'); });
    return () => { vivo = false; if (timer.current) clearTimeout(timer.current); };
  }, [aberto]);

  function aoLer(r: LeituraQr) {
    if (lido.current) return;
    lido.current = true;
    const codigo = codigoDoQr(r?.data || '');
    if (codigo) { onLido(codigo); return; }
    // QR que não é de visitante: avisa e volta a ler depois de um instante.
    setAviso(t('Este QR code não é de visitante.'));
    timer.current = setTimeout(() => { lido.current = false; setAviso(''); }, 1800);
  }

  const CameraView = mod?.CameraView;
  return (
    <Modal visible={aberto} animationType="slide" onRequestClose={onFechar} presentationStyle="fullScreen">
      <View style={s.fundo}>
        {estado === 'pronto' && CameraView ? (
          <CameraView style={StyleSheet.absoluteFillObject} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={aoLer} />
        ) : null}
        <View style={s.topo}>
          <Text style={s.titulo}>{t('Ler QR code do visitante')}</Text>
          <Text style={s.texto}>
            {estado === 'pronto' ? t('Aponte a câmera para o QR code no celular do visitante. A entrega é registrada assim que o código for lido.')
              : estado === 'pedindo' ? t('Abrindo a câmera…')
                : estado === 'negado' ? t('Sem permissão para usar a câmera. Libere a câmera para o CBRio nos ajustes do celular ou digite o código.')
                  : t('Para ler QR code, atualize o aplicativo na loja. Enquanto isso, digite o código ou busque pelo nome.')}
          </Text>
        </View>
        {estado === 'pronto' ? <View style={s.mira} pointerEvents="none" /> : null}
        {!!aviso && <Text accessibilityRole="alert" style={s.aviso}>{aviso}</Text>}
        <Pressable accessibilityRole="button" onPress={onFechar} style={s.fechar}>
          <Text style={s.fecharTexto}>{t('Fechar')}</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  fundo: { flex: 1, backgroundColor: '#000', justifyContent: 'space-between', paddingTop: 64, paddingBottom: 48, paddingHorizontal: 24 },
  topo: { gap: 10, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 14, padding: 16 },
  titulo: { fontSize: 22, fontWeight: '700', color: '#fff' },
  texto: { fontSize: 16, lineHeight: 23, color: '#fff' },
  mira: { alignSelf: 'center', width: 240, height: 240, borderWidth: 3, borderColor: '#fff', borderRadius: 20 },
  aviso: { alignSelf: 'center', fontSize: 16, fontWeight: '600', color: '#fff', backgroundColor: 'rgba(220,38,38,0.9)', borderRadius: 10, paddingVertical: 8, paddingHorizontal: 14 },
  fechar: { minHeight: 52, borderRadius: 12, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  fecharTexto: { fontSize: 17, fontWeight: '600', color: '#000' },
});
