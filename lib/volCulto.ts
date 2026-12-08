// Escolha de CULTO → horários → funções na inscrição de voluntário (Fase 2 do
// Servir · 08/12/2026). Quem decide o que vale é o ERP
// (backend/utils/volCultoFuncoes.js · GET /public/voluntariado/cultos-funcoes);
// aqui só o que a tela precisa para mostrar e montar a escolha. Gêmeo de
// src/lib/volCultoFuncoes.ts do ERP. Nenhuma lista fixa de culto ou função.

export interface HorarioCulto { id: string; rotulo: string; turno?: "manha" | "noite" }
export interface FuncaoCulto { id: string; time_id?: string; time: string; funcao: string; rotulo: string; horarios: string[] }
export interface CultoCatalogo {
  chave: string; rotulo: string; pede_horario: boolean; exige_antecedentes: boolean;
  horarios: HorarioCulto[]; funcoes: FuncaoCulto[];
}
export interface CatalogoCultos { cultos: CultoCatalogo[]; max_funcoes: number }
export interface EscolhaCulto { culto: string; horarios: string[]; funcoes: string[] }

export const ESCOLHA_VAZIA: EscolhaCulto = { culto: "", horarios: [], funcoes: [] };

const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const texto = (v: unknown) => (typeof v === "string" ? v : "");

/** Normaliza a resposta do servidor; formato inesperado vira catálogo vazio (a tela mostra erro). */
export function catalogoDoServidor(raw: unknown): CatalogoCultos {
  const obj = (raw && typeof raw === "object" ? raw : {}) as { cultos?: unknown; max_funcoes?: unknown };
  const cultos = lista(obj.cultos).flatMap((c): CultoCatalogo[] => {
    const x = (c ?? {}) as Record<string, unknown>;
    if (!texto(x.chave) || !texto(x.rotulo)) return [];
    return [{
      chave: texto(x.chave),
      rotulo: texto(x.rotulo),
      pede_horario: x.pede_horario === true,
      exige_antecedentes: x.exige_antecedentes === true,
      horarios: lista(x.horarios).flatMap((h) => {
        const y = (h ?? {}) as Record<string, unknown>;
        return texto(y.id) && texto(y.rotulo) ? [{ id: texto(y.id), rotulo: texto(y.rotulo) }] : [];
      }),
      funcoes: lista(x.funcoes).flatMap((f) => {
        const y = (f ?? {}) as Record<string, unknown>;
        if (!texto(y.id) || !texto(y.funcao)) return [];
        return [{
          id: texto(y.id), time: texto(y.time), funcao: texto(y.funcao),
          rotulo: texto(y.rotulo) || texto(y.funcao),
          horarios: lista(y.horarios).filter((h): h is string => typeof h === "string"),
        }];
      }),
    }];
  });
  const max = typeof obj.max_funcoes === "number" && obj.max_funcoes > 0 ? obj.max_funcoes : 2;
  return { cultos, max_funcoes: max };
}

/** Funções que a tela mostra: no Domingo, só as que acontecem em algum horário marcado. */
export function funcoesVisiveis(culto: CultoCatalogo | undefined, horarios: string[]): FuncaoCulto[] {
  if (!culto) return [];
  if (culto.pede_horario && !horarios.length) return [];
  if (culto.chave !== "domingo") return culto.funcoes;
  return culto.funcoes.filter((f) => f.horarios.some((h) => horarios.includes(h)));
}

/** Liga/desliga uma função mantendo a ordem de interesse e o teto. */
export function alternarFuncao(sel: string[], id: string, max: number): string[] {
  if (sel.includes(id)) return sel.filter((x) => x !== id);
  return sel.length >= max ? sel : [...sel, id];
}

/** Liga/desliga um horário; some a função que deixou de existir nos horários marcados. */
export function alternarHorario(culto: CultoCatalogo | undefined, escolha: EscolhaCulto, id: string): EscolhaCulto {
  const horarios = escolha.horarios.includes(id) ? escolha.horarios.filter((x) => x !== id) : [...escolha.horarios, id];
  const visiveis = new Set(funcoesVisiveis(culto, horarios).map((f) => f.id));
  return { ...escolha, horarios, funcoes: escolha.funcoes.filter((f) => visiveis.has(f)) };
}

/** Trocar de culto zera horários e funções (pertencem ao culto anterior). */
export function escolherCulto(atual: EscolhaCulto, chave: string): EscolhaCulto {
  return { culto: atual.culto === chave ? "" : chave, horarios: [], funcoes: [] };
}

/** O que falta para a escolha estar completa (chave de tradução) ou "" quando está. */
export function faltaNaEscolha(culto: CultoCatalogo | undefined, escolha: EscolhaCulto): string {
  if (!culto) return "Escolha o culto em que você quer servir.";
  if (culto.pede_horario && !escolha.horarios.length) return "Escolha em qual horário você pode servir.";
  if (!escolha.funcoes.length) return "Escolha ao menos uma função.";
  return "";
}

/** O pedaço do corpo da inscrição que leva a escolha (mesmo formato nos 2 endpoints do ERP). */
export function payloadDaEscolha(escolha: EscolhaCulto): { culto: string; horarios: string[]; funcoes: string[] } {
  return { culto: escolha.culto, horarios: [...escolha.horarios], funcoes: [...escolha.funcoes] };
}
