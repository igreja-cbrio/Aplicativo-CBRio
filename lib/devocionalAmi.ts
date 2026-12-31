/**
 * Devocional AMI · a Bíblia inteira em 6 meses (31/12/2026). Régua PURA (no portão).
 *
 * O servidor manda o calendário, o "hoje" de Brasília e o que a pessoa leu
 * (`ami_estado`, migration 20261231200000 do ERP). Daqui sai só o que a tela
 * desenha: a próxima leitura, as semanas e a fila de reenvio.
 *
 * ⚠️ A trava do dia NÃO mora aqui. Quem recusa capítulo de dia futuro é o
 * servidor (`ami_marcar_capitulo`). Esta régua só evita OFERECER o que ele vai
 * recusar.
 * ⚠️ A palavra "atrasado" não existe em tela nenhuma: quem tem leitura de dias
 * anteriores vê só a próxima leitura dela e "A igreja está em X".
 */

export type Trecho = { livro: number; ini: number; fim: number };
export type DiaAmi = { data: string; modulo: number; trechos: Trecho[] };
/** [livro, capítulo, forma ("a" = app, "p" = papel), dia em que marcou]. */
export type LidoAmi = [number, number, string, string];
export type EstadoAmi = {
  ok: boolean;
  motivo?: string;
  rodada: number;
  hoje: string;
  dia_real?: string;
  inscrito: boolean;
  modulos: { id: number; nome: string }[];
  dias: DiaAmi[];
  lidos: LidoAmi[];
  paginas_vistas: number[];
  livros_com_pagina: number[];
};
export type Capitulo = { livro: number; capitulo: number };

export const chave = (livro: number, capitulo: number) => `${livro}:${capitulo}`;

export function conjuntoDeLidos(lidos: LidoAmi[], pendentes: Capitulo[] = []): Set<string> {
  const s = new Set<string>();
  for (const l of lidos) s.add(chave(l[0], l[1]));
  // O que está na fila do aparelho já foi lido: só falta o servidor saber.
  for (const p of pendentes) s.add(chave(p.livro, p.capitulo));
  return s;
}

export function capitulosDoDia(dia: DiaAmi): Capitulo[] {
  const saida: Capitulo[] = [];
  for (const t of dia.trechos) for (let c = t.ini; c <= t.fim; c++) saida.push({ livro: t.livro, capitulo: c });
  return saida;
}

/** "Mateus 1 a 7" · "Marcos 16 e Lucas 1 a 3". `nome` devolve o nome do livro. */
export function rotuloDoDia(dia: DiaAmi, nome: (livro: number) => string): string {
  return dia.trechos
    .map((t) => `${nome(t.livro)} ${t.ini === t.fim ? t.ini : `${t.ini} a ${t.fim}`}`)
    .join(" e ");
}

/** Dias que já abriram: data do calendário menor ou igual ao hoje do servidor. */
export function diasAbertos(dias: DiaAmi[], hoje: string): DiaAmi[] {
  return dias.filter((d) => d.data <= hoje);
}

export type ProximaLeitura =
  | { tipo: "ler"; dia: DiaAmi; capitulo: Capitulo; lidosNoDia: number; totalDoDia: number }
  | { tipo: "em_dia"; proximoDia: DiaAmi | null }
  | { tipo: "antes_do_inicio"; primeiroDia: DiaAmi | null };

/**
 * A PRÓXIMA leitura da pessoa: o primeiro dia aberto que ainda tem capítulo
 * sem ler, e o primeiro capítulo sem ler dele. Recuperar é livre; passar do dia
 * da igreja, não.
 */
export function proximaLeitura(dias: DiaAmi[], lidos: Set<string>, hoje: string): ProximaLeitura {
  const abertos = diasAbertos(dias, hoje);
  if (!abertos.length) return { tipo: "antes_do_inicio", primeiroDia: dias[0] ?? null };
  for (const dia of abertos) {
    const caps = capitulosDoDia(dia);
    const falta = caps.find((c) => !lidos.has(chave(c.livro, c.capitulo)));
    if (falta) {
      return { tipo: "ler", dia, capitulo: falta, totalDoDia: caps.length, lidosNoDia: caps.filter((c) => lidos.has(chave(c.livro, c.capitulo))).length };
    }
  }
  return { tipo: "em_dia", proximoDia: dias.find((d) => d.data > hoje) ?? null };
}

/** "A igreja está em X": sai do CALENDÁRIO (o último dia aberto), nunca das pessoas. */
export function diaDaIgreja(dias: DiaAmi[], hoje: string): DiaAmi | null {
  const abertos = diasAbertos(dias, hoje);
  return abertos.length ? abertos[abertos.length - 1] : null;
}

/** A segunda-feira da semana de uma data AAAA-MM-DD (conta em UTC: é dia de calendário, não instante). */
export type ModuloAmi = { id: number; nome: string; situacao: "atual" | "encerrado" | "em_breve"; aberto: boolean; concluido: boolean };

/**
 * Os módulos da rodada, para a tela de escolha. Módulo sem calendário ou que a
 * igreja ainda não alcançou fica "em breve" e não abre; o que a igreja está
 * lendo é o "atual"; o que já passou é "encerrado" e continua aberto para quem
 * quer recuperar. "Concluído" é da pessoa: leu todos os capítulos dele.
 */
export function modulosDaRodada(modulos: { id: number; nome: string }[], dias: DiaAmi[], lidos: Set<string>, hoje: string): ModuloAmi[] {
  const atual = (diaDaIgreja(dias, hoje) ?? dias[0])?.modulo ?? null;
  return modulos.map((m) => {
    const doModulo = dias.filter((d) => d.modulo === m.id);
    if (!doModulo.length) return { ...m, situacao: "em_breve" as const, aberto: false, concluido: false };
    const concluido = doModulo.flatMap(capitulosDoDia).every((c) => lidos.has(chave(c.livro, c.capitulo)));
    if (m.id === atual) return { ...m, situacao: "atual" as const, aberto: true, concluido };
    const ultimo = doModulo.reduce((a, d) => (d.data > a ? d.data : a), "");
    if (ultimo < hoje) return { ...m, situacao: "encerrado" as const, aberto: true, concluido };
    return { ...m, situacao: "em_breve" as const, aberto: false, concluido: false };
  });
}

export function segundaDaSemana(data: string): string {
  const [a, m, d] = data.split("-").map(Number);
  const dt = new Date(Date.UTC(a, m - 1, d));
  const recuo = (dt.getUTCDay() + 6) % 7;
  dt.setUTCDate(dt.getUTCDate() - recuo);
  return dt.toISOString().slice(0, 10);
}

export type DiaDaSemana = { dia: DiaAmi; total: number; lidos: number; aberto: boolean; completo: boolean };
export type SemanaAmi = { inicio: string; dias: DiaDaSemana[]; daPessoa: boolean; daIgreja: boolean };

/**
 * As semanas de um módulo, com lido e não lido. `daPessoa` marca a semana onde
 * está a próxima leitura dela; `daIgreja`, a do dia do calendário.
 */
export function semanasDoModulo(dias: DiaAmi[], modulo: number, lidos: Set<string>, hoje: string): SemanaAmi[] {
  const doModulo = dias.filter((d) => d.modulo === modulo);
  const proxima = proximaLeitura(doModulo, lidos, hoje);
  const dataDaPessoa = proxima.tipo === "ler" ? proxima.dia.data : proxima.tipo === "em_dia" ? diaDaIgreja(doModulo, hoje)?.data ?? null : null;
  const dataDaIgreja = diaDaIgreja(doModulo, hoje)?.data ?? null;
  const mapa = new Map<string, SemanaAmi>();
  for (const dia of doModulo) {
    const inicio = segundaDaSemana(dia.data);
    let semana = mapa.get(inicio);
    if (!semana) { semana = { inicio, dias: [], daPessoa: false, daIgreja: false }; mapa.set(inicio, semana); }
    const caps = capitulosDoDia(dia);
    const n = caps.filter((c) => lidos.has(chave(c.livro, c.capitulo))).length;
    semana.dias.push({ dia, total: caps.length, lidos: n, aberto: dia.data <= hoje, completo: n === caps.length });
    if (dia.data === dataDaPessoa) semana.daPessoa = true;
    if (dia.data === dataDaIgreja) semana.daIgreja = true;
  }
  return [...mapa.values()].sort((a, b) => a.inicio.localeCompare(b.inicio));
}

/**
 * A página do livro aparece ANTES da leitura quando o livro tem página e a
 * pessoa ainda não viu, inclusive no meio do dia (a leitura para e a página abre).
 */
export function precisaDaPaginaDoLivro(livro: number, estado: Pick<EstadoAmi, "paginas_vistas" | "livros_com_pagina">, vistasAgora: number[] = []): boolean {
  if (!estado.livros_com_pagina.includes(livro)) return false;
  return !estado.paginas_vistas.includes(livro) && !vistasAgora.includes(livro);
}

/** Capítulos do dia que foram marcados HOJE (dia real de Brasília): são os que dá para desfazer. */
export function marcadosHojeNoDia(dia: DiaAmi, lidos: LidoAmi[], diaReal: string | undefined): number {
  if (!diaReal) return 0;
  const doDia = new Set(capitulosDoDia(dia).map((c) => chave(c.livro, c.capitulo)));
  return lidos.filter((l) => l[3] === diaReal && doDia.has(chave(l[0], l[1]))).length;
}

// ── Fila do aparelho ────────────────────────────────────────────────────────
// Capítulo lido não se perde com falha de internet: entra na fila antes de ir
// ao servidor e só sai quando o servidor responde. Resposta de REGRA (recusa
// definitiva) também tira da fila; falha de rede deixa para a próxima tentativa.

export type ItemDaFila = Capitulo & { em: number };

export function entrarNaFila(fila: ItemDaFila[], item: Capitulo, agora: number): ItemDaFila[] {
  if (fila.some((f) => f.livro === item.livro && f.capitulo === item.capitulo)) return fila;
  return [...fila, { livro: item.livro, capitulo: item.capitulo, em: agora }];
}

export function sairDaFila(fila: ItemDaFila[], item: Capitulo): ItemDaFila[] {
  return fila.filter((f) => !(f.livro === item.livro && f.capitulo === item.capitulo));
}

export type RespostaMarcar = { ok?: boolean; motivo?: string } | null | undefined;

/**
 * O que fazer com um item depois da tentativa:
 *  · "feito": o servidor guardou (ou já tinha guardado). Sai da fila.
 *  · "recusado": regra do servidor (fora do plano, além do dia, sem inscrição). Sai da fila: reenviar não muda a resposta.
 *  · "tentar_depois": sem resposta que se entenda (rede, servidor fora). Fica na fila.
 */
export function destinoNaFila(resposta: RespostaMarcar): "feito" | "recusado" | "tentar_depois" {
  if (!resposta || typeof resposta !== "object") return "tentar_depois";
  if (resposta.ok === true) return "feito";
  if (resposta.ok === false && typeof resposta.motivo === "string" && resposta.motivo) return "recusado";
  return "tentar_depois";
}

/** Texto longo de data sem depender do idioma do aparelho: "segunda, 4 de janeiro". */
const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export function partesDaData(data: string): { diaSemana: string; dia: number; mes: string } {
  const [a, m, d] = data.split("-").map(Number);
  const dt = new Date(Date.UTC(a, m - 1, d));
  return { diaSemana: DIAS[dt.getUTCDay()], dia: d, mes: MESES[m - 1] };
}
