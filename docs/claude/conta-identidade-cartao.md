# conta · identidade · cartao · conhecimento operacional do app

Movido **na íntegra** do `CLAUDE.md` em 2026-10-01 (o arquivo tinha 268 KB e era carregado em toda chamada). Referência VIVA: leia o índice e a seção do assunto antes de mexer. Seção nova entra no FIM deste arquivo, datada, com uma linha a mais no índice.

**Escopo:** Conta e identidade: autenticação, cartão (Wallet), entrada de pessoa sob o Contrato de porta.

## Índice de seções

- ⚠️⚠️ CARTÃO · o Android via "Add to Apple Wallet" (2026-08-14)
- Módulo 1 — Autenticação (detalhes)
- ⚠️ App · entrada de PESSOA sob o Contrato de porta (2026-08-04)
- Recuperação com confirmação do e-mail (2026-10-26)
- ⚠️⚠️ ENTRADA · Fase 1: recusa que viaja, login em português, telemetria da porta (2026-11-26)
- ⚠️⚠️ ENTRADA · Fase 3: telas (Primeiro acesso, esqueci a senha sem conta, regra da senha) (2026-11-27)
- ⚠️⚠️ ENTRADA · Fase 3: aviso "confirme seu nascimento" por cima da Home (2026-11-27)
- ⚠️⚠️ ENTRADA · Fase 3: abandono do formulário de cadastro por campo (2026-11-27)
- ⚠️⚠️ ENTRADA · Fase 5: barra de força da senha e consulta de senha vazada (2026-12-02)
- ⚠️⚠️ ENTRADA · Fase 5: Google e Apple em um fluxo só (2026-12-02)
- ⚠️⚠️ REDEFINIR SENHA no iPhone: o link chegava antes da tela · Trocar senha no Perfil (2026-12-03)
- ⚠️⚠️ CÓDIGO que não chega no WhatsApp · e-mail e idade antes de criar a conta (2026-12-31)

---

## ⚠️⚠️ CARTÃO · o Android via "Add to Apple Wallet" (2026-08-14)

Pergunta do Matheus: *"o cartão de membro no Android tem a opção de adicionar à
wallet do Google?"*. Não tinha — e o que havia era pior que a ausência.

`cartoes.tsx` renderizava o `AddToWalletButton` **sem checar plataforma**. No
Android o botão dizia literalmente **"Add to Apple Wallet"** (o fallback
estilizado, porque o módulo nativo da Apple não existe lá) e o toque caía no
ramo `Platform.OS !== "ios"` do `lib/wallet.ts`: gravava o `.pkpass` no cache e
abria o **compartilhar** do sistema. **`.pkpass` é formato da Apple — o Google
Wallet não o abre.** Beco sem saída, com o nome da carteira de outra plataforma.

⚠️⚠️ **E o backend já tinha a porta certa há tempo, sem chamador no app:**
`POST /api/public/membresia/wallet/google` (`backend/routes/publicMembresia.js`)
devolve o link assinado `pay.google.com/gp/v/save/<jwt>` e recebe **o mesmo par
CPF + data de nascimento** que o caminho da Apple. Medido em 14/08: o endpoint
responde `400 CPF invalido` a um corpo inválido — ou seja, passa da checagem que
devolveria `503 Google Wallet não configurado`, então **issuer, conta de serviço
e chave estão configurados em produção**. A página pública de cartão do ERP
(`MemberWalletPass.tsx`) já usa esse mesmo caminho.

- **`lib/carteira.ts`** (pura, no portão, com mutante): `carteiraDe(os)` —
  ios→apple, android→google, resto→`null` (plataforma sem carteira não ganha
  botão) — e `motivoFalhaCarteira(status)`. ⚠️ **503 é da IGREJA, não do cadastro
  da pessoa**: mandar alguém conferir o próprio CPF por causa de credencial que
  falta no servidor é fazê-la procurar erro onde não há.
- **`adicionarCartaoNaCarteira`** (`lib/wallet.ts`) é a porta única da tela.
- ⚠️ **Sai por OTA**: o passe do Google é criado pelo SERVIDOR e entregue como
  link — o app só abre. Nenhum módulo nativo no caminho (ao contrário da Apple,
  que precisa do PassKit compilado).
- ⚠️ **`Linking.openURL`, não navegador in-app**: o Android entrega o link ao app
  da Carteira quando ele está instalado; num navegador embutido a pessoa salvaria
  o passe numa sessão que não é a do aparelho dela.
- ⚠️ O link tem ~1.6 mil caracteres (medido montando o mesmo `genericObject`),
  dentro do limite prático do save link. Se o passe ganhar campos, conferir de
  novo — acima de ~1,8 mil o Google recusa a URL.
- ⏳ **O que só o teste real responde**: se o emissor no Google Console está
  aprovado para PRODUÇÃO ou ainda em modo demo (em demo o passe salva, com aviso
  de demonstração, e só pra quem está na lista de testadores).

## Módulo 1 — Autenticação (detalhes)

Métodos em `contexts/AuthContext.tsx`:

- `signIn(email, password, remember)` — login e-mail/senha; `remember` controla
  a persistência da sessão (storage híbrido).
- `signUp(email, password, profile)` — **cadastro atual** (e-mail/senha). O
  `profile` traz **nome completo, CPF, data de nascimento e telefone** (todos
  obrigatórios), que vão p/ os metadados e caem na tabela `profiles`. O cadastro
  usa `PhoneInput` (seletor de país com bandeira + DDI) e máscaras de CPF/data
  (`lib/validators.ts`). Retorna `needsEmailConfirmation`.
- `signUpWithPhone` / `verifyPhoneOtp` / `resendPhoneOtp` — fluxo de **SMS (OTP)**,
  pronto no código mas **desativado por enquanto** (Twilio não entrega SMS p/ BR
  sem remetente registrado na Anatel). A tela `verificar-telefone` (com o
  `CodeInput` animado) fica guardada para quando o SMS for religado.
- `signInWithGoogle()` — OAuth via Supabase + `expo-web-browser`.
- `signInWithApple()` — `expo-apple-authentication` + `signInWithIdToken` (iOS).
- `resetPassword(email)` — envia link de recuperação com
  `redirectTo: "cbrio://redefinir-senha"` (⚠️ sem isso o link cai na
  site_url do projeto, que é o sistema interno). A tela
  `(auth)/redefinir-senha.tsx` processa o deep link (tokens no fragmento →
  `setSession`) e mostra o form de nova senha; o guard do `_layout` tem
  exceção pra não expulsar dessa tela quando a sessão chega. O scheme
  `cbrio://**` está na allowlist do Auth (config aplicada 12/06).
- `updatePassword(novaSenha)` — `supabase.auth.updateUser({ password })`. Exposto
  ao usuário logado em **Configurações → Segurança → Trocar senha** (tela
  `app/(app)/(principal)/trocar-senha.tsx`, também pelo Perfil desde 03/12/2026): confirma a senha atual via `signInWithPassword`
  (re-auth do mesmo usuário, não derruba a sessão) antes de aplicar a nova.
- Troca de e-mail de login: no perfil, `updateUser({ email }, { emailRedirectTo:
  "cbrio://perfil" })` — confirmação chega no novo e-mail.
- `signOut()`.

"Lembrar de mim": `lib/supabase.ts` usa um **storage híbrido** — quando ligado,
a sessão é gravada no `AsyncStorage` (persiste após fechar o app); quando
desligado, fica só em memória (some ao reiniciar o app).

**⚠️ Auto-refresh do token (anti-regressão · 2026-06-17):** o backend Express
(`cbrio.org/api`) valida o JWT via `supabase.auth.getUser(token)` — um
`access_token` vencido vira **401 "Token inválido"**. Sintoma clássico: telas
que batem no backend (Kids, Avisos/Mural, Meu grupo, Pregações, inscrições)
quebram com "Token inválido"/lista vazia, **enquanto** as que usam o supabase
direto (perfil, cartão, devocional) seguem OK — porque o supabase-js renova o
token nas próprias chamadas, mas o `authHeaders()` pegava o token armazenado
(expirado). Dois mecanismos garantem token válido: (1) **AppState wiring** em
`lib/supabase.ts` (`startAutoRefresh`/`stopAutoRefresh` no ciclo ativo/
background — padrão Supabase p/ RN, sem ele o timer não roda confiável em
background); (2) **refresh proativo** em `lib/api.ts` `authHeaders()` (se o
token expira em <60s, chama `refreshSession()` antes de montar o header).
NÃO remover nenhum dos dois.

**Desbloqueio por biometria (Face ID / Touch ID):** `expo-local-authentication`.
`lib/biometria.ts` expõe `biometriaSuportada`, `rotuloBiometria`,
`autenticarBiometria`, e a preferência `biometriaAtiva`/`definirBiometriaAtiva`
(flag em AsyncStorage `cbrio:biometria_unlock`). O gate fica no `RootNavigator`
(`app/_layout.tsx`): se há sessão salva + opção ligada, renderiza
`BiometriaLock` **uma vez por abertura do app** (não a cada background — é
desbloqueio rápido no lugar da senha, não trava de privacidade). A opção é
ligada em **Configurações → Segurança** (só aparece se o aparelho tem
biometria cadastrada; pede a biometria pra confirmar antes de ativar). A flag
é limpa no `signOut` (cada conta reativa). `NSFaceIDUsageDescription` no
`app.json`. A sessão em si NÃO passa pela biometria — ela só é o porteiro.

### ⚠️ Configuração do Supabase

**Banco unificado:** o app usa o **mesmo projeto Supabase do `SISTEMA_INTEGRADO_CBRIO`**
(`https://hhntwfawfnxvuobhdfkb.supabase.co`) — definido no `.env` local. O sistema
é o dono dos dados; o app alimenta ele direto. **NÃO** rodar `supabase/profiles.sql`
nesse projeto (substituiria o trigger do sistema).

Schema relevante do sistema:
- `profiles` (1:1 com `auth.users.id`): `name, email, telefone, avatar_url, role,
  membro_id, is_membro_only`. `role` só aceita `assistente|admin|diretor` — **membro
  = role 'assistente' + is_membro_only = true**.
- `mem_membros`: ficha do membro (`nome, cpf, email, telefone, data_nascimento,
  status, foto_url, voluntario, ...`); `status` ∈ visitante/frequentador/membro/...
- `mem_qrcodes` (`token, cpf`): base do **cartão** (membresia/voluntariado) p/ Wallet.
- `profiles.membro_id → mem_membros.id` é o vínculo usuário↔membro.

**Cadastro de membro:** trigger `on_auth_user_created → handle_new_user()` cria
`profiles` + `mem_membros` (status `visitante`, `is_membro_only`) a partir dos
metadados do signup (`nome, cpf, telefone, data_nascimento`). Versão aplicada em
[`supabase/handle_new_user_membro.sql`](./supabase/handle_new_user_membro.sql).

**Vínculo do membro:** o perfil chama a função `app_salvar_membro(cpf,nome,telefone,email,nascimento)`
(`SECURITY DEFINER`, em `supabase/app_salvar_membro.sql`) que **cruza por CPF, telefone OU
nome**, cria o membro se for novo, atualiza os dados (contornando o RLS com segurança) e
vincula `profiles.membro_id`. Resolve o caso de contas antigas e o save de nascimento.

**Foto de perfil:** bucket `avatars` (Storage) neste projeto + `supabase/storage.sql`.

**Foto de capa dos grupos:** bucket `grupos` (Storage) + `supabase/storage_grupos.sql`.
Path: `grupos/{grupo_id}.{ext}`. Leitura pública; upload/replace só para
admin/diretor (via `profiles.role`) ou líder do grupo (via
`mem_grupos.lider_id`, se a coluna existir — função SQL degrada gracefully).
No app: `lib/useAdminGrupo.ts` gera o flag isAdmin, e `app/(app)/grupo-editar.tsx`
é a tela protegida.

**⚠️ Temporada + grupos de INSCRIÇÃO vêm do backend (2026-08-04):**
`lib/temporadaGrupos.ts` lê `GET /public/grupos/app-inscricao` (sem auth) e
devolve `{ aberta, titulo, grupos[] }` — a MESMA régua do formulário público do
site (grupo ativo, aceitando inscrições, não fechado/pausado, temporada aberta
ou `sempre_aberto`). Consumidores: `inscricao-grupos.tsx` (lista + gate) e
`grupo-detalhe.tsx` (gate do botão "Quero participar"). **NUNCA voltar a ler**
a tabela `app_grupos_temporada` (paralela e órfã — dizia "fechada" com a
temporada aberta; item 1 da auditoria de 03/08) nem `mem_grupos` cru pra lista
de inscrição (perde as travas de grupo fechado/pausado). Falha de rede ⇒
`aberta:false` (fail-closed). `dia_semana`: 0 = domingo (0 é falsy — comparar
com `!= null`).

**Recusa do líder DEVOLVE pra triagem (2026-08-04 · item 2 da auditoria):** o
`POST /app/grupos/pedidos/:id/rejeitar` do backend agora grava `devolvido`
(a equipe de grupos realoca a pessoa) e **não notifica** o inscrito — a pessoa
não sai da fila da coordenação nem recebe recusa. Os modais de recusa
(`grupo-membros.tsx` / `grupo-inscricoes.tsx`) explicam isso ao líder. O
código morto `meusGrupos()` de `lib/grupos.ts` (apontava pro endpoint
`/grupos/meu`, sem chamador) foi removido — o caminho vivo é
`listarMeusGruposLider` (`/app/grupos/meus`).

> Os arquivos `supabase/profiles.sql` e a config antiga referem-se ao projeto
> inicial do app (`otzemqmlprwhtvfxbvkj`), antes da unificação.

## ⚠️ App · entrada de PESSOA sob o Contrato de porta (2026-08-04)

Decisão do Marcos: os LÍDERES de grupo são os primeiros a usar o app, e é a
chance de fechar o cadastro de quem falta — então **entrar no app exige
cadastro de gente**, com caminho rápido por CPF pra quem já está na base.
Motivo: o gatilho de `auth.users` (que roda no signup) cria `mem_membros`
**sem passar pelo matcher e sem exigir campo** — medido em prod: 21 cadastros
assim, 13 com nome = prefixo do e-mail, 1 duplicata de pessoa real; 26 das 43
contas do app apontavam pra cadastro sem CPF.

- **`app/(app)/completar-cadastro.tsx`** · 2 caminhos: **rápido** (CPF → código
  no WhatsApp → confirma) e **completo** (nome, telefone, nascimento; CPF
  opcional). Backend: `POST /app/identidade/{por-cpf,confirmar,completar}` +
  `GET /app/identidade/status` (helpers em `lib/api.ts`).
- **`components/auth/CadastroGate.tsx`** (montado no `(app)/_layout.tsx`):
  redireciona pra tela quando o servidor RESPONDE que falta algo. ⚠️ Falha de
  rede/endpoint **não** bloqueia o app (preso na tela sem internet é pior que
  dado incompleto) e o gate **não** esconde a UI — só navega.
- ⚠️⚠️ **O gate RECONFERE com o servidor antes de rebater (05/08/2026 · não
  regredir).** `incompleto` é estado LOCAL e **nada o limpava**: quem terminava
  o cadastro era mandado pra `/` pelo `concluir()`, o efeito disparava com
  `incompleto` ainda `true` e devolvia a pessoa pra tela — **pra sempre**, até
  fechar e reabrir o app. Medido: o Matheus tentou 2×, a Joana Botafogo **3× em
  dois minutos**, os dois com `profiles.membro_id` preenchido e a ficha completa
  no banco. Agora cada tentativa de sair chama `statusIdentidade()` e só volta se
  o servidor CONFIRMAR que ainda falta; segue **fail-closed** (erro de rede
  mantém o bloqueio de quem já sabemos estar incompleto) e o GET extra só
  acontece com a ficha aberta.
  ⚠️⚠️ **Eram DUAS causas independentes.** A outra é do SERVIDOR: `res.json` do
  Express gera **ETag** e não manda `Cache-Control`, o cache HTTP do RN
  (NSURLSession/OkHttp) revalidava com `If-None-Match`, o Express respondia
  **304 sem corpo** e a camada nativa entregava ao JS a resposta ANTIGA, com
  `completo: false` — **124 de 251** respostas de `/api/app/*` em 6h eram 304.
  Corrigido em `backend/routes/app.js` (PR #2313 do SISTEMA). **Sem as duas, o
  loop volta.**
  ⚠️ Descartado de propósito: `cache: "no-store"` no `apiGet`. O `fetch` do
  React Native é o polyfill `whatwg-fetch` sobre `XMLHttpRequest` e **ignora a
  opção `cache`** — seria decoração que se lê como proteção. Quem resolve é o
  servidor não emitir validador.
- ⚠️ **CPF IDENTIFICA, NÃO AUTENTICA** (lei registrada no CLAUDE.md do
  sistema): o código vai pro telefone JÁ CADASTRADO, nunca pra um número
  digitado na hora — o cadastro dá acesso a grupo, filhos no Kids e histórico
  de contribuição. A tela mostra nome/telefone **mascarados** (vêm assim do
  servidor); não "melhorar" isso exibindo o dado completo.
- ⚠️ Régua do incompleto: nome de gente + telefone + nascimento. **CPF é
  recomendado, não obrigatório** — ninguém fica fora do app por não ter o
  documento em mãos.
- ⚠️ Sem o template de AUTENTICAÇÃO na Meta (`WHATSAPP_TEMPLATE_APP_CODIGO` no
  Vercel) o caminho rápido se declara indisponível e a tela cai no formulário.
- ⚠️ `perfil.tsx` ainda salva por `app_salvar_membro` (RPC antiga que cruza por
  CPF/telefone/**nome**) — porta velha, fora do contrato. Migrar pro
  `/app/identidade/completar` num próximo passo.

## Recuperação com confirmação do e-mail (2026-10-26)
Após o pedido por CPF, “Não recebeu o link?” abre a confirmação do email da
conta, preservando o CPF e permitindo corrigir o endereço. O app não lista
contas vinculadas e não escolhe um destino automaticamente. Envia o seletor
`email` opcional ao endpoint já existente; o servidor é quem exige vínculo
canônico único e envia para Auth.email. Publicar o backend compatível antes
deste cliente, pois o antigo ignoraria o novo campo. Limites de envio mantidos.

## ⚠️⚠️ ENTRADA · Fase 1: recusa que viaja, login em português, telemetria da porta (2026-11-26)

Medido no lançamento (25-26/11): 48 pessoas não entraram. O que era do app:

- **Nome completo antes do signUp** (`lib/nomeCompleto.ts`, régua gêmea de
  `validarCamposPadrao` + `temAbreviacaoNome` do ERP): 2 palavras, 5 letras, sem
  inicial abreviada. Antes a conta era criada e o servidor recusava a ficha depois.
- **A recusa do servidor viaja** (`lib/recusaCadastro.ts`): o `catch` do
  `cadastro.tsx` só fazia `console.warn` e 7 de 84 contas caíram na tela de CPF sem
  explicação. A tela já está desmontando quando a recusa chega, então ela fica em
  memória (2 min, lida uma vez) e o `completar-cadastro.tsx` abre direto no
  formulário com o motivo no aviso. ⚠️ Só resposta 4xx com corpo é recusa; rede e
  5xx não guardam nada. ⚠️ Não guarda o que a pessoa digitou (ela redigita).
- **Login em português** (`mensagemErroLogin` em `lib/erroAuth.ts`): 72 tentativas
  de senha no lançamento viam "Invalid login credentials". Mensagem própria do
  `AuthContext` nasce por `erroProprio(...)` e é a única que vai à tela como está;
  texto do provedor (Google `error_description`) nunca vai. Cancelar a janela da
  Apple não mostra erro.
- **Telemetria da porta** (`trackEventoJa`: enfileira e envia na hora, porque quem é
  recusado costuma fechar o app): `login_recusado` (`label` = senha/google/apple,
  `reason` = enum de `motivoErroLogin`), `senha_fraca`, `cadastro_recusado`
  (`reason` = código do servidor ou do Supabase, `label` = campo ou `signup`) e
  `ficha_recusada`. ⚠️ Nunca a mensagem crua (pode ter e-mail).
- **`notif_tap_sem_destino` falso no Android**: resposta sem identificador e sem data
  (toda partida a frio devolve uma) sai antes de contar. Eram 83 em um dia.

Do lado do servidor (ERP #3968): trava de nascimento com cadastro marcado, mesmo
código reenviado ao pedir de novo, `semConta` no esqueci a senha, e
`nascimento_suspeito` no `/identidade/status`. ⏳ **Fase 3 (telas)** usa isso:
"Primeiro acesso" como botão principal, esqueci a senha sem conta levando ao
cadastro (`recuperar-senha.tsx` ainda ignora `semConta` e mostra `e.message` cru),
aviso de confirmar nascimento por cima da Home (`POST /app/identidade/nascimento`),
e o passo do código que sobrevive a sair do app (persistir `verificacao_id`).

Testes: `test/entradaF1.test.ts` + 5 mutantes em `scripts/mutantes.mjs`.

**Código por e-mail OU WhatsApp (27/11/2026 · decisão do Marcos).** "Já sou cadastrado" agora
consulta primeiro por onde dá para confirmar (`identidadePorCpf(cpf, { consultar: true })`,
nada é enviado) e a régua `lib/canalCodigo.ts` escolhe a tela: um canal só pede o código
direto; dois canais abrem o passo `canal` para a pessoa escolher. Quem decide os canais é
o SERVIDOR (`canais` na resposta): ele sabe se o cadastro tem e-mail, se o celular é só
daquela pessoa e se o template de autenticação do WhatsApp já foi aprovado pela Meta.
⚠️ Enquanto não for, a lista vem só com o e-mail e nada muda na tela. ⚠️ O app nunca
manda destino: só o CPF e o canal. Servidor antigo ignora o `consultar` e já devolve
`verificacao_id`; a régua trata esse caso primeiro. Teste: `test/canalCodigo.test.ts`.

## ⚠️⚠️ ENTRADA · Fase 3: telas (Primeiro acesso, esqueci a senha sem conta, regra da senha) (2026-11-27)

Medido no lançamento (25-26/11): 72 tentativas de senha no login e 1 certa; 18 CPFs
pediram "esqueci a senha" sem ter conta; 61 cadastros recusados por senha fraca.

- **Login**: "Primeiro acesso" é o primeiro elemento do cartão e o botão principal, com
  a frase "Nunca entrou no app? ..." em cima. "Entrar" virou `ghost`, embaixo dos campos
  de e-mail e senha, depois do divisor "já tenho conta". Evento `primeiro_acesso_toque`.
- **Esqueci a senha** (`recuperar-senha.tsx` + `lib/recuperarSenhaRegra.ts`): resposta
  com `semConta` leva à tela de criar conta com o CPF preenchido e um aviso em cima.
  ⚠️ O CPF viaja só em MEMÓRIA (5 min, lido uma vez): nunca em parâmetro de rota (a rota
  vai para a telemetria) nem em armazenamento. ⚠️ Quem abriu a tela por Configurações já
  está dentro do app: só vê o aviso, sem navegar (o guard devolveria da área de auth).
  O erro nunca vai cru: `mensagemErroRecuperar` (429, 400, rede, resto). Evento
  `recuperar_senha` com `reason` = `sem_conta` | `enviado` | `generico` | `limite` |
  `rede` | `erro` e `source` = `login` | `configuracoes`.
- **Regra da senha**: `Input` ganhou a prop `ajuda` (texto fixo embaixo do campo, não some
  ao digitar). Cadastro mostra a regra de 6; redefinir e trocar senha, a de 8. ⚠️ Os dois
  números são os que cada tela já cobrava; o teste amarra o texto ao número. A recusa
  por senha vazada continua sendo do Supabase (`senha_fraca`).

Teste: `test/entradaF3.test.ts`.
## ⚠️⚠️ ENTRADA · Fase 3: aviso "confirme seu nascimento" por cima da Home (2026-11-27)

Decisão do Marcos (26/11): quem JÁ está dentro do app com a data de nascimento marcada
como suspeita no cadastro da igreja não é bloqueado. A Home aparece e por cima vem o
aviso; a pessoa pode tocar "Agora não", e ele volta até ela preencher.

- **Quem decide é o servidor**: `nascimento_suspeito` (booleano) no
  `GET /app/identidade/status`, só para ficha já confirmada. O `CadastroGate` já faz esse
  GET; ele entrega a marca por `useNascimentoSuspeitoDe()` (o id da conta para a qual o
  servidor respondeu `true`), sem segunda chamada.
- **Componente** `components/auth/AvisoNascimento.tsx`, montado UMA vez em
  `app/(app)/_layout.tsx`, dentro do `CadastroGate`. Envia
  `POST /app/identidade/nascimento` com `{ data_nascimento: "AAAA-MM-DD" }`.
- **Régua** `lib/avisoNascimentoRegra.ts`:
  - só aparece na Home, com o app ativo, menu fechado, cadastro liberado e DEPOIS do
    convite de notificações e do tutorial (nunca dois avisos juntos);
  - "Agora não" vale 12 h e fica só em MEMÓRIA: fechar e abrir o app traz o aviso de volta;
  - a data é conferida antes de enviar: calendário real, ano a partir de 1920 e 13 anos
    feitos (mesmos limites de `conferirConfirmacaoNascimento` no ERP). ⚠️ Data que não
    existe (31/02) tem de parar no app: o servidor só confere formato e idade, e o banco
    devolveria erro 500.
- `409 nascimento_ja_confirmado` faz o aviso sumir sem erro (a marca já caiu).
- Depois de confirmar, o aviso some na hora (estado local) e o `MembroContext` recarrega.
  ⚠️ A marca do portão só é relida na próxima abertura do app.
- Telemetria `nascimento_aviso` com `reason` = `mostrado` | `agora_nao` | `confirmado` |
  código do servidor | `rede` | `erro`. Nunca a data. No servidor, a trilha é
  `app_entrada_ocorrencias` (etapa `nascimento`).

Teste: `test/avisoNascimento.test.ts`.

## ⚠️⚠️ ENTRADA · Fase 3: abandono do formulário de cadastro por campo (2026-11-27)

No lançamento (25-26/11), 13 pessoas largaram o formulário de cadastro e não havia como
saber em que campo. Agora as duas telas (`cadastro.tsx` e o passo `form` do
`completar-cadastro.tsx`) contam onde a pessoa parou.

- **Régua** `lib/abandonoCadastro.ts` (pura) + gancho `lib/useAbandonoCadastro.ts`.
- **Eventos** (tipo `acao`, sem mudança no servidor):
  - `cadastro_abandono`: `source` = `cadastro` | `completar`; `label` = último campo
    tocado (ou `nenhum`); `action` = campos tocados, na ordem, separados por vírgula;
    `reason` = `saiu` (a tela desmontou sem envio) | `pausa` (o app foi para segundo plano
    com o formulário aberto; uma por saída).
  - `cadastro_campo_invalido`: `source` + `label` = campo em que a validação da tela parou.
- ⚠️ **Só o NOME do campo** (`nome`, `cpf`, `nascimento`, `telefone`, `email`, `senha`,
  `sexo`). Nunca o valor nem o tamanho dele. O teste cobra argumento fixo.
- ⚠️ **02/12/2026 (Fase 5): o botão e o erro são etapas próprias.** Até aqui a régua só
  contava toque em campo, então quem preenchia tudo, apertava "Criar conta", levava um
  erro e saía aparecia como parado no ÚLTIMO campo da tela. Foi assim que a pergunta
  AMI/Bridge pareceu a maior perda (15 aparelhos; 14 tinham tocado em todos os campos).
  Agora `label` também pode ser `enviar` (apertou o botão), `erro_<campo>` (a validação
  da tela parou ali) ou `recusa_<motivo>` (o servidor recusou: `senha_fraca`,
  `ja_tem_conta`...). **Data de corte: retratos anteriores ao OTA desta mudança não se
  comparam com os de depois.**
- **A pergunta AMI/Bridge saiu do cadastro** (decisão do Marcos, 02/12/2026: informação
  passageira e de nicho). O app não manda mais `frequenta_area` no signup; a coluna
  `mem_membros.frequenta_area` segue alimentada pelo censo.
- ⚠️ No `cadastro.tsx` o envio é marcado ANTES do `signUp`: com a sessão criada a tela
  desmonta sozinha, e sem isso todo cadastro que deu certo contaria como abandono.
- ⚠️ **Limite**: se o sistema mata o app em segundo plano, só a `pausa` tem chance de
  chegar. Leia como "a última pausa ou saída de cada aparelho sem conta criada depois",
  não como contagem crua. `cadastro` é antes do login: sai sem `user_id`, só com
  `installation_id` e `session_id`.

Consulta (por aparelho, o último retrato do dia):

```sql
select distinct on (installation_id) installation_id, props->>'source' formulario,
       props->>'label' parou_em, props->>'action' tocou, props->>'reason' como, created_at
  from app_eventos
 where nome = 'cadastro_abandono' and created_at >= current_date - 7
 order by installation_id, created_at desc;
```

Teste: `test/abandonoCadastro.test.ts`.

## ⚠️⚠️ ENTRADA · Fase 5: barra de força da senha e consulta de senha vazada (2026-12-02)

De 28/11 a 02/12 o Supabase recusou 103 cadastros por senha fraca (51 aparelhos, 2 nunca
entraram). Todas as recusas são da proteção de senha vazada, que fica LIGADA. O quadro
"Como criar sua senha" (#308) dava três marcas verdes para `igreja123` e o servidor
recusava em seguida. Pedido do Marcos (02/12): barra vermelho / amarelo / verde; amarelo e
verde passam; vermelho não.

- **Régua** `lib/forcaSenha.ts` (pura). Vermelho = menor que o mínimo da tela, sem
  maiúscula, minúscula ou número, sequência de 4 ou mais (1234, abcd, `senha`, `qwerty`),
  repetição, pedaço do nome, do e-mail, do nascimento ou o CPF, ou senha vazada. Amarelo =
  cumpre a regra. Verde = cumpre e tem 10+ caracteres, ou 8+ com símbolo.
- ⚠️ **O mínimo de caracteres não mudou** (6 no cadastro, 8 em redefinir): decisão do Marcos.
- **Senha vazada** `lib/senhaVazada.ts` + `lib/useSenhaVazada.ts`: o app consulta a mesma
  base que o Supabase usa (Have I Been Pwned), pelo protocolo de k-anonimato.
  ⚠️⚠️ **A senha não sai do aparelho**: o SHA-1 é calculado aqui (`expo-crypto`, que já
  está no binário), vão na rede só os 5 primeiros caracteres do hash, com `Add-Padding`, e
  a comparação é local. ⚠️ **Falha aberta**: sem rede, demora (2,5 s) ou erro ⇒ "não sei"
  e o envio segue; o servidor continua sendo a régua final.
- **Telas**: `cadastro.tsx` e `redefinir-senha.tsx` mostram `components/auth/ForcaSenha.tsx`
  e conferem a senha ANTES de enviar. `trocar-senha.tsx` ficou de fora: nenhuma tela navega
  para ela (Configurações manda para `recuperar-senha`).
- **Texto da recusa do servidor** (`lib/erroAuth.ts`): fala em senha vazada e avisa que
  trocar ou acrescentar um número não resolve. O texto antigo mandava "misturar letras e
  números", que a pessoa já tinha feito.
- **Telemetria** (só nomes nossos, nunca a senha nem o tamanho dela):
  `senha_barrada` {`reason` = primeiro motivo, `label` = `cadastro` | `redefinir`} quando a
  tela barra antes de enviar; `senha_fraca` (recusa do servidor) agora também sai de
  redefinir, com `label: "redefinir"`.
- **Como medir**: `senha_fraca` com `label = 'signup'` deve cair para perto de zero nos
  aparelhos com o pacote novo; `senha_barrada` mostra qual regra mais barra.

```sql
select nome, props->>'label' tela, props->>'reason' motivo, count(*) vezes,
       count(distinct installation_id) aparelhos
  from app_eventos
 where nome in ('senha_barrada', 'senha_fraca') and created_at >= current_date - 7
 group by 1, 2, 3 order by 4 desc;
```

Teste: `test/forcaSenha.test.ts` (+ 4 mutantes). Não testado em aparelho.
## ⚠️⚠️ ENTRADA · Fase 5: Google e Apple em um fluxo só (2026-12-02)

Medido de 28/11 a 02/12: e-mail 162 contas, 146 liberadas (90%); Google 55 e 51 (93%);
Apple 34 e 27 (79%). Quem entra por Google ou Apple cria a conta ANTES de qualquer campo
e caía numa tela que não dizia que o login tinha dado certo, pedia para escolher entre
"Já sou cadastrado" e "É meu primeiro cadastro", e na Apple abria o nome com o pedaço do
e-mail (33 das 34 contas Apple com nome de uma palavra só). Pedido do Marcos (02/12): um
fluxo só, que passe pelos campos que precisamos e pela busca da pessoa no cadastro.

- **A tela começa pelo CPF.** O passo `escolha` deixou de existir. O servidor procura o
  CPF e a tela segue sozinha: achou → código no contato do cadastro (regra de 27/11, sem
  mudança); não achou → formulário com o CPF já preenchido. "Prefiro preencher meus dados"
  continua no passo do CPF (é a saída de quem não tem CPF, como a conta de revisão da loja).
- **O topo diz o que aconteceu**: "Falta um passo para entrar" e, no passo do CPF, "Você
  entrou com o Google (e-mail)…" ou "Você entrou com a Apple…". Na Apple o e-mail não
  aparece (pode ser o endereço oculto).
- **Nome**: régua `nomeParaPreencher` (`lib/entradaSocial.ts`). Nunca e-mail nem pedaço de
  e-mail em palavra única; prefere nome com sobrenome. O nome que a Apple entrega (só na
  PRIMEIRA autorização da conta) passa a ser gravado em `user_metadata.full_name` logo
  depois do login (`AuthContext.signInWithApple`); falhar não impede a entrada.
  ⚠️ Quem já tinha autorizado o app na Apple antes desta mudança não é corrigido: a Apple
  não manda o nome de novo.
- **Medição** (só nomes nossos):
  - `login_provedor_ok` {`label` = `google` | `apple`}: o login deu certo.
  - `identidade_passo` {`label` = `cpf` | `canal` | `codigo` | `form`, `source` = provedor}:
    cada passo que aparece na tela.
  - `identidade_saiu` {mesmas props}: tocou "Sair da conta" naquele passo.
- **Não mudou**: nada no servidor; quem já tem cadastro continua confirmando pelo código no
  contato antigo; o convite de notificações ainda pode aparecer por cima desta tela
  (segurá-lo exige mexer na ordem tutorial → convite → cadastro, que ficou fora).
- **Beco conhecido**: quem não acessa mais o contato do cadastro continua sem saída pelo
  app no passo do código. A saída segura é fila humana em Entradas, ainda não feita.

Até onde cada conta foi (último passo por conta não liberada):

```sql
select distinct on (e.user_id) e.user_id, e.props->>'source' entrou_por,
       e.props->>'label' ultimo_passo, e.nome, e.created_at
  from app_eventos e join profiles p on p.id = e.user_id
 where e.nome in ('identidade_passo', 'identidade_saiu')
   and p.app_ficha_confirmada_em is null and e.created_at >= current_date - 7
 order by e.user_id, e.created_at desc;
```

Teste: `test/entradaSocial.test.ts` (+ 2 mutantes). Não testado em aparelho.

---

## ⚠️⚠️ REDEFINIR SENHA no iPhone: o link chegava antes da tela · Trocar senha no Perfil (2026-12-03)

**Relato:** uma pessoa pediu o link de "esqueci a senha" duas vezes, tocou nos dois e
o app respondeu "Esse link expirou ou já foi usado" nas duas.

**Medido antes de mexer** (log de auth + `app_eventos`):
- O servidor aceitou os dois links (`GET /verify` → 303, login registrado) e devolveu
  a pessoa ao app. Um segundo depois o app abriu `/redefinir-senha`; cerca de 10 s
  depois ela já estava em `/recuperar-senha` de novo.
- De 26/11 a 03/12: iPhone 14 aberturas de `/redefinir-senha` em 5 aparelhos, **nenhuma**
  seguiu para `/login` (que é para onde a tela manda quando salva). Android: 6 de 14.

**Causa:** a tela lia o link com `Linking.useURL()`, que é `getInitialURL()` do React
Native mais o evento `url`. No iPhone com o app já aberto, o evento dispara ANTES de a
tela nascer e o "link inicial" é o da abertura do app, ou seja, vazio. A tela esperava
6 s e caía em "inválido".

**Conserto:** a tela pergunta também ao aparelho qual foi o último link recebido
(`Linking.getLinkingURL()`, do módulo nativo do expo-linking, que guarda o link de toda
abertura, não só da primeira). A escolha é de `escolherLinkRecuperacao` em
`lib/recoveryLink.ts`: primeiro candidato que é link de recuperação inteiro e que ainda
não trocou uma senha nesta abertura (`marcarLinkUsado`).
- ⚠️ `getLinkingURL` guarda o link enquanto o app vive. Sem `marcarLinkUsado`, reabrir
  a tela reaproveitaria uma autorização já gasta.
- ⚠️ **Não testado em aparelho.** A causa foi lida no código e bate com os tempos
  medidos, mas ninguém reproduziu num iPhone. Depois do OTA, conferir pela mesma
  consulta: abertura de `/redefinir-senha` seguida de `/login`.

**Trocar senha (tela `/trocar-senha`)** voltou a ter porta:
- **Perfil** ganhou a linha "Trocar senha" (pedido do Marcos: quem recebe senha
  provisória procura no perfil).
- **Configurações → Trocar senha** mandava para `recuperar-senha` (link por e-mail)
  desde 25/11, sem decisão registrada; voltou a abrir `/trocar-senha`.
- A tela ganhou a barra de força e a consulta de senha vazada (mesma régua de 8 do
  redefinir; telemetria com `label: "trocar"`) e o link "Não sei minha senha atual",
  que leva ao pedido por e-mail. É a saída de quem entrou com Google ou Apple.
- ⚠️ A seta de `/trocar-senha` sobe para Configurações (mapa de `lib/hierarquia.ts`),
  mesmo quando se chegou pelo Perfil.

Teste: `test/passwordRecovery.test.ts` (5 casos novos) + 2 mutantes.

## ⚠️⚠️ CÓDIGO que não chega no WhatsApp · e-mail e idade antes de criar a conta (2026-12-31)

A Meta aceita a mensagem e segundos depois avisa que não entregou (131026). O ERP
guardava esse aviso sem ler, e a tela dizia "Enviamos um código" para um número que
nunca receberia. Houve quem pedisse o código 9 vezes.

- `completar-cadastro.tsx`, no passo do código por WhatsApp, pergunta ao servidor aos
  6, 15, 30 e 60 s (`GET /app/identidade/codigo/:id/entrega`). Se não entregou, avisa e
  oferece o e-mail do cadastro. ⚠️ O e-mail só sai com o toque da pessoa.
- Servidor antigo (sem a rota): a tela fica como era.
- `cadastro.tsx` confere e-mail (`isValidEmail`) e idade mínima antes do `signUp`. O
  servidor recusava os dois depois, e sobrava conta sem cadastro.
- O registro da entrega mora no ERP: `backend/services/appCodigoEntrega.js`.
