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

// ── Fase 2 (02/01/2027) · Minha jornada, Biblioteca, caderno, cópia da Bíblia ──
// Os NÚMEROS da jornada vêm prontos do servidor (`ami_jornada`, por agregado).
// Aqui fica só o que a tela desenha a partir deles.

/** Livros de cada módulo, pela posição na Bíblia (igual a `ami_livros.modulo_id` no ERP). */
export function livrosDoModulo(modulo: number): number[] {
  const faixa: Record<number, [number, number]> = { 1: [40, 44], 2: [45, 66], 3: [1, 5], 4: [6, 17], 5: [18, 22], 6: [23, 39] };
  const f = faixa[modulo];
  if (!f) return [];
  return Array.from({ length: f[1] - f[0] + 1 }, (_, i) => f[0] + i);
}
export function moduloDoLivro(livro: number): number {
  if (livro >= 40 && livro <= 44) return 1;
  if (livro >= 45) return 2;
  if (livro <= 5) return 3;
  if (livro <= 17) return 4;
  if (livro <= 22) return 5;
  return 6;
}

export type NotaAmi = { id: string; livro: number; capitulo: number; versiculos: number[]; cor: string | null; texto: string | null; texto_biblico: string | null; dia: string };
export type JornadaAmi = {
  ok: boolean;
  capitulos_lidos: number;
  capitulos_total: number;
  /** [livro, capítulos lidos], só dos livros com leitura. */
  livros: [number, number][];
  livros_concluidos: number;
  livros_em_andamento: number;
  comecou_em: string | null;
  dias_de_leitura: number;
  anotacoes: number;
  versiculos_marcados: number;
  comentarios: number;
  primeiro_livro: { livro: number; em: string | null } | null;
  modulos_concluidos: { modulo: number; em: string | null }[];
  novo_testamento: { concluido: boolean | null; em: string | null } | null;
  biblia: { concluido: boolean | null; em: string | null } | null;
  ultima_nota: { id: string; livro: number; capitulo: number; versiculos: number[]; texto: string; dia: string } | null;
};

export type Quadrado = { livro: number; estado: "lido" | "andamento" | "vazio" };
/** Os quadradinhos do mapa dos 66 livros: um por livro do módulo, na ordem da Bíblia. */
export function quadradosDoModulo(modulo: number, lidosPorLivro: [number, number][], capitulosDoLivro: (livro: number) => number): Quadrado[] {
  const mapa = new Map(lidosPorLivro);
  return livrosDoModulo(modulo).map((livro) => {
    const n = mapa.get(livro) ?? 0, total = capitulosDoLivro(livro);
    return { livro, estado: n <= 0 ? "vazio" : total > 0 && n >= total ? "lido" : "andamento" };
  });
}

/** Largura da barra em %, de 0 a 100. Quem leu qualquer coisa vê a barra começar (mínimo de 3%). */
export function larguraDaBarra(lidos: number, total: number): number {
  if (!(total > 0) || !(lidos > 0)) return 0;
  return Math.min(100, Math.max(3, Math.round((lidos / total) * 1000) / 10));
}

export type EstadoNaJornada = { tipo: "concluido" } | { tipo: "andamento"; semana: number | null } | { tipo: "encerrado" } | { tipo: "em_breve" };
/**
 * O que aparece ao lado do nome do módulo no mapa. "Concluído" é da pessoa e
 * vence tudo; "em andamento" é o módulo que a igreja lê, com a semana DELA.
 */
export function estadoNaJornada(m: ModuloAmi, dias: DiaAmi[], lidos: Set<string>, hoje: string): EstadoNaJornada {
  if (m.concluido) return { tipo: "concluido" };
  if (m.situacao === "em_breve") return { tipo: "em_breve" };
  if (m.situacao === "encerrado") return { tipo: "encerrado" };
  const semanas = semanasDoModulo(dias, m.id, lidos, hoje);
  const i = semanas.findIndex((s) => s.daPessoa);
  return { tipo: "andamento", semana: i >= 0 ? i + 1 : null };
}

export type MarcoAmi =
  | { tipo: "primeiro_livro"; feito: boolean; livro: number | null; em: string | null }
  | { tipo: "modulo"; feito: boolean; modulo: number; em: string | null; faltam: number }
  | { tipo: "novo_testamento"; feito: boolean; em: string | null }
  | { tipo: "biblia"; feito: boolean; em: string | null };
/** Os quatro marcos da jornada. O do módulo é o do módulo em que a pessoa está. */
export function marcosDaJornada(j: JornadaAmi, modulo: number, capitulosDoLivro: (livro: number) => number): MarcoAmi[] {
  const doModulo = j.modulos_concluidos.find((x) => x.modulo === modulo);
  const faltam = quadradosDoModulo(modulo, j.livros, capitulosDoLivro).filter((q) => q.estado !== "lido").length;
  return [
    { tipo: "primeiro_livro", feito: !!j.primeiro_livro, livro: j.primeiro_livro?.livro ?? null, em: j.primeiro_livro?.em ?? null },
    { tipo: "modulo", feito: !!doModulo, modulo, em: doModulo?.em ?? null, faltam },
    { tipo: "novo_testamento", feito: j.novo_testamento?.concluido === true, em: j.novo_testamento?.concluido === true ? j.novo_testamento.em : null },
    { tipo: "biblia", feito: j.biblia?.concluido === true, em: j.biblia?.concluido === true ? j.biblia.em : null },
  ];
}

/** [3,4,5,7] → "3-5,7". Entrada fora de ordem ou repetida sai arrumada. */
export function faixasDeVersiculos(versiculos: number[]): string {
  const v = [...new Set(versiculos.filter((n) => Number.isInteger(n) && n > 0))].sort((a, b) => a - b);
  const partes: string[] = [];
  for (let i = 0; i < v.length; i++) {
    let j = i;
    while (j + 1 < v.length && v[j + 1] === v[j] + 1) j++;
    partes.push(j > i ? `${v[i]}-${v[j]}` : String(v[i]));
    i = j;
  }
  return partes.join(",");
}
/** "Mateus 6:34" · "Mateus 5:3-5,7". */
export function referenciaDaNota(nomeDoLivro: string, capitulo: number, versiculos: number[]): string {
  const f = faixasDeVersiculos(versiculos);
  return f ? `${nomeDoLivro} ${capitulo}:${f}` : `${nomeDoLivro} ${capitulo}`;
}

/** "7 jan", sem depender do idioma do aparelho. */
export function dataCurta(data: string | null | undefined): { dia: number; mes: string } | null {
  if (!data || !/^\d{4}-\d{2}-\d{2}/.test(data)) return null;
  const [, m, d] = data.slice(0, 10).split("-").map(Number);
  if (m < 1 || m > 12) return null;
  return { dia: d, mes: MESES[m - 1] };
}

export function alternarVersiculo(selecionados: number[], versiculo: number): number[] {
  return selecionados.includes(versiculo) ? selecionados.filter((x) => x !== versiculo) : [...selecionados, versiculo].sort((a, b) => a - b);
}
/** Cor de cada versículo marcado do capítulo. A marcação mais nova vence (a lista vem da mais nova para a mais velha). */
export function coresDoCapitulo(notas: NotaAmi[], livro: number, capitulo: number): Record<number, string> {
  const saida: Record<number, string> = {};
  for (const n of notas) {
    if (n.livro !== livro || n.capitulo !== capitulo || !n.cor) continue;
    for (const v of n.versiculos) if (!(v in saida)) saida[v] = n.cor;
  }
  return saida;
}
/** Versículos do capítulo que têm anotação escrita. */
export function versiculosAnotados(notas: NotaAmi[], livro: number, capitulo: number): Set<number> {
  const s = new Set<number>();
  for (const n of notas) if (n.livro === livro && n.capitulo === capitulo && n.texto) for (const v of n.versiculos) s.add(v);
  return s;
}

export type ItemBiblioteca = { id: string; modulo: number; livro: number | null; tipo: "video" | "texto" | "link" | "pregacao"; titulo: string; url: string | null };
export type LivroNaBiblioteca = { livro: number; temVideo: boolean; temTexto: boolean; links: number };
/** O que a Biblioteca mostra de um módulo: se tem abertura e os livros com material, na ordem da Bíblia. */
export function bibliotecaDoModulo(itens: ItemBiblioteca[], modulo: number): { abertura: ItemBiblioteca[]; livros: LivroNaBiblioteca[] } {
  const doModulo = itens.filter((i) => i.modulo === modulo);
  const abertura = doModulo.filter((i) => i.livro == null);
  const livros: LivroNaBiblioteca[] = [];
  for (const livro of livrosDoModulo(modulo)) {
    const doLivro = doModulo.filter((i) => i.livro === livro);
    if (!doLivro.length) continue;
    livros.push({
      livro,
      temVideo: doLivro.some((i) => i.tipo === "video"),
      temTexto: doLivro.some((i) => i.tipo === "texto"),
      links: doLivro.filter((i) => i.tipo === "link" || i.tipo === "pregacao").length,
    });
  }
  return { abertura, livros };
}

// ── Cópia do texto bíblico no aparelho ──────────────────────────────────────
// A leitura do dia tem de abrir sem internet. O app guarda o LIVRO inteiro (um
// arquivo por livro) quando a pessoa abre o módulo com internet.

/** Versículos de um capítulo guardado: [número, texto]. */
export type CapituloGuardado = [number, string][];
/** Resposta do livro inteiro (getBible) → capítulos no formato guardado. Capítulo sem versículo válido fica de fora. */
export function livroDaResposta(json: unknown): Record<number, CapituloGuardado> {
  const capitulos = json && typeof json === "object" ? (json as { chapters?: unknown }).chapters : null;
  const saida: Record<number, CapituloGuardado> = {};
  if (!Array.isArray(capitulos)) return saida;
  for (const c of capitulos) {
    const numero = Number((c as { chapter?: unknown })?.chapter);
    const versos = (c as { verses?: unknown })?.verses;
    if (!Number.isInteger(numero) || numero <= 0 || !Array.isArray(versos)) continue;
    const lista: CapituloGuardado = [];
    for (const v of versos) {
      const n = Number((v as { verse?: unknown })?.verse);
      const bruto = (v as { text?: unknown })?.text;
      const texto = typeof bruto === "string" ? bruto.replace(/\s+/g, " ").trim() : "";
      if (Number.isInteger(n) && n > 0 && texto) lista.push([n, texto]);
    }
    if (lista.length) saida[numero] = lista;
  }
  return saida;
}

/**
 * Que livros guardar agora: o da próxima leitura da pessoa e os dos dois dias
 * seguintes do calendário do módulo (pega a troca de livro antes de ela chegar).
 */
export function livrosParaGuardar(dias: DiaAmi[], modulo: number, lidos: Set<string>, hoje: string): number[] {
  const doModulo = dias.filter((d) => d.modulo === modulo);
  if (!doModulo.length) return [];
  const proxima = proximaLeitura(doModulo, lidos, hoje);
  const partida = proxima.tipo === "ler" ? proxima.dia.data : proxima.tipo === "em_dia" ? proxima.proximoDia?.data ?? null : proxima.primeiroDia?.data ?? null;
  if (!partida) return [];
  const livros: number[] = [];
  for (const d of doModulo.filter((x) => x.data >= partida).slice(0, 3)) for (const t of d.trechos) if (!livros.includes(t.livro)) livros.push(t.livro);
  return livros;
}

/** Peso do estilo → arquivo da Poppins. O visual do AMI usa quatro pesos. */
export function familiaPoppins(peso: string | number | undefined | null): "Poppins-Regular" | "Poppins-Medium" | "Poppins-SemiBold" | "Poppins-Bold" {
  const w = String(peso ?? "");
  if (w === "500") return "Poppins-Medium";
  if (w === "600") return "Poppins-SemiBold";
  if (w === "700" || w === "800" || w === "900" || w === "bold") return "Poppins-Bold";
  return "Poppins-Regular";
}

// ── Fase 3 (03/01/2027): mural do devocional ────────────────────────────────

export type TipoReacaoAmi = "coracao" | "oracao" | "joinha";
export type RespostaDoMural = { id: string; texto: string; quando: string; meu: boolean; autor: string | null };
/** `autor` vem null do servidor quando o comentário é anônimo: a tela não tem o nome para mostrar. */
export type ComentarioAmi = {
  id: string; texto: string; anonimo: boolean; quando: string; meu: boolean; autor: string | null;
  reacoes: Partial<Record<TipoReacaoAmi, number>>; minhas: TipoReacaoAmi[]; respostas: RespostaDoMural[];
};
export const LIMITE_COMENTARIO = 1000;

/** O que a pessoa lê quando o servidor recusa. Chaves em português (passam pelo `t`). */
export function avisoDoMural(motivo: string | undefined | null): string {
  switch (motivo) {
    case "palavra": return "Seu comentário tem uma palavra que não pode ser publicada. Ajuste o texto e envie de novo.";
    case "rapido": return "Espere um minuto para comentar de novo.";
    case "limite": return "Você chegou ao limite de comentários de hoje. Amanhã tem mais.";
    case "texto_longo": return "O comentário ficou grande demais. Encurte um pouco.";
    case "texto_vazio": return "Escreva alguma coisa antes de enviar.";
    case "modulo_fechado": return "Esse módulo ainda não abriu.";
    case "nao_inscrito": return "Entre no devocional para participar do mural.";
    case "indisponivel": return "Esse comentário não está mais no mural.";
    default: return "Não deu para enviar agora. Confira a internet e toque de novo.";
  }
}

/** Quem aparece no cartão: anônimo nunca mostra nome, nem o de quem escreveu. */
export function autorNoMural(c: { anonimo?: boolean; autor: string | null }): string {
  return c.anonimo || !c.autor?.trim() ? "Anônimo" : c.autor.trim();
}

/** Só moderador responde e esconde; o autor apaga o próprio. */
export function acoesDoComentario(c: { meu: boolean }, moderador: boolean): { responder: boolean; remover: "apagar" | "esconder" | null } {
  return { responder: moderador, remover: c.meu ? "apagar" : moderador ? "esconder" : null };
}

/** Dia (BRT) em que o comentário foi escrito, para mostrar "4 de janeiro". */
export function diaDoComentario(quando: string): string | null {
  const ms = Date.parse(quando);
  return Number.isFinite(ms) ? new Date(ms - 3 * 3600_000).toISOString().slice(0, 10) : null;
}

/** Junta a página nova sem repetir comentário que já está na tela. */
export function juntarPaginas(atuais: ComentarioAmi[], novos: ComentarioAmi[]): ComentarioAmi[] {
  const vistos = new Set(atuais.map((c) => c.id));
  return [...atuais, ...novos.filter((c) => !vistos.has(c.id))];
}
