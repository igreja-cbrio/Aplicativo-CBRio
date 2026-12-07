/** URLs públicas da CBRio; nunca encaminhar a sessão autenticada para a página. */
export function urlPublicaCbrio(valor: string): string | null {
  try {
    const u = new URL(valor);
    return u.protocol === "https:" && !u.username && !u.password && !u.port
      && ["cbrio.org", "www.cbrio.org"].includes(u.hostname) ? u.href : null;
  } catch { return null; }
}

export function urlFormularioEvento(valor: string): string | null {
  const url = urlPublicaCbrio(valor);
  if (url) return /^\/evento\/[^/]+\/?$/.test(new URL(url).pathname) ? url : null;
  return /^[a-zA-Z0-9_-]+$/.test(valor) ? `https://www.cbrio.org/evento/${valor}` : null;
}

/** Push novo tem ID; o legado só tem slug. Ambos ficam dentro do app. */
export function destinoNotificacaoEvento(data: { evento_id?: unknown; slug?: unknown }) {
  if (typeof data.evento_id === "string" && data.evento_id.trim()) {
    return { pathname: "/evento" as const, params: { id: data.evento_id } };
  }
  if (typeof data.slug === "string" && /^[a-zA-Z0-9_-]+$/.test(data.slug)) {
    return { pathname: "/evento" as const, params: { slug: data.slug } };
  }
  return "/inscricoes" as const;
}

export function eventoCorresponde(evento: { id: string; slug: string }, id?: string, slug?: string) {
  return id ? evento.id === id : !!slug && evento.slug === slug;
}

/** Terceiros usam a porta pública, que resolve o participante pelos dados
 * preenchidos. A API autenticada de inscrição vincula o titular da conta. */
export function destinoInscricaoOutraPessoa(url?: string | null) {
  const segura = typeof url === "string" ? urlPublicaCbrio(url) : null;
  if (segura) {
    const slug = new URL(segura).pathname.match(/^\/evento\/([a-zA-Z0-9_-]+)\/?$/)?.[1];
    if (slug) return { pathname: "/inscricao-participante" as const, params: { slug } };
  }
  // Batismo de outra pessoa: tela nativa (07/12/2026), mesma porta pública do site.
  if (segura && /^\/inscricao-batismo\/?$/.test(new URL(segura).pathname)) {
    return { pathname: "/inscricao-batismo-outra" as const, params: {} };
  }
  // NEXT de outra pessoa: tela nativa (07/12/2026), mesma porta pública do site.
  if (segura && /^\/next(\/inscrever)?\/?$/.test(new URL(segura).pathname)) {
    return { pathname: "/inscricao-next-outra" as const, params: {} };
  }
  // Quero servir de outra pessoa: tela nativa (07/12/2026), mesma porta pública do site.
  if (segura && /^\/(quero-servir|inscricao-voluntariado)\/?$/.test(new URL(segura).pathname)) {
    return { pathname: "/inscricao-servir-outra" as const, params: {} };
  }
  // Grupos de outra pessoa: tela nativa (07/12/2026); `?grupo=<id>` pré-seleciona o grupo.
  if (segura && /^\/inscricao-grupos\/?$/.test(new URL(segura).pathname)) {
    const grupo = new URL(segura).searchParams.get("grupo");
    return { pathname: "/inscricao-grupos-outra" as const, params: grupo && /^[0-9a-f-]{36}$/i.test(grupo) ? { grupo } : {} };
  }
  // Apresentação de criança de outra família: tela nativa (07/12/2026).
  if (segura && /^\/apresentacao-criancas\/?$/.test(new URL(segura).pathname)) {
    return { pathname: "/inscricao-apresentacao-outra" as const, params: {} };
  }
  return segura ? { pathname: "/inscricao-formulario" as const, params: { url: segura, para: "outra-pessoa" } } : null;
}

/**
 * Para onde "Completar meu cadastro" devolve a pessoa: o evento que ela estava
 * vendo. A tela pode ter sido aberta só pelo SLUG (push legado e o botão do
 * Pedrinho no chat); montar o retorno com o `id` da rota dava `/evento?id=undefined`
 * e a pessoa voltava do cadastro para "Evento não encontrado" (18/11/2026).
 */
export function retornoDoEvento(alvo: { id?: string | null; slug?: string | null }): string {
  if (typeof alvo.id === "string" && alvo.id.trim()) return `/evento?id=${alvo.id}`;
  if (typeof alvo.slug === "string" && /^[a-zA-Z0-9_-]+$/.test(alvo.slug)) return `/evento?slug=${alvo.slug}`;
  return "/inscricoes";
}
