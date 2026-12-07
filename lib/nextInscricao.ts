import type { NextMe } from './api';

export function separarEncontrosNext(me: NextMe | null, hoje: string) {
  const encontros = me?.encontros || [];
  return {
    meus: encontros.filter(e => e.inscrito).sort((a, b) => {
      const futuroA = a.data >= hoje, futuroB = b.data >= hoje;
      if (futuroA !== futuroB) return futuroA ? -1 : 1;
      return futuroA ? a.data.localeCompare(b.data) : b.data.localeCompare(a.data);
    }),
    // Uma API antiga ignora a escolha: não oferecer um seletor enganoso.
    opcoes: me?.escolha_encontro
      ? encontros.filter(e => e.disponivel_inscricao && !e.inscrito)
      : [],
  };
}

/** Datas para onde dá pra trocar: as oferecidas, menos a turma em que a pessoa já está. */
export function opcoesTrocaNext(me: NextMe | null, atual: { turma_id?: string }) {
  return separarEncontrosNext(me, "").opcoes.filter(e => e.turma_id !== atual.turma_id);
}
