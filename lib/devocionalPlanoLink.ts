export function idPlanoCompartilhado(valor: unknown): string | null {
  return typeof valor === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(valor) ? valor.toLowerCase() : null;
}
export function planoDaUrl(url: string): string | null {
  try {
    const u = new URL(url);
    const web = u.protocol === 'https:' && u.hostname === 'www.cbrio.org' && u.port === '' && u.pathname === '/devocional-plano';
    const app = u.protocol === 'cbrio:' && u.hostname === 'devocional-plano' && ['', '/'].includes(u.pathname);
    if ((!web && !app) || u.username || u.password || u.searchParams.getAll('planoId').length !== 1) return null;
    return idPlanoCompartilhado(u.searchParams.get('planoId'));
  } catch { return null; }
}
export function destinoPlanoCompartilhado(id: unknown): string | null {
  const valido = idPlanoCompartilhado(id);
  return valido ? `/devocional-plano?planoId=${valido}` : null;
}

export type ConvitePlano = { id: string; titulo: string; descricao: string | null; url: string };
export function validarConvitePlano(dados: ConvitePlano, id: string): ConvitePlano {
  if (idPlanoCompartilhado(dados.id) !== idPlanoCompartilhado(id) || !idPlanoCompartilhado(id)
    || !dados.url?.startsWith('https://www.cbrio.org/') || planoDaUrl(dados.url) !== idPlanoCompartilhado(id)
    || typeof dados.titulo !== 'string' || !dados.titulo.trim()) throw new Error('Convite indisponível');
  return dados;
}
export function textoConvitePlano(convite: ConvitePlano) {
  return `Vamos ler juntos?\n\n${convite.titulo}\nLeia o plano completo no aplicativo CBRio:\n${convite.url}`;
}
