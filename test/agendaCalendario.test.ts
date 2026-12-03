import { describe, expect, it } from 'vitest';
import { diasDoMes, mudarMes, eventosDoDia, eventosInscricaoNaAgenda, formatarDataAgenda, juntarAgenda, type AgendaItem } from '../lib/agendaCalendario';
const evento = { id: '1', tipo: 'evento', inicio: '2026-11-30', fim: '2026-12-02' } as AgendaItem;
describe('Agenda: datas civis e eventos com vários dias', () => {
  it('mantém o dia correto e a semana completa em fevereiro bissexto', () => {
    const dias = diasDoMes('2028-02');
    expect(dias.filter(Boolean)).toHaveLength(29);
    expect(dias[2]).toBe('2028-02-01');
    expect(dias.length % 7).toBe(0);
    expect(dias.filter(Boolean).at(-1)).toBe('2028-02-29');
    expect(diasDoMes('2026-02').filter(Boolean)).toHaveLength(28);
  });
  it('atravessa anos nas duas direções sem pular meses', () => {
    expect(mudarMes('2026-12', 1)).toBe('2027-01');
    expect(mudarMes('2026-01', -1)).toBe('2025-12');
  });
  it('inclui o primeiro e o último dia e exclui calendários do filtro de eventos', () => {
    const itens = [evento, { ...evento, tipo: 'calendario' as const }];
    for (const dia of ['2026-11-30', '2026-12-01', '2026-12-02', null]) expect(eventosDoDia(itens, dia)).toEqual([evento]);
    for (const dia of ['2026-11-29', '2026-12-03']) expect(eventosDoDia(itens, dia)).toEqual([]);
  });
  it('não converte a data civil para o dia anterior no fuso do Rio', () => {
    expect(formatarDataAgenda('2026-12-01', 'pt-BR')).toMatch(/^1 de dez/);
    expect(formatarDataAgenda('2026-12-01', 'en')).toBe('Dec 1');
  });
});
describe('Agenda: eventos com inscrição (Batismo, retiro) no calendário', () => {
  const base = { id: 'e1', nome: 'Classe de Batismo', descricao: null, hora: '09:00:00', local: 'CBRio', inscrito: false };
  it('entra no mês certo, com hora curta e botão de inscrição', () => {
    const [item] = eventosInscricaoNaAgenda([{ ...base, data: '2026-12-20' }], '2026-12');
    expect(item).toMatchObject({ id: 'insc-e1', inicio: '2026-12-20', fim: '2026-12-20', hora: '09:00', inscricao: { evento_id: 'e1', inscrito: false, pendente: false } });
    expect(eventosDoDia([item], '2026-12-20')).toEqual([item]);
    expect(eventosInscricaoNaAgenda([{ ...base, data: '2026-12-20' }], '2027-01')).toEqual([]);
  });
  it('retiro de vários dias marca o período inteiro, inclusive virando o mês', () => {
    const ev = { ...base, data: '2027-01-30', data_fim: '2027-02-02' };
    const fev = eventosInscricaoNaAgenda([ev], '2027-02');
    expect(fev).toHaveLength(1);
    expect(eventosDoDia(fev, '2027-02-02')).toHaveLength(1);
    expect(eventosDoDia(fev, '2027-02-03')).toHaveLength(0);
  });
  it('sem data não entra; data_fim antes do início vira um dia só', () => {
    expect(eventosInscricaoNaAgenda([{ ...base, data: null }], '2026-12')).toEqual([]);
    expect(eventosInscricaoNaAgenda([{ ...base, data: '2026-12-20', data_fim: '2026-12-01' }], '2026-12')[0].fim).toBe('2026-12-20');
  });
  it('vaga reservada sem pagamento não aparece como inscrito', () => {
    const [item] = eventosInscricaoNaAgenda([{ ...base, data: '2026-12-20', inscrito: true, pagamento_pendente: true }], '2026-12');
    expect(item.inscricao).toEqual({ evento_id: 'e1', inscrito: false, pendente: true });
  });
  it('junta as duas fontes por data e hora', () => {
    const natal = { ...evento, id: 'n', titulo: 'Natal', inicio: '2026-12-24', fim: '2026-12-24', hora: '19:00' } as AgendaItem;
    const [batismo] = eventosInscricaoNaAgenda([{ ...base, data: '2026-12-20' }], '2026-12');
    expect(juntarAgenda([natal], [batismo]).map(i => i.id)).toEqual(['insc-e1', 'n']);
  });
});
