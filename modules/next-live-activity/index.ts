import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";

type NextLiveActivityPayload = { encontroId: string; horarioTexto: string; inicioTs: number; fimTs: number };
type ModuloNativo = {
  available?: boolean;
  sincronizar(payload: NextLiveActivityPayload | null): Promise<void>;
  confirmarPresenca(encontroId: string): Promise<void>;
};

function modulo(): ModuloNativo | null {
  if (Platform.OS !== "ios") return null;
  try {
    const mod = requireOptionalNativeModule<ModuloNativo>("NextLiveActivity");
    return mod?.available ? mod : null;
  } catch {
    return null; // Binários anteriores e Expo Go mantêm o check-in comum.
  }
}

// Uma fila única preserva a ordem entre sincronização, confirmação e logout.
let fila = Promise.resolve();
function executar(tarefa: (mod: ModuloNativo) => Promise<void>) {
  const mod = modulo();
  if (!mod) return Promise.resolve();
  fila = fila.then(() => tarefa(mod)).catch(() => { /* A ilha nunca impede o check-in. */ });
  return fila;
}

export function sincronizarNextLiveActivity(payload: NextLiveActivityPayload | null) {
  return executar(mod => mod.sincronizar(payload));
}

export function confirmarPresencaNextLiveActivity(encontroId: string) {
  return executar(mod => mod.confirmarPresenca(encontroId));
}
