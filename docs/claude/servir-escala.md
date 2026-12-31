# servir · escala · conhecimento operacional do app

Movido **na íntegra** do `CLAUDE.md` em 2026-10-01 (o arquivo tinha 268 KB e era carregado em toda chamada). Referência VIVA: leia o índice e a seção do assunto antes de mexer. Seção nova entra no FIM deste arquivo, datada, com uma linha a mais no índice.

**Escopo:** Servir e escala: montar escala por time, Pessoas do Servir, leitor/líder/admin, preferência de domingo, check-in do supervisor.

## Índice de seções

- Montar escala · uma rolagem só, barra de times presa, conta do arraste refeita (2026-12-29) — no FIM do arquivo
- Montar escala · botão "Enviar confirmação" por WhatsApp no box do time e no resumo do culto (2026-12-31) — no FIM do arquivo
- Quero servir por ÁREA: até 2 áreas e vários cultos, sem time nem função (2026-12-16) — no FIM do arquivo
- Pessoas do Servir · a ficha salva AO FECHAR, sem confirmação (2026-12-07) — no FIM do arquivo
- Liturgia sem o card "Músicas do Louvor" (2026-12-04) — no FIM do arquivo
- Liturgia · pré-culto, blocos, baixar arquivos das músicas, voltar para a escala (2026-12-03) — no FIM do arquivo
- Servir · Fase 5 · vincular a um time por área, com busca (2026-12-03) — no FIM do arquivo
- Servir · Fase 5 · "Escalar de novo" quem recusou (2026-12-03) — no FIM do arquivo
- Servir · Fase 5 · disponibilidade que sumia (2026-12-03) — no FIM do arquivo
- Fase 4 · horário 9:30/11:30, ausência com "Escalar mesmo assim", relógio sem liturgia (2026-12-02)
- Pendências de Servir agrupadas e recolhidas (2026-12-02)
- Servir em sub-abas · preservar disponibilidade ao navegar (2026-12-02)
- ⚠️⚠️ ADICIONAR VOLUNTÁRIO · a folha subia por baixo da barra de status (iOS) + busca acha quem não é do time, com aviso (2026-11-16)
- Minhas escalas · escala aguardando resposta fica EMPILHADA (texto em cima, botões embaixo) (2026-11-12)
- ⚠️⚠️ SERVIR · "Meus times": a pessoa escolhe os cultos de CADA time e sai do time · datas viram botão (2026-11-09 tarde)
- ⚠️⚠️ SERVIR · "Quando posso servir": cultos × semanas 1–5 (várias) · virou DISPONIBILIDADE (2026-11-09)
- Inscrição · dois interesses ordenados (2026-11-03)

- ⚠️⚠️ SERVIR · "Pessoas do Servir" abre pra LÍDER, recortada aos times dele (24/09/2026)
- ⚠️ SERVIR · o "Adicionar" separa QUEM É DA VAGA do resto do time (24/09/2026)
- ⚠️⚠️ SERVIR · "PESSOAS DO SERVIR" — o ADMIN vincula pessoa × time × cultos pelo app (24/09/2026)
- ⚠️⚠️ SERVIR · LEITOR só lê, lista do TIME ordenada pela PREFERÊNCIA de domingo, "Meu domingo de preferência" (24/09/2026)
- ⚠️⚠️ MONTAR ESCALA · por TIME, em duas etapas, num carrossel (23/09/2026)
- ⚠️⚠️ SERVIR · a tela mandava quem JÁ SERVE pro formulário (11/08/2026)
- ⚠️⚠️ SERVIR · seções recolhidas + o calendário que não abria (2026-08-14)
- ⚠️⚠️ CHECK-IN DOS VOLUNTÁRIOS PELO SUPERVISOR (25/08/2026)
- Check-in do supervisor · por ÁREA, com avatar, e OTIMISTA (26/08/2026)

---

## ⚠️⚠️ SERVIR · "Pessoas do Servir" abre pra LÍDER, recortada aos times dele (24/09/2026)

Decisão do Marcos: em vez de dar **admin** aos líderes do staff (que daria escala e
estrutura de TODOS os times), abrir a tela pra quem é **Líder**, só nos times que
lidera. Par do ERP #3040.

- **Card**: acende com `gere_pessoas` de `/voluntariado/supervisor` (admin OU líder de
  time/área **sem recorte** de subárea/rodízio). Fallback `papel === "admin"` pra
  servidor antigo. Leitor e supervisor de turno (as concessões da Ariel) não veem.
- **Ficha** (`escopo: "lider"`): vínculos e "Vincular a um time seu" só com os times
  dele; os outros times da pessoa são **DECLARADOS** (`vinculos_fora`), nunca somem
  calados. Domingo de preferência só se a pessoa está num time dele
  (`pode_rodizio`) — senão os chips ficam apagados com o porquê.
- ⚠️ A trava é o servidor (`exigirGestorServir` + `_gerenciaTime` em cada escrita).

## ⚠️ SERVIR · o "Adicionar" separa QUEM É DA VAGA do resto do time (24/09/2026)

Pedido do Marcos: *"estou escalando um saxofonista, aparecem primeiro separados os
saxofonistas da igreja, abaixo aparece outras pessoas do time"*. Par do ERP #3034
(`escala-pool?team_id=` devolve `posicoes: [{id, name}]` por pessoa).

- **`lib/escalaTimes.dividirPorVaga(pool, vaga)`** (pura · 5 testes · 1 mutante):
  casa pelo `position_id` da vaga OU pelo nome sem acento; **só separa, não
  reordena** — a preferência de semana continua mandando dentro de cada seção.
  Sem vaga em foco (Adicionar no time, ou função digitada livre) não separa nada.
- Na tela: cabeçalho `"Sax · 3"` → os da vaga; `"Outras pessoas do time · 40"` → o
  resto. Quando ninguém do time tem a função, o cabeçalho diz isso em vez de sumir.
  A linha da pessoa virou `renderCandidato` (uma só, usada pelas 2 seções e pela
  busca geral).
- ⚠️ Pessoa sem `posicoes` (servidor antigo) cai no resto — nunca some.

## ⚠️⚠️ SERVIR · "PESSOAS DO SERVIR" — o ADMIN vincula pessoa × time × cultos pelo app (24/09/2026)

Pedido do Marcos depois de aplicar as migrations do #3027: *"para as pessoas que
forem admin, uma opção na aba de servir de buscar as pessoas que tem no app, clicar
no perfil, vincular ele em um time, selecionar quais cultos ele vai servir naquele
time"*. Par do ERP #3031 (rotas `/app/voluntariado/admin/*`, só `papel === 'admin'`).

- **Porta:** card "Pessoas do Servir" na aba Servir, só com `papel === "admin"` em
  `/voluntariado/supervisor` (Marcos e Matheus). A trava é o servidor (403).
- **Tela `app/(app)/servir-pessoas.tsx`:** busca (2+ letras) → linha com os times da
  pessoa → folha com: **Domingo de preferência** (chips) · **Times** (um card por
  time; funções em linhas com × pra tirar — `is_active=false`, reversível, com
  diálogo da casa; chips de **cultos em que serve** naquele time) · **Vincular a um
  time** (chip do time → função opcional → botão).
- ⚠️⚠️ **Cultos são por (PESSOA, TIME):** um PATCH em qualquer linha do time espalha
  pra todas (lei do servidor). Todos marcados = NULL = "serve em todos". **Desmarcar
  o último é BLOQUEADO na tela** — no servidor viraria NULL (= todos), o oposto do
  gesto; a tela avisa "use o × ao lado da função".
- ⚠️ `agir()` serializa as ações (uma por vez, `ocupado`) e recarrega a ficha depois
  de cada uma — a lista da busca é atualizada a partir da ficha, sem nova busca.
- ⚠️ Gotcha do portão i18n: `fn: () => Promise<void>` conta como string solta
  (`>Promise<` casa o regex de JSX). Escrever `() => void | Promise<void>`.
- ⏳ Nada rodou em aparelho.

## ⚠️⚠️ SERVIR · LEITOR só lê, lista do TIME ordenada pela PREFERÊNCIA de domingo, "Meu domingo de preferência" (24/09/2026)

Par do ERP #3027 (papéis `leitor|lider|admin` + escopo por time/dia do culto +
`vol_profiles.rodizio_semana`). Pedido do Marcos (23/09): *"cada um tem um
domingo de preferência e ao clicar para escalar naquela posição, ele filtra as
pessoas que estão naquele time priorizando quem colocou aquele domingo como
rodízio"*.

- **Leitor** (`somente_leitura` em `/voluntariado/supervisor`, `escala/servicos`
  e `escala/:id`): a `escala-supervisor.tsx` esconde FAB, "Adicionar a", vaga
  "preencher", botão de remover e o arraste (`Gesture.Pan().enabled(false)`), e
  mostra a faixa "Você acompanha esta escala como leitor". O card da aba Servir
  vira "Ver escalas" e o card de check-in some. ⚠️ É cortesia — a trava é o
  servidor (403 `somente_leitura`).
- **"Adicionar" já no time** (`abrirAdd` → `carregarPoolDoTime(team_id)`):
  `buscarEscalaPool("", { service_id, team_id })` traz as pessoas do TIME já
  **ordenadas pelo servidor** (prefere esta semana → sem preferência → outra).
  Digitar filtra **localmente** (`filtrarPool`, sem acento, preservando a ordem).
  "Buscar fora do time" volta pra busca geral de 2+ letras. ⚠️ **Preferência
  ORDENA, nunca filtra** — todo mundo do time continua na lista. Linha da pessoa
  diz "prefere este domingo" / "prefere o 2º domingo" (ou "semana do mês" quando
  o culto não é domingo — `ehDomingo`).
- **`lib/escalaTimes.ts`**: `semanaDoCulto` (BRT = UTC−3 fixo; **5ª vira 1ª**
  como `rodizioCulto.semanaDoRodizio` do servidor — divergir faria a tela
  anunciar uma semana e a lista vir por outra) · `ehDomingo` · `filtrarPool`.
  2 mutantes novos (5ª→1ª · acento). 99/99.
- **`components/voluntariado/DomingoPreferido.tsx`** na aba Servir (abaixo da
  Disponibilidade, só pra quem tem `vol_profile`): chips Nenhum · 1º–4º, salva
  no toque via `PATCH /app/voluntariado/me/rodizio`; texto diz que **não é
  bloqueio**. Só aparece quando `/me` manda `rodizio_semana` (servidor antigo
  não manda ⇒ `undefined` ⇒ sem card).
- ⏳ Nada rodou em aparelho. ⏳ As 2 migrations do ERP (`20260924120000` ·
  `20260924120100`) são do Marcos aplicar; sem elas o servidor responde no
  formato antigo e o app se comporta como antes (todo mundo líder, sem preferência).

## ⚠️⚠️ MONTAR ESCALA · por TIME, em duas etapas, num carrossel (23/09/2026)

O redesenho que o Marcos pediu em vídeo (03/09), comparando com o Planning
Center Services, e que ficou parado três semanas atrás da loja. Os pedidos dele,
na ordem da voz: **(1)** a aba Servir em si NÃO muda — ele recusou reordenar a
hierarquia dela, não reintroduzir; **(2)** culto em DUAS ETAPAS, tipo → data, só
os nossos cultos; **(3)** CARROSSEL horizontal de equipes; **(4)** agrupar por
TIME, não por cargo; **(5)** aba Ordem de Culto — **fica pra um PR próprio**;
**(6)** NÃO criar TIMES/NOTES/FILES. Mais o que eu levantei e ele aprovou: a
VAGA visível ("faltam 2") e manter o arrastar.

### ⚠️⚠️ O que estava errado, medido (Domingo - Manhã de 27/09 · 69 escalas)

- A tela agrupava pela string **`team_name` de cada linha** — e nas linhas
  importadas do Planning Center ela é o nome da **POSIÇÃO** ("Vocal", "Chat
  9:30", "Câmeras"), porque lá o "team" é o nosso cargo. **21 valores distintos
  que não são time nenhum** ⇒ 21 "equipes" de uma pessoa. Era exatamente a
  queixa do pedido 4.
- A tela lia `resposta.equipes` pra mostrar área vazia. **Esse campo nunca
  existiu na resposta** — o servidor manda `composicao` (equipe × posição ×
  quantidade) desde 25/08. "Área vazia" nunca apareceu no app.

### A régua · `lib/escalaTimes.ts` (pura · 14 testes · 5 mutantes)

- **A que time a linha pertence, nesta ordem:** `team_name` que É nome de time
  conhecido (a escrita mais recente — o `PATCH` do app gravava só o nome) →
  `team_id` (as linhas do PCO) → o próprio nome (`n:`), pra não sumir.
- **Vaga = `quantidade` − quem conta**, e **quem recusou NÃO conta** (a régua de
  21/08 de `volCobertura.js`, repetida aqui de propósito). A pessoa recusada
  continua listada — sumir com ela faria o supervisor perder quem repor.
- Posição casa por `position_id`, senão pelo nome normalizado; o que não casa
  cai em "Sem função", no fim do time. Dois itens pra mesma posição SOMAM (split).
- Tipos de culto na ordem do **próximo culto**, não alfabética — o supervisor da
  quarta abre a tela na quarta.

### A tela · `escala-supervisor.tsx`

- Etapa 1 = chips de TIPO · etapa 2 = chips de DATA (com "N esc."). Abre no
  tipo do culto mais próximo, já com a data dele. Culto que saiu da janela volta
  pro mais próximo do tipo.
- Barra de TIMES (chip = nome + badge vermelho com o `faltam`, ou o total)
  **é a navegação do carrossel E o alvo do arraste**. O carrossel é um
  `ScrollView` horizontal `pagingEnabled`, uma página por time, cada página com
  seu scroll vertical: cabeçalho (ÁREA · nome · `i/n`), contadores ✓ ✗ ?,
  "faltam N"/"completa", posições com `preenchidas/alvo`, pessoas, e a linha
  tracejada **"N vaga(s) em aberto · preencher"** que abre o Adicionar já no
  time e na função.
- **Arraste:** soltar num chip de time move pra lá **zerando a função**
  ("Vocal" não existe na Integração); soltar num cabeçalho de função da página
  aberta muda a função. `destinoDoArraste` devolve `null` no próprio time ⇒
  nenhuma chamada. Otimista; erro recarrega.
- Adicionar: equipe = chips dos times do culto · função = chips das posições do
  time (com "faltam N" nas abertas) + texto livre. **Saiu o "…ou nova equipe"**:
  time é dado do catálogo, não texto.
- Foto real quando `foto_url` vem (a régua de 26/08 do servidor); iniciais senão.
- O `remover()` usa o diálogo da casa (`useDialogo`) — veio do #163 na mesma
  tarde, mesclado por cima deste redesenho; os outros `Alert.alert` da tela são
  erros de rede e ficam nativos até o teste em aparelho.

### ⚠️ Lado do ERP (mesma leva)

`POST`/`PATCH /app/voluntariado/escala` passaram a gravar **`team_id` e
`position_id`** junto com os nomes (só equipe ATIVA resolve; mudança só de
função não re-resolve o time). Sem isso quem o app escalava caía em "sobrando"
na web e quem o app movia continuava no time antigo lá. A régua do app tolera as
duas gerações de dado.

### ⏳ O que NÃO está aqui

Ordem de culto (pedido 5 · precisa antes conferir se o roteiro da Produção é
dado estruturado) · o horário do time split acima do time (0 times com
`split_por_horario` hoje) · elegibilidade por tipo de culto (0 vínculos com
restrição). A máquina existe no banco e está desligada — ver a memória.

⚠️ Nada disto foi executado em aparelho por mim: o portão (362 testes) cobre a
RÉGUA, não a tela nem o gesto do arraste.

## ⚠️⚠️ SERVIR · a tela mandava quem JÁ SERVE pro formulário (11/08/2026)

Relato do Marcos: *"Pedro Fernandes, nosso responsável da produção que está
escalado em todos os cultos, ao abrir o app e entrar em servir apareceu as áreas
para ele escolher e o pedido de quero ser voluntário."*

**A causa era do APP, e o servidor sempre soube a resposta.**

`lib/useVoluntariadoSync.ts` lia **as tabelas direto** e nunca chamava
`GET /app/voluntariado/me`. O sinal de "esta pessoa está no time" vinha de
**`mem_membros.voluntario`** — coluna `true` em **0 de 4.072** membros vivos
(medido). Logo `voluntario_ativo` era **sempre false pra todo mundo**, e quem não
tinha linha em `vol_inscricoes` caia no formulário. O Pedro tem **57 escalas** e
**zero inscrição** — ele nunca precisou se inscrever, já servia.

⚠️ No servidor, `resolverVolProfile` (`backend/routes/app.js` · **Matheus,
25/06**) resolve o perfil por `auth_user_id` → CPF → `membresia_id` → e-mail,
faz backfill do vínculo e já devolve `voluntario_ativo`. Conferido: o perfil do
Pedro está **vinculado** e **não arquivado**. **A tela só nunca perguntou.**

⚠️⚠️ **ERAM DUAS VERDADES NO MESMO APP.** `lib/jornada.ts` e
`lib/inscricoesStatus.ts` **já chamavam** `getVoluntariadoMe()` — a Jornada e o
hub de Inscrições mostravam o Pedro como quem serve enquanto a aba Servir oferecia
a ele "quero ser voluntário". É a mesma divergência que `lib/volStatus.ts` matou
em 05/08: a **RÉGUA** foi unificada, a **FONTE** não. Quando aparecer divergência
entre duas telas sobre o mesmo dado, conferir **de onde cada uma lê**, não só como
cada uma decide.

### Os dois vazamentos no caminho

1. **O cast silencioso.** `getVoluntariadoMe()` fazia `return obj as VoluntariadoMe`.
   Campo ausente chega `undefined`, a régua cai no status da inscrição e o
   formulário volta — **sem erro de TypeScript e sem falhar teste nenhum**. A
   conferência virou **`lib/voluntariadoMe.ts`** (pura, no portão, 2 mutantes).
   ⚠️ `=== true` de propósito: truthy frouxo aceitaria a **string `"false"`**.
2. **O curto-circuito do `membro_id`.** Conta sem `membro_id` respondia
   `voluntario_ativo: false` **sem perguntar**. Mas o servidor resolve por
   `auth_user_id` e e-mail — não precisa do `membro_id`. Medido: **21 das 125
   contas** não têm `membro_id`, e **1 delas tem perfil de voluntário vivo com 5
   escalas**. Decisão tomada no cliente sobre dado que o cliente não tem.

⚠️ **Falha de rede NÃO vira "você não é voluntário"** — mostrar o formulário a
quem serve é o estado enganoso que esta correção existe pra matar (mesma família do
`meu-grupo` e do `evento` na Onda 2).

⚠️ O bloco **"Já sirvo — informe seu CPF"** saiu da tela: o servidor resolve
sozinho agora. **Não reintroduzir busca por CPF DIGITADO** — "CPF identifica, não
autentica" é lei do projeto, e aqui ela entregaria escalas, telefone e e-mail de
quem tivesse o CPF conhecido. (`POST /app/voluntariado/vincular-cpf` existe no
backend desde 09/07 e continua lá — só não é mais chamado por esta tela.)

### ⏳ Follow-up medido, NÃO feito (é do ERP, e é 1 linha)

`/app/voluntariado/me` calcula `const ativo = vp?.allocation_status === 'active'`.
**`allocation_status` é `'active'` em 928 de 928 perfis** — não discrimina
ninguém. O sinal que separa é **`arquivado`** (793 false × 135 true). Hoje **2
perfis arquivados** que a cadeia resolve apareceriam como "ativo". Trocar por
`vp?.arquivado === false` conserta; deixei pro Matheus porque é o código dele e
ele volta nessa área.

## ⚠️⚠️ SERVIR · seções recolhidas + o calendário que não abria (2026-08-14)

Três apontamentos do Matheus na aba Servir, testando no iPhone.

### 1 · "Minhas escalas" e "Histórico de check-in" abrem RECOLHIDAS

Pedido dele: a aba abria com uma parede de cartões (ele tem 8 escalas
confirmadas + histórico). `components/ui/SecaoRecolhivel.tsx` é o padrão —
fechada por padrão, e os filhos **nem renderizam** enquanto está fechada.

⚠️⚠️ **Recolher só é honesto se o cabeçalho disser o que ficou lá dentro.** O
cabeçalho leva a contagem e, quando há escala esperando resposta, uma pastilha
âmbar (`3 aguardam você`). Régua em **`lib/resumoEscalas.ts`** (pura, no portão,
com mutante): pendente é o que a pessoa **ainda pode responder** —
`confirmed`/`declined` não pendem (ela já respondeu) e escala que passou também
não (a tela nem oferece confirmar depois do culto). ⚠️ Data ausente ou ilegível
conta como **pendente**: abrir à toa é barato, perder a escala não.

⚠️ O estado dura enquanto a tela vive (a barra reaproveita a instância, por
`navigate`). Não é persistido: quem abre e volta na mesma sessão encontra aberto;
quem entra do zero encontra fechado, que foi o pedido.

### 2 · 🔴 O calendário do "Bloquear datas" NÃO ABRIA no iPhone

Relato: *"não consigo clicar na data para adicionar o período indisponível;
quando clico não abre calendário nenhum"*.

**A causa é de camada nativa, não de toque.** `<Modal>` é container **nativo**,
apresentado a partir do view controller da tela — e o `CalendarioBR` era um
`<Modal>` **irmão** do modal do formulário. Pedir o segundo enquanto o primeiro
está apresentado o faz nascer **atrás**: o toque funcionava, o calendário abria,
e ninguém via.

⚠️⚠️ **E este repo tinha registrado o oposto**: o CLAUDE.md dizia que dois
`<Modal>` irmãos simultâneos funcionam "desde 07/08", citando este mesmo arquivo.
O que provou aquilo foi um teste em **Android**, onde a pilha de `Dialog`
perdoa. **A premissa valia pra uma plataforma só.**

⇒ `CalendarioBR` ganhou a prop **`embutido`**: renderiza só o cartão, sem
`<Modal>`. Quem abre calendário de dentro de um modal o desenha **na janela que
já está aberta**, no lugar do formulário (o formulário não perde nada — as datas
e o motivo moram no estado do componente pai). Aninhar `<Modal>` em `<Modal>`
seria a outra saída, e é justamente a que não tem precedente aqui.

⚠️ **O mesmo defeito estava em `/grupo-visita`** (a tela do supervisor), com o
mesmo padrão — corrigido junto. Era o único outro consumidor do calendário.

### 3 · O "Recusar" da escala confirmada era invisível

Era um link cinza sublinhado ao lado do "Confirmada". Virou botão de verdade
(borda e texto em `danger`, ícone, área de toque de botão), **embaixo** do
status em vez de espremido ao lado. Quem não pode ir precisa avisar a
coordenação — e avisar tarde custa a vaga do domingo.

⚠️ Nada disto foi executado em aparelho por mim: o portão (193 testes · 56/56
mutantes) cobre a RÉGUA do resumo, não a tela nem a camada de modal.

## ⚠️⚠️ CHECK-IN DOS VOLUNTÁRIOS PELO SUPERVISOR (25/08/2026)

Pedido do Matheus: *"no app de membros os supervisores devem ter a funcionalidade
de fazer check-in também dos voluntários das suas respectivas áreas. E só podem
mexer nessa funcionalidade nos dias de culto. Isso ajuda a gente não ficar refém
de apenas um local de check-in (que hoje é na sala de voluntários)."*

**Onde:** card na **aba Servir** (`/voluntariado`, ao lado de "Montar escala") →
tela `/checkin-voluntarios`. Ele escolheu que a entrada fica na aba, não em menu
próprio. Registrado em `lib/hierarquia.ts` (pai = `/voluntariado`), senão a seta
de voltar não leva a lugar nenhum — invariante do portão.

⚠️⚠️ **QUEM MANDA É O SERVIDOR.** O ERP decide a **janela** (dia do culto em BRT)
e o **escopo** (área + subárea da concessão) e responde **403**
(`backend/routes/app.js` + `backend/utils/janelaCulto.js`). A régua local
(`lib/janelaCheckin.ts`) existe pra o **card não aparecer** fora da janela — nunca
pra substituir a checagem. Se as duas discordarem, o toque falha, e **botão que
falha é pior que botão que não existe**.

⚠️ **A lista NÃO é refiltrada no cliente.** `getEscala` já vem recortada pelo
escopo do supervisor (o backend filtra composição e escalas). Refiltrar aqui
criaria uma segunda régua pra divergir da primeira.

⚠️⚠️ **A ARMADILHA DE FUSO — é o mutante 62.** Culto de domingo 19h é **22h UTC**;
das 21h BRT em diante `toISOString().slice(0,10)` já devolve o dia seguinte e a
janela **FECHA NO MEIO DO CULTO DA NOITE**, com o supervisor de mão na massa e
gente na porta. Mesma classe do bug de 05/08 que criou o `dataBRT.ts` ("21h no
Rio ainda é hoje") — e reapareceu num arquivo novo. Régua pura em
`lib/janelaCheckin.ts`, 7 casos em `test/reguas.test.ts`, 2 mutantes (UTC e
"janela sempre aberta"). **63/63.**

⚠️ `janelaCheckin` usa **`Intl` (timeZone)**, não o offset fixo de −3h do
`hojeBRT()` vizinho. O comentário do `dataBRT.ts` já registra o offset como dívida
("se o horário de verão voltar, isto tem que virar Intl") — código NOVO não entra
aumentando essa dívida, e o backend também usa `Intl`, então os dois lados
calculam pelo mesmo mecanismo.

**Presença é resolvida por ESCALA *e* por PESSOA**: o backend deduplica por BLOCO
de culto (a manhã inteira cobre com 1 check-in), então a mesma pessoa pode estar
marcada sem ter linha de check-in NESTE `service_id`. A tela olha os dois mapas —
com um só, a mesma pessoa apareceria "não marcada" e o toque levaria 409.

**Desfazer** existe (decisão dele: "sim, dentro da janela"), com confirmação
mostrando a hora do check-in. Fora do dia, o servidor recusa.

⚠️ Quem apareceu **sem estar na escala** não aparece na lista — e a tela **declara
isso** no pé, em vez de esconder. O endpoint aceita check-in avulso, mas oferecer
busca de pessoa aqui abriria uma segunda porta de escalação sem a régua da escala.

## Check-in do supervisor · por ÁREA, com avatar, e OTIMISTA (26/08/2026)

Três pedidos do Matheus na mesma tela (`/checkin-voluntarios`):

**1. Separado por ÁREA.** Cabeçalho por área com a conta do turno
(`marcados/total`), que é o que o supervisor confere de relance na porta do culto.
⚠️ A `area` vem do **servidor** (PR #2733 do ERP): ela mora em `vol_teams.area`, e
remontar o mapa equipe→área aqui criaria uma segunda fonte pra divergir na
primeira equipe que trocasse de área. Quem não tem área cai num grupo próprio no
FIM, rotulado — em vez de sumir ou se misturar a uma área de verdade.

**2. Avatar quando a pessoa tem foto.** ⚠️ Só quando o servidor manda `foto_url`.
MEDIDO no ERP: **352 dos 619** escalados têm em `vol_profiles.avatar_url` um
**placeholder de iniciais do Planning Center** (`/uploads/initials/MS.png`), não
uma foto. O servidor já descarta; se não descartasse, o app trocaria as iniciais
desenhadas (que combinam com o tema) por um PNG cinza — mais bytes, resultado
pior. **269 de 619 (43%) mostram foto**; o resto fica nas iniciais.
⚠️ A foto real do PCO pesa (~156 KB a que eu medi). Se pesar no wifi da igreja, o
caminho é guardar o `photo_thumbnail` que o PCO já devolve no sync — hoje o sync
prefere o avatar cheio.

**3. ⚠️⚠️ Marcar ficou OTIMISTA** — *"quando marca a pessoa, achei o carregamento
meio lento; deixe mais suave e mais rápido"*. A primeira versão fazia
`await registrarCheckin()` e **depois** `await carregarLista()`, que refaz DOIS
pedidos (escala + check-ins): **três idas ao servidor antes de a linha mudar de
cor**, com a fila esperando na porta. Agora a linha muda na hora e persiste em
background — o mesmo padrão que o ERP usa em `Batismos.tsx`.

- ⚠️ **NÃO recarrega no sucesso.** A resposta do POST já é a linha criada;
  recarregar tudo pra confirmar o que o servidor acabou de confirmar era a
  lentidão em pessoa.
- ⚠️ **REVERTE no erro.** Sem isso o otimismo vira mentira: a pessoa ficaria
  marcada na tela e ausente no banco — pior que o carregamento lento.
- O provisório é trocado pelo real quando o POST responde, porque **o id
  importa**: é ele que o desfazer usa.
- `emAcao` foi removido: com a marcação otimista o spinner por linha não existe
  mais, e deixar o estado morto só confundiria quem ler depois.

## ⚠️⚠️ SERVIR · liderança por culto no card do time, editor de culto, inscritos e convite (29/10/2026)

Ajuste do Marcos depois de testar a 1ª versão: a liderança mora DENTRO do card do time
("Tornar líder" abre os cultos: Todos, Domingo manhã, Domingo noite, Quarta, Sábado; a
lista vem do servidor em `opcoes_culto`). A função "Líder" saiu do "Vincular" (parecia um
time chamado Líder): o servidor não a oferece mais. Admin vê "Editor de culto" (monta a
escala de todos os times naquele culto; sem "todos", que seria admin).
Busca sem resultado vira convite: Copiar link · WhatsApp (`wa.me/?text=`) · QR code
(`GET /app/voluntariado/admin/convite`). Quem se inscreve aparece na busca como
"Inscrição · etapa" (id `insc:<id>`); vincular cria o perfil (a tela troca o id pelo novo)
e o servidor avança a inscrição, avisado num diálogo. Ações usam `det.pessoa.id`.

## ⚠️⚠️ SERVIR · "Tornar líder deste time" na ficha da pessoa (29/10/2026)

Seção "Liderança" no Pessoas do Servir (`servir-pessoas.tsx`): um botão por time que
quem está vendo gerencia. "Tornar líder" / "Líder · tirar", com confirmação. Grava a
concessão de líder do time no ERP (`/app/voluntariado/admin/pessoas/:id/lideranca`);
o servidor decide quem pode e recusa tirar a própria liderança. Sem cadastro ligado ao
perfil, a seção avisa em vez de mostrar botões. Servidor antigo (sem `tem_cadastro`):
a seção não aparece.

## Inscrição · dois interesses ordenados (2026-11-03)

O formulário permite primeiro interesse e segundo opcional, com botão para inverter a
prioridade. Ministérios devem ser distintos; o catálogo do servidor informa `ministerio`,
preservando rótulos de subárea. A validação definitiva fica no backend. A inscrição segue
para contato inicial da Ariel, depois para a primeira área. Publicar após a migration e
a versão correspondente do ERP; nenhuma dependência nativa nova.

## ⚠️⚠️ SERVIR · "Quando posso servir": cultos × semanas 1–5 (várias) · virou DISPONIBILIDADE (2026-11-09)

Pedido do Marcos (09/11): (1) o voluntário marca os **cultos** em que pode ser
escalado; (2) as semanas viram **múltipla escolha**; (3) **5ª semana**, contada como
"a N-ésima vez daquele dia no mês" (sábado + 2ª = 2º sábado).

**Decisão dele: é DISPONIBILIDADE.** Fora do que a pessoa marcou, o preenchimento
automático do ERP não escala; na escala à mão ela aparece no fim, com aviso.
A régua mora no ERP (`backend/utils/disponibilidadeDeclarada.js`); o app só lê e grava.

- `components/voluntariado/MinhaDisponibilidade.tsx` substitui o `DomingoPreferido`
  (apagado). Salva a cada toque, um pedido por vez; erro desfaz o toque. Só aparece
  quando `/me` manda `rodizio_semanas`; a parte de cultos só com `cultos_opcoes`
  (servidor com a migration `20261109140000`).
- `lib/disponibilidadeSemanas.ts` (pura · `test/disponibilidadeSemanas.test.ts`):
  normaliza semanas (cai em `rodizio_semana` antiga), cultos e catálogo.
- `PATCH /app/voluntariado/me/rodizio { semanas?, cultos? }` (`salvarDisponibilidade`)
  e o do admin (`salvarDisponibilidadeDe`). `salvarRodizioSemana`/`salvarRodizioDe`
  saíram.
- `escala-supervisor`: o rótulo da pessoa vem do servidor — "disponível neste culto"
  (verde) ou `fora_motivo` (laranja). Saíram `semanaDoCulto`/`ehDomingo` desta tela.
- `servir-pessoas`: chips 1ª–5ª múltiplos + cultos da pessoa (o "Domingo de
  preferência" de um valor só sobrescreveria as várias semanas que a pessoa marcou).
- Nada marcado = disponível em tudo. O servidor grava NULL pra "nada" e pra "tudo".

## ⚠️⚠️ SERVIR · "Meus times": a pessoa escolhe os cultos de CADA time e sai do time · datas viram botão (2026-11-09 tarde)

Ideia do Marcos logo depois do "Quando posso servir": *"ela vê qual time ela foi
colocada em qual culto, ela tem apenas duas opções: um 'x' para sair do time, com
confirmação, e poder escolher quais cultos"* — servir na produção no sábado e na
recepção no domingo.

- Ordem da aba Servir: **Quando posso servir** (só semanas 1ª–5ª) → **Meus times**
  (`components/voluntariado/MeusTimes.tsx`) → **datas bloqueadas**
  (`Disponibilidade.tsx`, que sem nenhuma data vira só um botão; com data ou erro
  volta o quadro).
- Os cultos são os do TIME (`vol_team_members.service_type_ids`, mesma regra do líder
  no sistema). Desmarcar o último não deixa (voltaria a "todos"); pra deixar o time
  existe o × com confirmação (diálogo da casa). Endpoints: `GET /app/voluntariado/me/times`,
  `PATCH .../me/times/:teamId/cultos`, `DELETE .../me/times/:teamId` (`getMeusTimes`,
  `salvarCultosDoTime`, `sairDoTime`).
- Saíram os cultos POR PESSOA do "Quando posso servir" e do "Pessoas do Servir"
  (lá ficam os cultos por time, que já existiam). `normalizarCultos` saiu de
  `lib/disponibilidadeSemanas.ts`.
- O rótulo da escala ganhou o motivo "não marcou este culto neste time" (vem do servidor).

## Kids só domingo e quarta (11/11/2026)

Marcos: os times do Kids só servem no domingo e na quarta (não há Kids no AMI nem no Bridge). Quem decide é o servidor (`backend/utils/cultosDoTime.js` no ERP): "Meus times" usa `times[].cultos_opcoes` e Pessoas do Servir usa `vinculos[].tipos_permitidos`. Servidor antigo sem esses campos = lista geral, como antes.

## Minhas escalas · escala aguardando resposta empilhada (12/11/2026)

Relato de um voluntário do Kids (print de 29/10, Samsung com letra grande): no cartão com "Recusar" e "Confirmar" lado a lado do texto, os dois botões tomavam a largura e o nome do culto quebrava letra por letra ("CBK / IDS / - Ma / nhã"). O cartão confirmado não quebrava porque os controles ficam em coluna. Em `voluntariado.tsx`, a escala que ainda espera resposta (`aguardando`) usa `escalaAguardando` (coluna) + `escalaInfoAguardando` (SEM `flex: 1`: numa coluna de altura livre o texto encolheria a zero) e os botões dividem a linha de baixo (`acaoLarga`). Os outros estados seguem em linha. ⚠️ Cartão com dois botões ao lado de texto não cabe com letra grande: empilhar.

## ⚠️⚠️ ADICIONAR VOLUNTÁRIO · a folha subia por baixo da barra de status (iOS) + busca acha quem não é do time, com aviso (2026-11-16)

Print do Matheus no iPhone: em Servir → Montar escala → Adicionar voluntário, com o
teclado aberto, o "…ou outra função (opcional)" ficava atrás do relógio e da bateria,
e o topo da folha (título, Equipe, Função) sumia. E a busca do time não achava quem
não é do time ("Ninguém do time com esse nome.").

### Layout (`escala-supervisor.tsx`)
- A folha nascia do fundo (`justifyContent: flex-end`) e não tinha teto: com o teclado,
  o `TecladoSeguro` a empurrava pra cima e o que sobrava passava da tela, por baixo da
  barra de status (o `<Modal>` é `statusBarTranslucent`). Agora o fundo da folha tem
  `paddingTop: insets.top + spacing.sm`, a folha tem `flexShrink: 1` e quem cede altura
  é a lista (`maxHeight: 300`, `minHeight: 96`, `flexShrink: 1`); as linhas de chips
  ficam com `flexGrow/flexShrink: 0`.
- Com o teclado aberto, o fundo da folha cai pra `spacing.md`: o `fundoDaFolha` (piso
  da barra de 3 botões do Android + respiro) somava ~88 pt de vão vazio ACIMA do teclado.
- Com a busca em foco e o teclado aberto, Equipe/Função/"outra função" viram UMA linha
  ("Kids · Sala 1 · Alterar"); "Alterar" fecha o teclado e tudo volta.
- O campo de busca só abre o teclado sozinho na busca geral (sem time). Com o time, a
  lista já é o conteúdo principal.

### Busca unificada (par do ERP #3784)
- Digitar filtra o time NA HORA (como antes) e, com 2+ letras, pergunta ao servidor
  `escala-pool?…&incluir_fora=1`. Quem NÃO é do time vem numa seção "Fora do time",
  com "Não é do time Kids · serve em Integração" na linha.
- **Quem decide é o servidor**: `do_time`, `times` e `pode_escalar`.
  `lib/escalaTimes.separarBuscaDoTime` só lê `do_time` (ausente = do time, pra o aviso
  nunca cair em quem é do time · 3 testes + 1 mutante).
- Tocar em alguém de fora NÃO escala: abre a confirmação NA LINHA ("Escalar mesmo
  assim"). Não é diálogo da casa porque a folha é um `<Modal>` e outro `<Modal>` nasceria
  atrás no iOS.
- **Líder de time (decisão do Matheus, opção B, mantendo a regra do Marcos de 30/10):** o
  servidor manda `pode_escalar: false`; a linha mostra o cadeado e a confirmação vira a
  explicação ("vincule a pessoa ao time em Pessoas do Servir e escale de novo"). Admin e
  editor do culto escalam com a confirmação. O interruptor fica no ERP
  (`LIDER_ESCALA_FORA_DO_TIME`).
- Saiu o "Buscar fora do time" / "Voltar ao time".
- Validado no simulador iOS com um harness fora do repo (preview de dev + dados
  fictícios); em aparelho real com conta de líder, não.


## Convites nominais para supervisão (23/11/2026)

ERP cria convite por membro/área, com validade de sete dias e compartilha no
WhatsApp pessoal do líder. Não é disparo Meta. Servir mostra ConvitesSupervisor
antes do card Montar escala, inclusive para quem ainda não supervisiona nada.
Aceite explícito usa a identidade confirmada e a permissão vigente do emissor,
validadas no ERP; o cliente não determina papel nem área.

Link usa rota existente `cbrio://voluntariado?convite=<token>`, compatível com o
scheme publicado. RootNavigator captura intenção antes do login, persiste por
sete dias e retoma Servir; CadastroGate passa retorno fechado ao cadastro e o
reset por inatividade preserva Servir/convite. Convite não aceita automaticamente.
A lista nominal em Servir recupera o convite após instalação, mesmo sem token.
Ver todos os meus convites limpa filtro e intenção; aceito/cancelado/expirado limpa
intenção salva. Falha da API aparece com nova tentativa, não como ausência.

A página HTTPS do ERP oferece abertura e lojas. Universal Links/App Links não
estão configurados nos binários atuais: abertura automática pode exigir toque ou
confirmação no navegador. Nenhuma nova dependência nativa ou runtimeVersion.
ERP depende da migration `20261123190652_vol_supervisores_convites.sql`.

## Músicas do culto de hoje, Louvor (2026-11-24, draft)

- `components/voluntariado/MusicasCulto.tsx`, montado na aba Servir fora da condição de status da inscrição: um líder com acesso pelo módulo não precisa ser integrado no voluntariado. GET `/app/louvor/musicas` decide `acesso`, `cultos[]` e `pode_editar` por culto.
- Exibe título, artista, tom e link, com listas separadas para cada culto do dia BRT. Dias sem culto e culto sem músicas têm estados explícitos. Nenhuma data escolhida pelo telefone; servidor manda hoje.
- Formulário inline na rolagem existente (TecladoSeguro), sem modal aninhado. Remoção pede diálogo da casa. Ações serializadas com ref; erros não viram sucesso. Recarrega ao ganhar foco, inclusive após virada do dia/permissão alterada. Não autoriza por nome, área local ou flag de supervisor genérica.
- Link validado também no cliente antes de `Linking.openURL`; só http(s), sem credenciais. Textos em useT e traduções EN/ES. Nenhuma dependência adicionada ao app.
- Verificado: typecheck, 853 testes e portão i18n (239 faltantes/30 soltas, dívida preexistente não aumentada). Prévia do componente real com React Native Web a 390px, dados sintéticos, leitura e formulário de editor inspecionados. Ainda NÃO testado em aparelho/iOS/Android com teclado, nem contra API de produção (migration não aplicada).
- Depende do PR ERP com migration `20261125140000_louvor_musicas.sql`. Merge e OTA ficam para aprovação posterior; este trabalho não publica nada.


## Liturgia do culto · fase 1, só leitura (2026-11-25)

- Tela `app/(app)/liturgia.tsx` (`/liturgia?id=<service_id>`), helper puro `lib/liturgia.ts`, teste `test/liturgia.test.ts`. Pai no `cd ..` = `/voluntariado`.
- Abre por dois caminhos: link "Liturgia" (relógio) em cada card de **Minhas escalas** e relógio no cabeçalho de **Montar escala** quando há culto escolhido. O card passou a usar o `service_id` que o servidor já mandava (antes era mapeado como `null`).
- Dados e permissão vêm do ERP: `GET /app/voluntariado/liturgia/:serviceId` (cronograma da Produção, ou roteiro padrão; régua `backend/utils/liturgiaCulto.js` lá). Vê quem está escalado no culto, quem monta escala com o culto no escopo, ou quem lê Produção. 403 mostra a frase do servidor.
- Sem nenhum botão de escrita (o teste reprova `apiPost/Patch/Put/Delete` na tela). Fase 2 = editar em Montar escala; fase 3 = chave por pessoa em Pessoas do Servir. As músicas do Louvor (`MusicasCulto`, do Matheus) seguem no card próprio até combinar com ele.
- ⚠️ Depende do ERP no ar antes do OTA: sem a rota, o link abre a tela com "Não foi possível carregar a liturgia agora."
- **Músicas na liturgia (25/11, mesmo dia · pedido do Marcos):** a liturgia mostra as músicas do Louvor do culto (`louvor_musicas`, mesmas do card do Matheus) entre os momentos do culto e o pós-culto; link checado por `linkMusicaSeguro` antes de abrir; erro de leitura aparece como erro, nunca como "nenhuma música". O card `MusicasCulto` continua onde o Louvor adiciona e ganhou "Ver liturgia do culto" em cada culto.

## Liturgia do culto · fase 2, EDITAR ligado à Produção (2026-11-25)

Pedido do Marcos: o que muda na Produção aparece no app e o que muda no app aparece lá; "Música 1, Música 2…" abre a lista de músicas da igreja. Quem edita: **só quem tem escrita na Produção** ("pouquíssimas pessoas"); ver segue igual à fase 1.
- O servidor manda `pode_editar` e `versao` no GET; o lápis no cabeçalho só aparece com `pode_editar`. O modo de edição (rascunho local, régua pura em `lib/liturgia.ts`: `rascunhoDe`, `moverItem`, `itensParaSalvar`, `mmssParaSeg`) muda tempo previsto (mm:ss), ordem (setas, sem cruzar culto/pós-culto) e a música de cada momento "Música…".
- Salvar = `PUT /app/voluntariado/liturgia/:serviceId` com `{ versao, itens }`. O servidor grava no MESMO cronograma do `/producao` (`culto_producao_etapas`), preserva o executado pela `etapa_id` e responde **409** se alguém salvou no meio: a tela recarrega e avisa, nunca sobrescreve.
- Música: `components/voluntariado/SeletorMusicaLiturgia.tsx` (folha com busca, cadastrar e tirar) sobre o catálogo do sistema (`GET/POST /app/voluntariado/liturgia-musicas`, tabela `louvor_repertorio`). A música escolhida aparece também no modo leitura, com link checado por `linkMusicaSeguro`.
- Catálogo com base no Planning Center (~600 músicas, importado pela aba Músicas do `/producao`): escolher uma música com duração preenche o previsto vazio (`previstoAoEscolher`), e no modo leitura cada momento com música mostra "Ver letra" / "Ver cifra" (o "preview" do PCO, editável só no sistema).
- Roteiro padrão (culto sem cronograma próprio): salvar cria a liturgia do culto, também na Produção. Culto que não existe na Produção (CBKIDS, AMI) não mostra o lápis.
- ⚠️ Depende do ERP (#3935 + migration `20261125220000`) no ar antes do OTA: sem eles o lápis não aparece (o GET antigo não manda `pode_editar: true`), então o OTA antes do ERP não quebra nada.

## Ponto vermelho no relógio + card de músicas fora da aba Servir (2026-11-25)

Pedido do Marcos: o card "Músicas do culto de hoje" ficou grande demais na aba Servir (saiu dela; o
componente `MusicasCulto` continua existindo, sem uso nesta tela) e, *"quando tiver liturgia faltando
de um culto, o relógio fica com um ponto vermelho"*.
- `lib/usePendenciasLiturgia.ts` busca em lote `GET /app/voluntariado/liturgia-pendencias?ids=…`
  (régua `faltasDaLiturgia` no ERP) e recarrega ao focar. `rotaPendencias`/`temPendencia` (puras, em
  `lib/liturgia.ts`). Falha de rede = sem ponto (o relógio continua abrindo a liturgia).
- Ponto no relógio do card de Minhas escalas e no relógio de Montar escala; a liturgia mostra `faltas`
  ("Sem música escolhida: Música 2." / "A Produção ainda não montou a liturgia deste culto.").
- Culto fora da Produção (CBKIDS, AMI) nunca acende (decisão de produto: o ponto não pode ficar aceso
  onde ninguém resolve).

## Servir em sub-abas · preservar disponibilidade ao navegar (2026-12-02)

A reorganização do #318 mantém as escalas pendentes acima de Escalas,
Disponibilidade e Meus times. O bloco de semanas de `MinhaDisponibilidade`
precisa permanecer montado ao trocar a sub-aba: salvar atualiza seu estado local,
enquanto `me.rodizio_semanas` só é renovado pelo sincronismo da tela. Desmontá-lo
restaurava as semanas antigas e o próximo toque podia sobrescrever a escolha
recém-salva no servidor.

O painel das semanas fica oculto com `display: none` e fora da acessibilidade
quando outra sub-aba está ativa. Preserva também o bloqueio durante envio e a
mensagem/seleção restaurada se a API recusar. O componente de datas bloqueadas
continua montado apenas na sub-aba ativa, para que seu Modal nativo não permaneça
aberto dentro de um painel oculto. Meus times continua recarregando ao montar.

`test/servirAbasTela.test.ts` monta a tela e o componente real de semanas com
serviços simulados: salvar, trocar de sub-aba e salvar novamente; pedido em voo;
rejeição enquanto oculto; acessibilidade e desmontagem do formulário de datas.
Os títulos singular/plural das pendências usam chamadas de tradução literais,
com entradas EN/ES. Esta correção não altera dependências nem runtime.

O ensaio nativo com a fonte ampliada revelou corte no rótulo da sub-aba
Disponibilidade. As três sub-abas agora aceitam duas linhas centralizadas e
mantêm o nome completo na acessibilidade; a altura acompanha o texto.

## Pendências de Servir agrupadas e recolhidas (2026-12-02)

Pedido do Matheus: quem está escalado em vários cultos futuros não deve abrir
Servir com todos os cartões de resposta ocupando a tela. O bloco do topo usa
`SecaoRecolhivel`, fechado inicialmente, com “Aguarda você”/“Aguardam você” e
a quantidade em destaque. Um toque abre todas as pendências; outro recolhe.
O cabeçalho permanece acima das três sub-abas e informa seu estado expandido
à acessibilidade.

Cada escala mantém os botões individuais de confirmar e recusar. Após resposta
bem-sucedida, a contagem diminui e o cartão passa para Escalas; se a resposta
falhar, continua pendente. Sem pendências, o bloco desaparece. Recolher durante
o envio preserva o bloqueio do botão e a atualização da contagem.
`test/servirAbasTela.test.ts` usa a seção real para cobrir lista longa,
abrir/recolher, confirmação, recusa com motivo, contagem singular/zero, envio
em andamento e tentativa após erro. Os rótulos usam as traduções existentes.

## Fase 4 · horário 9:30/11:30, ausência com "Escalar mesmo assim", relógio sem liturgia (2026-12-02)

Pedido do Marcos em 01/12 (toggle) e decisões de 02/12. Par no ERP: `docs/claude/voluntariado.md`, seção da Fase 4.

- **Horário**: a manhã de domingo é um culto com duas celebrações. O servidor manda `celebracoes` no `GET /escala/:serviceId` e `culto_id` + `horario_fonte` em cada escala. Régua em `lib/escalaHorario.ts` (espelho de `backend/utils/escalaHorario.js` do ERP): só 9:30, só 11:30, os dois, sem horário, a conferir.
- **Tela** (`escala-supervisor.tsx`): seletor "Manhã toda | 9:30 · N | 11:30 · N" abaixo do resumo, só em culto com dois horários; o filtro entra antes de `montarTimes`. Selo de horário em cada pessoa; tocar abre a troca na própria linha (`definirHorarioNaEscala`). Na folha "Adicionar", o chip de horário é opcional: nada escolhido não manda `culto_id` (a pessoa fica "definir horário"), e abrir a folha olhando um horário já deixa esse horário escolhido.
- **Ausência e outro culto no mesmo horário**: a lista do "Adicionar" já vem marcada pelo servidor (`indisponivel` + `indisponivel_motivo`). O toque abre o aviso na linha, com "Escalar mesmo assim", que reenvia com `forcar`. Se a lista estava velha e o servidor recusar (409 `indisponivel` com `pulados`), o mesmo aviso abre com o texto do servidor. Régua em `lib/erroEscalar.ts`. Aviso na linha, não diálogo: a folha é um `<Modal>`.
- **Relógio da liturgia** no cabeçalho só aparece quando `servicoSel.tem_liturgia !== false` (campo novo de `escala/servicos`; ausente conta como "tem", para servidor antigo).
- Teste: `test/escalaHorario.test.ts` (réguas + leitura da tela). 5 mutantes novos em `scripts/mutantes.mjs`.

## Servir · Fase 5 · vincular a um time por área, com busca (2026-12-03)

Na ficha de Pessoas do Servir, "Vincular a um time" era uma fila horizontal com todos os times (20 times e 89 funções em 03/12) e outra com as funções. Era o último item do plano de 01/12 ("a lista de vincular não pode explodir").

- Os times aparecem **por área** (`agruparTimesPorArea`, `lib/timesPorArea.ts`), em seções que abrem e fecham. Com várias áreas, nascem fechadas; com uma só, ou durante a busca, abertas. A área do time escolhido fica aberta.
- Com mais de 6 times aparece a **busca**, que olha o nome do time, da área e das funções, sem acento nem caixa.
- As funções do time escolhido quebram em linhas (não é mais fila horizontal).
- Nada mudou no servidor: `GET /app/voluntariado/admin/pessoas/:id` já mandava `area` em cada time.
## Servir · Fase 5 · "Escalar de novo" quem recusou (2026-12-03)

Quem recusa continua na escala (vermelho, com o motivo) e a vaga volta a ficar aberta. Chamar a MESMA pessoa de volta na mesma função respondia "já está nessa função". Decisão do Marcos (03/12): reaproveitar a linha.

- Na Montar escala, a linha de quem recusou ganhou o botão **Escalar de novo** (some no modo leitura). Pede confirmação com o motivo e chama `POST /app/voluntariado/escala/:id/reescalar` (`escalarDeNovo`).
- O servidor devolve a mesma linha para pendente, tira a ausência daquele culto e manda aviso novo. A tela só troca o estado da linha (`aposEscalarDeNovo`, `lib/escalaReescalar.ts`).
- Servidor antigo (sem a rota) responde 404: a tela mostra o erro e nada muda.
## Servir · Fase 5 · disponibilidade que sumia (2026-12-03)

Relato do Marcos: a pessoa marca a disponibilidade, sai, e na volta não está marcado. Causas (detalhe no ERP, `docs/claude/voluntariado.md`, mesma data): as 5 semanas viravam vazio no servidor; a tela mandava a lista inteira da memória dela (tela velha regravava por cima); erro de leitura virava "nada marcado".

- **O toque vai sozinho.** `corpoDoToque` (`lib/disponibilidadeSemanas.ts`) manda `{ alternar: { semana, marcada }, semanas }`. O servidor novo usa `alternar` sobre o que está gravado; `semanas` vai junto só para servidor antigo. Vale para "Quando posso servir" e para a ficha em Pessoas do Servir.
- **A tela mostra o que o servidor gravou** (`semanasDaResposta`), não o que ela calculou.
- **Pessoas do Servir mostra o mesmo que a pessoa vê:** os cultos de cada time já chegam juntos do servidor (um valor por pessoa e time) e a ficha ganhou "Datas bloqueadas" (`indisponibilidades`, só leitura; ausente = servidor antigo, a seção não aparece).
- Mutantes: "a tela volta a mostrar o que calculou" e "o toque inverte marcar e desmarcar".

## Liturgia · pré-culto, blocos, baixar arquivos das músicas, voltar para a escala (2026-12-03)

Pedido do Marcos: a liturgia do app tem que mostrar o que a Produção mostra no sistema.

- **Pré-culto e blocos.** A tela lê `rotaLiturgiaLer` (`?pre=1`): o servidor só manda o pré-culto para quem pede, porque o app antigo juntaria essas linhas no cartão "Culto" e as mandaria de volta ao salvar. Leitura: cartão Pré-culto (horário contado para trás da hora do culto, fora do total) e um cartão por bloco (`dividirBlocos`: Músicas, Avisos, Pregação, Final, com a soma dos previstos). Momento sem `bloco` (servidor antigo) cai num grupo "Culto" para nada sumir.
- **Edição por bloco.** `rascunhoDe` tira o pré-culto (ele só se edita na Produção; o servidor o preserva no salvar). As setas movem só dentro do bloco (`moverItem`) e o `bloco` vai no PUT.
- **Quem edita** é decisão do servidor (`pode_editar`): desde 03/12 só líder da equipe da igreja, admin do Servir e quem tem escrita na Produção. Supervisor de culto voltou a só ver.
- **Baixar arquivos das músicas.** Cada música do culto traz `arquivos` (cifra, letra, áudio; vêm do catálogo no SharePoint). Tocar abre o diálogo da casa "Deseja baixar?"; confirmado, a tela pede o link temporário (`rotaLinkArquivo`) e só aceita `https`. PDF usa `salvarPdfPrivado` (Android escolhe a pasta, iPhone abre a folha do sistema); se gravar falhar, ou se não for PDF, abre o link no navegador do aparelho. Link e YouTube abrem direto, sem perguntar. Nenhum módulo nativo novo.
- **Voltar.** O relógio de Montar escala manda `origem: "escala"` e `rotaPai` devolve `/escala-supervisor` (o `dismissTo` volta para a tela viva, com o culto escolhido). Pelo card de Minhas escalas continua voltando para o Servir.
- Testes em `test/liturgia.test.ts`. Depende do ERP no ar antes do OTA (sem ele a tela segue como antes: sem pré-culto e sem arquivos).
## Data bloqueada ao lado do nome, motivo curto e horário marcado (03/12/2026)

Pedido do Marcos. Par do ERP #4165 (`docs/claude/voluntariado.md`, "manhã de domingo é um culto só").

- **Lista de escalar** (`escala-supervisor.tsx`): quem bloqueou a data continua na lista, no fim (a ordem vem do servidor), com `data bloqueada · motivo` em vermelho. O texto sai de `rotuloDoCandidato` (`lib/erroEscalar.ts`), que lê `indisponivel_rotulo` + `indisponivel_motivo_pessoa`; servidor antigo cai na frase de antes.
- **Motivo da data bloqueada** (`Disponibilidade.tsx`): no máximo 3 palavras e 30 letras, cortado enquanto a pessoa digita (`aoDigitarMotivo`, espelho do `motivoCurto` do ERP, que corta de novo ao gravar).
- **Horário marcado**: quem marcou só 9:30 ou só 11:30 em "Meus times" chega com `horario_marcado_tipo`; `horarioMarcado` (`lib/escalaHorario.ts`) cruza com o `tipo_id` das celebrações. Na visão do outro horário aparece "marcou só 11:30"; na manhã toda, "só 11:30".
- **Semanas que sumiam na tela logo depois do toque** (`MinhaDisponibilidade.tsx`): a prop do `GET /me` que saiu antes do toque não é mais adotada por 15 s depois de salvar (`propPodeSerVelha`).
- Teste: `test/servirManhaDataBloqueada.test.ts`.

## Horário obrigatório ao escalar em culto de dois horários (03/12/2026)

Pedido do Marcos. Par do ERP #4177 (`docs/claude/voluntariado.md`).

- **Ninguém entra sem horário**: em `escala-supervisor.tsx`, `adicionar` não envia quando `faltaEscolherHorario` (`lib/escalaHorario.ts`); abre na LINHA da pessoa "Selecione o horário dessa pessoa" com 9:30, 11:30 e os dois. É painel na linha, não outro `<Modal>` (a folha já é um). Vale também para "Escalar mesmo assim". O chip de horário do topo da folha continua valendo como pré-escolha para todos os toques. O servidor recusa o mesmo caso (`horario_obrigatorio`).
- **Os dois = uma escala e um pedido** (`culto_id: null`), como já era.
- **Cartão do voluntário** (`voluntariado.tsx`): `quandoDaEscala` mostra "09:30 e 11:30" quando o servidor manda `horas_brt`.
- Teste: `test/servirHorarioObrigatorio.test.ts` e `test/escalaHorario.test.ts`.

## Liturgia sem o card "Músicas do Louvor" (2026-12-04)

Pedido do Marcos: o card "Músicas do Louvor" no fim da liturgia (e o "Nenhuma música adicionada para este culto." quando vazio) saiu, porque as músicas já aparecem dentro dos blocos, com tom, link e arquivos para baixar. O card "Músicas do culto de hoje" do Servir (`MusicasCulto.tsx`) continua: é onde se adiciona música e leva até a liturgia. O servidor segue mandando `musicas`; a tela só não desenha mais.

## Pessoas do Servir · a ficha salva AO FECHAR, sem confirmação (2026-12-07)

Pedido do Marcos: cada toque na ficha da pessoa gravava e recarregava a ficha inteira. Quem serve só no domingo 9h30 precisava de 4 toques e 4 recargas. No iPhone, "Tornar supervisor de time" e "Tornar supervisor de culto" davam erro: diálogo de confirmação por cima da ficha (dois `<Modal>`) seguido da recarga.

- Cultos do time, semanas ("Quando pode servir"), supervisor do time e supervisor de culto mudam um RASCUNHO (`lib/fichaServirRascunho.ts`). Sem diálogo de confirmação.
- Fechar a ficha (X, tocar fora, voltar do Android) grava o rascunho, um pedido por vez (`operacoesDoRascunho`: tirar antes de pôr; "todos" sozinho; semanas como toques encadeados). Enquanto grava, o X vira "Salvando…" e a ficha não aceita toque.
- Se algum pedido falhar, a ficha fica aberta com o que está gravado de verdade e o aviso "Nem tudo foi salvo" traz as mensagens do servidor.
- Vincular a um time e tirar do time continuam na hora (mudam a estrutura) e recarregam a ficha sem o esqueleto.
- Rascunho some se o app for fechado com a ficha aberta (não há gravação em segundo plano).
- Teste: `test/fichaServirRascunho.test.ts`.

## Quero servir por ÁREA: até 2 áreas e vários cultos, sem time nem função (2026-12-16)

Pedido da coordenação de voluntários (decisão do Marcos em 15/12): a inscrição não abre mais em
time e função. A pessoa escolhe até 2 áreas, na ordem de interesse, e todos os cultos em que pode
servir. A coordenação conversa com ela e indica o time; ninguém entra em time pela inscrição.

- Régua pura em `lib/volAreas.ts` (gêmea de `src/lib/volAreas.ts` do ERP), seletor em
  `components/voluntariado/EscolhaAreas.tsx`. Saíram `lib/volCulto.ts` e `EscolhaCulto.tsx`.
- Catálogo: chave `areas` de `GET /public/voluntariado/cultos-funcoes` (`getAreasServir`). As
  áreas e os cultos vêm do ERP; não há lista fixa aqui. Catálogo vazio vira "tentar de novo".
- Corpo: `areas` (chaves, na ordem) e `cultos` (chaves), nas duas portas: `POST /app/inscricoes`
  (aba Servir) e `POST /public/voluntariado/inscrever-form` (inscrever outra pessoa).
- Kids (área) ou Bridge (culto) pedem CPF, nome da mãe e a autorização de antecedentes.
- ⚠️ Depende do ERP com a PR #4298 no ar (16/12). O app antigo, que manda culto + função, continua
  aceito pelo servidor e cai na mesma fila da coordenação.
- Testes: `test/volAreas.test.ts` e `test/volCultoTela.test.ts`.

## Montar escala · uma rolagem só, barra de times presa (2026-12-29)

Vídeo de uma voluntária do Kids (28/12, Android com letra grande): o topo fixo (tipo de culto,
datas, resumo, horários, barra de times, dica) deixava UMA linha de escala na tela, coberta pelo
botão "Adicionar". Pedido do Marcos: o topo rola junto e só a barra de times fica presa.

- **Estrutura** (`escala-supervisor.tsx`): uma `ScrollView` vertical com TRÊS filhos fixos:
  [0] topo (tipo, datas, resumo, horários, faixa de leitor) · [1] barra de times, com
  `stickyHeaderIndices={[1]}` e fundo opaco · [2] dica + carrossel. ⚠️ O índice é posição de
  filho: não pôr filho condicional direto na rolagem (o conteúdo condicional fica DENTRO dos três).
- **A página do time não rola mais sozinha.** O carrossel horizontal ficaria da altura do time
  mais alto; por isso cada página mede a própria altura e o carrossel assume a do time ABERTO
  (`alturaDoCarrossel`, mínimo de 40% da tela para sobrar onde deslizar). Trocar de time com a
  barra presa volta a lista ao começo do time (`rolagemAoTrocarDeTime`).
- **Puxar para atualizar** subiu para a rolagem de fora (um só). O arraste trava as três rolagens
  (a de fora, a barra e o carrossel). O botão "Adicionar" segue flutuando; a rolagem tem
  `paddingBottom: dockInset + 110` para ele não cobrir a última linha.
- **Conta do arrastar e soltar** → `lib/escalaArraste.ts` (pura). ⚠️ A barra presa é movida por
  animação nativa: medir a posição dela na janela devolve o lugar de antes de prender. A posição
  do dedo é CALCULADA com o topo da rolagem na janela (`measureInWindow` do invólucro, que não se
  mexe), o `scrollY`, a altura do bloco do topo (= Y da barra) e o Y do carrossel no conteúdo.
  A barra é conferida ANTES das funções: presa, ela cobre as que rolaram para baixo dela.
- **Testes:** `test/escalaArraste.test.ts` (a conta + a estrutura lida do fonte) e 3 mutantes em
  `scripts/mutantes.mjs`.
- ⚠️ **O portão não roda a tela.** Antes do OTA, conferir no aparelho: rolar com letra grande,
  barra presa, arrastar um nome para outra função com a lista rolada, puxar para atualizar.

## Montar escala · botão "Enviar confirmação" por WhatsApp no box do time e no resumo do culto (2026-12-31)

Pedido do Marcos (29/12). Botão verde que pede a confirmação, pelo WhatsApp, a quem está escalado
e ainda não respondeu. Tudo o que decide (quem recebe, uma mensagem por pessoa por culto, a trava,
a permissão, o modelo aprovado na Meta) é do SERVIDOR: ERP `services/escalaConfirmacao.js`, PR #4360,
seção própria em `docs/claude/voluntariado.md` do ERP.

- **Onde aparece:** o `GET /app/voluntariado/escala/:serviceId` devolve
  `confirmacao_whatsapp: { culto, times }`. `lib/escalaConfirmacao.ts` decide: no box do time,
  quando o `team_id` está em `times`, a pessoa não é leitora e o time tem gente sem resposta; no
  resumo do culto, quando `culto` é true (supervisor do culto ou admin). Servidor antigo, sem o
  campo, não mostra botão nenhum.
- **Fluxo (`pedirConfirmacao` na `escala-supervisor.tsx`):** busca a prévia
  (`GET …/confirmacao?team_id=`), mostra os números no diálogo da casa e só chama o
  `POST …/confirmacao` (`confirmar: true`) depois do toque em "Enviar para N". Se o servidor diz
  `pode_enviar: false`, o diálogo só avisa o motivo (por exemplo, a mensagem ainda em análise na Meta).
- **Verde fixo `#15803D`:** o `success` do tema (#5BB98C) não dá contraste com texto branco.
- Teste `test/escalaConfirmacao.test.ts` (régua, textos e a ordem prévia → pergunta → envio lida do
  fonte) e 3 mutantes em `scripts/mutantes.mjs`.
