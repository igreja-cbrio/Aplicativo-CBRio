# Visitantes · entrega e gestão da equipe (2026-12-03)

- Menu → Participar → Visitantes aparece somente após `/voluntarios/visitantes/me`
  confirmar a autorização da conta atual. A gaveta revalida em cada abertura e
  ao voltar do segundo plano; carregamento, erro e troca de conta escondem o item.
- Usa a sessão existente da membresia. Não cria conta ERP, cargo, vínculo de
  pessoa ou permissões gerais. Backend usa `vis_entrega_acessos` por Auth UID.
- Renata, Matheus e Marcos Paulo foram autorizados como gestores nas respectivas
  contas da membresia. Nomes/e-mails não são regras no aplicativo.
- Operador consulta código de seis caracteres e confirma entrega. Gestor também
  busca uma conta pelo e-mail exato, confirma nome/conta e concede ou retira a
  autorização de operador. Gestor não promove nem remove outro gestor.
- Servidor revalida perfil e concessão na transação da baixa/gestão; APIs de
  consulta retornam somente os dados necessários. Revogar preserva a conta do app.
- Código editado limpa resultado. Confirmação usa o código consultado; trava
  imediata impede toque duplo. Timeout/resposta incerta exige nova consulta;
  não repetir escrita automaticamente. Duplicidade não vira mensagem de sucesso.
- Mudança de conta/acesso e saída da tela cancelam confirmações pendentes,
  invalidam respostas antigas e liberam a verificação de acesso.
- Tela usa Typography, paleta, TecladoSeguro, Dialogo e DockContent existentes.
  Nenhuma dependência nativa nova; runtime permanece 1.0.0.
- Testes relacionados: `visitantesAcesso`, `visitantesTela`, `appNavigation`,
  `dialogoDaCasa` e `dialogoCancelamento`.
  Para publicar, validar também os componentes no iPhone/Android com serviço
  isolado e dados fictícios. Nunca baixar canecas reais para testar.

## QR code do visitante + caneca POR CULTO (2026-12-07)

Pedido do Marcos: o visitante mostra um QR no balcão; o voluntário lê pelo app e a entrega já fica registrada. E, no app, ver por culto quantos vieram, quantos pegaram a caneca e quantos faltam, para marcar a entrega pelo nome.

- Abas da tela: Entrega · Por culto · Equipe (só gestor). "Por culto" aparece para todo voluntário autorizado.
- **Ler QR code** (Entrega e Por culto): `components/visitantes/LeitorQrVisitante.tsx`. Lido o QR, a entrega é registrada NA HORA (`/voucher/:codigo/resgatar`), sem segundo toque. Código já usado = 409, a tela diz "já foi usado", nunca "entrega confirmada".
- O QR traz o link `.../voluntarios/visitantes?codigo=XXXXXX` (ou o código puro). Leitura em `lib/visitantesCulto.ts` → `codigoDoQr`, gêmea do ERP (`backend/utils/visitanteEntregaCulto.js`), mesmo vetor de casos.
- **Por culto**: `components/visitantes/PainelCultoVisitantes.tsx` lê `GET /voluntarios/visitantes/culto?dia=` (hoje BRT, `lib/dataBRT`). Números e lista vêm prontos do ERP; atualiza a cada minuto. Botão "Entregou" pede confirmação com o nome. Erro não vira lista vazia.
- ⚠️⚠️ **`expo-camera` é módulo NATIVO novo** (dependência + plugin no app.json, mesmo texto de câmera/microfone do image-picker, cobrado em `permissoesLoja.test.ts`). Lido com `requireOptionalNativeModule('ExpoCamera')` + `require` dentro da guarda. No binário da loja anterior (iOS 54 / vc 17) o leitor diz "atualize o aplicativo"; o código e a busca por nome continuam valendo. **A câmera só funciona depois do próximo build de loja**, e a catraca do `npm run ota` passa a acusar mudança nativa pendente até o ledger registrar esse build.

## Leitor de QR fechava sozinho na pergunta de permissão (2026-12-17)

Relato do Marcos (Android): tocar em "Ler QR code" abria o leitor e ele fechava em seguida.

- Causa: `lib/useAcessoVisitantes.ts` apagava o acesso a cada saída do primeiro plano. A pergunta de permissão da câmera tira o app do primeiro plano; sem acesso a tela era desmontada e o efeito de limpeza fazia `setLeitor(false)`. Acontecia na 1ª vez de cada pessoa (e em ligação ou barra de notificações com o leitor aberto).
- Correção: sair do primeiro plano só invalida a resposta em andamento. Na volta o acesso é reconferido em silêncio, mantendo o que já estava verificado; se o servidor negar ou a conferência falhar, o acesso cai e a tela fecha como antes.
- ⚠️ Não voltar a apagar o acesso no `else` do `AppState`: o leitor volta a fechar. Cobrado em `test/visitantesAcesso.test.ts`.
- Vale também para o item Visitantes do menu (mesmo hook): ele não pisca mais ao voltar do segundo plano.
