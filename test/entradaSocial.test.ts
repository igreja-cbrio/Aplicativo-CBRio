// Entrada por Google/Apple em um fluxo só (02/12/2026 · Fase 5 da entrada).
// De 28/11 a 02/12: Apple 34 contas, 27 liberadas; 33 das 34 com nome de uma
// palavra só (o pedaço do e-mail). A tela não dizia que o login tinha dado certo
// e pedia para escolher entre dois caminhos antes de qualquer campo.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  EVENTO_LOGIN_OK, EVENTO_PASSO, EVENTO_SAIU, TEXTOS_ENTRADA, nomeDaApple, nomeDoProvedor, nomeParaPreencher,
  propsDoPasso, provedorDaConta, textoDeEntrada,
} from "../lib/entradaSocial";
import { TRANSLATIONS } from "../lib/translations";

const ler = (p: string) => fs.readFileSync(path.resolve(__dirname, "..", p), "utf8");
const TELA = "app/(app)/(principal)/completar-cadastro.tsx";

describe("por onde a pessoa entrou", () => {
  it("lê o provedor da conta; o que não for Google nem Apple é e-mail", () => {
    expect(provedorDaConta({ app_metadata: { provider: "google" } })).toBe("google");
    expect(provedorDaConta({ app_metadata: { provider: "apple" } })).toBe("apple");
    expect(provedorDaConta({ app_metadata: { provider: "email" } })).toBe("email");
    expect(provedorDaConta({ app_metadata: {} })).toBe("email");
    expect(provedorDaConta(null)).toBe("email");
  });
});

describe("o nome que abre no formulário", () => {
  it("Google: o nome completo do provedor", () => {
    expect(nomeParaPreencher({ nomeProvedor: "Maria Souza Lima", nomePerfil: "Maria Souza Lima", email: "maria@gmail.com" })).toBe("Maria Souza Lima");
  });
  it("Apple: o pedaço do e-mail NÃO é nome", () => {
    expect(nomeParaPreencher({ nomePerfil: "joao.silva", email: "joao.silva@icloud.com" })).toBe("");
    expect(nomeParaPreencher({ nomePerfil: "joaosilva", email: "joao.silva@icloud.com" })).toBe("");
  });
  it("Apple com e-mail oculto: o código aleatório não é nome", () => {
    expect(nomeParaPreencher({ nomePerfil: "x7k2m9qp4d", email: "x7k2m9qp4d@privaterelay.appleid.com" })).toBe("");
  });
  it("nunca devolve e-mail", () => {
    expect(nomeParaPreencher({ nomePerfil: "maria@gmail.com", email: "maria@gmail.com" })).toBe("");
  });
  it("o nome que a Apple entregou vence o pedaço do e-mail", () => {
    expect(nomeParaPreencher({ nomeProvedor: "João Silva", nomePerfil: "joao.silva", email: "joao.silva@icloud.com" })).toBe("João Silva");
  });
  it("prefere o nome com sobrenome", () => {
    expect(nomeParaPreencher({ nomeProvedor: "Maria", nomePerfil: "Maria Souza", email: "m@x.com" })).toBe("Maria Souza");
    expect(nomeParaPreencher({ nomeProvedor: "Maria", nomePerfil: "", email: "outra@x.com" })).toBe("Maria");
  });
  it("sem nada que sirva, o campo abre vazio", () => {
    expect(nomeParaPreencher({})).toBe("");
    expect(nomeParaPreencher({ nomePerfil: "12345", email: "a@b.com" })).toBe("");
  });
  it("monta o nome da Apple e ignora o que veio vazio", () => {
    expect(nomeDaApple({ givenName: "João", middleName: null, familyName: " Silva " })).toBe("João Silva");
    expect(nomeDaApple({ givenName: null, familyName: null })).toBeNull();
    expect(nomeDaApple(null)).toBeNull();
  });
  it("lê o nome que o provedor deixou na conta", () => {
    expect(nomeDoProvedor({ user_metadata: { full_name: " Maria  Souza " } })).toBe("Maria Souza");
    expect(nomeDoProvedor({ user_metadata: { name: "Maria Souza" } })).toBe("Maria Souza");
    expect(nomeDoProvedor({ user_metadata: { full_name: 7 } })).toBe("");
    expect(nomeDoProvedor(null)).toBe("");
  });
});

describe("o que a pessoa lê ao chegar", () => {
  it("diz que o login deu certo e que falta um passo", () => {
    expect(textoDeEntrada("google", true).titulo).toBe("Falta um passo para entrar");
    expect(textoDeEntrada("google", true).explicacao).toContain("Você entrou com o Google ({email})");
    expect(textoDeEntrada("apple", true).explicacao).toContain("Você entrou com a Apple");
    // A Apple pode esconder o e-mail: o texto não mostra endereço.
    expect(textoDeEntrada("apple", true).explicacao).not.toContain("{email}");
    expect(textoDeEntrada("email", true).explicacao).not.toContain("Você entrou");
    expect(textoDeEntrada("google", false).explicacao).not.toContain("{email}");
  });
  it("todo texto fala do CPF e tem tradução", () => {
    for (const p of ["google", "apple", "email"] as const) expect(textoDeEntrada(p, true).explicacao).toContain("CPF");
    for (const chave of TEXTOS_ENTRADA) expect(TRANSLATIONS[chave], chave).toBeTruthy();
  });
});

describe("a tela: um fluxo só", () => {
  const fonte = ler(TELA);
  it("começa pelo CPF, sem a escolha entre dois caminhos", () => {
    expect(fonte).toContain('useState<Passo>("cpf")');
    expect(fonte).toContain('type Passo = "cpf" | "canal" | "codigo" | "form";');
    expect(fonte).not.toContain('setPasso("escolha")');
    expect(fonte).not.toContain("Já sou cadastrado");
    expect(fonte).not.toContain("É meu primeiro cadastro");
  });
  it("CPF que não está no cadastro abre o formulário com o CPF já preenchido", () => {
    const i = fonte.indexOf('t("Não encontramos esse CPF. Preencha seus dados — é rápido.")');
    expect(i).toBeGreaterThan(0);
    const trecho = fonte.slice(i, i + 200);
    expect(trecho).toContain("setCpfForm(mascaraCpf(cpf));");
    expect(trecho).toContain('setPasso("form");');
  });
  it("o nome do formulário passa pela régua (nunca o pedaço do e-mail)", () => {
    expect(fonte).toContain("nomeParaPreencher({ nomeProvedor: nomeDoProvedor(user), nomePerfil: membro.nome, email: user?.email })");
    expect(fonte).not.toContain('if (membro.nome && !membro.nome.includes("@")) setNome(membro.nome);');
  });
  it("o topo usa o texto da régua, com o e-mail da conta", () => {
    expect(fonte).toContain("t(entrada.titulo)");
    expect(fonte).toContain('t(entrada.explicacao).replace("{email}", user?.email ?? "")');
  });
});

describe("medição: todo passo deixa rastro", () => {
  it("só nomes nossos nas props", () => {
    expect(propsDoPasso("codigo", "apple")).toEqual({ label: "codigo", source: "apple" });
    const aceitas = new Set(["message", "fatal", "screen", "route", "action", "reason", "status_code", "endpoint", "permission", "notification_type", "source", "entity_id", "label"]);
    for (const chave of Object.keys(propsDoPasso("cpf", "google"))) expect(aceitas.has(chave), chave).toBe(true);
  });
  it("a tela registra cada passo e o 'Sair da conta'", () => {
    const fonte = ler(TELA);
    expect(fonte).toContain("trackEvento(EVENTO_PASSO, propsDoPasso(passo, provedor));");
    const sair = fonte.indexOf("trackEventoJa(EVENTO_SAIU, propsDoPasso(passo, provedor));");
    expect(sair).toBeGreaterThan(0);
    expect(sair).toBeLessThan(fonte.indexOf("signOut();", sair));
    expect([EVENTO_PASSO, EVENTO_SAIU, EVENTO_LOGIN_OK]).toEqual(["identidade_passo", "identidade_saiu", "login_provedor_ok"]);
  });
  it("o login por Google e por Apple registra o sucesso", () => {
    const auth = ler("contexts/AuthContext.tsx");
    expect(auth.match(/trackEvento\(EVENTO_LOGIN_OK, \{ label: "google" \}\);/g)?.length).toBe(2);
    expect(auth).toContain('trackEvento(EVENTO_LOGIN_OK, { label: "apple" });');
  });
  it("o nome da Apple é guardado na conta, sem travar a entrada se falhar", () => {
    const auth = ler("contexts/AuthContext.tsx");
    expect(auth).toContain("const nomeApple = nomeDaApple(credential.fullName);");
    expect(auth).toContain("if (nomeApple) void supabase.auth.updateUser({ data: { full_name: nomeApple } }).catch(() => {});");
  });
});
