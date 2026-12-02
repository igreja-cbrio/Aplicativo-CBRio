// Liga `lib/senhaVazada.ts` ao aparelho: SHA-1 pelo expo-crypto (módulo que já está
// no binário da loja), consulta com espera curta depois que a pessoa para de digitar
// e resposta guardada em memória enquanto a tela vive.
//
// ⚠️ A senha nunca é guardada nem enviada: o mapa em memória é por senha digitada
// nesta tela e morre com ela. Ver o protocolo em lib/senhaVazada.ts.
// ⚠️ Fail-open: qualquer falha (inclusive o módulo de hash não existir num binário
// antigo) vira "não sei" e o envio segue.
import { useCallback, useEffect, useRef, useState } from "react";
import { senhaVazada } from "@/lib/senhaVazada";

const ESPERA_MS = 500;

async function sha1(texto: string): Promise<string> {
  const Crypto = await import("expo-crypto");
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA1, texto);
}

async function consultar(senha: string): Promise<boolean | null> {
  try {
    return await senhaVazada(senha, { sha1, buscar: (url, init) => fetch(url, init) });
  } catch {
    return null;
  }
}

/**
 * @param minimo só consulta a partir deste tamanho (senha curta já está vermelha).
 * @returns `vazada` da senha atual (null = ainda não se sabe) e `conferir`, que a
 * tela chama no envio para esperar a resposta da senha que vai ser mandada.
 */
export function useSenhaVazada(senha: string, minimo: number) {
  const vistas = useRef(new Map<string, boolean | null>());
  const [, redesenhar] = useState(0);

  const conferir = useCallback(async (s: string): Promise<boolean | null> => {
    const ja = vistas.current.get(s);
    if (ja !== undefined && ja !== null) return ja;
    const r = await consultar(s);
    vistas.current.set(s, r);
    redesenhar((n) => n + 1);
    return r;
  }, []);

  useEffect(() => {
    if (senha.length < minimo || vistas.current.has(senha)) return;
    const timer = setTimeout(() => { void conferir(senha); }, ESPERA_MS);
    return () => clearTimeout(timer);
  }, [senha, minimo, conferir]);

  return { vazada: vistas.current.get(senha) ?? null, conferir };
}
