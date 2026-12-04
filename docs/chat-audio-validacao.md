# Chat: gravar segurando e ouvir antes de enviar — 03/12/2026

Segurar o microfone inicia a gravação. Soltar encerra e abre a prévia; nunca
envia automaticamente. A barra de gravação ocupa o compositor, com duração e
orientação curta. A prévia ocupa a largura do chat e oferece ouvir/pausar,
progresso, duração, descartar, gravar novamente e enviar/reenviar.

Com leitor de tela, a ativação funciona por dois toques separados (iniciar e
parar), sem exigir segurar. A permissão do microfone continua obrigatória.
Soltar durante permissão/preparo não inicia uma gravação tardia. Sair da tela,
desmontar, bloquear o compositor ou colocar o app em segundo plano cancela a
captura. Limite de 120 segundos e 1 MB preservado. Arquivo em upload só é
apagado após concluir o transporte. A prévia pausa ao perder foco ou enviar.

## Verificado automaticamente

- 51 testes relacionados ao gravador, prévia, áudio, ciclo do chat e abertura
  por notificação, com no máximo quatro workers.
- TypeScript e verificação das traduções.
- Bundle da tela isolada carregou no simulador iOS com `expo-audio` existente.
  A tela isolada não usa login, banco nem envio real.

## Validação em aparelho pendente

Conferir em build de teste no iPhone e Android: segurar/soltar, permissão na
primeira gravação, ouvir som real, pausar, repetir, descartar, gravar novamente,
enviar para serviço de teste, falha/reenvio, saída da tela, segundo plano e
leitor de tela. Conferir também toque fora/arrasto do botão, teclado, tamanhos
de fonte e tema escuro. Testes de componentes não comprovam áudio físico.

Não houve OTA nem alteração no aplicativo instalado. O simulador iniciou a
tela, mas a ferramenta de controle da janela não conseguiu capturá-la; os
gestos e a reprodução não foram declarados validados em aparelho.

Em 03/12/2026, após ser informado de que essa validação permanecia pendente,
Matheus autorizou expressamente a publicação da OTA do gravador. A autorização
não constitui evidência de teste em aparelho. A publicação continua sujeita
ao portão automatizado, à compatibilidade de runtime e à origem limpa na main.
