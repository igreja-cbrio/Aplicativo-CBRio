// ============================================================================
// VOLTAR = `cd ..` (Marcos · 05/08/2026)
//
// Pedido dele, com a metáfora exata: "a ideia é como se fosse uma ótica de
// pastas, e que esse voltar fosse um comando cd .. no terminal".
//
// O problema: `router.back()` anda no HISTÓRICO. Quem toca Grupos → Servir →
// Cuidados → Devocional na barra precisa de 4 toques na seta pra chegar na Home,
// repassando por telas que já viu. Com hierarquia, UM toque leva ao PAI — e da
// tela de barra o pai é a Home.
//
// ⚠️⚠️ `dismissTo` (27/11/2026), NÃO `navigate`. Este bloco dizia que o
// `navigate` "volta pro pai quando ele já está na pilha"; no expo-router 6 isso
// não acontece: ele EMPILHA uma cópia nova do pai (medido simulando o
// StackRouter · ver lib/abas.ts). A seta criava um Devocional novo em cima da
// Bíblia, com animação de ida, e a pilha crescia sem limite. `dismissTo` é o
// `cd ..` de verdade: com o pai na pilha, VOLTA para a instância viva e
// descarta o que estava em cima; sem o pai (app aberto direto numa tela por
// deep link), troca a tela atual pelo pai.
// ⚠️ Consequência assumida: voltar à Home pela seta desce a pilha inteira e
// limpa a memória das abas (lib/abas.ts). A memória vale entre abas pela barra.
//
// ⚠️ Rota que não estiver no mapa cai na Home. É proposital: preferimos um
// destino previsível a adivinhar. Tela nova = uma linha aqui.
// ⚠️ O botão FÍSICO do Android segue a MESMA árvore (05/08/2026 · "faça o botao
// fisico ser igual ao da seta"): o `BackHandler` é interceptado no
// `(app)/_layout.tsx`. Na Home ele NÃO é interceptado — ali o comportamento do
// sistema (minimizar/sair) é o certo, e engolir o back na raiz é a receita do
// app que não fecha.
// ============================================================================
import { router, type Href } from "expo-router";

/**
 * A árvore do app, do jeito que a pessoa entende (barra + menu), não do jeito
 * que os arquivos estão organizados.
 *
 *   /                      Home (raiz — não tem pai)
 *   ├── /meu-grupo         barra: Grupos
 *   │   ├── /grupos  /grupo-detalhe  /grupo-membros  /grupo-visita
 *   │   ├── /grupo-inscricoes  /grupo-editar
 *   ├── /voluntariado      barra: Servir
 *   │   ├── /escala-supervisor
 *   │   ├── /liturgia          (liturgia do culto · só leitura)
 *   │   ├── /kids-inclusao     (equipe de inclusão do Kids · também abre de /kids)
 *   │   └── /checkin-voluntarios   (só no dia do culto)
 *   ├── /cuidados          barra
 *   ├── /devocional        barra (casa de 5 portas · 23/09/2026)
 *   │   ├── /biblia
 *   │   ├── /devocional-planos (+ Sugeridos) → /devocional-plano
 *   │   ├── /devocional-plano → /devocional-plano-dia   (plano por inscrição · 24/09/2026)
 *   │   ├── /conteudos → /conteudo-pasta → /conteudo-video   (Vimeo; movido pra cá)
 *   │   ├── /devocional-mural  /devocional-registros  /devocional-leituras
 *   │   └── /anotacoes         (tela antiga; segue no mapa)
 *   ├── /menu              barra
 *   │   ├── /perfil → /cartoes
 *   │   │     └→ /familia
 *   │   │     └→ /carta-transferencia   (também abre de Cuidados)
 *   │   ├── /kids-area (KIDS, menu) → /kids → /kids-filho → /kids-aviso, /kids-solicitar-vinculo
 *   │   │                        └→ /kids-mural  /kids-eventos  /kids-horarios  /kids-salas  /kids-certificados
 *   │   ├── /jornada
 *   │   ├── /generosidade → /comprovante-doacoes
 *   │   ├── /inscricoes → /batismo → /inscricao-batismo, /batismo-fotos
 *   │   │              └→ /evento (detalhe + inscrição no app)
 *   │   │              └→ /next (membro OU gestão, decidido pelo servidor)
 *   │   ├── /videos
 *   │   └── /configuracoes → /trocar-senha, /fale-conosco, /sobre
 *   │                        └→ /sobre → /configuracoes-avancadas → /creditos
 *   ├── /notificacoes      (o sino está na faixa em qualquer tela)
 *   │   └── /mural
 *   ├── /modo-culto        (card de ao vivo na Home)
 *   └── /culto-detalhe     (próximos cultos, na Home)
 */
const PAI: Record<string, string> = {
  // Kids abre diretamente pela aba Devocional e volta para ela.
  "/devocional-kids": "/devocional",
  // Carta de transferência saiu do menu e mora no Meu perfil (25/11/2026). Quem
  // entra pela porta de Cuidados volta pra Cuidados (`origem`, em `rotaPai`).
  "/carta-transferencia": "/perfil",
  "/noticias": "/",
  "/agenda": "/",
  // telas de barra → Home
  "/meu-grupo": "/",
  "/voluntariado": "/",
  "/cuidados": "/",
  "/devocional": "/",
  "/menu": "/",

  // grupos
  // A porta única de falar com a igreja sobe pra Cuidados — é de onde ela é
  // aberta, e é onde fica o SOS (a outra porta). Sem esta linha, `subirUmNivel`
  // cairia na Home e a pessoa perderia o contexto.
  // A apresentação de criança sobe pra Inscrições — é de onde ela é aberta.
  "/apresentacao-crianca": "/inscricoes",

  "/falar-com-a-igreja": "/cuidados",

  "/grupos": "/meu-grupo",
  "/grupo-detalhe": "/meu-grupo",
  "/grupo-membros": "/meu-grupo",
  // Tela enxuta do SUPERVISOR (07/08) — irmã da de gestão, mesmo pai.
  "/grupo-visita": "/meu-grupo",
  "/grupo-inscricoes": "/meu-grupo",
  "/grupo-editar": "/meu-grupo",

  // servir
  "/visitantes": "/menu",
  "/escala-supervisor": "/voluntariado",
  // Liturgia do culto (25/11/2026): abre do card da escala e de Montar escala.
  // Do card volta para o Servir; de Montar escala volta para ela (`rotaPai`).
  "/liturgia": "/voluntariado",
  // Check-in do supervisor: entra PELA aba Servir (pedido do Matheus, 25/08),
  // então o pai é /voluntariado — não /escala-supervisor, que é irmã.
  "/checkin-voluntarios": "/voluntariado",
  // Equipe de inclusão do Kids (07/12/2026): entra pela aba Servir (e pela push
  // da confirmação). Aberta pela tela do Kids (`origem=kids`), volta para ela.
  "/kids-inclusao": "/voluntariado",

  // devocional
  "/anotacoes": "/devocional",
  "/devocional-planos": "/devocional",
  "/biblia": "/devocional",
  "/devocional-mural": "/devocional",
  // Devocional AMI (31/12/2026): entrada, leitor do dia e página do livro.
  "/devocional-ami": "/devocional",
  "/devocional-ami-leitura": "/devocional-ami",
  "/devocional-ami-livro": "/devocional-ami",
  // Fase 2 (02/01/2027): Minha jornada, Biblioteca e Meu caderno.
  "/devocional-ami-jornada": "/devocional-ami",
  "/devocional-ami-biblioteca": "/devocional-ami",
  "/devocional-ami-caderno": "/devocional-ami",
  // Fase 3 (03/01/2027): mural do devocional.
  "/devocional-ami-mural": "/devocional-ami",
  "/devocional-diario": "/devocional-planos",
  // Plano POR INSCRIÇÃO (24/09/2026 · carrossel "Planos sugeridos" da home):
  // a tela do plano volta pra home do Devocional; o dia volta pro plano, que é
  // onde o dia seguinte aparece liberado.
  "/devocional-plano": "/devocional",
  "/devocional-plano-dia": "/devocional-plano",
  // Anotações e histórico abrem pelo topo da Bíblia desde 25/11/2026.
  "/devocional-registros": "/biblia",
  "/devocional-leituras": "/biblia",
  // Leitura em grupo (25/11/2026): nasce no card Devocional; o dia volta
  // pra tela central da leitura (que precisa do leituraId · PARAMS_QUE_SOBEM).
  "/devocional-leitura-nova": "/devocional-planos",
  "/devocional-leitura-entrar": "/devocional-planos",
  "/devocional-leitura": "/devocional-planos",
  "/devocional-leitura-dia": "/devocional-leitura",

  // menu
  "/perfil": "/menu",
  "/cartoes": "/perfil",
  // Minha família mora dentro do perfil desde 25/11/2026 (saiu do menu).
  "/familia": "/perfil",
  // KIDS = menu; cada item é uma tela própria e o check-in (/kids) também desce dele.
  "/kids-area": "/menu",
  "/kids-batismo": "/kids-area",
  "/kids-mural": "/kids-area",
  // Certificado da Apresentação de Crianças (17/11/2026) · alvo do push.
  "/kids-certificados": "/kids-area",
  "/kids-eventos": "/kids-mural",
  "/kids-horarios": "/kids-area",
  "/kids-salas": "/kids-area",
  "/kids": "/kids-area",
  "/kids-filho": "/kids",
  "/kids-aviso": "/kids-filho",
  "/kids-solicitar-vinculo": "/kids",
  "/jornada": "/menu",
  "/censo": "/menu",
  "/generosidade": "/",
  "/comprovante-doacoes": "/generosidade",
  "/inscricoes": "/menu",
  "/evento": "/inscricoes",
  "/inscricao-participante": "/inscricoes",
  "/inscricao-batismo-outra": "/inscricoes",
  "/inscricao-next-outra": "/inscricoes",
  "/inscricao-servir-outra": "/inscricoes",
  "/inscricao-grupos-outra": "/inscricoes",
  "/inscricao-apresentacao-outra": "/inscricoes",
  "/inscricao-formulario": "/inscricoes",
  "/batismo": "/inscricoes",
  "/inscricao-batismo": "/batismo",
  // Álbum de fotos do batismo (24/11/2026) · alvo do push `batismo` com album_id.
  "/batismo-fotos": "/batismo",
  "/next": "/inscricoes",
  // ⚠️ As duas viraram REDIRECT pra `/next` em 03/09 (a gestão é uma tela só).
  // O mapa FICA: link antigo e bundle intermediário ainda passam por elas, e
  // rota fora do mapa cai na Home em vez de subir pro pai certo.
  "/next-turma": "/next",
  "/next-espera": "/next",
  "/videos": "/menu",
  // Vídeo do YouTube tocado no app (01/12/2026 · Investir): pregação volta para
  // Pregações; o Pense (origem=pense) volta para o Devocional (ver rotaPai).
  "/video-youtube": "/videos",
  // Conteúdos (21/10/2026): catálogo → pasta → vídeo. A seta do vídeo sobe
  // pro CATÁLOGO (cd ..), mesmo quando se chegou por uma pasta — o mapa é
  // estático e o catálogo é o pai previsível.
  "/conteudos": "/devocional",
  "/conteudo-pasta": "/conteudos",
  "/conteudo-video": "/conteudos",
  "/configuracoes": "/menu",
  "/trocar-senha": "/configuracoes",
  "/fale-conosco": "/configuracoes",
  "/fale-conosco-chat": "/fale-conosco",
  "/sobre": "/configuracoes",
  // Fim da tela Sobre → avançadas → créditos de quem fez o app (25/11/2026).
  "/configuracoes-avancadas": "/sobre",
  "/creditos": "/configuracoes-avancadas",

  // avisos e culto
  "/notificacoes": "/",
  "/mural": "/notificacoes",
  "/modo-culto": "/",
  "/culto-detalhe": "/",
  // Convite de Natal (04/12/2026). TEMPORÁRIA: apagar depois de 25/12/2026.
  "/convite-natal": "/",
};

/** O pai da rota na árvore acima (Home quando não há mapa). */
export function rotaPai(rota: string, params: Record<string, unknown> = {}): string {
  if (!rota || rota === "/") return "/";
  // Ignora query string: /grupo-detalhe?id=… continua sendo /grupo-detalhe.
  const limpa = rota.split("?")[0];
  if (params.origem === "kids" && ["/apresentacao-crianca", "/inscricao-formulario"].includes(limpa)) return "/kids-area";
  // Atalho "Minhas fotos do batismo" no Meu perfil (24/11/2026): quem entrou pelo
  // perfil volta para o perfil, não para o Meu batismo.
  if (params.origem === "perfil" && limpa === "/batismo-fotos") return "/perfil";
  if (params.origem === "cuidados" && limpa === "/carta-transferencia") return "/cuidados";
  if (params.origem === "pense" && limpa === "/video-youtube") return "/devocional-planos";
  // Liturgia aberta pelo relógio de Montar escala volta para a escala, no culto
  // que estava escolhido (03/12/2026 · Marcos). Pelo card de Minhas escalas
  // continua voltando para o Servir.
  if (params.origem === "escala" && limpa === "/liturgia") return "/escala-supervisor";
  if (params.origem === "kids" && limpa === "/kids-inclusao") return "/kids";
  // Página do livro aberta pela Biblioteca do Devocional AMI volta para a Biblioteca (02/01/2027).
  if (params.origem === "biblioteca" && limpa === "/devocional-ami-livro") return "/devocional-ami-biblioteca";
  return PAI[limpa] ?? "/";
}

/** É a raiz (não mostra seta)? */
export function ehRaiz(rota: string): boolean {
  return !rota || rota.split("?")[0] === "/";
}

// ⚠️ A rota atual fica AQUI, num módulo, e não como argumento de cada tela.
// Motivo prático: as ~25 telas com seta própria chamam `router.back()` do objeto
// global, sem `usePathname()` em escopo — passar a rota exigiria adicionar um
// hook em cada arquivo. O `(app)/_layout.tsx` já observa o pathname; ele
// registra aqui a cada troca de tela. É seguro por ser UI de thread única com
// uma rota ativa por vez.
let rotaAtual = "/";
let paramsAtuais: Record<string, unknown> = {};

/** Chamado pelo layout a cada navegação. Não usar em telas. */
export function registrarRotaAtual(rota: string, params?: Record<string, unknown>) {
  rotaAtual = rota || "/";
  paramsAtuais = params ?? {};
}

// ⚠️⚠️ PAI QUE PRECISA DE PARÂMETRO (24/09/2026 · relato do Marcos: "quando eu
// aperto voltar dentro de uma leitura, abre 'Plano não encontrado'"). A seta
// fazia `navigate("/devocional-plano")` SEM `planoId`, e a tela do plano não
// tem como adivinhar qual plano era. A rota filha declara aqui QUAIS dos seus
// parâmetros o pai precisa; só esses sobem (o `itemId` do dia não pode ir junto,
// senão o plano seria outra instância). Parâmetro ausente simplesmente não sobe.
const PARAMS_QUE_SOBEM: Record<string, string[]> = {
  "/devocional-plano-dia": ["planoId"],
  "/devocional-leitura-dia": ["leituraId"],
  // O aviso é da CRIANÇA: voltar sem o `id` abriria a ficha vazia.
  "/kids-aviso": ["id"],
};

/** Os parâmetros que o pai herda da rota atual (vazio na maioria). */
export function paramsDoPai(rota: string, params: Record<string, unknown>): Record<string, string> {
  const chaves = PARAMS_QUE_SOBEM[(rota || "/").split("?")[0]] ?? [];
  const saida: Record<string, string> = {};
  for (const k of chaves) {
    const v = params?.[k];
    const txt = Array.isArray(v) ? v[0] : v;
    if (typeof txt === "string" && txt) saida[k] = txt;
  }
  return saida;
}

// ⚠️ RETORNO TÁTIL NO PONTO ÚNICO (11/08/2026 · "melhore a navegação de quando
// aperta para voltar"). Ele vive AQUI, e não nas ~35 telas que desenham a
// própria seta, porque aqui é o único lugar por onde TODAS passam — inclusive o
// botão físico do Android. O toque passa a responder na hora, na thread nativa,
// sem esperar a próxima tela montar; era esse vazio que fazia a pessoa tocar
// duas vezes e subir dois níveis.
// ⚠️ `require` LAZY dentro de try/catch de propósito: `expo-haptics` é módulo
// nativo e este arquivo roda no portão (vitest, em Node). Import no topo
// derrubaria o CI; e aparelho sem motor de vibração não pode derrubar a
// navegação — se o tátil falhar, a seta continua funcionando.
function tatil() {
  try {
    require("expo-haptics").selectionAsync?.().catch?.(() => {});
  } catch {
    /* sem haptics neste ambiente (teste/Web) — a navegação segue igual */
  }
}

/** Sobe um nível na árvore — o `cd ..` do app. */
export function subirUmNivel(rota?: string) {
  tatil();
  const origem = rota ?? rotaAtual;
  const pai = rotaPai(origem, paramsAtuais);
  const params = paramsDoPai(origem, paramsAtuais);
  router.dismissTo((Object.keys(params).length ? { pathname: pai, params } : pai) as Href);
}
