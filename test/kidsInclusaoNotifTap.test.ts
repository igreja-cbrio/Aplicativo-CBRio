// Equipe de inclusão do Kids e pré-check-in (07/12/2026): régua pura da tela
// `/kids-inclusao`, os DOIS mapas de toque (push e lista) e a seta de voltar.
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { semComentarios } from "../scripts/semComentarios.mjs";

const mocks = vi.hoisted(() => ({ navigate: vi.fn(), handler: null as null | ((r: any) => void), remove: vi.fn() }));
vi.mock("expo-router", () => ({ router: { navigate: mocks.navigate } }));
vi.mock("expo-notifications", () => ({
  addNotificationResponseReceivedListener: (h: any) => { mocks.handler = h; return { remove: mocks.remove }; },
  getLastNotificationResponseAsync: () => Promise.resolve(null), clearLastNotificationResponseAsync: () => Promise.resolve(),
}));
vi.mock("@react-native-async-storage/async-storage", () => ({ default: { getItem: () => Promise.resolve(null), setItem: () => Promise.resolve() } }));
vi.mock("../lib/telemetria", () => ({ trackEvento: vi.fn() }));

import { attachNotifTapListener } from "../lib/notifTap";
import { rotaPai } from "../lib/hierarquia";
import {
  destinoInclusaoKids,
  normalizarItem,
  normalizarLista,
  normalizarPapel,
  ordenarCultos,
  rotuloParentesco,
  selosCondicoes,
  statusChegada,
} from "../lib/kidsInclusao";

const CULTO = "00000000-0000-4000-8000-0000000000c1";
const resposta = (identifier: string, date: number, data: Record<string, unknown>) => ({
  notification: { date, request: { identifier, content: { data } } },
});

describe("toque nas notificações novas", () => {
  it("push: véspera abre o pré-check-in; confirmação abre a lista da equipe no culto (só UUID)", () => {
    const stop = attachNotifTapListener();
    mocks.handler!(resposta("v-1", 1, { tipo: "kids_precheckin_vespera", data: "2026-12-13" }));
    expect(mocks.navigate).toHaveBeenLastCalledWith("/kids");

    mocks.handler!(resposta("i-1", 2, { tipo: "kids_inclusao_confirmacao", culto_id: CULTO, aviso_id: "a1" }));
    expect(mocks.navigate).toHaveBeenLastCalledWith({ pathname: "/kids-inclusao", params: { culto_id: CULTO } });

    mocks.handler!(resposta("i-2", 3, { tipo: "kids_inclusao_confirmacao", culto_id: "../perfil" }));
    expect(mocks.navigate).toHaveBeenLastCalledWith({ pathname: "/kids-inclusao" });
    stop();
  });

  it("⚠️ MUTATION GUARD · a lista (`notificacoes.tsx`) usa os MESMOS destinos, ícone e categoria Kids", () => {
    const ler = (rel: string) => semComentarios(readFileSync(join(process.cwd(), rel), "utf8"));
    const esperado: Record<string, string> = {
      kids_precheckin_vespera: "DESTINO_VESPERA_KIDS",
      kids_inclusao_confirmacao: "destinoInclusaoKids(data",
    };
    for (const arq of ["lib/notifTap.ts", "app/(app)/(principal)/notificacoes.tsx"]) {
      const src = ler(arq);
      for (const [tipo, destino] of Object.entries(esperado)) {
        const i = src.indexOf(`case "${tipo}":`);
        expect(i, `${arq} não trata "${tipo}"`).toBeGreaterThan(-1);
        expect(src.slice(i, i + 140), `${arq} roteia "${tipo}" para outro lugar`).toContain(destino);
      }
    }
    const lista = ler("app/(app)/(principal)/notificacoes.tsx");
    for (const tipo of Object.keys(esperado)) {
      expect(lista).toMatch(new RegExp(`${tipo}:\\s*"(happy-outline|heart-circle)"`));
      expect(lista).toMatch(new RegExp(`${tipo}:\\s*"Kids"`));
    }
  });
});

describe("seta de voltar", () => {
  it("/kids-inclusao volta para o Servir; aberta pela tela do Kids, volta para ela", () => {
    expect(rotaPai("/kids-inclusao")).toBe("/voluntariado");
    expect(rotaPai("/kids-inclusao", { culto_id: CULTO })).toBe("/voluntariado");
    expect(rotaPai("/kids-inclusao", { origem: "kids" })).toBe("/kids");
  });
});

describe("régua da equipe de inclusão", () => {
  it("papel é FAIL-CLOSED: só `equipe === true` mostra a entrada", () => {
    expect(normalizarPapel({ equipe: true, lista: false })).toEqual({ equipe: true, lista: false });
    expect(normalizarPapel({ equipe: "true" })).toEqual({ equipe: false, lista: false });
    expect(normalizarPapel(null)).toEqual({ equipe: false, lista: false });
  });

  it("⚠️ resposta sem `cultos` é ERRO, nunca lista vazia", () => {
    expect(() => normalizarLista({})).toThrow();
    expect(() => normalizarLista(null)).toThrow();
    expect(normalizarLista({ cultos: [] })).toEqual({ cultos: [], base: { criancas_inclusao_ativas: null } });
  });

  it("lista normalizada com rótulo do servidor e item sem criança descartado", () => {
    const r = normalizarLista({
      cultos: [{
        id: CULTO, nome: "Culto", data: "2026-12-13", hora: "09:30", periodo: "manha", rotulo: "Dom 13/12, 9h30",
        confirmacoes: [{ aviso_id: "a1", crianca_id: "k1", nome: "Laura Souza", condicoes: { tem_espectro: true } }, { aviso_id: "a2" }],
      }],
      base: { criancas_inclusao_ativas: 7 },
    });
    expect(r.cultos[0].rotulo).toBe("Dom 13/12, 9h30");
    expect(r.cultos[0].confirmacoes.map((c) => c.crianca_id)).toEqual(["k1"]);
    expect(r.cultos[0].confirmacoes[0].primeiro_nome).toBe("Laura");
    expect(r.base.criancas_inclusao_ativas).toBe(7);
  });

  it("selos só para condição `true`; chegada vence pré-check-in, que vence a confirmação", () => {
    const item = normalizarItem({
      aviso_id: "a1", crianca_id: "k1", nome: "Laura",
      condicoes: { tem_espectro: true, espectro_qual: "TEA nível 1", tem_limitacao_fisica: null, tem_alergia: false },
    })!;
    expect(selosCondicoes(item.condicoes)).toEqual([{ chave: "espectro", qual: "TEA nível 1" }]);
    expect(statusChegada(item)).toEqual({ tipo: "confirmado" });
    expect(statusChegada({ ...item, pre_checkin: { status: "pendente", codigo_usado: false } })).toEqual({ tipo: "pre_checkin" });
    expect(statusChegada({ ...item, chegou: { checkin_at: "2026-12-13T12:12:00Z", sala_nome: "Sala 2" } }))
      .toEqual({ tipo: "chegou", hora: "9h12", sala: "Sala 2" });
  });

  it("o culto do aviso vem primeiro; destino da confirmação só com UUID", () => {
    const cultos = [{ id: "x" }, { id: CULTO }, { id: "y" }] as any;
    expect(ordenarCultos(cultos, CULTO).map((c: any) => c.id)).toEqual([CULTO, "x", "y"]);
    expect(ordenarCultos(cultos, null)).toBe(cultos);
    expect(destinoInclusaoKids({ culto_id: "nao-uuid" })).toEqual({ pathname: "/kids-inclusao" });
  });

  it("parentesco: o servidor manda o slug de `kids_responsaveis`; a ficha mostra o rótulo (igual ao ERP)", () => {
    // Slugs medidos no banco em 07/12/2026.
    expect(rotuloParentesco("mae")).toBe("mãe");
    expect(rotuloParentesco("tio_a")).toBe("tio/tia");
    expect(rotuloParentesco("avo_a")).toBe("avó/avô");
    expect(rotuloParentesco("irmao_a")).toBe("irmão/irmã");
    expect(rotuloParentesco("outro")).toBe("outro");
    expect(rotuloParentesco("sobrinho")).toBe("sobrinho");
    expect(rotuloParentesco("")).toBeNull();
    expect(rotuloParentesco(null)).toBeNull();
  });
});
