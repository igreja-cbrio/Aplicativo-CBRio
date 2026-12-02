// FORÇA DA SENHA · a barra vermelho / amarelo / verde (02/12/2026 · Fase 5 da entrada).
//
// De 28/11 a 02/12 o Supabase recusou 103 cadastros por senha fraca (51 aparelhos).
// O quadro "Como criar sua senha" dava três marcas verdes para `igreja123`, e o
// servidor recusava em seguida: a tela dizia que estava bom e não estava.
//
// Regra pedida pelo Marcos (02/12): barra clássica; amarelo e verde passam;
// vermelho não passa. Vermelho = curta, sem maiúscula, minúscula ou número,
// sequência ou repetição óbvia, pedaço do nome, do e-mail ou do nascimento, ou
// senha que consta em lista de senhas vazadas (ver lib/senhaVazada.ts: é a mesma
// base que o Supabase consulta, por isso a barra para de mentir).
//
// ⚠️ O MÍNIMO de caracteres continua vindo da tela (6 no cadastro, 8 em redefinir):
// decisão do Marcos, não desta régua.
// ⚠️ Régua PURA (sem React, sem rede). `vazada` chega de fora, já resolvida.
// ⚠️ Nada daqui sai do aparelho: a régua só devolve nomes de motivo.

export type NivelSenha = "vazia" | "vermelho" | "amarelo" | "verde";

export type MotivoSenha =
  | "tamanho"
  | "maiuscula"
  | "minuscula"
  | "numero"
  | "sequencia"
  | "repeticao"
  | "dados"
  | "vazada";

export type ContextoSenha = {
  minimo: number;
  nome?: string | null;
  email?: string | null;
  /** Qualquer formato: só os dígitos importam (dd/mm/aaaa ou aaaa-mm-dd). */
  nascimento?: string | null;
  cpf?: string | null;
  /** true = consta em lista de senhas vazadas; null/undefined = não se sabe. */
  vazada?: boolean | null;
};

export type AvaliacaoSenha = {
  nivel: NivelSenha;
  /** Por que está vermelha, na ordem em que a tela mostra. Vazio = passa. */
  motivos: MotivoSenha[];
  passa: boolean;
};

const PALAVRAS_OBVIAS = ["senha", "password", "qwerty", "asdfgh", "cbrio"];
const TAMANHO_VERDE = 10;

function semAcento(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Quatro ou mais caracteres seguidos subindo ou descendo (1234, dcba, 9876). */
export function temSequencia(senha: string): boolean {
  const s = semAcento(senha);
  if (PALAVRAS_OBVIAS.some((p) => s.includes(p))) return true;
  let sobe = 1;
  let desce = 1;
  for (let i = 1; i < s.length; i++) {
    const a = s.charCodeAt(i - 1);
    const b = s.charCodeAt(i);
    const alfanum = /[a-z0-9]/.test(s[i]) && /[a-z0-9]/.test(s[i - 1]);
    sobe = alfanum && b === a + 1 ? sobe + 1 : 1;
    desce = alfanum && b === a - 1 ? desce + 1 : 1;
    if (sobe >= 4 || desce >= 4) return true;
  }
  return false;
}

/** O mesmo caractere quatro vezes seguidas, ou menos de quatro caracteres diferentes. */
export function temRepeticao(senha: string): boolean {
  if (/(.)\1{3,}/.test(senha)) return true;
  return senha.length > 0 && new Set(senha.toLowerCase()).size < 4;
}

function pedacosDoNascimento(nascimento: string): string[] {
  const d = nascimento.replace(/\D/g, "");
  if (d.length !== 8) return [];
  // Aceita aaaammdd e ddmmaaaa: o ano é o bloco que começa com 19 ou 20.
  const iso = /^(19|20)/.test(d) && Number(d.slice(4, 6)) <= 12;
  const [dia, mes, ano] = iso ? [d.slice(6, 8), d.slice(4, 6), d.slice(0, 4)] : [d.slice(0, 2), d.slice(2, 4), d.slice(4, 8)];
  return [dia + mes + ano, dia + mes + ano.slice(2), ano + mes + dia];
}

/** A senha repete um pedaço do nome, do e-mail, do nascimento ou o CPF. */
export function temDadoDaPessoa(senha: string, ctx: Pick<ContextoSenha, "nome" | "email" | "nascimento" | "cpf">): boolean {
  const s = semAcento(senha);
  const digitos = senha.replace(/\D/g, "");
  const partesNome = semAcento(ctx.nome ?? "").split(/[^a-z]+/).filter((p) => p.length >= 4);
  if (partesNome.some((p) => s.includes(p))) return true;
  const usuarioEmail = semAcento(ctx.email ?? "").split("@")[0].replace(/[^a-z0-9]/g, "");
  if (usuarioEmail.length >= 4 && s.replace(/[^a-z0-9]/g, "").includes(usuarioEmail)) return true;
  if (pedacosDoNascimento(ctx.nascimento ?? "").some((p) => digitos.includes(p))) return true;
  const cpf = (ctx.cpf ?? "").replace(/\D/g, "");
  if (cpf.length === 11 && digitos.includes(cpf)) return true;
  return false;
}

export function avaliarSenha(senha: string, ctx: ContextoSenha): AvaliacaoSenha {
  if (!senha) return { nivel: "vazia", motivos: [], passa: false };
  const motivos: MotivoSenha[] = [];
  if (senha.length < ctx.minimo) motivos.push("tamanho");
  if (!/[A-ZÀ-Ý]/.test(senha)) motivos.push("maiuscula");
  if (!/[a-zà-ÿ]/.test(senha)) motivos.push("minuscula");
  if (!/\d/.test(senha)) motivos.push("numero");
  if (temSequencia(senha)) motivos.push("sequencia");
  if (temRepeticao(senha)) motivos.push("repeticao");
  if (temDadoDaPessoa(senha, ctx)) motivos.push("dados");
  if (ctx.vazada === true) motivos.push("vazada");
  if (motivos.length > 0) return { nivel: "vermelho", motivos, passa: false };
  const forte = senha.length >= TAMANHO_VERDE || (senha.length >= 8 && /[^A-Za-zÀ-ÿ0-9]/.test(senha));
  return { nivel: forte ? "verde" : "amarelo", motivos: [], passa: true };
}

/** Os quatro itens fixos da lista (o que a senha precisa ter). */
export const REQUISITOS_SENHA: readonly MotivoSenha[] = ["tamanho", "maiuscula", "minuscula", "numero"];

/** Texto de cada problema que não é item da lista. Chaves de tradução. */
export const AVISO_SENHA: Record<Exclude<MotivoSenha, "tamanho" | "maiuscula" | "minuscula" | "numero">, string> = {
  sequencia: "Evite sequências como 1234, abcd ou a palavra senha.",
  repeticao: "Evite repetir o mesmo caractere várias vezes.",
  dados: "Não use seu nome, seu e-mail nem sua data de nascimento na senha.",
  vazada: "Essa senha aparece em listas de senhas vazadas na internet. Crie outra bem diferente: trocar ou acrescentar um número não resolve.",
};

export const ROTULO_NIVEL: Record<Exclude<NivelSenha, "vazia">, string> = {
  vermelho: "Senha fraca",
  amarelo: "Senha boa",
  verde: "Senha forte",
};

const REGRA_SENHA = "A senha precisa ter letra maiúscula, letra minúscula e número.";
export const TEXTOS_SENHA: readonly string[] = [REGRA_SENHA, ...Object.values(AVISO_SENHA), ...Object.values(ROTULO_NIVEL)];

/** O que dizer quando o envio é barrado: o aviso específico, ou a regra geral. */
export function chaveMensagemSenha(motivos: readonly MotivoSenha[]): string {
  const aviso = motivos.find((m): m is keyof typeof AVISO_SENHA => m in AVISO_SENHA);
  return aviso ? AVISO_SENHA[aviso] : REGRA_SENHA;
}
