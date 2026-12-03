import { conviteDaUrl } from './supervisorConvite';
import { guardarConviteSupervisor, limparConviteSupervisor } from './supervisorConvitePendente';
import { planoDaUrl } from './devocionalPlanoLink';
import { guardarPlanoCompartilhado, limparPlanoCompartilhado } from './devocionalPlanoPendente';

let fila: Promise<void> = Promise.resolve();
/** O último convite recebido é o destino do próximo login, mesmo entre tipos. */
export function guardarConviteDaEntrada(url: string): Promise<void> {
  const supervisor = conviteDaUrl(url);
  const plano = planoDaUrl(url);
  if (!supervisor && !plano) return Promise.resolve();
  fila = fila.catch(() => {}).then(async () => {
    if (supervisor) {
      await limparPlanoCompartilhado().catch(() => {});
      await guardarConviteSupervisor(supervisor).catch(() => {});
    } else {
      await limparConviteSupervisor().catch(() => {});
      await guardarPlanoCompartilhado(plano).catch(() => {});
    }
  });
  return fila;
}
