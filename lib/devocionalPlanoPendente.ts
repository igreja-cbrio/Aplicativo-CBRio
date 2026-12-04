import AsyncStorage from '@react-native-async-storage/async-storage';
import { idPlanoCompartilhado } from './devocionalPlanoLink';
const KEY = 'cbrio.devocional.plano-pendente';
let memoria: { id: string; expira: number } | null = null;
export async function guardarPlanoCompartilhado(valor: unknown) {
  const id = idPlanoCompartilhado(valor);
  if (!id) return;
  memoria = { id, expira: Date.now() + 864e5 };
  await AsyncStorage.setItem(KEY, JSON.stringify(memoria));
}
export async function lerPlanoCompartilhado(): Promise<string | null> {
  if (memoria && memoria.expira > Date.now()) return memoria.id;
  memoria = null;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const p = raw ? JSON.parse(raw) : null;
    if (p && p.expira > Date.now() && idPlanoCompartilhado(p.id)) memoria = p;
    else await AsyncStorage.removeItem(KEY);
  } catch { /* Sem storage, o convite pode ser aberto novamente. */ }
  return memoria?.id ?? null;
}
export async function limparPlanoCompartilhado(id?: string) {
  if (id && memoria?.id !== id) return;
  memoria = null;
  await AsyncStorage.removeItem(KEY);
}
