// Sem dependências Deno: relógio e transporte são injetados para teste local.
type Db = { from: (table: string) => any };
type Avisar = (target: { membroIds: string[] }, payload: {
  tipo: string; titulo: string; body: string; data: Record<string, unknown>;
}) => Promise<unknown>;
const PAGINA = 200;

async function lerTodos(query: () => any): Promise<any[]> {
  const rows: any[] = [];
  for (let offset = 0; ; offset += PAGINA) {
    const { data, error } = await query().range(offset, offset + PAGINA - 1);
    if (error) throw error;
    if (!data) throw new Error('Consulta NEXT sem dados');
    rows.push(...data);
    if (data.length < PAGINA) return rows;
  }
}

export function janelaNext(hoje: string, minutos: number) {
  if (minutos >= 1080 && minutos <= 1089) {
    const d = new Date(`${hoje}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    return { data: d.toISOString().slice(0, 10), chave: 'next-vespera', ausentes: false };
  }
  if (minutos >= 480 && minutos <= 489) return { data: hoje, chave: 'next-dia', ausentes: false };
  if (minutos >= 840 && minutos <= 849) return { data: hoje, chave: 'next-ausentes', ausentes: true };
  return null;
}

export async function executarLembretesNext(db: Db, hoje: string, minutos: number, avisar: Avisar) {
  const janela = janelaNext(hoje, minutos);
  if (!janela) return;
  const turmas = await lerTodos(() => db.from('next_turmas').select('id,nome,horario')
    .eq('status', 'aberta').is('deleted_at', null).order('id'));
  for (const turma of turmas) {
    const encontros = await lerTodos(() => db.from('next_encontros').select('id,tema')
      .eq('turma_id', turma.id).eq('data', janela.data).order('id'));
    for (const enc of encontros) {
      const mats = await lerTodos(() => db.from('next_matriculas').select('id,membro_id')
        .eq('turma_id', turma.id).eq('status', 'matriculado').is('deleted_at', null)
        .not('membro_id', 'is', null).order('id'));
      const membros: string[] = [...new Set<string>(mats.map(m => m.membro_id))];
      for (let offset = 0; offset < membros.length; offset += PAGINA) {
        const lote = membros.slice(offset, offset + PAGINA);
        const presentes = new Set<string>();
        if (janela.ausentes) {
          // Inclui matrículas históricas/duplicadas: presença verdadeira da pessoa
          // neste encontro suprime o aviso, independentemente da matrícula atual.
          const identidades = await lerTodos(() => db.from('next_matriculas')
            .select('id,membro_id').in('membro_id', lote).order('id'));
          const membroPorMat = new Map<string, string>(identidades.map(m => [m.id, m.membro_id]));
          const ids = [...membroPorMat.keys()];
          for (let i = 0; i < ids.length; i += PAGINA) {
            const presencas = await lerTodos(() => db.from('next_presencas')
              .select('id,matricula_id').eq('encontro_id', enc.id).eq('presente', true)
              .in('matricula_id', ids.slice(i, i + PAGINA)).order('id'));
            for (const p of presencas) {
              const membro = membroPorMat.get(p.matricula_id);
              if (membro) presentes.add(membro);
            }
          }
        }
        const destino: string[] = [];
        for (const membro of lote) {
          if (presentes.has(membro)) continue;
          const { data, error } = await db.from('app_lembretes_enviados')
            .upsert({ chave: `${janela.chave}:${enc.id}:${membro}` }, { onConflict: 'chave', ignoreDuplicates: true })
            .select('chave');
          if (error) throw error;
          if (data?.length) destino.push(membro);
        }
        if (!destino.length) continue;
        const tema = enc.tema || turma.nome;
        await avisar({ membroIds: destino }, {
          tipo: 'next',
          titulo: janela.chave === 'next-vespera' ? 'Amanhã tem NEXT! 💙' : janela.ausentes ? 'Sentimos sua falta no NEXT 💙' : 'Hoje tem NEXT! 💙',
          body: janela.ausentes ? 'Não encontramos seu check-in no NEXT de hoje. Se você participou, fale com a equipe. Se não conseguiu ir, vamos te ajudar com uma próxima data.' : `Seu encontro${tema ? ` "${tema}"` : ''} é ${janela.chave === 'next-vespera' ? 'amanhã' : 'hoje'}, às ${String(turma.horario || '09:30').slice(0, 5)}. Confira o local no app. Te esperamos!`,
          data: { encontro_id: enc.id, turma_id: turma.id },
        });
      }
    }
  }
}
