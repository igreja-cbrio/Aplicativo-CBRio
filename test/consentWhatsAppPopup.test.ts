import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { beforeEach, afterEach, it, expect, vi } from 'vitest';

// O aviso de aceite do WhatsApp NUNCA pode ficar sem saída.
// De 30/11 a 01/12/2026 ele cobriu a tela de cadastro de quem ainda não tinha
// cadastro ligado: salvar dava erro e o iPhone não fecha modal por fora.
// 16 pessoas ficaram presas. Estes testes seguram as três travas do componente.

const m = vi.hoisted(() => ({
  get: vi.fn(), post: vi.fn(), reload: vi.fn(),
  membro: null as null | { membroId: string | null },
}));
vi.mock('react-native', () => ({
  View: 'View', Pressable: 'Pressable', ActivityIndicator: 'ActivityIndicator', Modal: 'Modal',
  StyleSheet: { create: (s: any) => s },
}));
vi.mock('@/components/ui/Typography', () => ({ Text: 'Text' }));
vi.mock('@/contexts/ThemeContext', () => ({ useColors: () => ({}) }));
vi.mock('@/constants/theme', () => ({
  font: { size: { sm: 12, md: 14, lg: 18 } }, radius: { lg: 16, full: 999 },
  spacing: { xs: 4, sm: 8, md: 16, lg: 24 },
}));
vi.mock('@/lib/i18n', () => ({ useT: () => (s: string) => s }));
vi.mock('@/lib/api', () => ({ apiGet: m.get, apiPost: m.post }));
vi.mock('@/contexts/MembroContext', () => ({ useMembro: () => ({ membro: m.membro, reload: m.reload }) }));

import { ConsentWhatsAppPopup } from '../components/ConsentWhatsAppPopup';

let tree: ReactTestRenderer | undefined;
const nuncaRespondeu = { optin: false, optin_em: null };

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  m.membro = { membroId: 'membro-1' };
  m.get.mockImplementation((p: string) =>
    Promise.resolve(p === '/app/whatsapp-optin' ? nuncaRespondeu : { aviso_optin: 'Texto do aceite' }));
  m.post.mockResolvedValue({ ok: true });
});
afterEach(async () => { if (tree) await act(async () => tree!.unmount()); tree = undefined; });

async function montar() { await act(async () => { tree = create(React.createElement(ConsentWhatsAppPopup)); }); }
const aberto = () => tree!.root.findAllByType('Modal' as any).length === 1;
const botao = (rotulo: string) => tree!.root.findAllByProps({ accessibilityLabel: rotulo });
async function tocar(rotulo: string) { await act(async () => { await botao(rotulo)[0].props.onPress(); }); }

it('pergunta a quem tem cadastro ligado e nunca respondeu', async () => {
  await montar();
  expect(aberto()).toBe(true);
  await tocar('Aceito');
  expect(m.post).toHaveBeenCalledWith('/app/whatsapp-optin', { optin: true });
  expect(aberto()).toBe(false);
});

it('conta sem cadastro ligado não vê o aviso nem consulta o servidor', async () => {
  m.membro = { membroId: null };
  await montar();
  expect(aberto()).toBe(false);
  expect(m.get).not.toHaveBeenCalled();
});

it('membro ainda carregando não abre o aviso', async () => {
  m.membro = null;
  await montar();
  expect(aberto()).toBe(false);
  expect(m.get).not.toHaveBeenCalled();
});

it('servidor dizendo sem_cadastro esconde o aviso, mesmo sem a sentinela', async () => {
  m.get.mockResolvedValue({ optin: false, optin_em: null, sem_cadastro: true });
  await montar();
  expect(aberto()).toBe(false);
});

it('se salvar falha, aparece "Agora não", que fecha sem gravar', async () => {
  m.post.mockRejectedValue(new Error('400'));
  await montar();
  expect(botao('Agora não')).toHaveLength(0);
  await tocar('Não autorizo');
  expect(aberto()).toBe(true);
  expect(botao('Agora não')).toHaveLength(1);
  await tocar('Agora não');
  expect(aberto()).toBe(false);
  expect(m.post).toHaveBeenCalledTimes(1);
});

it('falha na leitura não abre o aviso', async () => {
  m.get.mockRejectedValue(new Error('rede'));
  await montar();
  expect(aberto()).toBe(false);
});
