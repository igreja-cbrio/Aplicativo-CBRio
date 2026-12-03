import { describe, expect, it, vi } from 'vitest';
import { executarLembretesNext, janelaNext } from '../supabase/functions/notify-lembretes/next';

function banco(extra: Record<string, any[]> = {}, falha?: string) {
  const rows: Record<string, any[]> = {
    next_turmas: [{ id: 't', nome: 'NEXT', status: 'aberta', deleted_at: null }],
    next_encontros: [{ id: 'e', turma_id: 't', data: '2026-12-06' }],
    next_matriculas: [{ id: 'm', membro_id: 'p', turma_id: 't', status: 'matriculado', deleted_at: null }],
    next_presencas: [], ...extra,
  };
  const chaves = new Set<string>();
  return { chaves, from(table: string) {
    let filtro = [...(rows[table] || [])];
    let chave: string | undefined;
    const q: any = {
      select: () => q, order: () => q,
      eq: (k: string, v: any) => { filtro = filtro.filter(r => r[k] === v); return q; },
      is: (k: string, v: any) => q.eq(k, v),
      not: (k: string) => { filtro = filtro.filter(r => r[k] != null); return q; },
      in: (k: string, vs: any[]) => { filtro = filtro.filter(r => vs.includes(r[k])); return q; },
      range: (a: number, b: number) => { filtro = filtro.slice(a, b + 1); return q; },
      upsert: (r: { chave: string }) => { chave = r.chave; return q; },
      then: (resolve: any) => {
        if (table === falha) return Promise.resolve({ data: null, error: new Error('offline') }).then(resolve);
        if (chave) { filtro = chaves.has(chave) ? [] : [{ chave }]; chaves.add(chave); }
        return Promise.resolve({ data: filtro, error: null }).then(resolve);
      },
    };
    return q;
  } };
}

describe('lembretes NEXT', () => {
  it('limita as três janelas e calcula virada do mês', () => {
    expect(janelaNext('2026-12-31', 1080)?.data).toBe('2027-01-01');
    for (const m of [479, 490, 839, 850, 1079, 1090]) expect(janelaNext('2026-12-06', m)).toBeNull();
    for (const m of [480, 489, 840, 849, 1080, 1089]) expect(janelaNext('2026-12-06', m)).not.toBeNull();
  });
  it('deduplica execução repetida e mantém fases independentes', async () => {
    const db = banco(); const enviar = vi.fn();
    await executarLembretesNext(db, '2026-12-05', 1080, enviar);
    await executarLembretesNext(db, '2026-12-05', 1081, enviar);
    await executarLembretesNext(db, '2026-12-06', 480, enviar);
    await executarLembretesNext(db, '2026-12-06', 840, enviar);
    expect(enviar).toHaveBeenCalledTimes(3);
    expect([...db.chaves]).toEqual(['next-vespera:e:p', 'next-dia:e:p', 'next-ausentes:e:p']);
  });
  it('suprime presença verdadeira em matrícula duplicada, mas não falsa/outro encontro', async () => {
    for (const [encontro, presente, esperado] of [['e', true, 0], ['outro', true, 1], ['e', false, 1]] as const) {
      const db = banco({ next_matriculas: [
        { id: 'm', membro_id: 'p', turma_id: 't', status: 'matriculado', deleted_at: null },
        { id: 'antiga', membro_id: 'p', turma_id: 'outra', status: 'formado', deleted_at: 'ontem' },
      ], next_presencas: [{ id: 'pr', matricula_id: 'antiga', encontro_id: encontro, presente }] });
      const enviar = vi.fn(); await executarLembretesNext(db, '2026-12-06', 840, enviar);
      expect(enviar).toHaveBeenCalledTimes(esperado);
    }
  });
  it('erro de presença aborta antes de marcar ou notificar', async () => {
    const db = banco({}, 'next_presencas'); const enviar = vi.fn();
    await expect(executarLembretesNext(db, '2026-12-06', 840, enviar)).rejects.toThrow('offline');
    expect(enviar).not.toHaveBeenCalled(); expect(db.chaves.size).toBe(0);
  });
  it('pagina matrículas e inclui só matriculados, sem exigir optin WhatsApp', async () => {
    const mats = Array.from({ length: 205 }, (_, i) => ({ id: `m${i}`, membro_id: `p${i}`, turma_id: 't', status: 'matriculado', deleted_at: null, whatsapp_optin: false }));
    const db = banco({ next_matriculas: [...mats, { ...mats[0], id: 'inativa', membro_id: 'nao', status: 'desistiu' }] });
    const enviar = vi.fn(); await executarLembretesNext(db, '2026-12-06', 480, enviar);
    expect(enviar.mock.calls.flatMap(c => c[0].membroIds)).toHaveLength(205);
    expect(db.chaves.size).toBe(205);
  });
});


import { tokensDoAppMembros } from '../lib/pushDestino';
it('lembretes do membro não vão para token identificado como Staff', () => {
  const tokens = [{ projeto_id: '5360e6ff-c713-44e4-bf4c-eb8f29a096ee' }, { projeto_id: '3da60261-4811-458b-90c7-7e81f5511c51' }, { projeto_id: null }];
  expect(tokensDoAppMembros(tokens)).toEqual(tokens.slice(1));
});
