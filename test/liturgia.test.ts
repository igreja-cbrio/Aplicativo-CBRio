import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  horaBRT, duracaoCurta, dividirSecoes, rotaLiturgia, type ItemLiturgia,
  segParaMMSS, mmssParaSeg, rascunhoDe, moverItem, itensParaSalvar, rotuloMusica, previstoAoEscolher, type RascunhoItem,
  rotaLiturgiaLer, dividirBlocos, previstoDoGrupo, rotaLinkArquivo, tamanhoArquivo, ehPdf,
} from '../lib/liturgia';
import { rotaPai } from '../lib/hierarquia';
import { rotaPendencias, temPendencia } from '../lib/liturgia';

const semComentarios = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

describe('liturgia do culto · formatação', () => {
  it('hora em Brasília, inclusive quando o UTC já virou o dia', () => {
    expect(horaBRT('2026-11-29T22:05:00Z')).toBe('19:05');
    expect(horaBRT('2026-11-26T01:30:00Z')).toBe('22:30');
    expect(horaBRT(null)).toBeNull();
    expect(horaBRT('lixo')).toBeNull();
  });
  it('duração curta', () => {
    expect(duracaoCurta(300)).toBe('5 min');
    expect(duracaoCurta(330)).toBe('5min30');
    expect(duracaoCurta(3900)).toBe('1h05');
    expect(duracaoCurta(0)).toBe('0 min');
    expect(duracaoCurta(null)).toBeNull();
    expect(duracaoCurta(-1)).toBeNull();
  });
  it('separa culto e pós-culto mantendo a ordem do servidor', () => {
    const it = (ordem: number, secao: 'culto' | 'pos_culto'): ItemLiturgia =>
      ({ ordem, titulo: String(ordem), secao, previsto_seg: 60, inicio: null, observacao: null, especial: false });
    const r = dividirSecoes([it(1, 'culto'), it(2, 'pos_culto'), it(3, 'culto')]);
    expect(r.culto.map(i => i.ordem)).toEqual([1, 3]);
    expect(r.posCulto.map(i => i.ordem)).toEqual([2]);
  });
  it('rota escapa o id', () => {
    expect(rotaLiturgia('a/b')).toBe('/app/voluntariado/liturgia/a%2Fb');
  });
});

describe('liturgia do culto · telas', () => {
  it('a seta da liturgia aberta pelo card volta para o Servir', () => {
    expect(rotaPai('/liturgia', { id: 'x' })).toBe('/voluntariado');
  });
  it('a tela só escreve pelo PUT da liturgia, com a versão lida, e só quando o servidor deixa', () => {
    const s = semComentarios(readFileSync('app/(app)/(principal)/liturgia.tsx', 'utf8'));
    expect(s).toContain('rotaLiturgia(');
    expect(s).toContain('useFocusEffect');
    expect(s).not.toMatch(/api(Post|Patch|Delete)\(/);
    expect(s).toContain('apiPut(rotaLiturgia(String(id)), { versao: dados.versao ?? 0, itens: corpo.itens })');
    expect(s).toContain('dados?.pode_editar && !editando');
    expect(s).toMatch(/status === 409/);
  });
  it('card da escala abre a liturgia pelo culto que o servidor mandou', () => {
    const s = semComentarios(readFileSync('app/(app)/(principal)/voluntariado.tsx', 'utf8'));
    expect(s).toContain('service_id: e.service_id ?? null');
    expect(s).toMatch(/pathname: "\/liturgia", params: \{ id: e\.service_id/);
  });
  it('sem o card "Músicas do Louvor": as músicas aparecem dentro dos blocos (04/12/2026)', () => {
    const s = semComentarios(readFileSync('app/(app)/(principal)/liturgia.tsx', 'utf8'));
    expect(s).not.toContain('Músicas do Louvor');
    expect(s).not.toContain('Nenhuma música adicionada para este culto.');
    expect(s).toContain('renderArquivos(musica?.arquivos)');
  });
  it('o card "Músicas do culto de hoje" leva até a liturgia do culto', () => {
    const s = semComentarios(readFileSync('components/voluntariado/MusicasCulto.tsx', 'utf8'));
    expect(s).toMatch(/pathname: "\/liturgia", params: \{ id: culto\.id/);
  });
  it('Montar escala tem o relógio do culto escolhido', () => {
    const s = semComentarios(readFileSync('app/(app)/(principal)/escala-supervisor.tsx', 'utf8'));
    expect(s).toMatch(/pathname: "\/liturgia", params: \{ id: servicoSel\.id/);
  });
});

describe('liturgia · edição (fase 2)', () => {
  const item = (o: Partial<ItemLiturgia>): ItemLiturgia => ({
    ordem: 1, titulo: 'X', secao: 'culto', previsto_seg: 60, inicio: null, observacao: null, especial: false, ...o,
  });
  it('mm:ss nos dois sentidos; só minutos vale; lixo é recusado', () => {
    expect(segParaMMSS(330)).toBe('5:30');
    expect(segParaMMSS(null)).toBe('');
    expect(mmssParaSeg('5:30')).toBe(330);
    expect(mmssParaSeg('5')).toBe(300);
    expect(mmssParaSeg('')).toBeNull();
    expect(Number.isNaN(mmssParaSeg('5:75') as number)).toBe(true);
    expect(Number.isNaN(mmssParaSeg('abc') as number)).toBe(true);
  });
  it('rascunho guarda etapa e música; roteiro padrão ganha chave própria', () => {
    const m = { id: 'm1', titulo: 'Grande É o Senhor', artista: null, tom: 'G', link: null };
    const r = rascunhoDe([item({ etapa_id: 'e1', titulo: 'Música 1', e_musica: true, musica: m }), item({ titulo: 'Avisos' })]);
    expect(r[0]).toMatchObject({ chave: 'e1', etapa_id: 'e1', e_musica: true, musica: m, previsto: '1:00' });
    expect(r[1]).toMatchObject({ chave: 'padrao-1', etapa_id: null, e_musica: false, musica: null });
  });
  it('mover não cruza culto/pós-culto e não sai da lista', () => {
    const base: RascunhoItem[] = [
      { chave: 'a', etapa_id: 'a', titulo: 'A', secao: 'culto', bloco: null, previsto: '', e_musica: false, musica: null },
      { chave: 'b', etapa_id: 'b', titulo: 'B', secao: 'culto', bloco: null, previsto: '', e_musica: false, musica: null },
      { chave: 'p', etapa_id: 'p', titulo: 'P', secao: 'pos_culto', bloco: null, previsto: '', e_musica: false, musica: null },
    ];
    expect(moverItem(base, 'b', -1).map(x => x.chave)).toEqual(['b', 'a', 'p']);
    expect(moverItem(base, 'b', 1)).toBe(base);
    expect(moverItem(base, 'a', -1)).toBe(base);
    expect(moverItem(base, 'zz', 1)).toBe(base);
  });
  it('salvar manda pós-culto por último, música por id e recusa tempo ilegível pelo nome', () => {
    const base: RascunhoItem[] = [
      { chave: 'p', etapa_id: 'p', titulo: 'Oração', secao: 'pos_culto', bloco: null, previsto: '10', e_musica: false, musica: null },
      { chave: 'a', etapa_id: null, titulo: 'Música 1', secao: 'culto', bloco: 'musicas', previsto: '5:30', e_musica: true, musica: { id: 'm1', titulo: 'T', artista: null, tom: null, link: null } },
    ];
    const r = itensParaSalvar(base);
    expect('itens' in r && r.itens).toEqual([
      { etapa_id: null, titulo: 'Música 1', previsto_seg: 330, secao: 'culto', bloco: 'musicas', musica_id: 'm1' },
      { etapa_id: 'p', titulo: 'Oração', previsto_seg: 600, secao: 'pos_culto', bloco: null, musica_id: null },
    ]);
    expect(itensParaSalvar([{ ...base[0], previsto: '9:99' }])).toEqual({ erro: 'Oração' });
  });
  it('rótulo da música junta título, artista e tom', () => {
    expect(rotuloMusica({ id: '1', titulo: 'A', artista: 'B', tom: 'G', link: null })).toBe('A · B · G');
    expect(rotuloMusica(null)).toBe('');
  });
  it('o seletor usa o catálogo do servidor e não esconde erro como lista vazia', () => {
    const s = semComentarios(readFileSync('components/voluntariado/SeletorMusicaLiturgia.tsx', 'utf8'));
    expect(s).toContain('apiGet<{ musicas: MusicaCatalogo[] }>(ROTA_CATALOGO_MUSICAS)');
    expect(s).toContain('apiPost<{ musica: MusicaCatalogo }>(ROTA_CATALOGO_MUSICAS');
    expect(s).toMatch(/ListEmptyComponent=\{\s*erro \? null/);
  });
});

describe('liturgia · música com duração e preview do Planning Center', () => {
  const m = { id: 'm1', titulo: 'T', artista: null, tom: null, link: null, duracao_seg: 312 };
  it('previsto vazio ganha a duração da música; digitado nunca é trocado', () => {
    expect(previstoAoEscolher('', m)).toBe('5:12');
    expect(previstoAoEscolher('6:00', m)).toBe('6:00');
    expect(previstoAoEscolher('', { ...m, duracao_seg: null })).toBe('');
    expect(previstoAoEscolher('', null)).toBe('');
  });
  it('a tela mostra letra e cifra da música do momento e usa a duração ao escolher', () => {
    const s = semComentarios(readFileSync('app/(app)/(principal)/liturgia.tsx', 'utf8'));
    expect(s).toContain('musica.letra');
    expect(s).toContain('musica.cifra');
    expect(s).toContain('previstoAoEscolher(itemEscolhendo.previsto, m)');
  });
});

describe('liturgia · ponto vermelho no relógio', () => {
  const A = '11111111-1111-4111-8111-111111111111';
  const B = '22222222-2222-4222-8222-222222222222';
  it('rota em lote: sem repetir, só ids válidos, ordem estável; nenhum id = nada a buscar', () => {
    expect(rotaPendencias([B, A, A, null, 'lixo'])).toBe(`/app/voluntariado/liturgia-pendencias?ids=${A},${B}`);
    expect(rotaPendencias([null, undefined])).toBeNull();
  });
  it('no máximo 40 cultos por consulta', () => {
    const ids = Array.from({ length: 45 }, (_, i) => `${String(i).padStart(8, '0')}-1111-4111-8111-111111111111`);
    expect(rotaPendencias(ids)!.split('=')[1].split(',')).toHaveLength(40);
  });
  it('ponto só com falta de verdade; culto fora da resposta não acende', () => {
    expect(temPendencia({ [A]: ['Sem música escolhida: Música 1.'] }, A)).toBe(true);
    expect(temPendencia({ [A]: [] }, A)).toBe(false);
    expect(temPendencia({}, B)).toBe(false);
    expect(temPendencia({ [A]: ['x'] }, null)).toBe(false);
  });
  it('Servir não mostra mais o card de músicas e acende o ponto no relógio da escala', () => {
    const s = semComentarios(readFileSync('app/(app)/(principal)/voluntariado.tsx', 'utf8'));
    expect(s).not.toContain('<MusicasCulto');
    expect(s).toContain('usePendenciasLiturgia(escalas.map((e) => e.service_id))');
    expect(s).toContain('temPendencia(pendenciasLiturgia, e.service_id) && <View style={styles.pontoPendente} />');
  });
  it('Montar escala acende o ponto no relógio do culto escolhido', () => {
    const s = semComentarios(readFileSync('app/(app)/(principal)/escala-supervisor.tsx', 'utf8'));
    expect(s).toContain('usePendenciasLiturgia([servicoSel?.id])');
    expect(s).toContain('temPendencia(pendenciasLiturgia, servicoSel.id) && (');
  });
  it('a liturgia diz o que falta', () => {
    const s = semComentarios(readFileSync('app/(app)/(principal)/liturgia.tsx', 'utf8'));
    expect(s).toContain('dados.faltas.join(" ")');
  });
});

describe('liturgia · pré-culto e blocos como na Produção (03/12/2026)', () => {
  const it2 = (ordem: number, secao: ItemLiturgia['secao'], bloco: ItemLiturgia['bloco'], previsto_seg: number | null = 60): ItemLiturgia =>
    ({ ordem, titulo: String(ordem), secao, bloco, previsto_seg, inicio: null, observacao: null, especial: false, etapa_id: `e${ordem}` });
  const lista = [
    it2(1, 'pre_culto', null), it2(2, 'culto', 'musicas'), it2(3, 'culto', 'avisos'), it2(4, 'culto', 'musicas'),
    it2(5, 'culto', 'final', null), it2(6, 'pos_culto', null),
  ];
  it('a leitura pede o pré-culto; o salvar não', () => {
    expect(rotaLiturgiaLer('a/b')).toBe('/app/voluntariado/liturgia/a%2Fb?pre=1');
    const s = semComentarios(readFileSync('app/(app)/(principal)/liturgia.tsx', 'utf8'));
    expect(s).toContain('apiGet<Liturgia>(rotaLiturgiaLer(String(id)))');
    expect(s).toContain('apiPut(rotaLiturgia(String(id)),');
  });
  it('pré-culto sai do culto e vai para a seção dele', () => {
    const r = dividirSecoes(lista);
    expect(r.preCulto.map(i => i.ordem)).toEqual([1]);
    expect(r.culto.map(i => i.ordem)).toEqual([2, 3, 4, 5]);
    expect(r.posCulto.map(i => i.ordem)).toEqual([6]);
  });
  it('blocos na ordem fixa, só os que têm momento, com a soma dos previstos', () => {
    const g = dividirBlocos(dividirSecoes(lista).culto);
    expect(g.map(x => [x.bloco, x.rotulo, x.itens.map(i => i.ordem)])).toEqual([
      ['musicas', 'Músicas', [2, 4]], ['avisos', 'Avisos', [3]], ['final', 'Final', [5]],
    ]);
    expect(previstoDoGrupo(g[0].itens)).toBe(120);
    expect(previstoDoGrupo(g[2].itens)).toBeNull();
  });
  it('momento sem bloco (servidor antigo) não some: vira o grupo Culto', () => {
    const g = dividirBlocos([it2(1, 'culto', undefined), it2(2, 'culto', 'avisos')]);
    expect(g.map(x => [x.bloco, x.rotulo, x.itens.length])).toEqual([['avisos', 'Avisos', 1], [null, 'Culto', 1]]);
  });
  it('o pré-culto fica fora do rascunho e o bloco vai no salvar', () => {
    const r = rascunhoDe(lista);
    expect(r.map(x => x.chave)).toEqual(['e2', 'e3', 'e4', 'e5', 'e6']);
    expect(r.map(x => x.bloco)).toEqual(['musicas', 'avisos', 'musicas', 'final', null]);
    const s = itensParaSalvar(r);
    expect('itens' in s && s.itens.map(i => [i.etapa_id, i.secao, i.bloco])).toEqual([
      ['e2', 'culto', 'musicas'], ['e4', 'culto', 'musicas'], ['e3', 'culto', 'avisos'], ['e5', 'culto', 'final'], ['e6', 'pos_culto', null],
    ]);
  });
  it('as setas movem dentro do bloco, pulando os momentos dos outros', () => {
    const r = rascunhoDe(lista);
    expect(moverItem(r, 'e4', -1).map(x => x.chave)).toEqual(['e4', 'e3', 'e2', 'e5', 'e6']);
    expect(moverItem(r, 'e3', 1)).toBe(r);
    expect(moverItem(r, 'e5', -1)).toBe(r);
  });
  it('a tela desenha o pré-culto e um cartão por bloco, na leitura e na edição', () => {
    const s = semComentarios(readFileSync('app/(app)/(principal)/liturgia.tsx', 'utf8'));
    expect(s).toContain('secoes.preCulto.map(');
    expect(s).toContain('blocos.map((g) =>');
    expect(s).toContain('dividirBlocos(rascunho.filter((x) => x.secao === "culto")).map((g) =>');
  });
});

describe('liturgia · voltar para a escala (03/12/2026)', () => {
  it('aberta por Montar escala, a seta volta para ela; pelo card, para o Servir', () => {
    expect(rotaPai('/liturgia', { id: 'x', origem: 'escala' })).toBe('/escala-supervisor');
    expect(rotaPai('/liturgia', { id: 'x' })).toBe('/voluntariado');
    expect(rotaPai('/liturgia', { id: 'x', origem: 'outra' })).toBe('/voluntariado');
  });
  it('só o relógio de Montar escala manda a origem', () => {
    const escala = semComentarios(readFileSync('app/(app)/(principal)/escala-supervisor.tsx', 'utf8'));
    expect(escala).toContain('pathname: "/liturgia", params: { id: servicoSel.id, origem: "escala" }');
    const servir = semComentarios(readFileSync('app/(app)/(principal)/voluntariado.tsx', 'utf8'));
    expect(servir).not.toMatch(/pathname: "\/liturgia"[^\n]*origem/);
  });
});

describe('liturgia · baixar os arquivos das músicas (03/12/2026)', () => {
  it('rota do link escapa os ids', () => {
    expect(rotaLinkArquivo('s/1', 'a 2')).toBe('/app/voluntariado/liturgia/s%2F1/arquivos/a%202/link');
  });
  it('tamanho legível', () => {
    expect(tamanhoArquivo(48000)).toBe('47 KB');
    expect(tamanhoArquivo(10)).toBe('1 KB');
    expect(tamanhoArquivo(6400000)).toBe('6,1 MB');
    expect(tamanhoArquivo(null)).toBeNull();
    expect(tamanhoArquivo(-1)).toBeNull();
  });
  it('PDF pelo tipo ou pelo nome', () => {
    expect(ehPdf({ nome: 'Cifra G.PDF', mime: null })).toBe(true);
    expect(ehPdf({ nome: 'x', mime: 'application/pdf' })).toBe(true);
    expect(ehPdf({ nome: 'guia.mp3', mime: 'audio/mpeg' })).toBe(false);
  });
  it('a tela pergunta antes de baixar, pede o link ao servidor e só abre https', () => {
    const s = semComentarios(readFileSync('app/(app)/(principal)/liturgia.tsx', 'utf8'));
    const f = s.slice(s.indexOf('async function baixarArquivo'), s.indexOf('function renderArquivos'));
    expect(f).toContain('t("Deseja baixar?")');
    expect(f.indexOf('dlg.confirmar(')).toBeLessThan(f.indexOf('rotaLinkArquivo(String(id), a.id)'));
    expect(f).toMatch(/if \(!ok\) return;/);
    expect(f).toMatch(/\^https:/);
    expect(f).toContain('Não foi possível baixar o arquivo agora.');
    expect(s).toContain('{dlg.conteudo}');
  });
});
