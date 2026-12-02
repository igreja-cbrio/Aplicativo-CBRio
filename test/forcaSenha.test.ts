// Barra de força da senha (02/12/2026 · Fase 5 da entrada).
// De 28/11 a 02/12 o Supabase recusou 103 cadastros por senha fraca em 51
// aparelhos. O quadro antigo dava três marcas verdes para `igreja123`, que o
// servidor recusava em seguida por constar em lista de senhas vazadas.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  AVISO_SENHA, TEXTOS_SENHA, avaliarSenha, chaveMensagemSenha, temDadoDaPessoa, temRepeticao, temSequencia,
} from "../lib/forcaSenha";
import { PRAZO_MS, URL_FAIXA, constaNaResposta, partirHash, senhaVazada } from "../lib/senhaVazada";
import { MENSAGENS_ERRO_AUTH } from "../lib/erroAuth";
import { TRANSLATIONS } from "../lib/translations";

const ler = (p: string) => fs.readFileSync(path.resolve(__dirname, "..", p), "utf8");
const nivel = (s: string, extra: object = {}) => avaliarSenha(s, { minimo: 6, ...extra }).nivel;
const motivos = (s: string, extra: object = {}) => avaliarSenha(s, { minimo: 6, ...extra }).motivos;

describe("a barra: vermelho não passa, amarelo e verde passam", () => {
  it("campo vazio não tem cor e não passa", () => {
    expect(avaliarSenha("", { minimo: 6 })).toEqual({ nivel: "vazia", motivos: [], passa: false });
  });
  it("precisa de maiúscula, minúscula e número", () => {
    expect(motivos("praiaverde7")).toEqual(["maiuscula"]);
    expect(motivos("PRAIAVERDE7")).toEqual(["minuscula"]);
    expect(motivos("PraiaVerde")).toEqual(["numero"]);
    expect(nivel("Praia7")).toBe("amarelo");
  });
  it("o mínimo é o que a tela manda (6 no cadastro, 8 em redefinir)", () => {
    expect(avaliarSenha("Praia7", { minimo: 6 }).passa).toBe(true);
    expect(avaliarSenha("Praia7", { minimo: 8 }).motivos).toEqual(["tamanho"]);
    expect(motivos("Pr7")).toContain("tamanho");
  });
  it("amarelo cumpre a regra; verde é mais longa ou tem símbolo", () => {
    expect(nivel("Praia7ver")).toBe("amarelo");
    expect(nivel("Praia7verde")).toBe("verde");
    expect(nivel("Praia7#x")).toBe("verde");
    expect(nivel("Pra7#x")).toBe("amarelo");
  });
  it("só amarelo e verde passam", () => {
    expect(avaliarSenha("Praia7ver", { minimo: 6 }).passa).toBe(true);
    expect(avaliarSenha("Praia7verde", { minimo: 6 }).passa).toBe(true);
    expect(avaliarSenha("praia7verde", { minimo: 6 }).passa).toBe(false);
  });
});

describe("senhas óbvias ficam vermelhas mesmo cumprindo a regra", () => {
  it("sequência de quatro ou mais, subindo ou descendo", () => {
    for (const s of ["Casa1234", "Abcd7xyz", "Casa4321x", "Senha7Azul", "Qwerty7x", "Cbrio2026x"]) expect(temSequencia(s), s).toBe(true);
    for (const s of ["Casa123x", "Praia7verde", "Rua19casa"]) expect(temSequencia(s), s).toBe(false);
    expect(motivos("Casa1234")).toEqual(["sequencia"]);
  });
  it("o mesmo caractere repetido", () => {
    expect(temRepeticao("Aaaaa1")).toBe(true);
    expect(temRepeticao("A1111b")).toBe(true);
    expect(temRepeticao("Aa1Aa1")).toBe(true);
    expect(temRepeticao("Praia7ver")).toBe(false);
  });
  it("pedaço do nome, do e-mail, do nascimento ou o CPF", () => {
    const ctx = { nome: "João Pedro da Silva", email: "jpsilva88@gmail.com", nascimento: "07/03/1988", cpf: "529.982.247-25" };
    expect(temDadoDaPessoa("Joao2026x", ctx)).toBe(true);
    expect(temDadoDaPessoa("Xsilva77", ctx)).toBe(true);
    expect(temDadoDaPessoa("Jpsilva88!", ctx)).toBe(true);
    expect(temDadoDaPessoa("Casa07031988", ctx)).toBe(true);
    expect(temDadoDaPessoa("Casa070388", ctx)).toBe(true);
    expect(temDadoDaPessoa("Aa52998224725", ctx)).toBe(true);
    expect(temDadoDaPessoa("Praia7verde", ctx)).toBe(false);
    // "da" tem duas letras: não vira regra.
    expect(temDadoDaPessoa("Cidade7x", ctx)).toBe(false);
    expect(temDadoDaPessoa("Casa07031988", { nascimento: "1988-03-07" })).toBe(true);
    expect(temDadoDaPessoa("Praia7verde", {})).toBe(false);
  });
});

describe("senha vazada", () => {
  it("o caso medido: cumpre a regra, a barra antiga dava verde, o servidor recusava", () => {
    expect(nivel("Igreja123x")).toBe("verde");
    expect(avaliarSenha("Igreja123x", { minimo: 6, vazada: true })).toEqual({ nivel: "vermelho", motivos: ["vazada"], passa: false });
  });
  it("não saber não bloqueia (sem rede o envio segue e o servidor decide)", () => {
    expect(avaliarSenha("Igreja123x", { minimo: 6, vazada: null }).passa).toBe(true);
    expect(avaliarSenha("Igreja123x", { minimo: 6, vazada: false }).passa).toBe(true);
  });
  it("só os 5 primeiros caracteres do hash formam o endereço", () => {
    const h = "5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8";
    expect(partirHash(h.toLowerCase())).toEqual({ prefixo: "5BAA6", sufixo: "1E4C9B93F3F0682250B6CF8331B7EE68FD8" });
    expect(partirHash("xyz")).toBeNull();
  });
  it("lê a resposta: final igual com contagem acima de zero", () => {
    const corpo = "0018A45C4D1DEF81644B54AB7F969B88D65:1\r\n1E4C9B93F3F0682250B6CF8331B7EE68FD8:3861493\r\nAAAA:0";
    expect(constaNaResposta(corpo, "1E4C9B93F3F0682250B6CF8331B7EE68FD8")).toBe(true);
    expect(constaNaResposta(corpo, "FFFF9B93F3F0682250B6CF8331B7EE68FD8")).toBe(false);
    // Linha de enchimento (Add-Padding) vem com zero e não conta.
    expect(constaNaResposta("1E4C9B93F3F0682250B6CF8331B7EE68FD8:0", "1E4C9B93F3F0682250B6CF8331B7EE68FD8")).toBe(false);
  });
  it("a senha não vai na rede: só o prefixo, com enchimento", async () => {
    const pedidos: { url: string; headers: Record<string, string> }[] = [];
    const deps = {
      sha1: async () => "5baa61e4c9b93f3f0682250b6cf8331b7ee68fd8",
      buscar: async (url: string, init: { headers: Record<string, string> }) => {
        pedidos.push({ url, headers: init.headers });
        return { ok: true, text: async () => "1E4C9B93F3F0682250B6CF8331B7EE68FD8:9" };
      },
    };
    expect(await senhaVazada("Segredo-Meu7", deps)).toBe(true);
    expect(pedidos).toEqual([{ url: URL_FAIXA + "5BAA6", headers: { "Add-Padding": "true" } }]);
    expect(pedidos[0].url).not.toContain("Segredo");
    expect(pedidos[0].url.length).toBe(URL_FAIXA.length + 5);
  });
  it("falha aberta: erro de rede, resposta ruim ou hash estranho viram 'não sei'", async () => {
    const sha1 = async () => "5baa61e4c9b93f3f0682250b6cf8331b7ee68fd8";
    expect(await senhaVazada("x", { sha1, buscar: async () => { throw new Error("Network request failed"); } })).toBeNull();
    expect(await senhaVazada("x", { sha1, buscar: async () => ({ ok: false, text: async () => "" }) })).toBeNull();
    expect(await senhaVazada("x", { sha1: async () => "curto", buscar: async () => ({ ok: true, text: async () => "" }) })).toBeNull();
    expect(await senhaVazada("x", { sha1: async () => { throw new Error("sem módulo"); }, buscar: async () => ({ ok: true, text: async () => "" }) })).toBeNull();
    expect(await senhaVazada("", { sha1, buscar: async () => ({ ok: true, text: async () => "" }) })).toBeNull();
    expect(await senhaVazada("x", { sha1, buscar: async () => ({ ok: true, text: async () => "ABC:1" }) })).toBe(false);
  });
  it("o prazo é curto: a tela não fica esperando a rede", () => {
    expect(PRAZO_MS).toBeLessThanOrEqual(3000);
  });
});

describe("o que a pessoa lê", () => {
  it("vazada tem prioridade de explicação sobre a regra geral", () => {
    expect(chaveMensagemSenha(["vazada"])).toBe(AVISO_SENHA.vazada);
    expect(chaveMensagemSenha(["maiuscula", "dados"])).toBe(AVISO_SENHA.dados);
    expect(chaveMensagemSenha(["maiuscula", "numero"])).toBe("A senha precisa ter letra maiúscula, letra minúscula e número.");
  });
  it("a recusa do servidor fala em senha vazada, não em misturar letras e números", () => {
    expect(MENSAGENS_ERRO_AUTH.senha_fraca).toBe(AVISO_SENHA.vazada);
    expect(MENSAGENS_ERRO_AUTH.senha_fraca).not.toMatch(/misturando/);
  });
  it("todo texto tem tradução", () => {
    for (const chave of [...TEXTOS_SENHA, "Força da senha", "Uma letra maiúscula", "Uma letra minúscula", "Um número"]) {
      expect(TRANSLATIONS[chave], chave).toBeTruthy();
    }
  });
});

describe("as telas", () => {
  it.each([
    ["app/(auth)/cadastro.tsx", 6, "password"],
    ["app/(auth)/redefinir-senha.tsx", 8, "senha"],
  ])("%s mostra a barra e confere a senha ANTES de enviar", (p, minimo, variavel) => {
    const fonte = ler(p);
    expect(fonte).toContain(`<ForcaSenha avaliacao={forca} minimo={${minimo}} />`);
    expect(fonte).toContain(`useSenhaVazada(${variavel}, ${minimo})`);
    const barrado = fonte.indexOf("if (!forcaNoEnvio.passa) {");
    expect(barrado).toBeGreaterThan(0);
    const envio = fonte.indexOf(p.includes("cadastro") ? "await signUp(" : "await currentAttempt.save(");
    expect(barrado).toBeLessThan(envio);
    expect(fonte).toContain(`vazada: await conferir(${variavel})`);
  });
  it("o cadastro passa nome, e-mail, nascimento e CPF para a régua", () => {
    expect(ler("app/(auth)/cadastro.tsx")).toContain("const dadosSenha = { minimo: 6, nome, email, nascimento, cpf };");
  });
  it("a telemetria leva só o nome do motivo e a tela", () => {
    for (const p of ["app/(auth)/cadastro.tsx", "app/(auth)/redefinir-senha.tsx"]) {
      expect(ler(p)).toMatch(/trackEvento\("senha_barrada", \{ reason: forcaNoEnvio\.motivos\[0\], label: "(cadastro|redefinir)" \}\);/);
    }
    expect(ler("app/(auth)/redefinir-senha.tsx")).toContain('trackEventoJa("senha_fraca", { reason: "senha_fraca", label: "redefinir" })');
  });
  it("o gancho consulta pelo módulo de hash do aparelho e nunca guarda a senha fora da memória", () => {
    const gancho = ler("lib/useSenhaVazada.ts");
    expect(gancho).toContain("CryptoDigestAlgorithm.SHA1");
    expect(gancho).not.toMatch(/AsyncStorage|SecureStore|trackEvento/);
    expect(ler("lib/senhaVazada.ts")).not.toMatch(/AsyncStorage|SecureStore|trackEvento|console\./);
  });
});
