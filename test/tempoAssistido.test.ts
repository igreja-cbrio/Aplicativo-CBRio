// Investir · todo conteúdo do app conta (01/12/2026).
//
// ⚠️ A tabela de casos de `videoConcluido` é a MESMA que a migration do ERP
// `20261201170000_investir_atividades.sql` confere em `fn_investir_video_concluido`
// (o servidor decide; o app só sabe QUANDO mandar). Mudou uma, muda a outra.
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { semComentarios } from "../scripts/semComentarios.mjs";
import { avancar, PROGRESSO_INICIAL, videoConcluido, type Progresso } from "../lib/tempoAssistido";
import { htmlDoVideo } from "../lib/videoDevocional";
import { htmlDoVimeo } from "../lib/conteudos";
import { rotaPai } from "../lib/hierarquia";

const rpc = vi.fn();
const track = vi.fn();
vi.mock("../lib/supabase", () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));
vi.mock("../lib/telemetria", () => ({ trackEvento: (...a: unknown[]) => track(...a) }));

describe("régua do vídeo · espelho de fn_investir_video_concluido", () => {
  // [segundos assistidos, duração, conta?]
  const CASOS: [number, number, boolean][] = [
    [0, 60, false],
    [47.9, 60, false],
    [48, 60, true],
    [60, 60, true],
    [1199, 3600, false],
    [1200, 3600, true],
    [1200, 1500, true],
    [1199.9, 1500, false],
    [30, 0, false],
    [10, 10, true],
    [7.9, 10, false],
    // Revisão de 01/12: o arredondamento para inteiro derrubava este (50 de 63 < 50,4).
    [50.45, 63, true],
  ];
  for (const [seg, dur, esperado] of CASOS) {
    it(`${seg}s de ${dur}s → ${esperado ? "conta" : "não conta"}`, () => {
      expect(videoConcluido(seg, dur)).toBe(esperado);
    });
  }
});

describe("tempo assistido · só soma o que tocou", () => {
  const tocar = (ts: number[], p: Progresso = PROGRESSO_INICIAL) => ts.reduce(avancar, p);
  it("tocar de 0 a 10 de segundo em segundo soma 10", () => {
    expect(tocar([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]).segundos).toBe(10);
  });
  it("pular para o fim não soma o pulo", () => {
    expect(tocar([0, 1, 2, 58, 59, 60]).segundos).toBe(4);
  });
  it("pausado (mesmo tempo repetido) não soma", () => {
    expect(tocar([5, 5, 5, 5, 6]).segundos).toBe(1);
  });
  it("voltar não soma e recomeça a contar dali", () => {
    expect(tocar([10, 11, 2, 3]).segundos).toBe(2);
  });
  it("velocidade 2x (avanço de 2 s por leitura) ainda conta", () => {
    expect(tocar([0, 2, 4, 6]).segundos).toBe(6);
  });
  it("leitura inválida é ignorada", () => {
    const p = tocar([0, 1]);
    expect(avancar(p, Number.NaN)).toEqual(p);
    expect(avancar(p, -3)).toEqual(p);
  });
});

describe("os players mandam tempo e duração", () => {
  it("YouTube manda {t, d} a cada segundo", () => {
    expect(htmlDoVideo("https://www.youtube.com/watch?v=e2-TJDiAS0U")).toContain("m({t:t,d:pl.getDuration()})");
  });
  it("arquivo próprio manda {t, d} no timeupdate", () => {
    expect(htmlDoVideo("https://x/v.mp4")).toContain("m({t:v.currentTime,d:v.duration})");
  });
  it("Vimeo manda {evento:'tempo', t, d}", () => {
    expect(htmlDoVimeo("570280899", null)).toContain("m({evento:'tempo',t:d.seconds,d:d.duration})");
  });
});

describe("Pense e pregação tocam no app e voltam para o lugar certo", () => {
  it("Pense volta para o Devocional; pregação volta para Pregações", () => {
    expect(rotaPai("/video-youtube", { origem: "pense" })).toBe("/devocional-planos");
    expect(rotaPai("/video-youtube", { origem: "pregacao" })).toBe("/videos");
    expect(rotaPai("/video-youtube")).toBe("/videos");
  });
  it("as telas não abrem mais o YouTube fora do app para o Pense e a pregação", () => {
    const planos = semComentarios(readFileSync(resolve(__dirname, "../app/(app)/(principal)/devocional-planos.tsx"), "utf8"));
    expect(planos).not.toMatch(/Linking\.openURL/);
    expect(planos).toMatch(/pathname: "\/video-youtube"[^\n]*origem: "pense"/);
    const videos = semComentarios(readFileSync(resolve(__dirname, "../app/(app)/(principal)/videos.tsx"), "utf8"));
    const abrirVideo = videos.slice(videos.indexOf("function abrirVideo"), videos.indexOf("function abrirSerie"));
    expect(abrirVideo).not.toMatch(/Linking\.openURL/);
    expect(abrirVideo).toMatch(/origem: "pregacao"/);
  });
});

describe("registrarAtividade · erro nunca some", () => {
  it("manda a evidência sem piorar: segundos para cima, duração para baixo (centésimos)", async () => {
    const { registrarAtividade } = await import("../lib/investir");
    rpc.mockResolvedValueOnce({ data: { ok: true, motivo: "registrado", novo_dia: true }, error: null });
    const r = await registrarAtividade("pense", "e2-TJDiAS0U", { segundos: 48.601, duracao: 60.209 });
    expect(r.ok).toBe(true);
    expect(rpc).toHaveBeenCalledWith("investir_registrar_atividade", { p_origem: "pense", p_ref: "e2-TJDiAS0U", p_evidencia: { segundos: 48.61, duracao: 60.2 } });
    expect(track).not.toHaveBeenCalled();
  });
  it("o que o app aprovou o servidor aprova: a evidência enviada continua passando na régua", async () => {
    const { registrarAtividade } = await import("../lib/investir");
    for (const [seg, dur] of [[50.45, 63], [250.3, 312.6], [48.49, 60.6], [598.43, 747.687], [48.6, 60]]) {
      expect(videoConcluido(seg, dur)).toBe(true);
      rpc.mockResolvedValueOnce({ data: { ok: true, motivo: "registrado" }, error: null });
      await registrarAtividade("conteudo_video", "x", { segundos: seg, duracao: dur });
      const ev = rpc.mock.calls[rpc.mock.calls.length - 1][1].p_evidencia;
      expect(videoConcluido(ev.segundos, ev.duracao), `${seg}/${dur} → ${ev.segundos}/${ev.duracao}`).toBe(true);
      expect(ev.segundos).toBeGreaterThanOrEqual(seg - 1e-9);
      expect(ev.duracao).toBeLessThanOrEqual(dur + 1e-9);
    }
  });
  it("naoRepetir: só desiste quando registrou ou a recusa é definitiva", async () => {
    const { naoRepetir } = await import("../lib/investir");
    expect(naoRepetir({ ok: true, motivo: "registrado" })).toBe(true);
    expect(naoRepetir({ ok: false, motivo: "sem_cadastro" })).toBe(true);
    expect(naoRepetir({ ok: false, motivo: "limite_diario" })).toBe(true);
    expect(naoRepetir({ ok: false, motivo: "erro" })).toBe(false);
    expect(naoRepetir({ ok: false, motivo: "pouco_tempo" })).toBe(false);
  });
  it("falha de rede vira telemetria e ok=false", async () => {
    const { registrarAtividade } = await import("../lib/investir");
    rpc.mockResolvedValueOnce({ data: null, error: { code: "PGRST202", message: "function not found" } });
    const r = await registrarAtividade("conteudo_video", "123", { segundos: 100, duracao: 120 });
    expect(r).toEqual({ ok: false, motivo: "erro" });
    expect(track).toHaveBeenCalledWith("investir_registro_erro", { label: "conteudo_video", reason: "PGRST202 function not found" });
  });
  it("recusa do servidor (fora do esperado) vira telemetria; sem cadastro não vira alarme", async () => {
    const { registrarAtividade } = await import("../lib/investir");
    rpc.mockResolvedValueOnce({ data: { ok: false, motivo: "pouco_tempo" }, error: null });
    await registrarAtividade("devocional_texto", "item", { segundos: 5 });
    expect(track).toHaveBeenCalledWith("investir_nao_registrado", { label: "devocional_texto", reason: "pouco_tempo" });
    track.mockClear();
    rpc.mockResolvedValueOnce({ data: { ok: false, motivo: "sem_cadastro" }, error: null });
    const r = await registrarAtividade("kids_familia", "x");
    expect(r.motivo).toBe("sem_cadastro");
    expect(track).not.toHaveBeenCalled();
  });
  it("o tempo mínimo do texto é o mesmo do servidor (20 s)", async () => {
    const { TEMPO_MINIMO_TEXTO } = await import("../lib/investir");
    expect(TEMPO_MINIMO_TEXTO).toBe(20);
  });
});
