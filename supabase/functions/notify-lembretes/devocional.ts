// Aviso do Quarta com Deus: segunda (começo da semana) e quinta (dia em que a
// edição troca), às 7h30. Substitui o lembrete diário de seg a sex, que pegava
// o item do dia de QUALQUER plano ativo e chegou a anunciar o "Devocional da
// semana" gerado por IA, que não abre em tela nenhuma do app (31/12/2026).
//
// Sem dependências Deno: banco e transporte são injetados para teste local.
type Db = { from: (table: string) => any };
type Avisar = (target: { userIds: string[] }, payload: {
  tipo: string; titulo: string; body: string; data: Record<string, unknown>;
}) => Promise<unknown>;

const PAGINA = 200;
export const SLUG_QCD = 'quarta-com-deus';
const JANELA_INICIO = 7 * 60 + 30;
const JANELA_FIM = 7 * 60 + 39;

async function lerTodos(query: () => any): Promise<any[]> {
  const rows: any[] = [];
  for (let offset = 0; ; offset += PAGINA) {
    const { data, error } = await query().range(offset, offset + PAGINA - 1);
    if (error) throw error;
    if (!data) throw new Error('Consulta do devocional sem dados');
    rows.push(...data);
    if (data.length < PAGINA) return rows;
  }
}

/** Segunda ou quinta dentro da janela das 7h30; qualquer outra hora ou dia, null. */
export function diaDeAvisoDevocional(hoje: string, minutos: number): 'segunda' | 'quinta' | null {
  if (minutos < JANELA_INICIO || minutos > JANELA_FIM) return null;
  const dow = new Date(`${hoje}T12:00:00Z`).getUTCDay();
  if (dow === 1) return 'segunda';
  if (dow === 4) return 'quinta';
  return null;
}

export function textoDoAviso(dia: 'segunda' | 'quinta', item: { titulo: string; edicao_titulo?: string | null }) {
  const livro = (item.edicao_titulo || '').trim();
  if (dia === 'quinta') {
    return {
      titulo: 'Quarta com Deus 📖',
      body: livro
        ? `Chegou a leitura nova da semana: ${livro}. A primeira é “${item.titulo}”.`
        : `Chegou a leitura nova da semana. A primeira é “${item.titulo}”.`,
    };
  }
  return {
    titulo: 'Quarta com Deus 📖',
    body: livro
      ? `Comece a semana em ${livro}. A leitura de hoje é “${item.titulo}”.`
      : `Comece a semana com a leitura de hoje: “${item.titulo}”.`,
  };
}

export async function executarLembreteDevocional(db: Db, hoje: string, minutos: number, avisar: Avisar) {
  const dia = diaDeAvisoDevocional(hoje, minutos);
  if (!dia) return;

  // Só o Quarta com Deus. Sem leitura cadastrada para hoje, não sai aviso.
  const { data: item, error } = await db
    .from('devocional_itens')
    .select('id, titulo, edicao_titulo, devocional_planos!inner(ativo, slug)')
    .eq('devocional_planos.ativo', true)
    .eq('devocional_planos.slug', SLUG_QCD)
    .eq('data', hoje)
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!item) return;

  const { data: novo, error: eDedup } = await db
    .from('app_lembretes_enviados')
    .upsert({ chave: `devocional-qcd:${item.id}` }, { onConflict: 'chave', ignoreDuplicates: true })
    .select('chave');
  if (eDedup) throw eDedup;
  if (!novo?.length) return;

  // Todos com push, menos quem já leu hoje.
  const tokens = await lerTodos(() => db.from('app_push_tokens').select('id, user_id').order('id'));
  const todos: string[] = [...new Set<string>(tokens.map(t => t.user_id).filter(Boolean))];
  const lidos = await lerTodos(() => db.from('mem_devocionais').select('id, membro_id')
    .eq('data_devocional', hoje).eq('tipo', 'pessoal').order('id'));
  const membrosLidos: string[] = [...new Set<string>(lidos.map(l => l.membro_id).filter(Boolean))];
  const jaLeram = new Set<string>();
  for (let i = 0; i < membrosLidos.length; i += PAGINA) {
    const profs = await lerTodos(() => db.from('profiles').select('id')
      .in('membro_id', membrosLidos.slice(i, i + PAGINA)).order('id'));
    for (const p of profs) jaLeram.add(p.id);
  }
  const userIds = todos.filter(u => !jaLeram.has(u));
  if (!userIds.length) return;

  await avisar({ userIds }, { tipo: 'devocional', ...textoDoAviso(dia, item), data: { item_id: item.id } });
  console.log(`[lembretes] devocional ${dia} ${item.id} -> ${userIds.length} usuários`);
}
