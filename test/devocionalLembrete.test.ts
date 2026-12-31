import { describe, expect, it, vi } from 'vitest';
import {
  diaDeAvisoDevocional, executarLembreteDevocional, textoDoAviso,
} from '../supabase/functions/notify-lembretes/devocional';

// 28/12/2026 é segunda; 31/12/2026 é quinta.
const SEG = '2026-12-28';
const QUI = '2026-12-31';
const H730 = 7 * 60 + 30;

function item(over: Record<string, any> = {}) {
  return {
    id: 'i-qcd', data: QUI, titulo: 'Quando o antes é melhor que o depois', edicao_titulo: 'Lamentações',
    'devocional_planos.ativo': true, 'devocional_planos.slug': 'quarta-com-deus', ...over,
  };
}

function banco(extra: Record<string, any[]> = {}, falha?: string) {
  const rows: Record<string, any[]> = {
    devocional_itens: [item()],
    app_push_tokens: [{ id: 1, user_id: 'u1' }, { id: 2, user_id: 'u2' }, { id: 3, user_id: 'u1' }],
    mem_devocionais: [],
    profiles: [{ id: 'u2', membro_id: 'm2' }],
    ...extra,
  };
  const chaves = new Set<string>();
  return { chaves, from(table: string) {
    let filtro = [...(rows[table] || [])];
    let chave: string | undefined;
    let unico = false;
    const q: any = {
      select: () => q, order: () => q, limit: () => q,
      eq: (k: string, v: any) => { filtro = filtro.filter(r => r[k] === v); return q; },
      in: (k: string, vs: any[]) => { filtro = filtro.filter(r => vs.includes(r[k])); return q; },
      range: (a: number, b: number) => { filtro = filtro.slice(a, b + 1); return q; },
      upsert: (r: { chave: string }) => { chave = r.chave; return q; },
      maybeSingle: () => { unico = true; return q; },
      then: (resolve: any) => {
        if (table === falha) return Promise.resolve({ data: null, error: new Error('offline') }).then(resolve);
        if (chave) { filtro = chaves.has(chave) ? [] : [{ chave }]; chaves.add(chave); }
        return Promise.resolve({ data: unico ? (filtro[0] ?? null) : filtro, error: null }).then(resolve);
      },
    };
    return q;
  } };
}

describe('aviso do Quarta com Deus (segunda e quinta)', () => {
  it('só segunda e quinta, só na janela das 7h30', () => {
    expect(diaDeAvisoDevocional(SEG, H730)).toBe('segunda');
    expect(diaDeAvisoDevocional(QUI, H730 + 9)).toBe('quinta');
    // terça, quarta, sexta, sábado e domingo ficam sem aviso
    for (const d of ['2026-12-29', '2026-12-30', '2027-01-01', '2027-01-02', '2027-01-03']) {
      expect(diaDeAvisoDevocional(d, H730)).toBeNull();
    }
    for (const m of [H730 - 1, H730 + 10, 0, 12 * 60]) expect(diaDeAvisoDevocional(QUI, m)).toBeNull();
  });

  it('quinta anuncia a edição nova; segunda chama para a leitura do dia', () => {
    const it = { titulo: 'Fé apesar de...', edicao_titulo: '2 Reis' };
    expect(textoDoAviso('quinta', it).body).toBe('Chegou a leitura nova da semana: 2 Reis. A primeira é “Fé apesar de...”.');
    expect(textoDoAviso('segunda', it).body).toBe('Comece a semana em 2 Reis. A leitura de hoje é “Fé apesar de...”.');
    expect(textoDoAviso('quinta', { titulo: 'X', edicao_titulo: null }).body).not.toContain('null');
    expect(textoDoAviso('segunda', it).titulo).toBe('Quarta com Deus 📖');
  });

  it('manda uma vez só para quem tem push, sem repetir usuário', async () => {
    const db = banco(); const avisar = vi.fn();
    await executarLembreteDevocional(db, QUI, H730, avisar);
    await executarLembreteDevocional(db, QUI, H730 + 1, avisar);
    expect(avisar).toHaveBeenCalledTimes(1);
    const [alvo, payload] = avisar.mock.calls[0];
    expect(alvo.userIds.sort()).toEqual(['u1', 'u2']);
    expect(payload.tipo).toBe('devocional');
    expect(payload.data).toEqual({ item_id: 'i-qcd' });
    expect(db.chaves.has('devocional-qcd:i-qcd')).toBe(true);
  });

  it('não anuncia o devocional de outro plano (o semanal por IA)', async () => {
    const avisar = vi.fn();
    const db = banco({ devocional_itens: [item({ id: 'i-ia', titulo: 'O Poder de Recomeçar', 'devocional_planos.slug': null })] });
    await executarLembreteDevocional(db, QUI, H730, avisar);
    expect(avisar).not.toHaveBeenCalled();
    expect(db.chaves.size).toBe(0);
  });

  it('sem leitura do Quarta com Deus para hoje, ou com o plano inativo, não sai aviso', async () => {
    const avisar = vi.fn();
    await executarLembreteDevocional(banco({ devocional_itens: [item({ data: '2026-12-30' })] }), QUI, H730, avisar);
    await executarLembreteDevocional(banco({ devocional_itens: [item({ 'devocional_planos.ativo': false })] }), QUI, H730, avisar);
    expect(avisar).not.toHaveBeenCalled();
  });

  it('fora de segunda e quinta nem consulta o banco', async () => {
    const avisar = vi.fn(); const from = vi.fn();
    await executarLembreteDevocional({ from }, '2026-12-29', H730, avisar);
    expect(from).not.toHaveBeenCalled();
    expect(avisar).not.toHaveBeenCalled();
  });

  it('quem já leu hoje fica de fora', async () => {
    const avisar = vi.fn();
    const db = banco({ mem_devocionais: [{ id: 'd', membro_id: 'm2', data_devocional: QUI, tipo: 'pessoal' }] });
    await executarLembreteDevocional(db, QUI, H730, avisar);
    expect(avisar.mock.calls[0][0].userIds).toEqual(['u1']);
  });

  it('lê todos os tokens, além da primeira página', async () => {
    const tokens = Array.from({ length: 450 }, (_, i) => ({ id: i, user_id: `u${i}` }));
    const avisar = vi.fn();
    await executarLembreteDevocional(banco({ app_push_tokens: tokens, profiles: [] }), SEG, H730,
      avisar);
    expect(avisar).not.toHaveBeenCalled(); // o item do banco de teste é de quinta
    const db = banco({ app_push_tokens: tokens, profiles: [], devocional_itens: [item({ data: SEG })] });
    await executarLembreteDevocional(db, SEG, H730, avisar);
    expect(avisar.mock.calls[0][0].userIds).toHaveLength(450);
  });

  it('erro de leitura sobe, não vira "ninguém para avisar"', async () => {
    await expect(executarLembreteDevocional(banco({}, 'app_push_tokens'), QUI, H730, vi.fn())).rejects.toThrow('offline');
    await expect(executarLembreteDevocional(banco({}, 'devocional_itens'), QUI, H730, vi.fn())).rejects.toThrow('offline');
  });
});
