// Régua pura (sem React nem rede) para o teste alcançar.
/**
 * Link do WhatsApp da pessoa, já com a mensagem de confirmação escrita.
 * Número sem DDI ganha o 55; sem telefone utilizável devolve `null` (o botão some).
 */
export function linkWhatsappBatismo(
  p: { nome: string; telefone: string | null; data_batismo: string | null; horario_culto: string | null },
): string | null {
  let d = String(p.telefone || '').replace(/\D/g, '');
  if (d.length < 10) return null;
  if (d.length <= 11 && !d.startsWith('55')) d = `55${d}`;
  const [, mes, dia] = /^\d{4}-(\d{2})-(\d{2})$/.exec(p.data_batismo || '') || [];
  const quando = dia ? ` no dia ${dia}/${mes}` : '';
  const hora = /^\d{2}:\d{2}/.test(p.horario_culto || '') ? `, no culto das ${p.horario_culto!.slice(0, 5)}` : '';
  const texto = `Oi, ${String(p.nome || '').trim()}! Aqui é da equipe de Batismo da CBRio. `
    + `Estou passando para confirmar o seu batismo${quando}${hora}. Você confirma a sua presença?`;
  return `https://wa.me/${d}?text=${encodeURIComponent(texto)}`;
}
