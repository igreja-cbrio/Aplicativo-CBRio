// Espelha a régua do ERP: exclui tokens identificados como Staff.
// Tokens antigos sem projeto preservam o comportamento existente.
const PROJETO_STAFF = '5360e6ff-c713-44e4-bf4c-eb8f29a096ee';

export function tokensDoAppMembros<T extends { projeto_id?: string | null }>(tokens: T[]): T[] {
  return tokens.filter(t => t.projeto_id?.trim().toLowerCase() !== PROJETO_STAFF);
}
