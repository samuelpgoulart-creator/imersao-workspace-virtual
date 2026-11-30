# SmartPlace — Etapa A: correções para o piloto

Entrega de 30/11/2026. Base: `4d3086e0888e11720870bdd958c2f3709922e125` do repositório `samuelpgoulart-creator/imersao-workspace-virtual`. Alterações preparadas na branch local `fix/smartplace-pilot-a`.

## Resultado

- Estações abrem em janela visível, com título, botão de fechar e Escape, inclusive quando o foco está num campo de texto. Ao fechar, as teclas pendentes são limpas e o foco volta ao mapa ou ao botão no Modo Direto. E e Espaço não abrem estações durante digitação ou repetição de tecla.
- O escritório ocupa a altura disponível, com rolagem interna no Modo Direto. Cabeçalho, mapa e painéis deixam de gerar uma longa área vazia abaixo do conteúdo. Outras rotas não recebem bloqueio global de rolagem.
- A prévia e a chamada podem ocupar a área útil da janela. Voltar ao escritório, ampliar novamente ou pressionar Escape não recria a conexão LiveKit nem solicita outro token. Os controles de mídia continuam no painel; o compartilhamento de tela ocupa a largura da grade. As colunas se ajustam à largura do próprio painel.
- A sala inicial acompanha uma área válida da planta. Fora das salas permitidas, é necessário selecionar uma sala. Selecionar a sala ou abrir a prévia não move o avatar. A chegada visual ocorre apenas após autorização do servidor e conexão de mídia bem-sucedida. A cabine 1 tem mapeamento explícito na Sede; destinos desconhecidos não recebem uma chegada inventada. A câmera recentraliza. Sair libera os dispositivos e mantém a posição do avatar.
- A troca de planta fica desativada durante a prévia ou chamada, com explicação visível. Posição e planta continuam sem conceder acesso a chamadas.
- Cadeiras com assento, encosto e pés foram associadas às mesas. A planta Essencial tem 12 assentos, incluindo um banco para a bancada XR; a Sede tem 76, incluindo os 48 postos existentes, diretoria, recepção, reunião, refeitório, cabines e bancos maker. Encostos voltados para o lado oposto à mesa, colisões e passagens verificadas. Não foi criada interação para sentar. Mesas baixas do lounge continuam associadas aos sofás.
- O editor respeita a suspensão do 3D: no Modo Direto usa a prévia SVG, sem iniciar outro Canvas. As opções, paletas e gravação existente do avatar foram preservadas.
- Chamada aparece antes das listas longas; botões Espaço, Pessoas e Chat organizam as ferramentas do Modo Direto. O chat mantém seu componente montado ao alternar ferramentas.

## Verificações executadas

- `npm test`: **82 testes passaram, em 16 arquivos**, incluindo os 67 existentes e 15 novos casos.
- `npx tsc --noEmit`: passou, sem erros.
- `npm run build`: passou. Avisos de dependências/deprecações existentes não impediram a compilação.
- `git diff --check`: sem erros de espaços/conflitos.
- Navegador Chromium local com os componentes reais do escritório e a cena WebGL. Autenticação, respostas do backend, agente, chat e LiveKit foram substituídos por dados simulados apenas no ambiente de verificação, fora do código entregue.
- Conferidas a cena com cadeiras, a janela de chamada ampliada, o fechamento da estação e a prévia SVG sem Canvas no Modo Direto.
- Resoluções verificadas: 1366×768, 1920×1080, 390×844, 1366×480 e 960×540. A largura/altura do documento coincidiram com a janela, sem rolagem externa vazia, nos modos com 3D e Direto nas resoluções exercitadas.
- A simulação confirmou que escolher a sala de Samuel a partir da recepção não move o avatar antes de conectar; após conectar, a área muda para Samuel.

Os testes de chamadas usam um SDK simulado: não comprovam conectividade de mídia na infraestrutura real. A checagem de viewport reduzido não substitui homologação em celulares físicos ou de todos os níveis de zoom do navegador.

## Roteiro de homologação — Samuel e Gabriel

1. Entrar em duas contas distintas na mesma organização, em navegadores/dispositivos separados. Confirmar os dois nomes em Pessoas.
2. Samuel: aproximar-se de uma estação e pressionar E. Fechar com Escape; confirmar que WASD volta a funcionar. Abrir o agente, digitar no briefing e usar Escape. Repetir pelo botão Abrir no Modo Direto.
3. Samuel: permanecer na recepção, escolher Reunião e preparar a chamada. Confirmar que o avatar ainda está na recepção. Entrar: somente após a conexão deve chegar à sala e recentralizar a câmera. Gabriel entra na mesma sala.
4. Confirmar que ambos iniciam com microfone e câmera desligados. Ativar com consentimento e conferir áudio/vídeo nos dois sentidos, sem eco excessivo.
5. Ampliar e voltar ao escritório várias vezes. Confirmar que o áudio segue sem nova entrada, que não há participante duplicado e que a chamada mantém os dispositivos escolhidos. Compartilhar tela e verificar leitura do conteúdo pelo outro participante.
6. Testar saída, reconexão após interrupção breve de rede e remoção/revogação conforme as permissões existentes. Confirmar a liberação da câmera/microfone ao sair.
7. Conferir mesas, cadeiras, portas e circulação nas plantas Essencial e Sede Empresarial. No Modo Direto, abrir Editar avatar, salvar uma alteração, recarregar e confirmar a aparência no segundo usuário; Cancelar deve descartar o rascunho.
8. Repetir rolagem em notebook/celular real e com zoom do navegador. Validar também uma aula para confirmar o comportamento existente do ensino.

**Pendente:** homologação autenticada com duas pessoas, mídia real, presença/avatar/chat entre contas, dispositivos físicos e zoom do navegador. Não foram realizados testes de carga ou homologação de capacidade de auditório.

## Limites da entrega

Somente Etapa A. Não inclui remodelagem em realismo estilizado (Etapas B/C), novos modelos de escritório, animação de caminhada, integração Meet, migração da IA, mudanças de preço, permissões, banco, migrations ou segredos. A cobrança e o gateway de IA existentes foram preservados.

Nenhuma tarefa foi enviada ao agente Lovable. Não houve publicação, merge ou mudança no ambiente de produção.

## Integração e revisão

A autorização do GitHub foi liberada após a validação local. Destino das alterações: branch `fix/smartplace-pilot-a`, para revisão contra `main`.

O pacote `SmartPlace_Etapa_A.zip` entregue anteriormente preserva uma cópia das alterações sobre o commit-base, com instruções de aplicação. O relatório do pacote registra a situação de acesso no momento em que foi criado; esta versão do repositório substitui esse registro de bloqueio.

Revisar o diff e realizar a homologação com Samuel e Gabriel antes de integrar ou publicar. Não há merge, publicação automática nem avanço para as Etapas B/C nesta entrega.
