// QUEM ENTRA POR GOOGLE OU APPLE (02/12/2026 · Fase 5 da entrada).
//
// Medido de 28/11 a 02/12: Apple 34 contas, 27 liberadas (79%); Google 55 e 51;
// e-mail 162 e 146. Quem entra por Google ou Apple cria a conta ANTES de qualquer
// campo e caía numa tela que não dizia que o login tinha dado certo, pedia para
// escolher entre dois caminhos e, na Apple, abria o nome com o pedaço do e-mail
// (33 das 34 contas Apple tinham nome de uma palavra só).
//
// Pedido do Marcos (02/12): um fluxo só, que passe pelos campos que precisamos e
// pela busca da pessoa no cadastro. A tela agora começa pelo CPF: o servidor
// procura, e daí segue para o código (já tem cadastro) ou para o formulário
// (não tem), sem a pessoa escolher caminho.
//
// Régua PURA (sem React, sem rede). A tela é `completar-cadastro.tsx`.

export type ProvedorConta = "google" | "apple" | "email";

type ContaLida = {
  email?: string | null;
  app_metadata?: { provider?: unknown } | null;
  user_metadata?: Record<string, unknown> | null;
} | null | undefined;

export function provedorDaConta(conta: ContaLida): ProvedorConta {
  const p = conta?.app_metadata?.provider;
  return p === "google" || p === "apple" ? p : "email";
}

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const soLetrasENumeros = (s: string) => semAcento(s).replace(/[^a-z0-9]/g, "");
const limpar = (s: unknown) => (typeof s === "string" ? s.trim().replace(/\s+/g, " ") : "");

/** O nome que a Apple entrega (só na PRIMEIRA autorização da conta), ou null. */
export function nomeDaApple(fullName: { givenName?: string | null; middleName?: string | null; familyName?: string | null } | null | undefined): string | null {
  if (!fullName) return null;
  const nome = [fullName.givenName, fullName.middleName, fullName.familyName].map(limpar).filter(Boolean).join(" ");
  return nome || null;
}

/** O nome que o provedor do login deixou na conta (Google: `full_name`; Apple: o que gravamos). */
export function nomeDoProvedor(conta: ContaLida): string {
  const m = conta?.user_metadata ?? {};
  return limpar(m.full_name) || limpar(m.name);
}

function serve(nome: string, email: string): boolean {
  if (!nome || nome.includes("@") || !/[a-zà-ÿ]/i.test(nome)) return false;
  // Pedaço do e-mail não é nome: era o que abria no campo de quem entra pela Apple
  // (e, com "Ocultar meu e-mail", um código aleatório).
  const usuario = soLetrasENumeros(email.split("@")[0] || "");
  // Só vale para palavra única: "João Silva" com e-mail joao.silva@ é nome de verdade.
  return !(usuario && !nome.includes(" ") && soLetrasENumeros(nome) === usuario);
}

/**
 * O que vai no campo "Nome completo" quando o formulário abre. Prefere um nome
 * com sobrenome; nunca devolve e-mail nem pedaço de e-mail. Vazio = a pessoa digita.
 */
export function nomeParaPreencher(input: { nomeProvedor?: string | null; nomePerfil?: string | null; email?: string | null }): string {
  const email = limpar(input.email);
  const candidatos = [limpar(input.nomeProvedor), limpar(input.nomePerfil)].filter((n) => serve(n, email));
  return candidatos.find((n) => n.includes(" ")) ?? candidatos[0] ?? "";
}

/** Título e explicação do topo da tela. Chaves de tradução; `{email}` é trocado pela tela. */
export function textoDeEntrada(provedor: ProvedorConta, temEmail: boolean): { titulo: string; explicacao: string } {
  const titulo = "Falta um passo para entrar";
  if (provedor === "google" && temEmail) {
    return { titulo, explicacao: "Você entrou com o Google ({email}). Agora digite seu CPF: se você já tem cadastro na igreja, a gente acha; se não tem, você preenche na hora." };
  }
  if (provedor === "apple") {
    return { titulo, explicacao: "Você entrou com a Apple. Agora digite seu CPF: se você já tem cadastro na igreja, a gente acha; se não tem, você preenche na hora." };
  }
  return { titulo, explicacao: "Digite seu CPF: se você já tem cadastro na igreja, a gente acha; se não tem, você preenche na hora." };
}

export const TEXTOS_ENTRADA: readonly string[] = (["google", "apple", "email"] as const)
  .flatMap((p) => [textoDeEntrada(p, true).titulo, textoDeEntrada(p, true).explicacao])
  .filter((v, i, a) => a.indexOf(v) === i);

// MEDIÇÃO DOS PASSOS. Até aqui só o formulário era medido: quem parava no CPF, na
// escolha do canal ou no código não deixava rastro, e "Sair da conta" também não.
export const EVENTO_PASSO = "identidade_passo";
export const EVENTO_SAIU = "identidade_saiu";
export const EVENTO_LOGIN_OK = "login_provedor_ok";
export type PassoEntrada = "cpf" | "canal" | "codigo" | "form";

/** Só nomes nossos: o passo e por onde a pessoa entrou. */
export function propsDoPasso(passo: PassoEntrada, provedor: ProvedorConta): { label: PassoEntrada; source: ProvedorConta } {
  return { label: passo, source: provedor };
}
