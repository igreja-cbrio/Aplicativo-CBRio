import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { botaoNoCulto, botaoNoTime, enviouParaAlguem, textoDaPrevia, textoDoResultado, type PreviaConfirmacao } from "../lib/escalaConfirmacao";

const t = (s: string) => s;
const previa = (o: Partial<PreviaConfirmacao> = {}): PreviaConfirmacao => ({
  vai: 0, ja_receberam: 0, sem_telefone: 0, sairam: 0, sem_resposta: 0, pode_enviar: false, motivo_bloqueio: null, ...o,
});

describe("onde o botão de confirmação aparece", () => {
  const onde = { culto: false, times: ["t1"] };
  it("no time: só o que o servidor liberou, com gente sem resposta", () => {
    expect(botaoNoTime(onde, { team_id: "t1", pendentes: 2 }, false)).toBe(true);
    expect(botaoNoTime(onde, { team_id: "t2", pendentes: 2 }, false)).toBe(false);
    expect(botaoNoTime(onde, { team_id: "t1", pendentes: 0 }, false)).toBe(false);
    expect(botaoNoTime(onde, { team_id: null, pendentes: 2 }, false)).toBe(false);
  });
  it("leitor não vê o botão, nem servidor antigo (sem o campo)", () => {
    expect(botaoNoTime(onde, { team_id: "t1", pendentes: 2 }, true)).toBe(false);
    expect(botaoNoTime(undefined, { team_id: "t1", pendentes: 2 }, false)).toBe(false);
    expect(botaoNoCulto(undefined, [{ team_id: "t1", pendentes: 2 }], false)).toBe(false);
  });
  it("no culto: só quem supervisiona o culto inteiro", () => {
    const times = [{ team_id: "t1", pendentes: 0 }, { team_id: "t2", pendentes: 3 }];
    expect(botaoNoCulto(onde, times, false)).toBe(false);
    expect(botaoNoCulto({ culto: true, times: [] }, times, false)).toBe(true);
    expect(botaoNoCulto({ culto: true, times: [] }, times, true)).toBe(false);
    expect(botaoNoCulto({ culto: true, times: [] }, [{ team_id: "t1", pendentes: 0 }], false)).toBe(false);
  });
});

describe("texto da prévia e do resultado", () => {
  it("mostra só os números que existem, com singular e plural", () => {
    const txt = textoDaPrevia(previa({ vai: 1, ja_receberam: 3, sem_telefone: 2, sairam: 1, sem_resposta: 7, pode_enviar: true, sem_telefone_lista: [{ nome: "Ana" }, { nome: "Bia" }] }), t);
    expect(txt).toContain("1 pessoa vai receber agora");
    expect(txt).toContain("3 já receberam a confirmação deste culto");
    expect(txt).toContain("2 sem telefone no cadastro: Ana, Bia");
    expect(txt).toContain("1 pediu para não receber mensagens");
    expect(textoDaPrevia(previa({ vai: 4, sem_resposta: 4, pode_enviar: true }), t)).not.toContain("já rece");
  });
  it("o motivo do bloqueio vem do servidor e substitui a explicação", () => {
    const txt = textoDaPrevia(previa({ vai: 2, sem_resposta: 2, motivo_bloqueio: "A mensagem está em análise na Meta." }), t);
    expect(txt).toContain("A mensagem está em análise na Meta.");
    expect(txt).not.toContain("Cada pessoa recebe");
  });
  it("ninguém sem resposta", () => {
    expect(textoDaPrevia(previa(), t)).toBe("Ninguém está sem resposta aqui.");
  });
  it("resultado", () => {
    expect(textoDoResultado({ enfileirados: 5, falharam: 1, app_avisados: 2 }, t))
      .toBe("Confirmação enviada para 5 pessoas. 2 também receberam o aviso no app. 1 não entrou na fila e pode receber em um novo envio.");
    expect(textoDoResultado({ enfileirados: 0, falharam: 0, app_avisados: 0, mensagem: "Outro envio acabou de sair." }, t)).toBe("Outro envio acabou de sair.");
    expect(enviouParaAlguem({ enfileirados: 0, falharam: 3, app_avisados: 0 })).toBe(false);
    expect(enviouParaAlguem({ enfileirados: 1, falharam: 0, app_avisados: 0 })).toBe(true);
  });
});

describe("a tela só envia depois da prévia e do toque em Enviar", () => {
  const semComentarios = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^[ \t]*\/\/[^\n]*/gm, "");
  const tela = semComentarios(readFileSync(join(__dirname, "..", "app", "(app)", "(principal)", "escala-supervisor.tsx"), "utf8"));
  it("o POST vem depois da prévia e do `dlg.confirmar`, dentro da mesma função", () => {
    const ini = tela.indexOf("async function pedirConfirmacao(");
    expect(ini).toBeGreaterThan(-1);
    const corpo = tela.slice(ini, tela.indexOf("\n  }\n", ini));
    const previaPos = corpo.indexOf("getPreviaConfirmacao(");
    const perguntaPos = corpo.indexOf("dlg.confirmar(");
    const saidaPos = corpo.indexOf("if (!ok) return;");
    const envioPos = corpo.indexOf("enviarConfirmacaoEscala(");
    expect(previaPos).toBeGreaterThan(-1);
    expect(perguntaPos).toBeGreaterThan(previaPos);
    expect(saidaPos).toBeGreaterThan(perguntaPos);
    expect(envioPos).toBeGreaterThan(saidaPos);
    expect(corpo).toMatch(/if \(!previa\.pode_enviar\)[^\n]*return/);
  });
  it("o envio só é chamado nesse lugar", () => {
    expect(tela.split("enviarConfirmacaoEscala(").length - 1).toBe(1);
  });
});
