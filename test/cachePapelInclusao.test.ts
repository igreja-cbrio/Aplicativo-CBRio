// Cache do papel da equipe de inclusão do Kids (07/12/2026): 5 minutos em
// memória, chave pela conta logada, só sucesso é guardado e a atualização
// manual ignora o cache. Relógio injetado (sem depender da hora da máquina).
import { describe, expect, it, vi } from "vitest";
import { TTL_PAPEL_INCLUSAO_MS, criarCachePapelInclusao } from "../lib/cachePapelInclusao";

function montar() {
  let agora = Date.parse("2026-12-13T12:00:00Z");
  const cache = criarCachePapelInclusao(TTL_PAPEL_INCLUSAO_MS, () => agora);
  return { cache, passar: (ms: number) => { agora += ms; } };
}

describe("cachePapelInclusao", () => {
  it("TTL é de 5 minutos", () => {
    expect(TTL_PAPEL_INCLUSAO_MS).toBe(5 * 60 * 1000);
  });

  it("dentro dos 5 minutos não pergunta de novo; depois deles, pergunta", async () => {
    const { cache, passar } = montar();
    const buscar = vi.fn().mockResolvedValue({ equipe: true, lista: false });
    expect(await cache.obter("conta-a", buscar)).toEqual({ equipe: true, lista: false });
    passar(TTL_PAPEL_INCLUSAO_MS - 1);
    expect(await cache.obter("conta-a", buscar)).toEqual({ equipe: true, lista: false });
    expect(buscar).toHaveBeenCalledTimes(1);

    // Expirou: vai ao servidor e vale a resposta nova.
    passar(1);
    buscar.mockResolvedValue({ equipe: false, lista: false });
    expect(await cache.obter("conta-a", buscar)).toEqual({ equipe: false, lista: false });
    expect(buscar).toHaveBeenCalledTimes(2);
  });

  it("guarda também o 'não é da equipe' (é a resposta de quase todo mundo)", async () => {
    const { cache } = montar();
    const buscar = vi.fn().mockResolvedValue({ equipe: false, lista: false });
    await cache.obter("conta-a", buscar);
    await cache.obter("conta-a", buscar);
    expect(buscar).toHaveBeenCalledTimes(1);
  });

  it("não mistura contas: a troca de conta nunca herda o papel da outra", async () => {
    const { cache } = montar();
    const buscarA = vi.fn().mockResolvedValue({ equipe: true, lista: true });
    const buscarB = vi.fn().mockResolvedValue({ equipe: false, lista: false });
    expect((await cache.obter("conta-a", buscarA)).equipe).toBe(true);
    expect((await cache.obter("conta-b", buscarB)).equipe).toBe(false);
    expect(buscarB).toHaveBeenCalledTimes(1);
    // Voltar para a conta A pergunta de novo (nada da B serve para ela).
    expect((await cache.obter("conta-a", buscarA)).equipe).toBe(true);
    expect(buscarA).toHaveBeenCalledTimes(2);
  });

  it("não guarda erro: a próxima abertura pergunta de novo", async () => {
    const { cache } = montar();
    const buscar = vi.fn()
      .mockRejectedValueOnce(Object.assign(new Error("Erro 500"), { status: 500 }))
      .mockResolvedValue({ equipe: true, lista: false });
    await expect(cache.obter("conta-a", buscar)).rejects.toThrow("Erro 500");
    expect(await cache.obter("conta-a", buscar)).toEqual({ equipe: true, lista: false });
    expect(buscar).toHaveBeenCalledTimes(2);
  });

  it("erro numa atualização manual derruba o que havia para a conta", async () => {
    const { cache } = montar();
    const buscar = vi.fn().mockResolvedValue({ equipe: true, lista: false });
    await cache.obter("conta-a", buscar);
    buscar.mockRejectedValueOnce(new Error("sem rede"));
    await expect(cache.obter("conta-a", buscar, { forcar: true })).rejects.toThrow("sem rede");
    buscar.mockResolvedValue({ equipe: false, lista: false });
    expect((await cache.obter("conta-a", buscar)).equipe).toBe(false);
    expect(buscar).toHaveBeenCalledTimes(3);
  });

  it("atualização manual (forcar) ignora o cache e grava a resposta nova", async () => {
    const { cache } = montar();
    const buscar = vi.fn().mockResolvedValue({ equipe: false, lista: false });
    await cache.obter("conta-a", buscar);
    buscar.mockResolvedValue({ equipe: true, lista: false });
    expect((await cache.obter("conta-a", buscar, { forcar: true })).equipe).toBe(true);
    expect((await cache.obter("conta-a", buscar)).equipe).toBe(true);
    expect(buscar).toHaveBeenCalledTimes(2);
  });

  it("sem conta (sem sessão) busca sempre e não guarda", async () => {
    const { cache } = montar();
    const buscar = vi.fn().mockResolvedValue({ equipe: true, lista: false });
    await cache.obter(null, buscar);
    await cache.obter(undefined, buscar);
    await cache.obter("", buscar);
    expect(buscar).toHaveBeenCalledTimes(3);
    // E nada vazou para uma conta de verdade.
    const buscarA = vi.fn().mockResolvedValue({ equipe: false, lista: false });
    expect((await cache.obter("conta-a", buscarA)).equipe).toBe(false);
    expect(buscarA).toHaveBeenCalledTimes(1);
  });

  it("fail-closed: resposta estranha vira 'não é da equipe' e quem lê não altera o guardado", async () => {
    const { cache } = montar();
    const buscar = vi.fn().mockResolvedValue({ equipe: "sim" });
    const p = await cache.obter("conta-a", buscar);
    expect(p).toEqual({ equipe: false, lista: false });
    p.equipe = true;
    expect((await cache.obter("conta-a", buscar)).equipe).toBe(false);
  });

  it("limpar esquece tudo", async () => {
    const { cache } = montar();
    const buscar = vi.fn().mockResolvedValue({ equipe: true, lista: false });
    await cache.obter("conta-a", buscar);
    cache.limpar();
    await cache.obter("conta-a", buscar);
    expect(buscar).toHaveBeenCalledTimes(2);
  });
});
