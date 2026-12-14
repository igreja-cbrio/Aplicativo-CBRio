import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { NextMe } from '../lib/api';
import { dataComHora } from '../lib/proximoEncontro';

const m = vi.hoisted(() => ({
  me: null as NextMe | null,
  confirmar: vi.fn(), inscrever: vi.fn(), recarregar: vi.fn(), alert: vi.fn(),
  sincronizarIlha: vi.fn(), confirmarIlha: vi.fn(),
}));
vi.mock('react-native', () => ({
  View: 'View', Pressable: 'Pressable', ActivityIndicator: 'ActivityIndicator',
  StyleSheet: { create: (styles: unknown) => styles },
  Alert: { alert: m.alert }, Linking: { openURL: vi.fn(), openSettings: vi.fn() },
}));
vi.mock('expo-router', () => ({ Stack: { Screen: 'Screen' }, useRouter: () => ({}), useFocusEffect: () => {}, useLocalSearchParams: () => ({}) }));
vi.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
vi.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView' }));
vi.mock('expo-location', () => ({}));
vi.mock('@/components/navigation/DockContent', () => ({ ScrollView: 'ScrollView' }));
vi.mock('@/components/ui/Typography', () => ({ Text: 'Text' }));
vi.mock('@/components/ui/Button', () => ({ Button: 'Button' }));
vi.mock('@/components/anim/Skeleton', () => ({ Skeleton: 'Skeleton' }));
vi.mock('@/components/next/NextGestao', () => ({ NextGestaoScreen: 'NextGestaoScreen' }));
vi.mock('@/contexts/ThemeContext', () => ({ useColors: () => ({ surface: 'white', border: 'gray', text: 'black' }) }));
vi.mock('@/lib/i18n', () => ({ useT: () => ((text: string) => text) }));
vi.mock('@/lib/fonts', () => ({ BRAND_FONT: 'Brand' }));
vi.mock('@/lib/hierarquia', () => ({ subirUmNivel: vi.fn() }));
vi.mock('@/lib/dataBRT', () => ({ hojeBRT: () => '2026-12-03' }));
vi.mock('@/lib/useNextSync', () => ({ useNextSync: () => ({ me: m.me, loading: false, erro: null, recarregar: m.recarregar }) }));
vi.mock('@/components/ui/Dialogo', () => ({ useDialogo: () => ({ confirmar: m.confirmar, Dialogo: () => null }) }));
vi.mock('@/lib/api', () => ({ inscreverNext: m.inscrever, checkinNext: vi.fn(), getNextGestao: vi.fn(), getNextPapel: vi.fn() }));

vi.mock("@/modules/next-live-activity", () => ({
  sincronizarNextLiveActivity: m.sincronizarIlha, confirmarPresencaNextLiveActivity: m.confirmarIlha,
}));

import Tela from '../app/(app)/(principal)/next';

const primeira = {
  id: 'encontro-1', turma_id: 'turma-1', titulo: 'Turma primeira', data: '2026-12-06',
  horario: '09:30', local: 'Local primeira turma', inscrito: false,
  disponivel_inscricao: true, check_in_at: null, pode_checkin_hoje: false,
};
const segunda = {
  ...primeira, id: 'encontro-2', turma_id: 'turma-2', titulo: 'Turma segunda',
  data: '2026-12-13', horario: '11:15', local: 'Av. Exemplo, 123 — Sala NEXT',
};
let tree: ReactTestRenderer | undefined;
beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  vi.resetAllMocks();
  m.me = {
    inscrito_next: false, escolha_encontro: true,
    encontros: [{ ...primeira }, { ...segunda }],
    igreja: { lat: -23, lng: -43, raio_m: 500, local: 'Local da igreja' },
  };
  m.confirmar.mockResolvedValue(true);
  m.recarregar.mockResolvedValue(undefined);
  m.inscrever.mockResolvedValue({ ok: true, evento: segunda });
});
afterEach(async () => {
  if (tree) await act(async () => tree!.unmount());
  tree = undefined;
});
async function montar() {
  await act(async () => { tree = create(React.createElement(Tela)); });
}
const botao = () => tree!.root.findByProps({ title: 'Quero participar do NEXT' });
const radios = () => tree!.root.findAllByProps({ accessibilityRole: 'radio' });
async function escolherSegunda() {
  await act(async () => { radios()[1].props.onPress(); });
}
async function enviar() {
  await act(async () => { await botao().props.onPress(); });
}
const texto = () => tree!.root.findAllByType('Text' as any).map(node => node.props.children).flat().join(' ');

it('exige escolha explícita e envia a segunda data com horário e local na confirmação', async () => {
  await montar();
  expect(botao().props.disabled).toBe(true);
  expect(radios().every(node => !node.props.accessibilityState.checked)).toBe(true);
  await enviar();
  expect(m.confirmar).not.toHaveBeenCalled();
  expect(m.inscrever).not.toHaveBeenCalled();
  await escolherSegunda();
  expect(botao().props.disabled).toBe(false);
  expect(radios()[1].props.accessibilityState.checked).toBe(true);
  await enviar();
  expect(m.confirmar).toHaveBeenCalledWith(expect.objectContaining({
    mensagem: `${dataComHora(segunda.data, segunda.horario)}\n${segunda.local}`,
  }));
  expect(m.inscrever).toHaveBeenCalledOnce();
  expect(m.inscrever).toHaveBeenCalledWith(segunda.id);
  expect(m.alert).toHaveBeenCalledWith('Inscrição NEXT confirmada!', `${dataComHora(segunda.data, segunda.horario)}\n${segunda.local}`);
});

it('cancelar a confirmação não grava inscrição', async () => {
  m.confirmar.mockResolvedValue(false);
  await montar(); await escolherSegunda(); await enviar();
  expect(m.inscrever).not.toHaveBeenCalled();
  expect(m.alert).not.toHaveBeenCalled();
  expect(botao().props.loading).toBe(false);
});

it('falha da inscrição mostra o erro sem confirmar sucesso', async () => {
  m.inscrever.mockRejectedValue(new Error('Você já possui inscrição em outra turma neste mês.'));
  await montar(); await escolherSegunda(); await enviar();
  expect(m.alert).toHaveBeenCalledOnce();
  expect(m.alert).toHaveBeenCalledWith('Não foi possível inscrever', 'Você já possui inscrição em outra turma neste mês.');
  expect(m.recarregar).toHaveBeenCalledOnce();
  expect(botao().props.loading).toBe(false);
});

it.each([
  { ok: false },
  { ok: true, evento: primeira },
])('não confirma resposta que não comprova a data escolhida: %j', async (resposta) => {
  m.inscrever.mockResolvedValue(resposta);
  await montar(); await escolherSegunda(); await enviar();
  expect(m.alert).toHaveBeenCalledOnce();
  expect(m.alert).toHaveBeenCalledWith('Confira sua inscrição', expect.any(String));
  expect(m.recarregar).toHaveBeenCalledOnce();
});

it('inscrito vê somente seus encontros com data, horário e local', async () => {
  m.me!.inscrito_next = true;
  m.me!.encontros[1] = { ...segunda, inscrito: true, disponivel_inscricao: false };
  await montar();
  expect(texto()).toContain('Meus encontros');
  expect(texto()).toContain(segunda.titulo);
  expect(texto()).toContain(dataComHora(segunda.data, segunda.horario));
  expect(texto()).toContain(segunda.local);
  expect(texto()).not.toContain(primeira.titulo);
  expect(texto()).not.toContain(dataComHora(primeira.data, primeira.horario));
  expect(texto()).not.toContain(primeira.local);
  expect(radios()).toHaveLength(0);
});

it('backend antigo bloqueia escolha e envio mesmo quando existem datas', async () => {
  delete m.me!.escolha_encontro;
  await montar();
  expect(radios()).toHaveLength(0);
  expect(botao().props.disabled).toBe(true);
  expect(texto()).toContain('A escolha de datas está temporariamente indisponível. Tente novamente mais tarde.');
  await enviar();
  expect(m.confirmar).not.toHaveBeenCalled();
  expect(m.inscrever).not.toHaveBeenCalled();
});

it('manda para a ilha somente o encontro em curso liberado pelo servidor', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(new Date('2026-12-03T12:32:00Z'));
    m.me!.encontros = [{ ...primeira, data: '2026-12-03', inscrito: true, pode_checkin_hoje: true }];
    await montar();
    expect(m.sincronizarIlha).toHaveBeenCalledWith(expect.objectContaining({
      encontroId: primeira.id, horarioTexto: '9h30',
    }));
    expect(m.confirmarIlha).not.toHaveBeenCalled();
  } finally {
    vi.useRealTimers();
  }
});
