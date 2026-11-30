# Auditoria Gather × Imersão Workspace — Fase 1 (recorte)

Data: 30/11/2026. Modo: somente leitura. Nada de código, banco, preço, permissão, integração ou publicação foi alterado.
Referência: *Gather Funcionalidades e Auditoria Imersão Workspace* (190 IDs: 142 G, 32 C, 6 R, 10 I).
Recorte: I001–I010 e os 34 itens marcados como "Piloto" (32 G e 2 C). Os outros 146 IDs ficam como **não avaliado** (lista no fim).

## Verificações executadas nesta auditoria
- Leitura de código: `src/components/office/*`, `src/modules/*`, `src/lib/*.functions.ts`, rotas `src/routes/_authenticated/*`, `src/routes/convite.$token.tsx` e `src/routes/api/public/*`.
- Suíte automática: 12 arquivos e **67 testes aprovados** (vitest, 30/11 12:42 UTC). São testes de regras. Não validam a parte visual nem a sincronização entre duas contas.
- Banco (metadados): 35 tabelas em `public`, todas com RLS ativo. `billing_events` tem 3 eventos registrados (sandbox).
- Segredos presentes por nome (valores não lidos): LIVEKIT_URL/API_KEY/API_SECRET e STRIPE_SECRET_KEY/WEBHOOK_SECRET.
- Não executado: navegador autenticado, segunda conta, mídia real, redes reais, carga. Todo item que depende disso fica, no máximo, como "implementado sem validação".
- Validação anterior (entregas P1–P3, documentada em `docs/p*-delivery.md`) é citada como histórico. Não foi repetida hoje.

## Matriz — requisitos próprios (I)
| ID | Estado | Evidência | Comportamento / teste | Lacuna |
|---|---|---|---|---|
| I001 Escritório 3D isométrico | implementado sem validação (hoje) | `OfficeScene.tsx`, `imersao-hq-v1.ts`, `office-v1.ts` | Câmera ortográfica e kit low-poly. Testes de layout passam; navegador validado em P1 | Desempenho em GPU real não medido |
| I002 Editor avatar com fallback | implementado sem validação | `AvatarEditor.tsx`, `AvatarPreview3D.tsx`, `AvatarFigure.tsx`, `src/lib/avatar.functions.ts` | Prévia 3D 3/4 e SVG sem WebGL. `avatar.test.ts` passa | Layout novo da tela 05 não visto no navegador autenticado; segunda pessoa pendente |
| I003 Modo Direto HTML | implementado e validado (P1/P3) | `OfficeApp.tsx` (`frameloop="never"`, aviso "Cena 3D desativada") | Estações, salas e chamadas sem Canvas, verificado em P1/P3 | Não reverificado hoje |
| I004 Agente de Projetos | implementado e validado (parcial) | `agents.server.ts`, `ProjectsAgentPanel.tsx`, `/api/public/agent-worker` | Briefing → proposta → aprovação. Uma chamada real em etapa 4; `project-agent.test.ts` passa | Fluxo completo no navegador e concorrência da quota não testados; cron do worker não ativo |
| I005 Ensino por instituição | implementado sem validação | `/ensino`, `teaching.functions.ts`, `teaching-v1.ts` | Turmas, matrículas, papéis e sala de espera. Negativos de banco feitos em 5A | Fluxo com professor e aluno reais pendente |
| I006 Atividades acadêmicas | implementado sem validação | `LiveLesson.tsx`, `live-policy.ts`, `/api/public/livekit-webhook` | Enquetes, grupos e presença por webhook. `teaching.test.ts` passa | Webhook real e mídia por grupo não testados |
| I007 Sete modelos de espaço | parcial | `office-configuration.ts` (office-v1, imersao-hq-v1, teaching-v1) | 3 plantas existem | Catálogo de 7 modelos ausente (decisão de não criar ainda) |
| I008 Organizações e governança | implementado e validado (banco) | `organizacoes.tsx`, `admin.functions.ts`, `tenancy.ts` | Isolamento, exportação e desligamento; negativos de banco em 6A/P3 | Restauração real de backup e homologação separada pendentes |
| I009 Plano comercial próprio | implementado e validado (sandbox) | `billing.ts`, `billing.server.ts`, `/api/public/stripe-webhook` | R$ 37/membro. Assinatura de teste observada nos dois lados (app e Portal Stripe); 3 eventos | Produção (live) e agendamento diário da carência ausentes |
| I010 Ambientes da Imersão | parcial | `imersao-hq-v1.ts`, `imersao-hq.test.ts` | 48 postos, 7 setores, 2 diretorias e reunião 6 como planta visual | Meditação, auditório 60 e banheiros só como acabamento/ausentes; **nenhuma capacidade simultânea comprovada** |

## Matriz — itens Piloto (G/C)
| ID | Estado | Evidência | Comportamento / teste | Lacuna |
|---|---|---|---|---|
| G001 Escritório espacial | implementado sem validação (hoje) | `OfficeScene.tsx`, `remote-state.ts` | Avatares remotos por Presence/Broadcast | Duas pessoas reais nunca vistas juntas |
| G002 Movimento teclado | implementado e validado (P1) | `OfficeApp.tsx`, `navigation.ts` | WASD/setas relativos à câmera; bloqueio ao digitar. `navigation.test.ts` | — |
| G004 Panorâmica e zoom | parcial | `OfficeApp.tsx` (+/−, roda, Recentralizar, visão geral) | Zoom e enquadramento existem | Não há arraste para panorâmica livre |
| G007 Localização própria | implementado sem validação | "Você está em:" e Recentralizar (`OfficeApp.tsx`) | Texto da sala atual e câmera que segue | Sem destaque visual dedicado |
| G008 Visão escritório/reunião | parcial | `CallPanel.tsx` (grade de participantes) | Painel de chamada sobre o escritório | Sem modo de foco em tela cheia na chamada |
| G011 Personalização avatar | implementado e validado (P2, 1 conta) | `avatar.functions.ts`, `identity/avatar.ts` | Salvar, cancelar e restaurar verificados em P2 | Segunda pessoa pendente |
| G012 Vestuário e estilos | implementado e validado (P2) | catálogo em `identity/avatar.ts` | 2 roupas, 4 penteados, 6 paletas e óculos | Catálogo enxuto por decisão |
| G013 Perfil pelo avatar | parcial | lista de pessoas em `OfficeApp.tsx` ("Você foi até…") | Localizar a pessoa pela lista | Clicar no avatar não abre perfil nem ações |
| G018 Team Areas | implementado sem validação | setores em `imersao-hq-v1.ts` | Áreas por setor | Sem associação pessoa→equipe |
| G019 Disponível/ocupado/ausente | implementado sem validação | `store.ts`, `domain/labels.ts`, presence | Status local repassado via Presence | Não visto por segunda conta |
| G029 Travar conversa | ausente | — | — | Sem trava de sala; acesso só por regra do servidor |
| G031 Controle mic/câmera | implementado sem validação | `CallPanel.tsx` (`setMicrophoneEnabled/setCameraEnabled`) | Botões existem | Mídia real não conectou no sandbox |
| G032 Entrada com mídia desligada | implementado e validado (navegador P3) | `CallPanel.tsx` (wantMic/wantCam false) | Desligado por padrão verificado | — |
| G033 Seleção de dispositivos | parcial | `CallPanel.tsx` (selects de microfone e câmera) | Entrada e câmera | Saída de áudio (`setSinkId`) ausente |
| G039 Ampliar tela compartilhada | ausente | `CallPanel.tsx` só exibe a track | — | Sem foco/zoom da tela |
| G041 Silenciar outro participante | ausente | — | Ejeção existe, silenciar não | Decisão: não controlar dispositivos remotos (regra 5B), exceto palco no Ensino |
| G042 Chat persistente | implementado e validado (banco) | `OfficeChat.tsx`, RPC de envio | Paginado, idempotente; negativos etapa 2 | Duas contas ao vivo pendente |
| G052 Chat da reunião | parcial | chat por grupo em `LiveLesson.tsx` | Existe no Ensino | Chamadas do escritório não têm chat próprio |
| G060 Link direto p/ reunião | implementado sem validação | `convite.$token.tsx` + `CallPanel` | Convite por chamada leva à sala | Convidado real pendente |
| G084 Nome e capacidade de sala | implementado sem validação | `imersao-hq-v1.ts` (nomes e cadeiras) | Nome e capacidade visuais | Capacidade visual ≠ capacidade de mídia |
| G104 Convites para membros | implementado e validado (banco) | `organizacoes.tsx` (`create_invitation`) | Validade e papel; negativos etapa 2/P3 | Nenhum e-mail enviado automaticamente (link manual) |
| G106 Desativação de membro | implementado e validado (banco) | `removeMemberAndEject` (`calls.functions.ts`) | Remove e tenta ejetar da LiveKit | Ejeção real de mídia pendente |
| G108 Aprovação de visitante | alternativa deliberada | admissão na sala de espera (Ensino); convite por destino (P3) | Sem "bater à porta" no escritório | Fluxo de aprovação ao vivo ausente no escritório |
| G109 Políticas de entrada | alternativa deliberada | `call-policy.ts`, convites por sala | Convidado só para a sala autorizada | Sem política configurável pelo admin |
| G110 Credencial temporária | implementado e validado (banco) | convites com `_ttl_hours`, tokens LiveKit de 10 min | Expiração testada em P3 | — |
| G111 Remoção de convidado | implementado sem validação | revogação de convite + ejeção | Negativos de banco em P3 | Ejeção real pendente |
| G112 Papéis | implementado e validado (banco) | owner/admin/member/guest, `roles.test.ts` | RLS e RPCs | — |
| G113 Alteração de papel | implementado e validado (banco) | RPCs de papel em `organizacoes.tsx` | Autoelevação bloqueada (etapa 2) | Efeito na chamada só na próxima entrada |
| G114 Gestão de configurações | implementado e validado (banco) | `/administracao` (`platform_admin`), `/organizacoes` | Separação de operador e dono | Painel não verificado no navegador |
| G124 Uso no navegador | implementado e validado | app web, sem instalação | — | — |
| G131 Preferências de notificação | ausente | nenhuma ocorrência de notificação | — | Sem avisos de mensagens ou agenda |
| G133 Preferências de desempenho | implementado sem validação | `store.ts` (quality, showPerf, reducedMotion), visibilitychange | Persistido localmente | Ganho em hardware real não medido |
| C005 Chegadas e colisões | implementado e validado (testes) | `navigation.ts`, arrivals nos layouts | `navigation/imersao-hq.test.ts` | Configurável por dados, não por editor |
| C018 Moderação/expulsão | parcial | ejeção por remoção e revogação | Expulsar existe | Bloquear, banir e silenciar ausentes |

## Distinções mantidas
Chamada explícita por sala ≠ proximidade (G020–G030 não avaliados, mas a proximidade é alternativa deliberada). Modo Direto HTML ≠ mapa simplificado da Gather. Agente de Projetos ≠ transcrição ou notas de reunião (não temos gravação nem transcrição, por decisão). Link ≠ integração nativa (não há Calendly nem agenda). Porta e indicador visual ≠ autorização: a mídia é autorizada no servidor (`call-policy.ts`, `office_call_access`).

## Bloqueios do piloto (máx. 5)
1. **Mídia real nunca conectou** (LiveKit em rede/dispositivo real, 2–3 pessoas, tela compartilhada, ejeção). Esforço baixo de código e alto de coordenação. Depende de pessoas e redes reais.
2. **Segunda conta nunca observada** (presença, avatar, chat ao vivo). Esforço baixo. Depende de um segundo membro autorizado em Imersão Teste.
3. **Chat dentro da chamada do escritório (G052)**. Esforço médio. Reaproveita o chat por grupo do Ensino.
4. **Carência da Stripe sem agendamento diário**. Esforço baixo. Depende de autorização para criar o agendamento. Bloqueia só a cobrança, não o piloto interno.
5. **Clicar no avatar não abre perfil/ações (G013)**. Esforço baixo a médio.

## Pode esperar
Panorâmica por arraste (G004), saída de áudio (G033), foco da tela compartilhada (G039), modo foco da chamada (G008), notificações (G131), associação pessoa→equipe (G018), banir/bloquear (C018) e catálogo de 7 modelos (I007).

## Diferenças deliberadas
Sem áudio por proximidade; sem silenciar ou controlar dispositivo alheio; sem gravação nem transcrição; convidado limitado à sala de destino; catálogo de avatar enxuto; cobrança própria por membro (R$ 37) sem copiar regras da Gather; nenhuma capacidade de 48 simultâneos ou auditório para 60 declarada.

## Não avaliado — ponto de continuação
Continuar pela Fase 2 a partir de **G003**, seguindo a ordem do documento. IDs restantes:
G003 G005 G006 G009 G010 G014 G015 G016 G017 G020 G021 G022 G023 G024 G025 G026 G027 G028 G030 G034 G035 G036 G037 G038 G040 G043 G044 G045 G046 G047 G048 G049 G050 G051 G053 G054 G055 G056 G057 G058 G059 G061 G062 G063 G064 G065 G066 G067 G068 G069 G070 G071 G072 G073 G074 G075 G076 G077 G078 G079 G080 G081 G082 G083 G085 G086 G087 G088 G089 G090 G091 G092 G093 G094 G095 G096 G097 G098 G099 G100 G101 G102 G103 G105 G107 G115 G116 G117 G118 G119 G120 G121 G122 G123 G125 G126 G127 G128 G129 G130 G132 G134 G135 G136 G137 G138 G139 G140 G141 G142 C001 C002 C003 C004 C006 C007 C008 C009 C010 C011 C012 C013 C014 C015 C016 C017 C019 C020 C021 C022 C023 C024 C025 C026 C027 C028 C029 C030 C031 C032 R001 R002 R003 R004 R005 R006 
