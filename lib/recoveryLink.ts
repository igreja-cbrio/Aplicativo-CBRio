/** Só links da rota de recuperação podem autorizar este formulário. */
export function recoveryTokens(url: string | null): { access_token: string; refresh_token: string } | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "cbrio:" || parsed.username || parsed.password || parsed.port) return null;
    if (!((parsed.hostname === "redefinir-senha" && (parsed.pathname === "" || parsed.pathname === "/")) || (!parsed.hostname && parsed.pathname === "/redefinir-senha"))) return null;
    const entries = new Map<string, string>();
    for (const part of [parsed.search.slice(1), parsed.hash.slice(1)]) {
      // URLSearchParams tolera escapes quebrados; aqui eles invalidam o link.
      decodeURIComponent(part);
      for (const [key, value] of new URLSearchParams(part)) {
        if (entries.has(key)) return null;
        entries.set(key, value);
      }
    }
    if (entries.has("error") || entries.has("error_description") || entries.get("type") !== "recovery") return null;
    const access_token = entries.get("access_token"), refresh_token = entries.get("refresh_token");
    return access_token && refresh_token ? { access_token, refresh_token } : null;
  } catch { return null; }
}

// Links que já trocaram uma senha nesta abertura do app. O aparelho guarda o último
// link recebido enquanto o app vive; sem esta marca, abrir a tela de novo reaproveitaria
// uma autorização que já foi gasta.
const usados = new Set<string>();

/** Chamado quando a senha foi salva com este link. */
export function marcarLinkUsado(url: string | null) { if (url) usados.add(url); }

/**
 * O primeiro candidato que é um link de recuperação inteiro e ainda não usado.
 *
 * ⚠️ Existe porque no iPhone, com o app já aberto, o link chega ANTES desta tela
 * nascer: o evento passa sem ninguém ouvindo e o "link inicial" do React Native é o
 * da abertura do app, ou seja, nenhum. A tela esperava 6 s e dizia que o link tinha
 * expirado (03/12/2026 · de 26/11 a 03/12 nenhum iPhone concluiu a redefinição).
 * Por isso a tela pergunta também ao aparelho qual foi o último link recebido.
 */
export function escolherLinkRecuperacao(candidatos: readonly (string | null | undefined)[]): string | null {
  for (const url of candidatos) if (url && !usados.has(url) && recoveryTokens(url)) return url;
  return null;
}
