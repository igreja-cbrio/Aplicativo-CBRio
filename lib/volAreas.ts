// Inscrição de voluntário por ÁREA (16/12/2026): a pessoa escolhe até 2 áreas,
// na ordem de interesse, e todos os cultos em que pode servir. Não escolhe time
// nem função: a coordenação conversa e indica o time.
//
// Quem decide o que vale é o ERP (backend/utils/volCultoFuncoes.js ·
// GET /public/voluntariado/cultos-funcoes → `areas`). Aqui só o que a tela
// precisa. Gêmeo de src/lib/volAreas.ts do ERP. Nenhuma lista fixa de área ou culto.

export interface AreaOpcao { chave: string; rotulo: string; exige_antecedentes: boolean }
export interface CultoOpcao { chave: string; rotulo: string; exige_antecedentes: boolean }
export interface CatalogoAreas { max_areas: number; areas: AreaOpcao[]; cultos: CultoOpcao[] }
export interface EscolhaAreas { areas: string[]; cultos: string[] }

export const ESCOLHA_AREAS_VAZIA: EscolhaAreas = { areas: [], cultos: [] };
export const CATALOGO_AREAS_VAZIO: CatalogoAreas = { max_areas: 2, areas: [], cultos: [] };

const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const texto = (v: unknown) => (typeof v === "string" ? v : "");
const opcoes = (v: unknown) => lista(v).flatMap((o) => {
  const x = (o ?? {}) as Record<string, unknown>;
  return texto(x.chave) && texto(x.rotulo)
    ? [{ chave: texto(x.chave), rotulo: texto(x.rotulo), exige_antecedentes: x.exige_antecedentes === true }]
    : [];
});

/** Normaliza a resposta do servidor; formato inesperado vira catálogo vazio (a tela mostra erro). */
export function areasDoServidor(raw: unknown): CatalogoAreas {
  const corpo = (raw && typeof raw === "object" ? raw : {}) as { areas?: unknown };
  const obj = (corpo.areas && typeof corpo.areas === "object" ? corpo.areas : {}) as Record<string, unknown>;
  const max = typeof obj.max_areas === "number" && obj.max_areas > 0 ? obj.max_areas : 2;
  return { max_areas: max, areas: opcoes(obj.areas), cultos: opcoes(obj.cultos) };
}

/** Liga/desliga uma área mantendo a ordem de interesse e o teto. */
export function alternarArea(sel: string[], chave: string, max: number): string[] {
  if (sel.includes(chave)) return sel.filter((x) => x !== chave);
  return sel.length >= max ? sel : [...sel, chave];
}

/** Liga/desliga um culto (sem teto: a pessoa marca todos em que pode servir). */
export function alternarCulto(sel: string[], chave: string): string[] {
  return sel.includes(chave) ? sel.filter((x) => x !== chave) : [...sel, chave];
}

/** Kids e Bridge pedem nome da mãe e autorização de antecedentes (o ERP exige o mesmo). */
export function exigeAntecedentesAreas(catalogo: CatalogoAreas, escolha: EscolhaAreas): boolean {
  return catalogo.areas.some((a) => a.exige_antecedentes && escolha.areas.includes(a.chave))
    || catalogo.cultos.some((c) => c.exige_antecedentes && escolha.cultos.includes(c.chave));
}

/** O que falta para a escolha estar completa (chave de tradução) ou "" quando está. */
export function faltaNaEscolhaAreas(escolha: EscolhaAreas): string {
  if (!escolha.areas.length) return "Escolha ao menos uma área em que você quer servir.";
  if (!escolha.cultos.length) return "Marque ao menos um culto em que você pode servir.";
  return "";
}

/** O pedaço do corpo da inscrição que leva a escolha (mesmo formato nos 2 endpoints do ERP). */
export function payloadDasAreas(escolha: EscolhaAreas): { areas: string[]; cultos: string[] } {
  return { areas: [...escolha.areas], cultos: [...escolha.cultos] };
}
