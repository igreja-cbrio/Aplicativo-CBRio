// ════════════════════════════════════════════════════════════════════════════
//  Papel na equipe de inclusão do Kids · cache em memória de 5 minutos
//  (07/12/2026)
//
//  `GET /app/kids/inclusao/papel` era chamado a cada foco da aba Servir e da
//  tela do Kids, por TODO usuário. No servidor ele custa cerca de 5 consultas
//  para quem NÃO está na equipe, que é quase todo mundo. O papel muda pouco (a
//  coordenação mexe na lista de Regras de notificação ou na escala do time
//  Inclusão Kids), então 5 minutos de memória bastam.
//
//  ⚠️ Chave = a conta logada (`user.id`). Troca de conta nunca herda o papel da
//  outra: chave diferente é cache vazio. Quem chama manda `expectedUserId` na
//  busca, então se a sessão já mudou a chamada falha e nada é guardado.
//  ⚠️ Só resposta de SUCESSO entra no cache. Erro não é guardado e derruba o que
//  havia para aquela conta: a próxima abertura pergunta de novo.
//  ⚠️ Atualização manual (`forcar`) ignora o cache e grava a resposta nova.
//  ⚠️ Isto só decide se a ENTRADA aparece. Não libera nada: cada rota da equipe
//  confere a pessoa no servidor.
//  Código PURO (sem React nem rede): a busca vem de fora.
// ════════════════════════════════════════════════════════════════════════════
import { normalizarPapel, type PapelInclusao } from "./kidsInclusao";

export const TTL_PAPEL_INCLUSAO_MS = 5 * 60 * 1000;

export type CachePapelInclusao = {
  /**
   * O papel da conta `uid`: da memória, se ainda vale; senão, de `buscar()`.
   * Sem `uid` (sem sessão), busca sempre e não guarda.
   */
  obter(
    uid: string | null | undefined,
    buscar: () => Promise<unknown>,
    opcoes?: { forcar?: boolean },
  ): Promise<PapelInclusao>;
  /** Esquece tudo (testes; próxima chamada vai ao servidor). */
  limpar(): void;
};

export function criarCachePapelInclusao(
  ttlMs: number = TTL_PAPEL_INCLUSAO_MS,
  agora: () => number = Date.now,
): CachePapelInclusao {
  let guardado: { uid: string; papel: PapelInclusao; ate: number } | null = null;
  return {
    async obter(uid, buscar, opcoes) {
      const chave = typeof uid === "string" && uid ? uid : null;
      if (chave && !opcoes?.forcar && guardado && guardado.uid === chave && agora() < guardado.ate) {
        return { ...guardado.papel };
      }
      let bruto: unknown;
      try {
        bruto = await buscar();
      } catch (e) {
        if (chave && guardado?.uid === chave) guardado = null;
        throw e;
      }
      const papel = normalizarPapel(bruto);
      if (chave) guardado = { uid: chave, papel, ate: agora() + ttlMs };
      return { ...papel };
    },
    limpar() {
      guardado = null;
    },
  };
}

/** A instância do app (uma por processo; some quando o app é fechado). */
export const cachePapelInclusao = criarCachePapelInclusao();
