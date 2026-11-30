# Plano de implementação por etapas

Cada etapa só é concluída com seus critérios comprovados. Testes não executados ficam como pendentes.

## Etapa 0 — Estrutura e especificação executável ✅
Shell da aplicação, tela inicial (Trabalho ativo, Ensino futuro), tokens de marca, contratos de domínio, mapa de módulos, documentação.
Aceite: projeto abre, build passa, tipos compatíveis, etapa 1 delimitada.

## Etapa 1 — Escritório local navegável e modo direto ✅ (rota /escritorio)
Escopo delimitado:
- Cena low-poly com câmera ortográfica isométrica, carregada só no cliente (React.lazy + ClientOnly).
- Template `office-v1` por dados (`LayoutTemplate`, schemaVersion 1): recepção, operação, reunião, laboratório XR, lounge; paredes baixas, obstáculos, entradas e estações. Geometrias próprias reutilizáveis, sem modelos externos.
- Escolha de nome e aparência; avatar com nome visível; status Disponível/Focado/Ausente com rótulo.
- WASD/setas relativos à câmera, movimento por delta de tempo, colisão AABB, sem mover durante digitação; zoom limitado, recentralizar, indicação de área.
- Estações dos agentes Projetos e Comercial como "Não conectado"; painéis abrem/fecham preservando a cena e devolvem o foco.
- Preferências locais sem dados sensíveis; selo "Modo local".
- Modo direto DOM: lista de áreas e estações com as mesmas interações; alternativa sem WebGL, perda de contexto, movimento reduzido, qualidade.
- Dependências novas: three, @react-three/fiber, @react-three/drei, zustand (somente se necessário).
Aceite: entrar, circular sem atravessar obstáculos, selecionar estação, mudar status, recentralizar, usar a alternativa direta; build OK; tela pequena verificada; desempenho medido em dispositivo identificado.

Entregue: template `office-v1` em src/modules/spaces/office-v1.ts; regras puras de movimento/colisão em src/modules/spaces/navigation.ts (testadas); cena em src/components/office/OfficeScene.tsx; modo direto e painéis em OfficeApp.tsx.
Medição: Chromium headless com renderização por CPU (SwiftShader, 16 núcleos), qualidade Alta: ~5 quadros/s. Não representa GPU real; medir no dispositivo de referência pela opção "Mostrar desempenho".
Limitações: sem controles de toque para andar (no celular, usar o modo direto); clique para caminhar não implementado; "Ir" do modo direto posiciona o avatar na área (acesso direto, não caminhada).

## Etapa 2 — Autenticação, isolamento entre organizações, presença e chat ✅ (código e testes de banco; teste com duas sessões reais pendente)
Entregue: login (e-mail/senha com confirmação, Google, Lovable); /organizacoes (criar, selecionar, papéis, convites com validade, remover acesso, sair de todos os dispositivos); /convite/$token; escritório exige login e organização ativa revalidada no backend a cada minuto; presença e posições no tópico privado ws:<id>:office; chat persistente paginado com envio idempotente.
Banco: profiles, workspaces, memberships, invitations (só hash do token), chat_channels, messages (FK composta canal+workspace). Mudanças privilegiadas só por funções no servidor. Testes negativos em tests/sql/README.md.
Limitações: um socket Realtime já conectado pode continuar recebendo presença/posições até reconectar após a remoção (o chat é filtrado por RLS a cada evento e o app revalida o acesso a cada 60 s); tokens de acesso já emitidos valem até expirar (cerca de 1 h) mesmo após "sair de todos os dispositivos"; identidade em presença/posição é declarada por membros autenticados da mesma organização, não assinada pelo servidor.
Lovable Cloud; tabelas base (profiles, workspaces, memberships, invitations, spaces, rooms, room_access_rules, workstations) e comunicação mínima; RLS com testes cruzados; Presence + Broadcast privados.

## Etapa 3 — Chamadas por sala e piloto interno
LiveKit com tokens do backend e permissão por sala. Implementado: token temporário (10 min), salas do layout, tela só para não-convidados, ejeção ao remover membro, prévia/dispositivos, reconexão. Roteiro do piloto em docs/pilot-etapa-3.md.

## Etapa 4 — Projetos, tarefas e primeiro agente funcional
Implementado: projetos, documentos, tarefas, Agente de Projetos com fila/lease, cota, consumo, revisão e aprovação versionada. Ver docs/agent-projects.md.

## Etapa 5A — Turmas e preparação de aulas ✅ (código e testes de banco; fluxo no navegador com contas reais pendente)
Entregue: rota /ensino; cursos, turmas (fuso IANA próprio, padrão America/Sao_Paulo), matrículas e professores por turma, aulas com horários, materiais e atividades de texto com liberação, respostas e feedback; estados draft → scheduled → open → live → ended só por função no servidor (hora do servidor); sala de espera, convite (professor admite antes do pedido), entrada tardia configurável e reconexão (admitido continua admitido); chamada por aula (sala LiveKit derivada no servidor, token só para professor ou aluno admitido com aula ao vivo; encerrar fecha a sala; desmatrícula expulsa). Template 3D teaching-v1 (sala principal, mesas de grupo, laboratório) reutilizando o motor do escritório; modo direto cobre todas as ações.
Admin institucional gerencia estrutura, mas não vê materiais/entregas nem recebe token sem ser professor da turma.
Não usado nesta etapa: Storage (materiais são texto) e canais Realtime novos (estado da aula por consulta periódica de 5–15 s).

## Etapa 5B — Aula ao vivo e grupos ✅ (código e testes de banco; sessão real com várias pessoas pendente)
Entregue: palco (apresentador e fala concedidos pelo professor, que só libera ou suspende a publicação no LiveKit, nunca liga dispositivos); mão levantada; chat do plenário com modo (todos/professores/desligado) e chats de grupo isolados; enquete simples (um voto, resultado após encerrar); grupos com sala de mídia própria (ws_<uuid>__lesson_<uuid>__g_<uuid>), transferência que ejeta da sala anterior e reconecta ao destino, visita do professor e encerramento; presença por webhook assinado do LiveKit, deduplicada por id de evento, com correção auditada; relatório separado de participação e aprendizagem. Roteiro em docs/pilot-etapa-5b.md.
Configuração necessária: webhook do LiveKit apontando para /api/public/livekit-webhook.

## Etapa 6A — Preparação para clientes externos ✅ (código e testes de banco; restauração real de backup e homologação pendentes)
Entregue: operadores da plataforma (papel separado), provisionamento por modelo (Trabalho/Ensino/Híbrido) com convite do dono, modos ativos e limites (membros, turmas, agente/mês) validados no servidor, medição de uso, personalização (nome e cor da paleta), suspensão (corta dados, canais, chamadas e IA), exportação só pelo dono, desligamento com 30 dias e expurgo por operador, auditoria, /api/public/health, painel /administracao. Documentos em docs/operations/.
Cobrança: manual (nota no plano).

## Etapa 6 — Operação e cobrança (restante)

## Riscos e dependências
- Fontes oficiais e logo não fornecidos: Poppins/Montserrat via Google Fonts; identificação textual.
- Gradiente oficial sem valores exatos: não aplicado.
- LiveKit (etapa 3) depende de conta externa.
- Agentes longos podem exigir worker fora do runtime de funções.

## Etapa 6B
Plano e implementação de cobrança Stripe de teste em docs/stage-6b-plan.md; assinatura e Portal verificados anteriormente em teste, sem homologação de produção. LMS e agentes adicionais são entregas separadas.

## P1 — Sede Empresarial e navegação (29/11/2026)
Implementada exclusivamente a planta básica aprovada, ativada por ID explícito para Imersão Teste. Layout office-v1 (Essencial) e ensino preservados; Corporativo não implementado como catálogo novo.
48 postos visuais em sete setores, Projetos em 4×4, P&D único próximo ao maker; recepção, salas de Samuel/Gabriel, reunião 6 e expansão identificada com acabamento básico.
Modo Direto usa a mesma planta, atualiza chegada/área/estação sem Canvas; suspende e retoma 3D, sem iniciar mídia. Correção: perda de contexto na desmontagem intencional não é tratada como falha.
Sem migrations, SDKs, preços, permissões, novas salas autorizadas ou publicação. Evidências, arquivos e roteiro de cinco minutos em docs/p1-delivery.md. P2/P3 exigem autorização própria.

## P2 — Edição do próprio avatar (29/11/2026)
Implementado catálogo enxuto, prévia DOM, Salvar/Cancelar/Restaurar, preservação das seis paletas e peças leves compartilhadas no motor. Editor não desmonta escritório/chamada. Perfil versionado salvo por RPC com auth.uid() e catálogo validado no servidor; atualização por revisão na Presence e releitura autorizada, com recuperação periódica/reconexão.
48 testes passaram; salvar/cancelar/persistência/rejeições reais e duas abas da mesma conta verificados. Segunda pessoa e chamada ativa permanecem pendentes, sem novo membro em Imersão Teste. Três migrations aditivas/restritivas, nenhuma nova tabela/SDK. Ver docs/p2-delivery.md. Sem publicação.

## P3 — Colaboração para piloto (30/11/2026)
Implementação entregue; homologação com pessoas/redes reais pendente. Chamadas explícitas reunião 6/diretorias/cabine 1, ocupação temporária única no servidor, convites somente chamada sem membership, reconfirmação de acesso e expiração de presença visual. Revogação existente corrigida contra papel nulo; cancelamento/timeout de conexão corrigidos. Três migrations aditivas/corretivas, sem novo SDK.
67 testes passaram; negativas reais do banco com identidades sintéticas e fixtures desfeitas; navegador do solicitante verificou prévia desligada, Cancelar, timeout, Modo Direto sem Canvas e telas pequenas. Conexão LiveKit não completou no sandbox; não houve homologação de áudio/vídeo, segundo usuário, carga ou revogação de tracks reais. IA/ensino/Stripe testados por regras; ensino abriu e Stripe segue sandbox ativa, sem nova transação externa.
Resultados, arquivos, limites de revogação e roteiro 2–3/depois 4–6 em docs/p3-delivery.md. Sem convites reais enviados, reservas, gravação, cobrança real ou publicação. Retomar com rodada controlada; não prometer 48/60 participantes.
