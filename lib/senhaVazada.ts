// A SENHA CONSTA EM LISTA DE SENHAS VAZADAS? (02/12/2026 · Fase 5 da entrada)
//
// O Supabase recusa no cadastro toda senha que aparece na base Have I Been Pwned
// (a proteção fica LIGADA: ver lib/erroAuth.ts). A pessoa só descobria depois de
// preencher o formulário inteiro. Aqui o app pergunta à MESMA base antes de enviar,
// para a barra de força (lib/forcaSenha.ts) ficar vermelha na hora.
//
// ⚠️⚠️ A SENHA NÃO SAI DO APARELHO. O protocolo é o de k-anonimato da própria base:
// calcula-se o SHA-1 aqui, vão pela rede só os 5 PRIMEIROS caracteres do hash, a
// resposta traz centenas de finais possíveis e a comparação é feita no aparelho.
// `Add-Padding` faz a resposta ter tamanho parecido para qualquer prefixo.
// ⚠️⚠️ FAIL-OPEN: sem rede, demora ou erro ⇒ `null` ("não sei") e o envio segue.
// Quem decide de verdade continua sendo o servidor.
//
// Régua PURA: o hash e o `fetch` chegam por parâmetro (o teste não usa rede).
// Quem liga ao aparelho é `lib/useSenhaVazada.ts`.

export const URL_FAIXA = "https://api.pwnedpasswords.com/range/";
export const PRAZO_MS = 2500;

export type DepsSenhaVazada = {
  /** SHA-1 em hexadecimal do texto. */
  sha1: (texto: string) => Promise<string>;
  buscar: (url: string, init: { headers: Record<string, string>; signal?: AbortSignal }) => Promise<{ ok: boolean; text: () => Promise<string> }>;
  prazoMs?: number;
};

export function partirHash(hashHex: string): { prefixo: string; sufixo: string } | null {
  const h = hashHex.trim().toUpperCase();
  if (!/^[0-9A-F]{40}$/.test(h)) return null;
  return { prefixo: h.slice(0, 5), sufixo: h.slice(5) };
}

/** A resposta é uma linha por final de hash: `SUFIXO:vezes`. Vezes 0 é enchimento. */
export function constaNaResposta(resposta: string, sufixo: string): boolean {
  for (const linha of resposta.split(/\r?\n/)) {
    const [fim, vezes] = linha.trim().split(":");
    if (fim && fim.toUpperCase() === sufixo && Number(vezes) > 0) return true;
  }
  return false;
}

/** true = vazada · false = não consta · null = não deu para saber (segue o envio). */
export async function senhaVazada(senha: string, deps: DepsSenhaVazada): Promise<boolean | null> {
  if (!senha) return null;
  const controle = typeof AbortController === "function" ? new AbortController() : null;
  const timer = setTimeout(() => controle?.abort(), deps.prazoMs ?? PRAZO_MS);
  try {
    const partes = partirHash(await deps.sha1(senha));
    if (!partes) return null;
    const res = await deps.buscar(URL_FAIXA + partes.prefixo, {
      headers: { "Add-Padding": "true" },
      signal: controle?.signal,
    });
    if (!res.ok) return null;
    return constaNaResposta(await res.text(), partes.sufixo);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
