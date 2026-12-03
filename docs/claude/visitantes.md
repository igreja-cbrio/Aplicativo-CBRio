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
