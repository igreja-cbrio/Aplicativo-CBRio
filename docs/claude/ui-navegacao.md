# ui · navegacao · conhecimento operacional do app

Movido **na íntegra** do `CLAUDE.md` em 2026-10-01 (o arquivo tinha 268 KB e era carregado em toda chamada). Referência VIVA: leia o índice e a seção do assunto antes de mexer. Seção nova entra no FIM deste arquivo, datada, com uma linha a mais no índice.

**Escopo:** Interface: diálogo da casa, navegação, teclado/KeyboardAvoidingView, relatos do Android, portão de i18n.

## Índice de seções

- Calendário · sete colunas e dias acessíveis no iPhone (02/12/2026)

- ⚠️⚠️ Aviso por cima da tela NUNCA sem saída · o caso do aceite do WhatsApp (02/12/2026)
- ⚠️⚠️ Memória por aba · `navigate` empilha cópia nova · seta com `dismissTo` · Bíblia reabre onde parou (27/11/2026)
- ⚠️⚠️ Barra sempre com 5, teto da letra, Bíblia sem casca, capacete em Servir (27/11/2026)

- Dock sob o chat durante a volta por gesto (25/11/2026)

- Tutorial da Home no primeiro acesso (25/11/2026)

- Menu enxuto: avisos + notificações numa tela, família no perfil, Censo condicional (25/11/2026)
- Legendas completas no dock nativo (16/11/2026)
- ⚠️ LETRA GRANDE · 2ª varredura com a largura REAL da Gotham (11/12/2026)
- ⚠️ LETRA GRANDE · varredura de telas espremidas ou vazando em 360dp + regras de layout (2026-11-14)
- Login compacto e logo única no vídeo (13/11/2026)

- Dock único e volta interativa da Home (2026-11-01)

- Recorte da referência final e atalhos UIKit (26/10/2026)

- Ajustes do marketing, fonte e atualização manual (26/10/2026)

- Home editorial do marketing (26/10/2026)
- Navegação e identidade do app inteiro (26/10/2026)

- ⚠️⚠️ TRÊS RELATOS DO ANDROID DO MARCOS · diálogo, fundo da folha, teclado (23/09/2026)
- ⚠️ NAVEGAÇÃO · o peso não era o destino (11/08/2026 · PR #111)
- ⚠️⚠️ DIÁLOGO DA CASA · o fim do "modal quadrado" (11/08/2026)
- ⚠️ O portão de i18n parou de contar COMENTÁRIO (11/08/2026)
- ⚠️⚠️ LEI · `behavior` do KeyboardAvoidingView NUNCA é `undefined` (2026-08-07)
- ⚠️⚠️ O portão de i18n estava VERMELHO na `main` — e travava o OTA (26/08/2026)

---

## ⚠️⚠️ TRÊS RELATOS DO ANDROID DO MARCOS · diálogo, fundo da folha, teclado (23/09/2026)

Vieram juntos, logo depois do OTA que devolveu o Recusar: ele recusou a
"MARIA JOANA TESTE" pela tela de gerenciar (funcionou: `devolvido`, evento
`recusado_lider` com `origem: app`) e relatou três coisas.

### 1 · "Aprovar abria uma janela quadrada e feia; o Recusar ficava bonito"

O Aprovar era `Alert.alert` com botões (a caixa cinza do Android); o Recusar era
folha da casa. Medido: **22 confirmações nativas em 15 arquivos**. Regra de
migração — só a **confirmação de NÍVEL DE TELA** (nenhum `<Modal>` aberto no
momento) vira `useDialogo`, porque o diálogo da casa é um Modal irmão e **no
iPhone nasce ATRÁS de uma folha já aberta** (`grupo-visita.tsx` documenta).

Migradas (10 telas): Aceitar em `grupo-inscricoes` e `grupo-membros` ·
Remover da escala (`escala-supervisor`) · Remover a capa (`grupo-editar`) ·
Desfazer check-in (`checkin-voluntarios`) · Desativar notificações + Solicitação
registrada (`configuracoes`) · Remover foto (`kids-filho`) · Solicitação enviada
(`kids-solicitar-vinculo`) · Confirmar inscrição + Ative a localização (`next`)
· Confirme seu e-mail (`(auth)/cadastro`). Onde o alerta navegava/deslogava no
OK, o código agora **espera o `await`** e só então navega — a tela continua
montada até a pessoa ler.

⚠️⚠️ **As que FICAM nativas estão em `lib/dialogosNativos.ts` →
`CONFIRMACOES_NATIVAS_QUE_FICAM`, por TÍTULO e com o porquê** (folha aberta por
baixo · três opções · SOS). `test/dialogoDaCasa.test.ts` exige que **toda**
`Alert.alert` com botões do app esteja lá — confirmação nova sem porquê listado
derruba o portão. Os **avisos** de um botão só (`Erro`, `Não deu`…) continuam
nativos por enquanto: a maioria dispara com folha aberta, e é a mesma decisão de
11/08.

### 2 · "O botão ficou muito abaixo, eu poderia ter clicado em fechar sem querer"

Segundo relato **no mesmo botão** (o primeiro foi 25/08, item 4). O "fechar" é o
BACK da barra de 3 botões do Android, logo abaixo do botão de confirmar. Eram
**cinco fórmulas diferentes** de `paddingBottom` nas folhas do app — e a tela que
ele testava por último era sempre a que não tinha recebido o ajuste da anterior.

⚠️⚠️ **Régua ÚNICA: `fundoDaFolha(insets.bottom)` em `lib/folha.ts`** —
`max(inset, 48) + 40` (barra de 3 botões + respiro), nunca menos que 88 dp.
Monotônica de propósito: dentro de um `<Modal>` do Android o inset do provider
pode chegar 0. Aplicada em `grupo-membros` (5 folhas), `NextGestao`,
`grupo-inscricoes`, `escala-supervisor` (2). O teste proíbe `styles.sheet` com
`insets.bottom` cru. ⏳ **Se ele ainda achar baixo depois deste OTA, a causa é
inset 0 dentro do Modal — o próximo passo é medir o inset NA JANELA da folha
(`SafeAreaView edges={["bottom"]}` dentro do Modal), não aumentar o número.**

### 3 · "No form de entrada, quando a pessoa está dizendo quem é, o teclado sobe e fica difícil de ver"

`TecladoSeguro` garante que o teclado **não cobre**; nada garantia que o campo
focado ficasse **visível** — com o herói (ícone + título + explicação) no topo,
o campo ficava espremido na faixa que sobrava. `automaticallyAdjustKeyboardInsets`
é iOS-only e também não rola até o campo.

⚠️⚠️ **`components/ui/FormularioRolavel.tsx`** substitui a `ScrollView` nas
**três portas** (`(auth)/login`, `(auth)/cadastro`, `completar-cadastro`). O
`<Input>` e o `<PhoneInput>` avisam por contexto ao ganhar foco; o formulário
mede o campo contra um View próprio (`measureLayout`, sem API interna da
ScrollView) e rola pra deixá-lo no topo com o rótulo visível
(`lib/rolarAteCampo.ts`). Fora de um `FormularioRolavel` o gancho é `null` e o
`Input` se comporta como antes. Medição que falha é silenciosa (pior caso =
comportamento antigo). ⚠️ `contentContainerStyle` vai pro View INTERNO (é ele
que segura `padding`/`gap`); a ScrollView recebe só `flexGrow: 1`.
⏳ **Não foi visto em aparelho** — o Marcos testa no Android depois do OTA.

Mutantes novos (3): tirar o piso da folha · tirar o gancho de foco do Input ·
devolver o Aprovar pro `Alert.alert`. `expo lint` não roda neste repo (eslint
não está instalado) — o portão é `tsc` + `vitest` + mutantes, como sempre.

## ⚠️ NAVEGAÇÃO · o peso não era o destino (11/08/2026 · PR #111)

Relato do Marcos: *"melhore mais a navegação, tô achando meio travada; melhore
a navegação de quando aperta para voltar"*. O DESTINO já estava certo (a seta é
`cd ..` desde 05/08) — o peso vinha de duas outras coisas.

**1 · Trocar de aba deslizava como se fosse ENTRAR num nível.** As 5 telas da
barra são IRMÃS, e o Stack aplicava `ios_from_right` por 280 ms a cada toque na
barra — inclusive na volta pra Home, que é justamente a seta. Agora as **6 telas
de barra (as 5 + Home) têm `animation: "none"`** (`Stack.Screen` em
`(app)/_layout.tsx`); o resto do Stack segue em `ios_from_right`, 260 ms.
⚠️ Tela de PROFUNDIDADE (perfil, cartões, kids, evento…) **não** entra nessa
lista: ali o deslizamento é a informação de que se desceu um nível.
⚠️ A Home entra porque a seta VOLTA pra ela dessas telas — se ela animasse, a
ida seria instantânea e a volta não, o que se lê como lentidão de novo.

**2 · O toque não respondia NADA até a próxima tela desenhar.** Os `Pressable`
da barra e da faixa não tinham estado de toque nem retorno tátil: ~300 ms de
silêncio que se lê como "não registrou" — e leva a pessoa a tocar duas vezes,
subindo dois níveis. Agora: opacidade no toque, `android_ripple` e
`Haptics.selectionAsync()`.
⚠️ **O tátil do VOLTAR mora dentro de `subirUmNivel` (`lib/hierarquia.ts`)**, não
na TopBar: é o ÚNICO ponto por onde passam a seta da faixa, as ~35 telas com
seta própria E o botão físico do Android. Repetir na tela vibra duas vezes.
⚠️ `require("expo-haptics")` **lazy, dentro de try/catch**: é módulo nativo e o
arquivo roda no portão (vitest, em Node) — import no topo derrubaria o CI, e
aparelho sem motor de vibração não pode derrubar a navegação.

**⚠️⚠️ O que foi CONSIDERADO e recusado: `replace` na barra.** Trocar o
`navigate` por `replace` "pra não empilhar" **seria regressão**: `navigate`
reaproveita a instância VIVA da aba (Grupos → Servir → Grupos volta com a
rolagem e os dados no lugar), enquanto `replace` destruiria a tela a cada toque
e toda volta pagaria montagem nova + a busca do `useFocusEffect` + o spinner.
E a pilha **não cresce sem limite**: as 5 são irmãs, então o pior caso é
Home + as 5 abas, e revisitar uma delas ENCOLHE a pilha. Régua e o porquê em
`lib/nav.ts` (`acaoDaBarra`/`irParaBarra`), congelados num **mutante**.

⚠️ **O portão cobre a RÉGUA, não a sensação.** 177 testes · 55/55 mutantes ·
typecheck limpo. Fluidez se mede em aparelho: tocar as 5 abas em sequência,
voltar de tela funda, e o back físico no Android.

⚠️ **`.expo/types/router.d.ts` desatualizado derruba o `npm run ota`** (foi o
que aconteceu aqui): ele é GERADO e gitignored, então o CI passa verde e a
máquina local reprova, acusando rota nova como "não atribuível a `Href`". Não é
caso de `CBRIO_OTA_SEM_PORTAO=1` — o conserto é regenerar (subir o
`npx expo start` por ~40 s e matar).

## ⚠️⚠️ DIÁLOGO DA CASA · o fim do "modal quadrado" (11/08/2026)

Reclamação do Marcos, **duas vezes**: *"o modal não está na cara do sistema, está
quadrado"*. Medido: **90 `Alert.alert` em 27 arquivos, 90 de 90 nativos** — não
existia **nenhum** componente de diálogo neste repo.

`components/ui/Dialogo.tsx` (hook `useDialogo`) é a resposta.

### ⚠️⚠️ A premissa que eu carregava CAIU (e é o que decide o desenho)

Eu registrava que *"`Alert.alert` é hoje o único que renderiza ACIMA de um
`<Modal>` aberto"*. **Falso, e o contraexemplo já está no ar neste repo**:
`components/voluntariado/Disponibilidade.tsx` e `app/(app)/grupo-visita.tsx`
montam **dois `<Modal>` irmãos simultâneos** desde 07/08 (o teste em Android
daquele dia gravou linha em `vol_availability`).

O que é verdade é a metade estreita: `<Modal>` é container **nativo**,
apresentado a partir do primeiro view controller da cadeia, então um diálogo
montado por **provider na raiz** fica **ATRÁS** de qualquer modal aberto.

⇒ Por isso o diálogo é renderizado **PELA TELA**, como **irmão** — o padrão que
este repo já exercita 21 vezes. **Aninhamento tem zero precedente aqui; não é
hora de estrear.**

### O que migrou, e o que NÃO migra

Migradas 4 telas de **nível de tela** (nenhuma tem `<Modal>`): `grupo-detalhe`
(pedir entrada — o apontamento 8), `apresentacao-crianca` e `falar-com-a-igreja`
(descartar rascunho), `inscricao-batismo` (confirmar).

⚠️⚠️ **Três ficam nativos de propósito**, listados com o porquê em
`lib/dialogosNativos.ts` e **guardados por teste**:
- **SOS** (`cuidados.tsx`) — é a única tela que pode salvar alguém em minuto
  zero (CVV 188 / SAMU 192 antes de qualquer formulário), e um dos alertas dela é
  o **caminho de falha de rede**: diálogo que depende do render da tela é
  estruturalmente pior justo quando algo já falhou.
- **`trocar-senha` e `redefinir-senha`** — a navegação roda na LINHA SEGUINTE ao
  alerta. Isso só funciona porque o `Alert` nativo tem janela própria e sobrevive
  à tela sair por baixo; um diálogo da tela desmontaria junto e a pessoa trocaria
  a senha sem ver confirmação nenhuma.

⚠️ **Os 16 que disparam com um `<Modal>` já aberto NÃO foram migrados** — ali a
sobreposição depende de comportamento que **só um aparelho responde** (o padrão
irmão está provado em Android, não em iOS). Ficam pra depois do teste no celular.

### Duas armadilhas que a revisão adversarial pegou

- ⚠️⚠️ **`<dlg.Dialogo />` NÃO pode ir nos `children` do `FormScaffold`**: eles
  só são renderizados no ramo do formulário — com `enviado` ou `bloqueadoTexto` a
  tela mostra outra coisa e o diálogo **não existe**, então `confirmar()`
  devolveria promise que **nunca resolve** e o fluxo travaria sem erro nenhum.
  O scaffold ganhou a prop **`overlay`**, renderizada sempre e FORA do ScrollView.
- ⚠️⚠️ **`accessible={false}` no fundo é obrigatório.** `Pressable` marca
  `accessible` por padrão; no iOS isso vira `isAccessibilityElement` e o UIKit
  **para de descer nos filhos** — com VoiceOver a única coisa alcançável seria o
  fundo, cuja ação é CANCELAR. A pessoa cega não conseguiria confirmar nada, num
  componente que substitui o `UIAlertController`, que é 100% acessível.

## ⚠️ O portão de i18n parou de contar COMENTÁRIO (11/08/2026)

`scripts/i18n-cobertura.mjs` contava `t("...")` dentro de comentário: o exemplo
de uso no JSDoc do `Dialogo.tsx` fazia `npm run ota` **recusar publicar por causa
da documentação do próprio componente**. A saída certa nunca é traduzir o
exemplo — é o scanner ler só o código.

⚠️⚠️ **E a primeira tentativa de conserto era pior que o problema.** O regex
`(^|[^:])\/\/[^
]*` apagava **o resto de qualquer linha em que uma STRING
contivesse `//`** — caso vivo em `completar-cadastro.tsx:218`
(`!retorno.startsWith("//")`). Testado: um `t("REAL")` na mesma linha **sumia da
varredura**, ou seja o modo de falha era **remover dívida da contagem em
silêncio**. Guarda que esconde o problema é pior que guarda nenhuma.

⇒ **`scripts/semComentarios.mjs`** é um autômato de 1 caractere que respeita
string (aspas, apóstrofo, crase e escape), **preserva comprimento e quebras de
linha** (pra linha/coluna de relatório continuarem batendo) e é **régua ÚNICA**:
o scanner e `test/reguas.test.ts` importam dela. Havia duas implementações
divergentes, ambas por regex e **nenhuma testada** — agora tem 6 casos no portão.

Efeito colateral bom: sem contar comentário, as **strings soltas caíram de 32
para 31** e o teto desceu junto (neste repo o teto só desce).

## ⚠️⚠️ LEI · `behavior` do KeyboardAvoidingView NUNCA é `undefined` (2026-08-07)

Relato do Marcos: *"na aba de comentário opcional da visita, ao clicar, o teclado
está tapando a visualização — verifica TODOS os campos de preenchimento do app"*.
A varredura (4 agentes, 31 arquivos com campo) achou **um defeito só, copiado em
20 lugares**:

```tsx
behavior={Platform.OS === "ios" ? "padding" : undefined}   // ❌
```

⚠️⚠️ **No Android isso não é "um comportamento mais fraco" — é NADA.** Sem
`behavior`, o `KeyboardAvoidingView` renderiza um `<View style={{flex:1}}>` puro
(`KeyboardAvoidingView.js`, o `default` do switch não aplica padding nem height).
Toda a proteção do Android dependia do **resize automático da janela**, que:

- **não alcança a janela de um `<Modal>`** (é um `Dialog` próprio) — pior ainda
  com `statusBarTranslucent`, que liga `FLAG_LAYOUT_NO_LIMITS` e desliga o resize;
- e não se pode contar com ele nas telas normais.

⇒ **A regra: `behavior="padding"` nas DUAS plataformas.** É seguro e
**auto-corretivo**: o RN calcula `frame.y + frame.height - keyboardScreenY`, então
quando a janela JÁ encolheu sozinha o resultado dá ~0 e nada é somado duas vezes.
Dentro de um Modal o KAV é a raiz da janela (`frame.y = 0`), então a conta bate
exata.

### Os 7 modais que cobriam o campo 100% das vezes no Android

Todos com a mesma combinação (`statusBarTranslucent` + `behavior: undefined`), e
todos de LÍDER/SUPERVISOR — o público que está sendo ativado agora, e o campo
coberto era sempre o **comentário/motivo**, o texto que a coordenação lê depois:

`grupo-visita` (registrar encontro · o relatado) · `grupo-membros` (frequência,
registrar saída, preciso de ajuda) · `grupo-inscricoes` (recusar) ·
`escala-supervisor` (adicionar voluntário — com `autoFocus`, o teclado abre JUNTO
com a sheet) · `Disponibilidade` (bloquear datas).

⚠️ **Ironia registrada**: o formulário de indisponibilidade virou modal em 07/08
*exatamente* porque "o teclado sobe e cobre" — e o remédio que apliquei (KAV do
modal) só valia no iOS.

### O que mais entrou na varredura

- **`automaticallyAdjustKeyboardInsets` + `keyboardShouldPersistTaps="handled"`
  em todos os `ScrollView` de tela com campo** (42 props em 25 arquivos). O
  primeiro é iOS-only (no-op no Android) e faz o que o `padding` NÃO faz: **rola
  até o campo focado**. O segundo evita que o 1º toque no botão de enviar seja
  comido pelo fechamento do teclado. ⚠️ Já havia precedente no repo
  (`generosidade.tsx`) — não é padrão novo, é o padrão espalhado.
- **`completar-cadastro.tsx` e `evento.tsx` não tinham KAV NENHUM** — quebravam
  no iPhone também. O primeiro é a porta **obrigatória** que todo mundo atravessa.
- ⚠️⚠️ **`components/ui/Input.tsx` fixava `height: 52` + `alignItems: "center"`,
  então TODO campo `multiline` do app era uma linha só, com o texto centralizado
  na caixa** — comentário da visita, motivo da saída, pedido de oração, "mande uma
  mensagem", observação do batismo, textarea do form-builder de eventos. É a mesma
  queixa ("não dá pra ver o que estou digitando") por uma causa que **não é o
  teclado**. Agora `minHeight: 96` + `textAlignVertical: "top"`.
- **A `BottomBar` some enquanto o teclado está aberto (só no Android).** Ela é
  IRMÃ do Stack, então com o teclado aberto continuava colada acima dele comendo
  `58 + insets.bottom` da altura que já encolheu — ~80 dp em ~20 telas, roubados
  justamente quando o espaço é mais escasso. ⚠️ **Só no Android**: no iOS a barra
  fica ABAIXO do teclado, então escondê-la não devolveria espaço e ainda faria a
  barra piscar a cada foco.

### ⚠️ Armadilha de FERRAMENTA (erro meu, registrado)

Tentei inserir as props com regex `<ScrollView([^>]*?)>` e **quebrei dois
arquivos**: `[^>]*?` casa o `>` do `<RefreshControl … />` **aninhado dentro do
próprio prop `refreshControl={}`** e corta a tag no lugar errado. Refeito com um
scanner que conta `{}` e respeita aspas (`scratchpad/props_teclado.py`).
**Régua: tag JSX com prop que contém outro elemento não se casa com regex.**

### ✅ O PADRÃO · `components/ui/TecladoSeguro.tsx` (substitui o KAV em TODO o app)

Marcos, ao ler que eu ia "medir tela a tela": *"você tá dizendo pra medir o
celular das pessoas que usam? Faz de uma forma para ficar padrão."*

Ele estava certo e a minha proposta anterior era ruim. O remendo oficial do
`KeyboardAvoidingView` é o `keyboardVerticalOffset`, que exige **um número por
tela**, calibrado num aparelho — e aparelho diferente, fonte aumentada ou
dobrável já saem do calibre. Número decorado envelhece.

**A diferença está em O QUE se mede.** O KAV usa o `onLayout`, que dá
coordenadas **relativas ao pai**: em toda tela que não começa no topo da janela
(ou seja, todas as que ficam sob a faixa superior) ele **sub-compensa exatamente
o deslocamento do topo** — é por isso que o campo "quase" aparecia no iOS.
`TecladoSeguro` mede a posição **ABSOLUTA** do container (`measureInWindow`) e
compara com a posição real do topo do teclado (`endCoordinates.screenY`).

⇒ **Zero constante de aparelho, de faixa ou de notch.** Funciona igual em tela
cheia, dentro de `<Modal>`, com fonte aumentada e em aparelho que ninguém testou.

- ⚠️ **Auto-corretivo nos dois mundos do Android**: janela que encolhe sozinha ⇒
  o container já termina acima do teclado ⇒ folga 0 (não soma duas vezes);
  janela que não encolhe (Modal, edge-to-edge) ⇒ a folga é exatamente o coberto.
- ⚠️ **Não oscila**: o `paddingBottom` reduz a área INTERNA, não a altura do
  container — a borda medida continua a mesma e a conta estabiliza na 1ª passada.
- ⚠️ `max(0, …)` é obrigatório: padding NEGATIVO no RN **puxa o conteúdo pra fora
  da tela** — seria trocar "campo coberto" por "campo cortado". Mutation-testado.
- iOS escuta `keyboardWillShow` (acompanha a animação); Android, `keyboardDidShow`.
- Régua pura em `lib/teclado.ts` (`folgaDoTeclado`), no portão, com mutante.
- **21 arquivos** passaram a usar; `KeyboardAvoidingView` não é mais usado em
  lugar nenhum do app.

### ⚠️ EDGE-TO-EDGE está LIGADO neste projeto (medido em 07/08)

`app.json` **não declara** `android.edgeToEdgeEnabled`, e no SDK 54 o default é
ligado — `@expo/prebuild-config/.../withEdgeToEdge.js:56` faz
`const edgeToEdgeEnabled = raw_edgeToEdgeEnabled !== false`. Ou seja: o app
desenha de ponta a ponta da tela (por baixo da barra de status e da de navegação)
e **o Android deixa de redimensionar a janela quando o teclado abre** — o teclado
vira um *inset* que o app precisa tratar.

⚠️ É a explicação mais provável de o resize não estar salvando nem as telas
NÃO-modais. **Não é para desligar**: no Android 16 (targetSdk 36) deixa de ser
opcional — o próprio plugin avisa isso ao ver `edgeToEdgeEnabled: false`.
⇒ Por isso o padrão certo é o que MEDE (acima), e não o que espera a janela
encolher. Com `TecladoSeguro` a conta fica correta **nos dois cenários**, então
esta questão deixou de ser um risco em aberto.

### ⏳ O que a varredura deixou EM ABERTO

✅ **Os dois itens que estavam aqui foram RESOLVIDOS no mesmo dia** — o
`keyboardVerticalOffset` por tela deixou de ser necessário (o `TecladoSeguro`
mede) e o edge-to-edge deixou de ser incógnita (medido: está ligado, e o padrão
novo funciona nos dois cenários). Ver as duas seções acima.

O que segue valendo: **nada disto roda no portão** — ele cobre régua pura, e
teclado é 100% tela. O critério de aceite é aparelho, campo por campo.

## ⚠️⚠️ O portão de i18n estava VERMELHO na `main` — e travava o OTA (26/08/2026)

Descoberto ao mexer no atalho de "Apresentação de crianças": `npm run verificar`
falhava com **32 strings soltas (teto 31)** — e falhava **antes** da minha
mudança (conferido com `git stash`). Como `npm run ota` roda o portão antes de
publicar, **ninguém conseguia publicar OTA** nesse estado.

**A solta era `"dd/mm/aaaa"`** em `app/(app)/completar-cadastro.tsx` (arquivo
tocado pelo PR #137). É **máscara de data, não texto** — traduzir quebraria a
máscara. O `ehFormato` do scanner isentava só a versão em MAIÚSCULA
(`[DMAYHhSs0-9]`), e a tela usa minúscula.

⇒ Conserto na RAIZ (`scripts/i18n-cobertura.mjs`), **sem subir o teto** — a lei
deste repo é que o teto só desce. Voltou pra 31/31.

⚠️ **A variante minúscula NÃO aceita espaço como separador**, de propósito. A
maiúscula aceita; se a nova aceitasse, prosa curta feita só de `a d m h s` +
espaço (ex.: `"ah ah"`) sairia da contagem **em silêncio** — e guarda que esconde
o problema é pior que guarda nenhuma. Tem caso de teste pras duas pontas.

⚠️ **Caixa MISTA (`"HH:mm"`) segue não isenta**, e é decisão medida: essa máscara
**não existe no app** hoje (grep). Alargar a classe sem necessidade real deixaria
`"as.mas"` passar. Se um dia precisar, medir primeiro.

`ehFormato` virou `export` para entrar no portão (`test/reguas.test.ts`) — antes
não tinha teste nenhum, o que é justamente como o furo apareceu.


## Home editorial do marketing (26/10/2026)

A pedido do Matheus, a Home tem uma abertura de tela cheia com logo branco,
menu no topo, chamada para notícias, avisos arredondados e atalhos inferiores
Cuidados / Devocional / Grupos / Servir / Generosidade. Essa decisão substitui
as regras anteriores de TopBar/BottomBar na HOME; as demais telas mantêm a casca.
`MarketingHero` respeita safe areas, altura da janela e fonte ampliada (atalhos
roláveis). A Home continua rolável para cultos ao vivo, Kids, destaques e atalhos
complementares. Generosidade abre a tela existente e preserva o bloqueio de
pagamentos por `FEATURES`.

`/noticias` reutiliza o mural oficial `/app/comunicados`, com título próprio e
pai Home no mapa de navegação. O card de avisos usa essa mesma fonte e a sequência
real do devocional; nunca inventa o número 12 da referência. Sem sequência
conhecida, apresenta convite de leitura sem contador. O sino mantém as não lidas.

A foto limpa do marketing ainda precisa ser fornecida: a referência recebida
contém os textos incorporados. `HOME_BACKGROUND` está sem imagem, com fundo
teal provisório. Substituir por `require` de asset local quando a foto chegar;
não usar a arte composta como fundo. Nenhuma dependência nativa adicionada.
Matheus autorizou publicar o fundo provisório por OTA em 26/10 para conferir
no app. A foto limpa e a conferência em aparelhos seguem pendentes. O relatório
da loja aponta apenas idade do binário (40 dias), sem diferenças nativas;
a publicação pode usar a exceção de idade, mantendo o portão de testes.

## Navegação e identidade do app inteiro (26/10/2026)

Matheus esclareceu que a referência é a identidade do app inteiro, e que não
quer a Home antiga ao rolar. A Home agora termina nos cinco atalhos: o conteúdo
de agenda, Kids e cultos foi para `/agenda`, acessível pelo menu lateral.
O menu do topo abre `MenuProvider`, uma gaveta à direita com fundo escurecido,
fechamento pelo X, toque fora e voltar do Android. `/menu` permanece como
entrada de compatibilidade: volta à Home e abre a gaveta.

`lib/appNavigation.ts` centraliza os destinos. `QuickLinks` é usado tanto na
Home quanto no rodapé das demais telas. O novo cabeçalho de marca aparece em
todas as telas autenticadas, exceto Home e completar cadastro. Os cabeçalhos
locais conservam títulos, ações e retorno hierárquico; o logo também leva à Home.

O cabeçalho global consome o inset superior e o rodapé consome o inferior.
As SafeAreaViews das telas internas ficam com left/right para não duplicar
espaço. **Não zerar o contexto global de insets**: Censo e várias folhas usam
esses valores dentro de Modal. Onboarding e modais conservam seus insets.

Paletas, raios, fundos, campos e cartões compartilhados usam a identidade teal
do marketing, com leitura clara/escura preservada. `GlassCard` mantém a API mas
passa a ser superfície com contorno fino em ambas as plataformas, sem blur.
Fontes continuam iBrand/Gotham e a foto limpa continua pendente.

A seção Participar contém somente Inscrições (ajuste solicitado em 26/10).
Batismo, NEXT e apresentação de crianças permanecem dentro de Inscrições,
sem atalhos redundantes na gaveta. Check-in Kids segue em Minha família e
Agenda.

Ainda em 26/10, Matheus forneceu a foto limpa original
`kseniia-lobko-FR9iwdBmwgw-unsplash.jpg`. Ela está em
`assets/images/home-copacabana.jpg` e é o `HOME_BACKGROUND` padrão. A Home
usa `cover` para preencher a tela sem distorcer e um gradiente teal para
legibilidade dos textos brancos. Isso resolve a pendência do fundo provisório
descrita acima; as fontes exatas do marketing continuam pendentes.

## Ajustes do marketing, fonte e atualização manual (26/10/2026)

A foto da Home fica fora do ScrollView, fixa durante o gesto de atualizar.
O enquadramento usa 90% da altura e uma transição de céu para reduzir o corte
sem distorcer a foto. O gesto recarrega avisos/streak e consulta a OTA pelo
PortaoAtualizacao; a aplicação continua protegida pelos guardas existentes e
só é autorizada pelo gesto se a Home ainda estiver em foco.

Cabeçalho e rodapé internos acompanham o fundo do tema, sem faixas teal
independentes. DockSurface usa GlassView quando a API existe, BlurView apenas
no iOS anterior e superfície sólida no Android/reduzir transparência. Não
habilitar blur experimental no Android (histórico de crash). O ícone de
Generosidade é branco sobre teal. As ações da notificação quebram em linhas
quando não cabem, mantendo o texto centralizado.

Text e TextInput das telas/componentes vêm de components/ui/Typography.
React Native 0.81 exporta funções sem o antigo .render; o patch global era
ignorado. Os wrappers assinam lib/fontScale e atualizam imediatamente, com
persistência em cbrio.fontScale, entrelinha proporcional, fontes Gotham e refs
preservadas. Textos aninhados herdam o tamanho do pai quando não há tamanho
explícito; ícones de bibliotecas não recebem a preferência. Não reintroduzir
patches em APIs internas do React Native.

Os cinco destinos de QuickLinks usam troca direta e navegação reutilizável.
Generosidade retorna à Home e telas fora de foco ficam congeladas pelo stack.

### Home, dock sobreposto e recuperação por CPF · 26/10/2026
- Foto fixa ancorada embaixo, enquadramento 9:16 (largura × 16/9); céu preenche telas altas sem ampliar a imagem. Refresh mantém feedback nativo e cápsula com spinner durante dados/OTA.
- Dock é absoluto, sem faixa própria. `DockInsetContext` mede altura real; `DockContent` adiciona espaço só ao conteúdo do scroll externo, preserva refs/listas genéricas e zera em modais. Bíblia e FAB de escalas sobem acima da barra.
- Menu navega com a gaveta aberta e só a recolhe após a rota destino confirmar, em dois frames. Não revela Home antes de abrir destino.
- iOS: segurar 220ms abre lente com ícone/legenda ampliados; arrastar seleciona, soltar confirma, sair da área cancela. `GlassView.isInteractive` em iOS compatível, fallback acessível; VoiceOver usa botões. Implementação customizada inspirada em Apple HIG Tab bars / UIGlassEffect; não é UITabBar nativa. Android mantém toque e superfície sólida segura.
- Recuperar senha recebe CPF no login e configurações, chama `POST /app/auth/recuperar-senha`, mostra só máscara retornada. Backend exige relação única membro/profile/Auth e quota persistente; não expõe email completo.
- Redefinir valida URL/tipo/tokens e usa cliente Auth efêmero, isolado da sessão atual; não aceita sessão já aberta como autorização. Após salvar, pede login de novo. Testes cobrem link B com conta A, expiração, URLs ambíguas, invalidação e duplo envio.


## Recorte da referência final e atalhos UIKit (26/10/2026)

Matheus enviou `Ver as fotos recentes.png` depois de rejeitar o enquadramento
central anterior. Correspondência de pontos da foto confirmou x=972..2312,
y≈0..2383 na original 3600×2387 (a captura tem faixas pretas fora da foto).
MarketingHero usa essa janela horizontal, escala exclusivamente pela largura,
e preserva a proporção da foto. Em celulares altos, céu preenche o excedente
acima; não usar `cover` de tela inteira nem esticar a imagem. Fundo permanece
fixo, separado do gesto de atualização. Asset original permanece intacto.

A lente com PanResponder/long press foi rejeitada e removida. O módulo local
`modules/native-shortcuts` expõe UITabBar independente, uso documentado pela
Apple: https://developer.apple.com/documentation/uikit/uitabbar . O sistema
controla seleção, gesto e material; não há reconhecedor, lupa ou animação
customizados. Delegate emite o índice e o app usa a navegação já existente.

**Exige novo binário iOS.** JS usa requireOptionalNativeModule e só ativa em
iOS 26+ com o módulo presente. Android, iOS anterior e binários já instalados
mantêm atalhos por toque, incluindo rolagem horizontal para fonte ampliada.
Não afirmar gesto validado só pela compilação: Device Hub permanece inacessível
para captura (ScreenCaptureKit -3811). Prévia web confere somente foto/fallback.

Build iOS 1.0.2 usa Xcode 26.2 fixo no EAS. `runtimeVersion` continua literal
1.0.0; a versão de loja não troca o canal de atualização dos binários existentes.

### Validação nativa e espaçamento · 27/10/2026

O simulador ainda tinha um binário 1.0.1 sem `NativeShortcuts`, embora recebesse
o JS atual. Instalado o build local com o módulo, Matheus confirmou o arraste
nativo funcionando. A captura real de Servir revelou símbolo e legenda muito
próximos. Os itens agora usam `imageInsets` (-2 pt no topo, +2 na base) e
`titlePositionAdjustment` (+2 pt vertical), APIs públicas de `UITabBarItem`.
Isso preserva o material, a seleção e os gestos do UIKit. A mudança é nativa
e exige nova compilação; não afirmar que chegou por OTA. Android mantém
os atalhos comuns, que já têm espaçamento próprio.

O primeiro ajuste de offsets ainda ficou apertado na captura de 10h44.
Os SF Symbols agora são renderizados como imagens template de 22×26 pt,
com desenho de até 20×20 pt e 6 pt transparentes abaixo. Assim o UIKit não
amplia o símbolo até encostar na legenda. O renderer usa a escala nativa
da tela; tint, seleção, acessibilidade e arraste continuam com UITabBar.

Após a aprovação visual dos atalhos, o contador do sino na Home foi ajustado:
altura mínima de 20 pt, padding vertical de 2 pt e linha de texto de 16 pt
para fonte de 11 pt. A cápsula pode crescer com a preferência de tamanho da
fonte, sem altura fixa que corte os números. Vale para iOS e Android.

### Foto ausente no aparelho · 26/10/2026

O Image nativo de iOS/Android injeta width/height do asset antes dos estilos.
Usar top/bottom sem height explícita conservava 2387 pontos de altura: com
contain, a foto ficava centralizada abaixo da área visível da Home. Definir
width **e height** calculados pela mesma escala do recorte (1340 px) mantém
o enquadramento aprovado. A prévia web não reproduzia essa altura intrínseca.


## Dock único e volta interativa da Home (2026-11-01)

Ao voltar de Notificações por gesto no iOS, apareciam duas UITabBar: QuickLinks dentro de MarketingHero e BottomBar fora do Stack. Agora somente BottomBar monta QuickLinks, incluindo na Home. A barra persiste fora das transições e continua escondendo com teclado e nas rotas sem casca. MarketingHero reserva a altura medida via DockInsetContext, sem remontar o controle ou mover o fundo ao puxar para atualizar.

O cabeçalho também deixou de ficar fora do Stack: AppScreenFrame usa `screenLayout` do React Navigation e a própria `route.name` para montar TopBar dentro de cada tela. Assim a Home sob Notificações permanece com altura integral durante ida, gesto parcial, cancelamento e volta; não depende do pathname da tela ativa para definir seu cabeçalho. Rotas de cadastro/formulário preservam a casca vazia. Não altera o módulo nativo, gesto UIKit ou dependências; vale para iOS/Android e runtime 1.0.0.


## Login compacto e logo única no vídeo (13/11/2026)
- Vídeo do login contém somente o wordmark oficial branco, sem círculo, título ou boas-vindas repetidos. Barra de status clara sobre a imagem.
- Formulário mede sua altura real; `alturaVideoLogin` limita o vídeo ao espaço restante (teto240pt, preferido28%). Não usar novamente piso260pt/40% que escondia os provedores.
- Mantém e-mail, senha, lembrar, recuperação, Entrar, Primeiro acesso, Google e Apple. Remove explicação/rodapé de cadastro redundantes; diminui padding/gaps sem reduzir campos/botões.
- `TecladoSeguro` é o único compensador de teclado no login. Rolagem permanece como escape para teclado, texto ampliado e telas excepcionalmente pequenas; não bloquear acesso aos campos para prometer ausência de scroll em qualquer situação.
- Ajuste visual validado por código/empacotamento; Mac bloqueado impediu conferência no simulador neste turno.

## Chat: digitação durante envio e acessos à equipe (13/11/2026)

`fale-conosco-chat.tsx` mantém o campo editável enquanto a requisição está em andamento; apenas envio/anexos continuam serializados. O teclado não é dispensado ao tocar na lista (arrastar ainda o recolhe). A legenda da foto é limpa no início do envio, para a resposta não apagar o rascunho seguinte.

Os acessos ficam abaixo do cabeçalho, com alvos de ao menos 60 px. Em atendimento humano, “Equipe CBRio / Escrever neste chat” foca o campo e leva ao fim da conversa, sem novo pedido de transferência. “Outros canais” abre `/fale-conosco` e permanece disponível durante o envio.

Validação: 610 testes + tipos/i18n; tela real renderizada em React Native Web com rede/nativos simulados, verificando rascunho durante envio, sucesso/falha/upload, bloqueio de duplo envio, foco da equipe e navegação de canais, em 320/390 px e temas claro/escuro. Isso não substitui verificação do teclado físico iOS/Android.

## ⚠️ Letra grande · varredura de layout (14/11/2026)

Depois do cartão de escala espremido (#226), o Marcos pediu um check geral. Lendo as ~70 telas e os componentes saíram 18 pontos graves, ~25 médios e ~20 leves, todos do mesmo tipo: em 360dp com a letra grande (o app vai até 1,28x em `lib/fontScale.ts` e a fonte do sistema multiplica por cima) o texto fica espremido ou o conteúdo sai do cartão. Corrigidos numa PR só, 47 arquivos, só layout, sem texto novo. As larguras foram estimadas lendo o código; a conferência em aparelho é do Marcos.

Regras que ficam:
- `Text` solto numa linha `row` NÃO encolhe (no RN `flexShrink` é 0): ao lado de ícone, botão ou X de fechar ele precisa de `flex: 1` ou `flexShrink: 1`, senão empurra o vizinho pra fora.
- Texto + dois botões, ou texto + pastilha de rótulo longo, não cabe lado a lado com letra grande: empilhar, ou `flexWrap` com `flexBasis` no bloco do texto (o controle desce pra linha de baixo quando falta largura).
- Fileira de etiquetas ou botões sem `flexWrap` estoura; botão com rótulo usa `minHeight`, nunca `height`.
- `flex: 1` em filho de coluna de altura livre encolhe a zero: em bloco empilhado, sem `flex`.
- Compartilhados que mudaram: `Button` aceita rótulo em 2 linhas; `Dialogo` deixa os botões do tamanho do rótulo e empilha quando não cabem; `Checkbox` quebra rótulo longo; a barra de baixo encolhe o rótulo em vez de quebrar.
- O cartão de membro (`cartoes.tsx`) tem altura fixa por causa do virar e do brilho: os textos dele não seguem o tamanho da letra (`allowFontScaling={false}`).
- Ficaram de fora, de propósito: a dica de arrastar do `escala-supervisor.tsx` (duas linhas mexeriam nas zonas de soltar) e o item do catálogo de `conteudos.tsx` (só trunca).

## Legendas completas no dock nativo (16/11/2026)

O relato de nomes cortados foi reproduzido com a mesma UITabBar no simulador
iOS 26.2: criar os itens com a barra ainda em frame zero e só depois dimensioná-la
mantém os títulos truncados, mesmo com largura suficiente. O wrapper JS agora
fornece labels vazios até receber onLayout com dimensões positivas e concluir
um frame; só então envia os cinco títulos. Rotação, Display Zoom e mudança da
escala do sistema remontam esse wrapper; troca de rota não remonta o dock.
Callbacks agendados são cancelados ao desmontar.

BottomBar entrega a largura disponível ao controle nativo, que já aplica o
próprio recuo. Os 20 pt externos continuam apenas no fallback (Android, binário
sem módulo, tela menor que 360 pt ou fonte efetiva acima de 1,2x). Nesse modo,
o usuário pode rolar os atalhos com letra ampliada sem abreviar os nomes.
Safe area lateral é respeitada, inclusive na horizontal. Não altera Swift,
material, ícones, espaçamento vertical ou reconhecedores: compatível com OTA
runtime 1.0.0, sem novo binário de loja.

Validação: reprodução antes/depois com o controle UIKit real e testes de ciclo
de layout React (frame zero, próximo frame, troca de rota, rotação e desmontagem).
O teste usa react-test-renderer 19.1.0 apenas como dependência de desenvolvimento;
não substitui UIKit, cujo visual foi conferido no simulador. Tipos, réguas e
traduções seguem no portão de publicação.

---

## Menu enxuto: avisos + notificações numa tela, família no perfil, Censo condicional (25/11/2026)

Pedido do Marcos. Três mudanças no menu, todas só de JS.

### 1 · Avisos e notificações são UMA tela (`/notificacoes`) com duas tags

- Tags **Notificações** e **Avisos** no topo. A tag Avisos mostra os comunicados
  (`components/comunicados/ListaAvisos.tsx`, que era o corpo de `mural.tsx`).
- **Home** ("veja o que está acontecendo" e os avisos do carrossel) abre com
  `aba=avisos` (`DESTINO_AVISOS`). **Menu** e **sino** abrem em Notificações. A
  pessoa troca de tag ali mesmo.
- O menu ficou com um item só, "Avisos e notificações". "Notícias e avisos" saiu.
- `/noticias` continua existindo como porta antiga e cai na tag Avisos.
  `/mural` continua existindo porque é o destino do toque na push de comunicado
  (`comunicado_id` + `abrir_inscricao`): não trocar esse destino sem mexer junto
  em `lib/comunicadoLink.ts` e nos testes `notifTapComunicado`/`muralRedirecionamento`.
- A régua de qual tag abre é `abaInicial` em `lib/menuRegras.ts`.

### 2 · Minha família saiu do menu e mora no perfil

Cartão "Minha família" em `perfil.tsx`, com os primeiros nomes de quem já está
na família e o botão "Adicionar familiar". Os dois levam a `/familia`, que não
mudou. Na árvore, `/familia` sobe pra `/perfil`. KIDS continua no menu.

### 3 · Censo só aparece no menu pra quem tem censo esperando resposta

`useCensoNoMenu` pergunta ao `GET /app/censo` a cada abertura da gaveta e a
régua `censoNoMenu` decide: aparece só com pesquisa aberta e `ja_respondeu`
falso. Quem já respondeu, quem não tem censo aberto e quem não tem cadastro não
veem o item. Sem resposta do servidor o item aparece (a tela `/censo` mostra o
erro); enquanto carrega, fica fora pra não piscar. A rota `/censo` segue viva.


## Tutorial da Home no primeiro acesso (25/11/2026)

A apresentação antiga de slides foi substituída pelo convite opcional na Home,
seguido de seis etapas manuais: Cuidados, Devocional, Grupos, Servir,
Generosidade e Menu. Pular/concluir dispensam; Ajuda com o app → Rever tutorial
reabre após confirmar o descarte de eventual rascunho, nunca durante envio.
Não abre destinos nem executa ações no botão destacado.

`TutorialProvider` é isolado por UID; progresso local em
`cbrio:tutorial:v1:<uid>`. Instalação com a antiga marca global de onboarding
migra somente a primeira conta identificada como já vista (marca legacy-owner);
a chave histórica não identifica outras contas. Demais contas começam pendentes.
Sem leitura local confiável, o app segue livre; falha de gravação ao concluir
mantém supressão em memória. Reinstalação/outro aparelho pode reapresentar.

`HomeTutorial` só monta na Home em foco/foreground, após resolver a permissão
push e o CadastroGate (cadastro sabidamente incompleto/em andamento bloqueia;
falha inicial de consulta segue a liberação já adotada pelo gate). Deep links,
menu aberto e troca de conta não são interceptados. O overlay bloqueia toques
por trás e oculta a Home do leitor de tela. Back Android e gesto de escape do
leitor dispensam. Movimento reduzido elimina a animação do cartão.

Alvos Android/fallback são Views reais; dock rolável traz o item à vista antes
de medir. iOS UIKit não expõe os retângulos individuais no binário atual: os
cinco passos revelam a barra em cápsula e usam `selectedIndex` para destacar o
botão real com a seleção arredondada do UIKit, sem moldura branca. Essa seleção
é efêmera, não navega e volta à rota ao fechar/entrar em background ou Menu.
Recorte e contorno dos demais alvos compartilham o mesmo raio arredondado. **Não dividir
a largura por cinco nem substituir o UITabBar por imitação.** O Menu é medido
individualmente em ambas as plataformas. Sem medida válida, o texto permanece
disponível sem recorte inventado. Nenhum módulo nativo/dependência foi adicionado.

Validação automatizada cobre migração/contas, armazenamento indisponível,
portões, recorte, passos/voltar/pular e background. A captura do iPhone de
produção é referência; não comprova execução do código novo. Conferência visual
em cópia isolada no simulador iOS validou convite, dock nativo, Menu e dock
rolável com fonte ampliada, usando componentes reais e dados fictícios.
Typecheck, i18n e 955 testes passaram; exportações iOS/Android concluídas.
O usuário confirmou o fluxo manual Android. No iOS, solicitou foco arredondado
por botão após o primeiro teste; a seleção nativa foi ajustada e aguarda nova
conferência. Antes de OTA, validar também VoiceOver e rotação. Nenhum OTA foi publicado por esta mudança.


## Dock sob o chat durante a volta por gesto (25/11/2026)

O pathname continua sendo `/fale-conosco-chat` durante o arraste interativo.
Esconder o dock global por esse pathname fazia a Home aparecer incompleta até
terminar o gesto. O chat agora é irmão do grupo `(principal)` no Stack autenticado:
a casca inteira, incluindo a única instância do dock, permanece na tela de baixo.
UIKit revela e recobre essa tela naturalmente, sem listeners de progresso,
temporizadores ou cópia da barra. O chat aberto não tem dock.

As telas existentes foram movidas para `app/(app)/(principal)/`; são renomes,
sem mudança das URLs públicas. `AppDockShell` usa o estado local desse Stack
para casca, seleção do dock e FAB. Providers, CadastroGate, observação de rota,
back Android e retorno de background permanecem no layout autenticado externo.
O anchor `(principal)` e o `initialRouteName: index` preservam a Home sob um
chat aberto por deep link. O chat define sua própria cor da barra de status.
Formulários continuam sem dock. Não mudou módulo nativo nem runtime.

Testes cobrem persistência da instância da barra com pathname do chat,
seleção da tela de baixo, cadastro sem atalhos e disposição dos dois Stacks.
Essa simulação de estado não equivale a uma validação visual do gesto UIKit.


## Agenda por data (26/11/2026 · candidata à publicação)

O menu e o título passam a “Agenda”. O carrossel antigo deixa de ser consultado
nesta tela. Culto ao vivo, Kids e próximos cultos continuam disponíveis.
`components/agenda/Calendario.tsx` consulta `/app/agenda?mes=YYYY-MM`, com sessão.
Calendário mensal e eventos por dia/período inclusivo, cadastrados pelo Marketing.
PDF/DOCX servem apenas para importar eventos no Marketing, com revisão e rascunhos. Datas civis do Rio; não converter datas sem hora para o fuso do aparelho.

Não há seção nem botões de arquivos no aplicativo. Rascunhos e arquivados não vêm na resposta.
Mudança de mês/foco ignora resposta antiga; erro tem nova tentativa e não é
confundido com mês vazio. Pull-to-refresh atualiza também a agenda.

Depende da migration e do backend Agenda no ERP. Validar ponta a ponta em ambiente
isolado e CBRio Testes antes de publicar. Nenhuma dependência nativa foi adicionada.


## Datas dos avisos (26/11/2026 · preparada, não publicada)

O rótulo acima do título usava `floor((agora - publicado_em) / 24h)`: um
comunicado de ontem à tarde continuava como “Hoje” na manhã seguinte.
`lib/dataAvisos.ts` compara dias civis em America/Sao_Paulo, usando a data de
publicação recebida. Ausência/data inválida não vira “Hoje”; anos anteriores
são identificados. Rótulos e mês respeitam o idioma escolhido.

`useDiaAvisos` recalcula ao focar a tela, ao retornar do segundo plano e na
virada do dia (timer alinhado ao minuto). Não mantém timer em segundo plano;
o estado só muda quando muda o dia. A atualização não recarrega a lista nem
reinicia a mídia por renderizações a cada minuto.

A régua é compartilhada pelo mural/aba Avisos e pelos cabeçalhos de dias da
aba Notificações. Os cabeçalhos incluem o dia atual nas dependências, evitando
que “Hoje” fique congelado numa tela montada de um dia para outro.

Regressões: menos de 24h entre ontem e hoje, meia-noite no Rio versus UTC,
viradas de mês/ano, ano bissexto, ausências, datas futuras, traduções, limpeza
de timers e retorno ao app. O teste renderizado do mural comprova a troca de
“Hoje” para “Ontem” sem outra consulta de comunicados.


## ⚠️⚠️ Barra sempre com 5, teto da letra, Bíblia sem casca, capacete em Servir (27/11/2026)

Relato do Marcos na quarta: celulares com a letra do sistema aumentada viam a
barra com 3 atalhos (Servir e Generosidade sumiam) e textos deformados.

- **Causa da barra:** o fallback do `QuickLinks` virava faixa ROLÁVEL (itens de
  120 px) com letra efetiva > 1,2× ou tela < 360; nada indicava que rolava.
  Agora são sempre 5 colunas, legenda `allowFontScaling={false}` com
  `adjustsFontSizeToFit`. iPhone com o módulo fica na UITabBar também com letra
  grande (só a tela < 360 pt usa o fallback). **Não voltar à rolagem.**
- **Causa da deformação:** preferência do app (até 1,28×) × fonte do sistema
  (até 2× no Android) sem teto. `TETO_FONTE = 1,3` em `lib/fontScale.ts`;
  `Typography` passa `maxFontSizeMultiplier = tetoDoSistema(preferência)` a todo
  `Text`/`TextInput` (quem passar o próprio valor decide). Layout que reage a
  "letra grande" usa `escalaEfetiva`, não o `fontScale` cru. Ícones não escalam.
  Leitura (Bíblia/devocional) segue com o A−/A+ próprio.
- **Bíblia sem casca** (pedido: "a única tela sem menu"): `ROTAS_DE_LEITURA` em
  `lib/appNavigation.ts` tira faixa de cima e barra de baixo de `/biblia`. A tela
  aplica o próprio notch/gesto (`useSafeAreaInsets`) e a cor da barra de status.
- **Capacete em Servir** (a mão era igual à de Cuidados): `components/ui/Icone.tsx`
  (`ICONE_SERVIR`, `hard-hat` do MaterialCommunityIcons) em barra, menu, tutorial,
  inscrições, jornada, notificação de escala, sobre, onboarding e topo do Servir.
  Cuidados mantém a mão. ⚠️ A UITabBar do iPhone usa SF Symbol fixo no Swift
  (`hand.raised`): lá o capacete só chega com binário novo.

Testes: `test/quickLinksLetraGrande.test.ts`, teto em `test/fontScale.test.ts`,
casca da Bíblia e ícone em `test/appNavigation.test.ts`. A TELA ainda precisa de
conferência em aparelho com a fonte do sistema no máximo (Android e iPhone).


## ⚠️⚠️ Memória por aba · `navigate` empilha cópia nova · seta com `dismissTo` · Bíblia reabre onde parou (27/11/2026)

Pedido do Marcos: quem está montando a escala, olha Grupos rapidinho e toca em
Servir de novo deve encontrar a escala como deixou.

**A descoberta que mudou o desenho.** No expo-router 6 / React Navigation 7,
`router.navigate` para uma tela que já está na pilha mas NÃO no topo empilha uma
CÓPIA NOVA (só reaproveita a do topo). Conferido lendo `StackRouter` e o
override do `StackClient` do expo-router, e simulado em `test/abas.test.ts`. Os
comentários de `lib/nav.ts` (11/08) e `lib/hierarquia.ts` (05/08) diziam o
contrário. Efeitos que existiam: cada toque na barra criava uma aba nova (o
Servir "recomeçava"), a seta empilhava o pai com animação de ida, e as telas
antigas ficavam congeladas na memória sem limite. O app já estava no Router 6
desde 03/06 (`6a1e248`), então a premissa nunca valeu aqui.

- **Barra = galhos** (`lib/abas.ts`, régua pura; `components/navigation/TrocaDeAba.tsx`
  aplica). Galho de uma aba = a raiz dela e as telas de dentro (pela árvore de
  `hierarquia.ts`). O toque faz `reset` com as MESMAS rotas (mesma `key`),
  reordenadas: o galho da aba sobe ao topo vivo. iOS: `setViewControllers` sem
  animação; Android: a tela que sobe é reanexada como num "voltar". Tocar na aba
  acesa numa tela de dentro volta ao início dela. A pilha fica limitada: Home + um
  galho por aba.
- A aba fica acesa nas telas de dentro dela (`abaDaRota`): Montar escala acende Servir.
- **Seta = `dismissTo(pai)`**: volta ao pai vivo; sem o pai na pilha (deep link),
  troca a tela atual por ele. O logo da faixa de cima também desce até a Home.
  **Consequência assumida:** voltar à Home desce a pilha inteira e limpa a
  memória das abas. A memória vale entre abas pela barra, que é o caso pedido.
- **Bíblia** (sem menu desde a mesma data, então sair dela é fechar a tela):
  `lib/bibliaPosicao.ts` guarda livro, capítulo, versão e rolagem em memória do
  processo. Reabrir em até 10 min (contados da saída) volta ao mesmo ponto;
  depois disso, ou com o app fechado, abre na lista (decisão de 25/11).
- **Não usar** `navigate` para trocar de aba nem `POP_TO` (ele DESTRÓI o que está
  acima do destino e, sem o destino na pilha, substitui a tela do topo).

Testes: `test/abas.test.ts` (exemplo do Marcos, pilha limitada, prova no
StackRouter real), `test/bibliaPosicao.test.ts`, seta com `dismissTo` em
`test/reguas.test.ts`, barra em `test/quickLinksLetraGrande.test.ts`. Mutantes
novos: seta voltando a `navigate` e troca de aba sem o galho vivo. A reordenação
nativa precisa de conferência em aparelho (iOS e Android).

## Calendário · sete colunas e dias acessíveis no iPhone (02/12/2026)

O ensaio nativo da aba Servir encontrou seis colunas no calendário, embora o
cabeçalho mostrasse sete dias. `width: 100 / 7 %` com `flexWrap` sofre
arredondamento no Yoga e pode empurrar o sábado para outra linha. A grade agora
usa linhas explícitas de sete células `flex: 1`, preenchendo os espaços antes
do primeiro dia e depois do último. Mínimo, máximo, datas bloqueadas, seleção,
ano bissexto e navegação de mês/ano mantêm a mesma regra.

O cartão e o fundo continuam interceptando seus respectivos toques, mas têm
`accessible={false}` para não agrupar todos os dias em um único elemento de
acessibilidade. Cada dia permanece botão individual com data completa,
seleção e estado desabilitado. O modo embutido continua sem criar outro Modal.

`test/calendarioBRTela.test.ts` monta o componente real com serviços visuais
simulados. Confere alinhamento por dia da semana em meses com quatro, cinco
e seis linhas, limites inclusivos, bloqueadas, fevereiro bissexto, troca de
ano/mês e separação de botões na acessibilidade. O teste de código complementa
a validação nativa da grade e do toque; não a substitui.

## ⚠️⚠️ Aviso por cima da tela NUNCA sem saída · o caso do aceite do WhatsApp (02/12/2026)

De 30/11 18h35 a 01/12 9h, o `ConsentWhatsAppPopup` (montado no layout das telas
principais, #309) apareceu para contas ainda no portão de cadastro. Sem membro, o
`POST /app/whatsapp-optin` responde 400 por desenho, então "Aceito" e "Não autorizo"
davam erro para sempre. No Android a pessoa saía pelo botão de voltar; no iPhone
`onRequestClose` não existe e não havia como fechar. Medido na Fase 4 da entrada:
31 contas criadas pelo iPhone na janela, 16 presas; Android 16 de 16 liberadas.
O backend corrigiu primeiro (sentinela na leitura, ERP #4090). O app passou a se
proteger sozinho:

1. sem `membro.membroId` o aviso nem consulta o servidor;
2. `sem_cadastro: true` na leitura esconde o aviso;
3. se salvar falha, aparece "Agora não", que fecha sem gravar (pergunta de novo na
   próxima abertura).

**Regra para todo `<Modal>` novo:** tem de existir um caminho de saída que não dependa
de a chamada ao servidor dar certo, e `onRequestClose` não conta (é só Android). Aviso
que grava em cadastro só é montado quando o cadastro existe.

Testes: `test/consentWhatsAppPopup.test.ts` (6 casos) e 3 mutantes em
`scripts/mutantes.mjs`. Não conferido em aparelho.

## LETRA GRANDE · 2ª varredura com a largura real da Gotham (11/12/2026)

Relato: na aba Servir, "Disponibilidade" passava da sub-aba (#376). Varredura de
`app/` e `components/` medindo cada rótulo com as larguras reais da fonte
(Gotham em `assets/fonts`, lidas com fontTools), no pior caso: tela de 360dp e
letra a 1,3x (`TETO_FONTE`). A Gotham é mais larga que a estimativa de 0,6 x
tamanho por letra; medir pela fonte de verdade.

Regras que saíram dela:
- **Palavra única em coluna fixa** (abas `flex: 1`, blocos de número, botões
  lado a lado) não quebra em espaço: `numberOfLines={2}` não ajuda. Usar
  `numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6..0.75}`.
- **Texto em linha com ícone/botão** precisa de `flexShrink: 1` (e
  `textAlign: "center"` em botão), senão empurra o vizinho para fora do cartão.
- **Caixa de largura fixa com número** (`width: 26`) vira `minWidth`.
- Quando nem encolhendo cabe ("Capítulos" ao lado de dois seletores), o rótulo
  vai para a linha de cima (`flexWrap` + `flexBasis: "100%"`).

Corrigidos: Notificações (abas), Next e Batismo (abas e números do topo),
visitantes por culto, biometria, telefone do cadastro (o campo desce de linha),
áudio com falha no chat, título da Home, escala do supervisor (selos empurravam
o X), ferramentas das fotos do batismo, Configurações avançadas, leitura nova,
Devocional, Generosidade, certificados do Kids, Bíblia, convite da leitura,
Inscrições, Liturgia, pasta de conteúdo, Fale conosco, planos e visita do grupo.
Não conferido em aparelho.
