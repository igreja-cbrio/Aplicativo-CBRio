# devocional · conhecimento operacional do app

Movido **na íntegra** do `CLAUDE.md` em 2026-10-01 (o arquivo tinha 268 KB e era carregado em toda chamada). Referência VIVA: leia o índice e a seção do assunto antes de mexer. Seção nova entra no FIM deste arquivo, datada, com uma linha a mais no índice.

**Escopo:** Devocional: casa nova (Bíblia, Planos, Comentários, Anotações, Leituras), check-in, vídeo, planos por inscrição.

## Índice de seções

- ⚠️⚠️ DEVOCIONAL · aviso só do Quarta com Deus, segunda e quinta (31/12/2026)
- Devocional · Kids na home e cards compactos (25/11/2026)
- ⚠️⚠️ DEVOCIONAL · INVESTIR: todo conteúdo conta, abrir não conta · Pense e pregação no app (01/12/2026)
- ⚠️⚠️ DEVOCIONAL · casa ENXUTA, sem rolagem (25/11/2026)
- ⚠️⚠️ DEVOCIONAL · INVESTIR conta toda leitura (25/11/2026)
- ⚠️⚠️ DEVOCIONAL · LEITURA EM GRUPO v2: vários livros, capítulos inteiros, dias úteis, sem prazo (25/11/2026)
- ⚠️ DEVOCIONAL · COMENTÁRIO sempre com o TEXTO + "Ver mais" (25/11/2026)
- ⚠️⚠️ DEVOCIONAL · LEITURA EM GRUPO (25/11/2026)
- ⚠️⚠️ DEVOCIONAL · UMA tela pra TODO plano + YouTube dentro do app (25/09/2026 · 2ª leva)
- ⚠️⚠️ DEVOCIONAL · VÍDEO na leitura + SEMANAS no plano longo (25/09/2026)
- ⚠️ DEVOCIONAL · voltar da leitura abria "Plano não encontrado" (24/09/2026 · 3ª leva)
- ⚠️⚠️ DEVOCIONAL · o check-in caía em 42P10 há 15 dias · papel, parágrafos e A−/A+ (24/09/2026 · 2ª leva)
- ⚠️ DEVOCIONAL · "Planos sugeridos" + plano POR INSCRIÇÃO (24/09/2026)
- ⚠️⚠️ DEVOCIONAL · a casa nova (Bíblia · Planos · Comentários · Anotações · Leituras) RESTAURADA (23/09/2026)
- ⚠️⚠️ DEVOCIONAL AMI · a Bíblia em 6 meses: entrada, leitor do dia e página do livro (31/12/2026)
- ⚠️⚠️ DEVOCIONAL AMI · Fase 2: Minha jornada, Biblioteca, Meu caderno, cópia do texto no aparelho e Poppins (02/01/2027)
- ⚠️⚠️ DEVOCIONAL AMI · Fase 3: mural do devocional, anônimo, moderadores e filtro de palavras (03/01/2027)

---

## ⚠️⚠️ DEVOCIONAL · UMA tela pra TODO plano + YouTube dentro do app (25/09/2026 · 2ª leva)

Pedido do Marcos: *"essa nossa estética de Valores de Cristo universal para
todos os planos, inclusive o de Quarta com Deus"* e *"não quero link do YouTube,
quero que a pessoa clique para ver mas não saia do app"*.

- **Todo plano abre em `/devocional-plano`** (home do Devocional, carrossel e
  `/devocional-planos`). `/devocional-diario` ficou sem porta — segue no mapa só
  por link antigo.
- ⚠️⚠️ **O RITMO vem do DADO** (`ritmoDoPlano`): datas sentinela (ano 2000) =
  no seu ritmo (inscrição, dia N depois do N-1, semanas por posição); datas reais
  = CALENDÁRIO. **Não é `continuo`**: as edições antigas do Devocional da semana
  têm `continuo=false` e datas reais.
- Calendário (`edicoesDoCalendario`/`edicaoEmFoco`): abas = EDIÇÕES
  (`edicao_slug`, senão a semana da data), mais nova primeiro; hoje e antes
  abrem (atraso NÃO tranca), futuro trancado com "Abre em DD/MM" (mutante).
  Sem inscrição — o diário nunca pediu. Foco = edição de hoje → a última que
  começou. Comparação de STRING `YYYY-MM-DD`, com o hoje do APARELHO
  (`hojeISO`), como o check-in.
- **YouTube** (`idDoYoutube` + IFrame API em `htmlDoVideo`): toca embutido.
  ⚠️⚠️ A página do WebView carrega com `baseUrl: https://cbrio.org` — sem
  origem o YouTube responde "Erro 153". ⚠️ `navegacaoPermitida` barra o frame
  PRINCIPAL de navegar pra fora (tocar no logo não abre o YouTube; mutante);
  `setSupportMultipleWindows={false}` pro `_blank` do Android cair na mesma
  régua. Pausar/retomar entre inline e tela cheia por `window.pausar/irPara`,
  iguais nos dois players.
- O dia do plano diz "Voltar ao plano" (no calendário o próximo pode estar
  trancado — prometer "o próximo dia" mentiria).

## ⚠️⚠️ DEVOCIONAL · VÍDEO na leitura + SEMANAS no plano longo (25/09/2026)

Pedido do Marcos: *"subir vídeos nas devocionais, ter uma boa visualização,
colocar fullscreen; para devocionais mais longos do que uma semana, separar ali
em cima em semana 1, 2, 3… e quando todos de uma semana são finalizados eles vão
para o próximo"*. Par do ERP #3052 (upload no "Editar item").

- **Player = `<video>` do HTML no WebView** (`components/devocional/VideoDevocional.tsx`
  + régua pura `lib/videoDevocional.ts`). ⚠️ `react-native-webview` está em
  TODOS os binários publicados (entrou 08/06); `expo-video` seria nativo e não
  sairia por OTA. Aparece acima da passagem, no diário e no dia do plano.
- **"Tela cheia" é um Modal NOSSO** (player ocupando a tela, tempo passado de um
  player pro outro), não o fullscreen do player — o do WebView varia por
  plataforma. ⚠️ O app é travado em RETRATO: girar pra paisagem exige
  `expo-screen-orientation` (nativo ⇒ build de loja).
- ⚠️⚠️ **`video_url` chega por migration do ERP (`20260925120000`).** Pedir
  coluna inexistente recusa a query INTEIRA (42703) e o devocional sumiria, então
  `comVideo()` em `lib/devocional.ts` pede com vídeo e, se `faltaColuna`, repete
  sem ele. Só 42703 com o nome da coluna conta (mutante).
- `videoSeguro`: só `https` sem aspas/`<>` — a URL vai DENTRO do HTML.
- **Semanas** (`semanasDoPlano`/`semanaEmFoco` em `lib/planoRitmo.ts`): por
  POSIÇÃO (dias 1–7, 8–14…), só com mais de 7 dias. A tela abre na 1ª semana não
  completa; quando o foco muda, a escolha manual é descartada — é isso que "vai
  pro próximo" sozinho (mutante).

## ⚠️ DEVOCIONAL · voltar da leitura abria "Plano não encontrado" (24/09/2026 · 3ª leva)

Relato do Marcos: *"quando eu aperto o botão de voltar dentro de uma leitura, ele
abre uma tela escrito 'Plano não encontrado'"*. `subirUmNivel` fazia
`navigate("/devocional-plano")` **sem `planoId`** — o pai certo, sem saber qual
plano. O mesmo valia pro "Próximo dia" e pro back físico do Android.

- **`PARAMS_QUE_SOBEM` + `paramsDoPai`** em `lib/hierarquia.ts`: a rota filha
  declara QUAIS parâmetros o pai precisa; só esses sobem (o `itemId` do dia não
  vai junto). O layout passa `useGlobalSearchParams()` pro `registrarRotaAtual`.
- ⚠️ Tela nova cujo pai depende de parâmetro = **uma linha** nesse mapa, ao lado
  da linha do `PAI`. Sem ela o pai abre vazio. Teste + mutante no portão.

## ⚠️⚠️ DEVOCIONAL · o check-in caía em 42P10 há 15 dias · papel, parágrafos e A−/A+ (24/09/2026 · 2ª leva)

Relato do Marcos testando o Valores de Cristo no aparelho: *"apertei para me
inscrever e consegui, mas quando apertei para registrar a leitura deu erro 'não
foi possível registrar'"*. A telemetria tinha o evento — com `reason:
"[object Object]"`, porque o erro do PostgREST é objeto plano, não `Error`.
Reproduzido com service role: **`42P10 there is no unique or exclusion
constraint matching the ON CONFLICT specification`**.

⚠️⚠️ **LEI: `mem_devocionais` NÃO aceita `upsert`.** O índice único
`uq_mem_devocionais_dia` virou **PARCIAL** em 09/09 (`WHERE deleted_at IS
NULL`, migration `20260909140000` do ERP, pra o soft-delete liberar a chave) —
e o `ON CONFLICT` do PostgREST **não infere índice parcial**. Desde então
**todo check-in do devocional falhava**, do diário e do plano: a 1ª metade
(`devocional_leituras_planos`) gravava, a 2ª (`mem_devocionais`, o KPI do
Investir) estourava. Ninguém viu porque o conteúdo semanal parou em 04/09 e
não havia check-in pra fazer. Agora `checkInDevocional` faz **select →
update/insert**; `test/checkinSemUpsert.test.ts` é guarda estática (com
mutante) de que nenhum bloco `from("mem_devocionais")` chama `upsert`.
⚠️ Vale pra qualquer tabela cujo unique seja parcial — antes de `upsert`,
conferir se o índice tem `WHERE`.

- **`lib/erroMensagem.ts` · `mensagemDoErro(e)`**: a telemetria e o Alert
  passam a carregar `code · message · details` do PostgREST. `String(e)` num
  objeto plano é o que escondeu a causa.
- **Passagem bíblica em "papel"** (`components/devocional/TextoLeitura.tsx` ·
  `PassagemBiblica`): fundo `#FBFAF7`, serifa, cores FIXAS — a mesma estética
  e a mesma decisão da aba Bíblia (não segue o tema escuro). As ações do
  versículo (Salvar · Comentários · Marcar) vivem dentro do papel.
- **Parágrafos curtos** (`lib/paragrafos.ts`, puro, no portão): linha em
  branco do autor sempre separa; bloco com 4+ frases é partido de 2 em 2.
  ⚠️ Corta só em fim de frase + MAIÚSCULA, e **"Pr.", "Dr.", "Ap."** não são
  fim de frase (mutante). A reflexão do plano continua um bloco no banco — a
  quebra é de LEITURA.
- **A−/A+ das telas de leitura** (`lib/fonteLeitura.ts` puro + hook
  `useFonteLeitura` + `components/devocional/ControleFonte`): passos
  `0.85 · 1 · 1.15 · 1.3 · 1.5`, travado nas pontas (mutante), persistido em
  `cbrio.fonteLeitura` e **compartilhado** entre Bíblia, diário e dia do
  plano. ⚠️ É SEPARADO da escala global de Configurações (`cbrio.fontScale`,
  que multiplica todo `<Text>` e só vale ao reabrir) — as duas se multiplicam.
  `fontSize` e `lineHeight` escalam juntos.
- `FONTE_SERIF` (`lib/fonteSerif.ts`): Georgia no iOS, `serif` no Android —
  "Georgia" não existe no Android e caía na Roboto em silêncio (a Bíblia já
  fazia isso). Fica em arquivo próprio porque importa `react-native`, e
  `fonteLeitura.ts` é puro pro portão.
- ⏳ **O check-in do Marcos de 24/09 (dia 1) está pela metade no banco**: a
  leitura do plano existe, a linha de `mem_devocionais` não (o script
  `insere_checkin.js` da sessão faz o INSERT; eu fui barrado de escrever em
  produção). Na tela ele aparece como lido, então ninguém vai tocar de novo.

## ⚠️ DEVOCIONAL · "Planos sugeridos" + plano POR INSCRIÇÃO (24/09/2026)

Pedido do Marcos: *"abaixo do bloco guardar e revisitar, uma nova sessão de
planos sugeridos, seria um carrossel com os planos, aí você clica nele e se
inscreve. Coloque uma devocional de 'Valores de Cristo', 1 dia para cada valor
da igreja, 5 dias usando como base Atos 2:42."*

**Dois tipos de plano convivem em `devocional_planos`, e a diferença é a
coluna `continuo`:**

| tipo | exemplo | quem manda no "hoje" | tela |
|---|---|---|---|
| por CALENDÁRIO (`continuo=true`) | Devocional da semana · Quarta com Deus | a DATA do item = hoje | `/devocional-diario` |
| por INSCRIÇÃO (`continuo=false`) | **Valores de Cristo** (5 dias) | a pessoa: dia N abre depois do N-1 lido | `/devocional-plano` → `/devocional-plano-dia` |

- **A home** (`devocional.tsx`) ganhou o carrossel `PLANOS SUGERIDOS` =
  `planosSugeridos()` (ativo + `inscricao_habilitada`), com badge "Inscrito" e
  o ritmo ("5 dias" · "Contínuo"). Contínuo abre o diário; por inscrição abre
  a tela do plano. Erro **não vira lista vazia** (caixa com "Tentar de novo").
- ⚠️⚠️ **Os itens do plano por inscrição têm `data` SENTINELA `2000-01-0N`.**
  É o que faz o push das 7h30 (`notify-lembretes` · `data = hoje`) e o
  Devocional da semana **não os enxergarem** — eles não são "o devocional de
  hoje" de ninguém. A ORDEM vem de **`ordem_no_ciclo`**; `itensDoPlano` ordena
  por `data desc` (herança do diário), então **nunca desenhar a lista sem passar
  por `ordenarItensDoPlano`** (`lib/planoRitmo.ts`).
- **A régua é PURA em `lib/planoRitmo.ts`** (`diasDoPlano` · `progressoDoPlano`
  · `podeAbrirDia`, no portão, **2 mutantes**): `lido` · `atual` (o PRIMEIRO
  não lido — único que abre) · `bloqueado`. Lido fora de ordem segue lido; o
  atual é sempre o primeiro buraco. "No seu ritmo" = pode ler 2 dias no mesmo
  dia; o que não pode é pular.
- **O check-in é o MESMO `checkInDevocional`** do diário: grava
  `devocional_leituras_planos` (libera o dia seguinte) **e** `mem_devocionais`
  (o KPI do valor Investir, upsert por membro+dia+tipo — ler 2 dias no mesmo dia
  atualiza o `devocional_item_id` daquele dia, o KPI conta 1). Segunda régua
  aqui divergiria.
- `leiturasDoPlano` filtra pelo embed `devocional_itens!inner(plano_id)` —
  a UNIQUE `(membro_id, item_id)` de `devocional_leituras_planos` é o que torna
  o check-in idempotente.
- Conteúdo do **Valores de Cristo** (plano `acd9f8df…`, slug
  `valores-de-cristo`, `destaque=true`): 5 itens em Atos 2.42–47, um valor por
  dia (Seguir Jesus · Conectar · Investir tempo com Deus · Servir ·
  Generosidade), com `gerado_por_ia=true` e `autor='CBRio'`. Texto bíblico em
  Almeida (domínio público) — a bible-api não devolve Atos 2. Criado por script
  direto no banco (24/09), sem migration: **é DADO, não schema**.
- ⚠️ `subirUmNivel` de `/devocional-plano-dia` volta pro plano (é lá que o dia
  seguinte aparece liberado) e o plano volta pra home do Devocional.

## ⚠️⚠️ DEVOCIONAL · a casa nova (Bíblia · Planos · Comentários · Anotações · Leituras) RESTAURADA (23/09/2026)

**O que é.** A aba Devocional deixou de ser uma tela só e virou uma **casa com 5
portas** (`app/(app)/devocional.tsx` é a home; nada de conteúdo nela):

| Porta | Rota | O que faz | Onde grava |
|---|---|---|---|
| Bíblia | `/biblia` | livro → capítulo → leitura (JFA/WEB/KJV via `bible-api.com`, domínio público — `lib/bibliaLivre.ts`); tocar no versículo = marcar com cor · Salvar (privado) · Comentários (público); abre no último capítulo lido; setas Anterior/Próximo | `devocional_leituras_biblia` (1 por membro+dia+capítulo) · `devocional_registros_pessoais` (marcação = linha com `cor`) |
| Planos de leitura | `/devocional-planos` → `/devocional-diario` | 3 cartões: **Pense Pedrão** (YouTube) · **Quarta com Deus** (ciclo **qui→qua**, 7 bolinhas, culto = última leitura) · **Devocional da semana** (seg→sex). O diário é a tela antiga do devocional, parametrizada por `planoId`+`ciclo` | check-in grava em **`devocional_leituras_planos`** (novo) **E** em `mem_devocionais` (o KPI do valor Investir continua daqui) |
| Comentários | `/devocional-mural` | publicar reflexão sobre um versículo com alcance **grupo · servir · igreja**; sempre com o nome (anônimo foi vetado pelo Marcos) | `devocional_mural` (RPC `listar_devocional_mural`) |
| Anotações e Marcações | `/devocional-registros` | tudo que a pessoa guardou (privado + o que publicou), com excluir | `devocional_registros_pessoais` + `devocional_mural` do próprio |
| Leituras da Bíblia | `/devocional-leituras` | mini-relatório: dias com leitura no mês, recentes, planos concluídos/em andamento | leitura de `devocional_leituras_biblia` + RPC `resumo_meus_planos_devocionais` |

**De onde veio (a história que explica o "sumiu").** Isto foi construído numa
sessão do **Codex** (31/08→03/09/2026, pedidos do Marcos em 02/09) e **publicado
por OTA em 03/09 (update `3aa750e3`) SEM COMMIT** — ficou só na working copy de
`~/Aplicativo-CBRio` (branch `codex/grupo-encontros-acoes`). Os OTAs seguintes
saíram do `main` e sobrescreveram a frota com a tela antiga. Em 23/09 o trabalho
foi trazido pra este branch **sem alteração de comportamento** (tsc limpo · 348
testes verdes) e publicado de novo. LEI: **nada vai ao ar sem estar no `main`**.

⚠️⚠️ **O SCHEMA DESSAS 5 TABELAS EXISTE SÓ NO BANCO.** `devocional_inscricoes`,
`devocional_mural`, `devocional_registros_pessoais`, `devocional_leituras_biblia`,
`devocional_leituras_planos`, as colunas novas de `devocional_planos`
(`slug`, `continuo`, `inscricao_habilitada`, `destaque`) e de `devocional_itens`
(`edicao_slug/titulo/inicio/fim`, `ordem_no_ciclo`, `autor`) e as 2 RPCs **não
têm migration em nenhum repo** (o Codex aplicou direto). Colunas/FKs conferidas
em 23/09 pelo OpenAPI do PostgREST; anon é negado nas 5. ⏳ Dumpar o DDL (SQL
editor do Supabase) pra `supabase/migrations/` do SISTEMA antes de qualquer
mudança de schema. ⏳ Rodar a sonda com a conta de membro comum nas 5 tabelas
(SELECT/INSERT) — a auditoria de 17/09 apertou `authenticated` e pode ter
alcançado estas.

⚠️ **Conteúdo parou em 04/09.** Último `devocional_itens` de qualquer plano é
04/09/2026 (edição "1 Crônicas" do Quarta com Deus, seg→sex ainda). Os planos
semanais estão todos `ativo=false`. O Codex ia carregar `Downloads/Samuel2.docx`
(2 Samuel, 7 leituras qui 03/09 → qua 09/09) e não chegou a gravar. Sem item do
dia, TODAS as portas de plano mostram "ainda não foi publicado" — isso é
conteúdo (Cuidados → planos no SISTEMA), não bug do app.

⚠️ O portão do OTA (`npm run ota`) roda `test/dialogoDaCasa.test.ts`: confirmação com
botões tem que ser `useDialogo` (a de excluir anotação foi migrada em #165 — o 1º OTA
da restauração foi barrado por isso, e é assim que deve ser).

⚠️ Gotchas do código: `listarPlanos` acha o "Devocional da semana" por título
contendo "semana" e sem `slug` (frágil; o certo é dar slug ao plano semanal);
`cartoes.tsx`/`sobre.tsx` escrevem `{"CB"+"Rio"}`/`{"NSM"+": "}` só pra não
contar no portão de i18n; a leitura da Bíblia tem cores fixas de "papel"
(`#FBFAF7`) — não segue o tema escuro de propósito.

## Kids semanal (2026-11-23)

Devocional → Devocionais Kids lista edições por domingo, com título e série. Dados em `/app/kids/devocionais`; PDF privado assinado por ação, sem cache entre contas. Notificação `kids_devocional` abre a semana indicada, inclusive fora da primeira página. Pai da tela é Devocional. Publicação e destinatários são definidos no ERP (Kids → Aplicativo).

## ⚠️ DEVOCIONAL · COMENTÁRIO sempre com o TEXTO + "Ver mais" (25/11/2026)

Pedido do Marcos: o comentário mostrava só a referência; quer o texto selecionado, e
capítulo inteiro cortado com "Ver mais" para os cards terem o mesmo tamanho.

- Causa medida no banco: o único comentário publicado (17/11) veio do atalho
  "Comentários" da casa, que tinha um campo de referência DIGITADA — por ele o app
  nunca tinha o texto. Bíblia, diário e dia do plano já mandavam `textoBiblico`.
- O campo digitado SAIU. Sem trecho, o composer mostra "Escolher o texto na Bíblia"
  (`/biblia` → selecionar → Comentar volta com `referencia` + `textoBiblico`). O
  trecho vive em estado sincronizado com os params (a tela pode já estar montada) e
  é limpo depois de publicar (`router.setParams`).
- `lib/trechoBiblico.ts` (`resumirTrecho`, `LIMITE_TRECHO = 240`, corta no fim de
  palavra com "…") + `components/devocional/TrechoBiblico.tsx` ("Ver mais"/"Ver
  menos"). Usado no composer, no feed e em Anotações e Marcações.
- Comentário antigo sem `texto_biblico` continua mostrando só a referência.

## ⚠️⚠️ DEVOCIONAL · LEITURA EM GRUPO (25/11/2026)

Pedido do Marcos: em Planos de leitura, a pessoa escolhe o livro, convida quem quiser,
escolhe em quantos dias; o sistema divide por dia; cada um marca "Li esse devocional" e
todos veem quem já leu e quem falta; a tela central mostra as pessoas da leitura.
Decisões dele: convite por LINK/CÓDIGO (sem busca de membros por nome · não expor a
lista da igreja), divisão por CAPÍTULOS INTEIROS, sem lembrete por push na v1.

- Telas: `devocional-leitura-nova` (livro → capítulos de/até → dias → início → nome →
  prévia por dia → "Criar e convidar" abre o Share), `devocional-leitura` (central:
  hoje, quem está lendo com barra de progresso, todos os dias, convidar, sair/excluir),
  `devocional-leitura-dia` (texto do dia, "Li esse devocional", JÁ LERAM / FALTA LER) e
  `devocional-leitura-entrar` (código; destino do link `cbrio://devocional-leitura-entrar?codigo=`).
  Seção "LEITURA EM GRUPO" em `devocional-planos`.
- Régua pura `lib/leituraGrupo.ts` (+ `test/leituraGrupo.test.ts`): `dividirLeitura` —
  dias ≤ capítulos ⇒ capítulos inteiros com corte no acumulado de versículos mais perto
  do ideal; dias > capítulos ⇒ capítulos maiores partidos em blocos de versículos (o
  último bloco vai "até o fim", sem `ate`, pra versão com contagem diferente não perder
  verso). Contagem em `lib/versiculosPorCapitulo.ts` (Bíblia Livre: 1.189 caps, 31.103 versos).
  A divisão é calculada UMA vez e gravada no banco (`divisao` jsonb).
- Banco: só RPCs (`devocional_leitura_*`, ERP migration `20261125160000`); as tabelas não
  têm grant pro app. O servidor recusa marcar dia futuro (BRT), >60 pessoas, >20 leituras
  em andamento por criador. Marcar lido também grava em "Leituras da Bíblia" (melhor esforço).
- Não alimenta `mem_devocionais` (KPI do Investir) — decisão em aberto.

## ⚠️⚠️ DEVOCIONAL · INVESTIR conta toda leitura (25/11/2026)

Decisão do Marcos: plano de leitura, leitura em grupo, Bíblia e conteúdo visto até o final
contam em Investir. A régua vive no BANCO (ERP migration `20261125180000`): gatilhos em
`devocional_leitura_grupo_lidos`, `devocional_leituras_biblia` e `devocional_leituras_planos`
gravam 1 linha/dia em `mem_devocionais` (a tabela que NSM/jornada/KPIs leem).

- Bíblia (`biblia.tsx`): `registrarLeituraBiblia` saiu da ABERTURA do capítulo e foi pro FIM
  (`lib/fimDeLeitura.ts` · `chegouAoFim`, com a folga das barras flutuantes; texto que cabe
  na tela conta de cara). ⚠️ Efeito colateral: "continuar de onde parou" (`ultimaLeituraBiblia`)
  passa a voltar ao último capítulo LIDO até o fim, não ao último aberto.
- Vídeo (`VideoDevocional` · prop `onFim`): `<video>` `ended` e YouTube estado 0 mandam
  `{fim:true}`; diário e dia do plano chamam `registrarConteudoVisto` (RPC
  `devocional_registrar_conteudo_visto`). Uma vez por vídeo montado.
- Fora: Pense e pregações (abrem o YouTube fora do app) e PDF do Kids — não dá pra medir o fim.

## ⚠️⚠️ DEVOCIONAL · LEITURA EM GRUPO v2: vários livros, capítulos inteiros, dias úteis, sem prazo (25/11/2026)

Decisões do Marcos (ERP migration `20261125200000`, RPC `devocional_leitura_criar_v2`):
- **Vários livros** na ordem escolhida ("Adicionar outro livro"); `livros` jsonb.
- **Capítulos sempre inteiros**: dias = 1..total de capítulos. A tela diz isso ("N capítulos ·
  de 1 a N dias") e mostra o ritmo ("2 capítulos por dia"). A divisão em versículos da v1 acabou.
- **"Incluir sábado e domingo"** (Switch). A data de cada dia vai na `divisao` (`data`),
  calculada por `datasDosDias`/`montarDivisao` (`lib/leituraGrupo.ts`).
- ⚠️⚠️ **NÃO é pacto de data** ("não deve ficar aparecendo quantos dias atrasado a pessoa
  está, isso gera uma cobrança"): a tela central mostra **"Sua próxima leitura"** (1º dia
  liberado não lido, `proximaLeitura`), o progresso é **"lidos/total"** e os dias futuros só
  dizem "Libera em dd/mm". Nada de "hoje é o dia X", "concluída" por data ou atraso. Dia
  liberado continua liberado enquanto a leitura existir; entrar também não tem prazo.
- Leituras v1 (sem `livros`/`data`) continuam funcionando: `livrosDaLeitura`, `dataDoDia`.

## ⚠️⚠️ DEVOCIONAL · casa ENXUTA, sem rolagem (25/11/2026)

> Disposição e acesso do Kids substituídos pelo ajuste de cards compactos abaixo.

Pedido do Marcos: "estamos achando muitas opções"; a aba Devocional não rola, tudo na tela.
- Home (`devocional.tsx`): SEM ScrollView. Bíblia + Planos de leitura (destaque) e
  Comentários + Vídeos e séries; as linhas dividem a altura por `flex`. Não acrescentar
  quadro sem tirar outro.
- Minhas anotações e Meu histórico foram para o TOPO da Bíblia (tela de escolher livro);
  na `hierarquia`, `/devocional-registros` e `/devocional-leituras` voltam para `/biblia`.
- Planos de leitura: só **Pense Pedrão · Quarta com Deus · Devocional em família** (o Kids,
  `/devocional-kids`, que agora volta para `/devocional-planos`) + as leituras em grupo.
  Saíram "Devocional da semana" (sem conteúdo) e "Planos sugeridos".
- Plano "Valores de Cristo" (teste do Marcos) DESATIVADO no banco (`ativo/destaque/
  inscricao_habilitada = false`, 5 inscrições preservadas).

## Devocional · Kids na home e cards compactos (25/11/2026)

- Pedido do Matheus: “Planos de leitura” passa a **Devocional**, inclusive no
  título da tela interna e nas instruções do convite para leitura em grupo.
- **Devocional Kids** tem card próprio na home, abaixo de Bíblia + Devocional;
  sai da lista interna. A seta do Kids volta diretamente para `/devocional`.
- Cards não esticam mais para ocupar a tela: primeira linha com mínimo de 148,
  Kids horizontal com 88 e comunidade com 140. Altura pode crescer com o texto.
  Scroll com reserva do dock garante acesso em telas pequenas/fontes ampliadas.
- Anotações/histórico continuam na Bíblia; rotas e conteúdo das leituras
  permanecem iguais. Mudança visual e de navegação, sem dependência nativa.

## ⚠️⚠️ DEVOCIONAL · INVESTIR: todo conteúdo conta, abrir não conta · Pense e pregação no app (01/12/2026)

Pedido do Matheus: *"todos os conteúdos, devocionais, leitura da bíblia, devem ser
contabilizados como investir tempo com Deus ... se der pra contabilizar quem assistiu o Pense"*.
Régua do conselho: **abrir não conta, conta concluir**. Quem decide é o servidor (RPC
`investir_registrar_atividade` do ERP, migration `20261201170000`); o app manda o que a pessoa
concluiu e a evidência, por `lib/investir.ts` (`registrarAtividade`).

- **Texto do devocional** (`devocional-plano-dia.tsx`): chegar ao fim do texto (fim do cartão
  com reflexão, aplicação e oração, medido por `onLayout`) com ≥ `TEMPO_MINIMO_TEXTO` (20 s) na
  tela conta, mesmo sem tocar "Li este devocional". O botão continua marcando o dia do PLANO.
- **Vídeos** (`VideoDevocional`, `PlayerVimeo`): os players mandam `{t, d}` a cada ~1 s e
  `lib/tempoAssistido.ts` soma só o tempo TOCADO (avanço ≤ 2,5 s; pulo, volta e pausa não somam).
  Conta quando chega ao menor entre 80% da duração e 20 min (`onAssistido`, uma vez por
  montagem). ⚠️ Espelho de `fn_investir_video_concluido` do ERP: mesma tabela de casos em
  `test/tempoAssistido.test.ts`. Só soma o player EM USO (tela ou tela cheia): o outro segue
  mandando o tempo parado. `onFim` saiu; `registrarConteudoVisto` também (a RPC antiga fica
  no banco para bundles velhos).
- **Pense e Pregações tocam DENTRO do app** na tela nova `/video-youtube` (`id`, `titulo`,
  `origem` = `pense` | `pregacao`), com o player do devocional. Voltar: Pense → Devocional,
  pregação → Pregações (`rotaPai`). "Abrir no YouTube" fica como saída e não conta. A playlist
  (série) segue no YouTube e não conta.
- **Devocional Kids**: botão "Fizemos em família" (o PDF é lido fora do app). Conta para o
  adulto que tocou, nunca para a criança.
- **Bíblia**: guarda nova — enquanto o próximo capítulo carrega os versículos somem, o esqueleto
  cabia na tela e o capítulo ANTERIOR era contado mesmo pulado no meio; também confere no fim da
  rolagem por inércia (`onMomentumScrollEnd`/`onScrollEndDrag`).
- Falha de registro não some: `investir_registro_erro` / `investir_nao_registrado` na
  telemetria (`label` = origem, `reason` = motivo). Mutantes novos em `scripts/mutantes.mjs`.
- ⚠️ Antes de testar no aparelho: canal do YouTube precisa permitir incorporação (erro 150/101
  mostra "Não foi possível carregar o vídeo" e a saída "Abrir no YouTube").

## ⚠️⚠️ DEVOCIONAL · aviso só do Quarta com Deus, segunda e quinta (31/12/2026)

Pedido do Marcos. O lembrete das 7h30 (seg a sex, `notify-lembretes`) pegava o item do dia
de QUALQUER plano ativo, com `.limit(1)` e sem ordem. Como o ERP ainda criava toda segunda o
"Devocional da semana" por IA (plano ativo, fora do app desde a casa enxuta de 25/11), o
aviso alternava entre o título do Quarta com Deus e o da IA: em 28, 29, 30 e 31/12 cerca de
650 pessoas receberam o título de um texto que não abre em tela nenhuma.

- A régua saiu do `index.ts` e virou runner puro em
  `supabase/functions/notify-lembretes/devocional.ts` (mesmo desenho do `next.ts`), com teste
  em `test/devocionalLembrete.test.ts`.
- Só o plano de slug `quarta-com-deus`, ativo, com item de `data = hoje`. Sem item, não sai
  aviso.
- Só **segunda** (começo da semana) e **quinta** (dia em que a edição troca), 07:30 a 07:39
  BRT. O lembrete diário de terça, quarta e sexta acabou (decisão do Marcos).
- Dedup: `devocional-qcd:<item_id>` em `app_lembretes_enviados`. Quem já leu hoje
  (`mem_devocionais`) fica de fora. Tokens lidos em páginas.
- No ERP, o par é a PR que tira a geração por IA do cron `lancar-semanal` (com ela sai também
  o push "Devocional da semana 📖" de segunda, que vinha do `pushDevocionalApp`).
- ⚠️ **Não sai por OTA nem por merge**: precisa de
  `supabase functions deploy notify-lembretes` no projeto `hhntwfawfnxvuobhdfkb`.

## ⚠️⚠️ DEVOCIONAL AMI · a Bíblia em 6 meses: entrada, leitor do dia e página do livro (31/12/2026)

Pedido do Marcos, plano do AMI (jan a jun/2027, primeira leitura em 04/01/2027). Fase 1.
Banco e regras: ERP, `docs/claude/devocional.md`, migrations `20261231200000` em diante.

- **Card** "Devocional AMI" no topo da casa do Devocional (`devocional.tsx`): única mudança nas
  telas que já existiam. `biblia.tsx` não foi tocada.
- **`/devocional-ami`**: sem inscrição mostra a apresentação e "Participar da devocional"; com
  inscrição mostra a PRÓXIMA leitura da pessoa, "A igreja está em X" (sai do calendário), a
  semana dela e "Ver semanas". A palavra "atrasado" não aparece em lugar nenhum.
- **`/devocional-ami-leitura?data=`**: leitor sem casca (entrou em `ROTAS_DE_LEITURA`). Abre no
  intervalo do dia, começa no primeiro capítulo sem ler e marca quando a pessoa chega ao fim do
  texto (`chegouAoFim`, a régua do Investir). Livro novo com página não vista: abre a página antes.
- **`/devocional-ami-livro?livro=`**: vídeo (no player do devocional, dentro do app), texto base
  fechado por padrão, links e pregações. Link do YouTube toca na própria página; os outros abrem
  no navegador de dentro do app.
- **Fila do aparelho** (`lib/devocionalAmiApi.ts`, AsyncStorage por login): o capítulo entra na
  fila ANTES de ir ao servidor e só sai com resposta. Sem rede fica guardado e vai na próxima
  abertura da entrada. Recusa de regra também tira da fila (reenviar não muda a resposta).
- **Régua pura** em `lib/devocionalAmi.ts`, teste `test/devocionalAmi.test.ts` (26 casos) e 3
  mutantes. ⚠️ A trava do dia é do SERVIDOR; a régua só evita oferecer o que ele recusa.
- **Visual** fixo do AMI em `constants/amiTema.ts` (não segue claro/escuro). A fonte ainda é a
  Gotham: Poppins não entrou (pendência com o Marcos).
- **Escolha do módulo (01/01/2027, pedido do Marcos):** depois de inscrita, a pessoa cai na lista dos 6 módulos
  (`modulosDaRodada`): o que a igreja lê vem em destaque com a próxima leitura dela; módulo sem calendário ou que a
  igreja não alcançou fica "Em breve" e não abre; o que passou fica "Encerrado" e abre. Dentro do módulo, "Módulos"
  volta à lista. O card na casa do Devocional foi para baixo do Kids.
- Tudo é JS: sai por OTA. Ordem: migration aplicada → merge do ERP → merge do app → `npm run ota`.

## ⚠️⚠️ DEVOCIONAL AMI · Fase 2: Minha jornada, Biblioteca, Meu caderno, cópia do texto no aparelho e Poppins (02/01/2027)

Pedido do Marcos. Tudo em JS e arquivos de fonte: sai por OTA. Servidor no ERP
(`20270102100000` e `20270102101000`, seção "Fase 2" do `docs/claude/devocional.md` de lá).

- **Três telas novas**, todas com pai `/devocional-ami` em `lib/hierarquia.ts`:
  `devocional-ami-jornada.tsx`, `devocional-ami-biblioteca.tsx`, `devocional-ami-caderno.tsx`.
  Os três atalhos (`Atalhos`, em `devocional-ami.tsx`) aparecem na escolha dos módulos e dentro
  do módulo.
- **Minha jornada** segue o desenho aprovado em 31/12. Os NÚMEROS vêm prontos de `ami_jornada`
  (servidor, por agregado); a próxima leitura e "a igreja está em" saem do calendário, como no
  resto. O quadro "comentários no mural" mostra 0 até a Fase 3 (decisão do Marcos, 01/01/2027).
  ⚠️ Sem dias seguidos, sem ranking, sem vermelho.
- **Biblioteca**: por módulo (só os abertos) e por livro. A abertura do módulo é o conteúdo sem
  livro (`ami_conteudo_modulo`) e abre na MESMA tela do livro, com `?modulo=`. Livro aberto pela
  Biblioteca leva `origem=biblioteca` e a seta volta para ela (`rotaPai`).
- **Meu caderno**: anotações e marcações feitas DENTRO do leitor do devocional (`ami_notas`).
  Abre filtrado no módulo em que a pessoa está; "Tudo" mostra o caderno inteiro. As contagens dos
  filtros vêm do servidor e são sempre do caderno inteiro.
  ⚠️ Anotação da Bíblia comum do app não aparece aqui, e vice-versa (decisão do Marcos).
- **Leitor**: tocar no versículo seleciona; a barra oferece quatro cores, "Anotar" e "Tirar a
  marcação". A marcação vai uma por versículo (`salvarNota` em laço): é assim que o servidor
  guarda o texto de cada um para o caderno. ⚠️ Marcar e anotar PRECISAM de internet (não há
  fila); a leitura em si continua valendo sem rede.
- **Cópia do texto no aparelho** (`lib/bibliaAmiCopia.ts`): um arquivo por livro na pasta de
  documentos do app (`expo-file-system`, já no binário). `devocional-ami.tsx` manda guardar o
  livro da próxima leitura e o dos dois dias seguintes (`livrosParaGuardar`); o leitor procura a
  cópia antes de ir à internet. ⚠️ Arquivo, não AsyncStorage (teto de 6 MB no Android). Livro
  incompleto não é gravado. Toda falha de arquivo vira "sem cópia", nunca erro na leitura.
- **Poppins** (`assets/fonts/Poppins-*.ttf`, licença OFL ao lado): carregada por `expo-font`
  só quando uma tela do AMI abre (`lib/fonteAmi.ts`). As telas do AMI importam `Text` de
  `components/devocional/TextoAmi.tsx`, que troca a família conforme o `fontWeight` do estilo
  (`familiaPoppins`). Estilo com `fontFamily` próprio (o texto bíblico, em serifa) fica como
  está. ⚠️ NÃO adicionar `@expo-google-fonts/*`: mexer no `package.json` conta como mudança
  nativa e a catraca do OTA bloqueia.
- **Régua e testes**: tudo que decide algo está em `lib/devocionalAmi.ts` (puro) e coberto em
  `test/devocionalAmi.test.ts`; dois mutantes novos em `scripts/mutantes.mjs`.
  ⚠️ `livrosDoModulo` espelha `ami_livros.modulo_id` do ERP (conferido no banco em 01/01/2027).

## ⚠️⚠️ DEVOCIONAL AMI · Fase 3: mural do devocional, anônimo, moderadores e filtro de palavras (03/01/2027)

Pedido do Marcos. O servidor é o ERP (migration `20270103100000`; a seção gêmea está no
`docs/claude/devocional.md` de lá).

- **Tela** `devocional-ami-mural.tsx` (pai `/devocional-ami` em `lib/hierarquia.ts`): um mural por
  módulo aberto, campo de comentário com a opção Anônimo, reações, "Ver mais" de 40 em 40.
  ⚠️ Não é o mural geral (`devocional-mural.tsx`) e não tem "Meu grupo" nem "Quem serve comigo".
- **Tudo pelo servidor** (`lib/devocionalAmiApi.ts`): `carregarMural`, `comentarNoMural`,
  `responderNoMural`, `reagirAoComentario`, `removerComentario`. O app não grava em tabela. Filtro
  de palavras, limite de tamanho e de frequência são de lá; a tela só mostra a frase da recusa
  (`avisoDoMural` em `lib/devocionalAmi.ts`).
- ⚠️⚠️ **Anônimo**: quem tira o nome é o servidor. O comentário anônimo chega com `autor` nulo
  para todos, moderador incluído. `autorNoMural` ainda devolve "Anônimo" se um nome chegasse por
  engano (mutante cobre). O texto da opção é fixo: "Em caso de abuso a CBRio pode rastrear o
  comentário". Não trocar por outra redação.
- **Moderadores**: o servidor diz `moderador` na resposta do mural. Só eles veem Responder e
  Esconder (`acoesDoComentario`); o autor vê Apagar no próprio. O servidor confere de novo.
  Confirmação pelo diálogo da casa (`useDialogo`), não `Alert.alert`.
- **Aviso**: depois de publicar, o app chama `POST /app/devocional-ami/mural/:id/avisar`; o
  servidor avisa os moderadores sem nome. `lib/notifTap.ts` abre o mural no módulo
  (`devocional_ami_comentario`, `data.ami_modulo`).
- **Atalho** "Mural do devocional" virou o 4º da fileira (escolha dos módulos e dentro do módulo).
- **Convite**: marcar "Li na Bíblia de papel" mostra um cartão que leva ao mural daquele módulo
  com o campo aberto (`escrever=1`). Some ao desfazer ou sair do módulo.
- **Minha jornada**: o quadro "comentários no mural" já lia do servidor; passou a contar.
- **Mural geral**: o mesmo filtro, por gatilho no banco. `publicarNoMural` transforma a recusa
  (`PT409`) na frase que a pessoa lê. Nada mais mudou lá.
- Tudo JS: saiu por OTA, sem mexer em `package.json`.
