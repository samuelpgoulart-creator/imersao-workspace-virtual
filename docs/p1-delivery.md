# P1 — Entrega do escritório e navegação

## Escopo entregue
Data: 29/11/2026. Organização confirmada pelo usuário: **Imersão Teste**, vinculada por ID explícito em configuração de apresentação, não pelo nome. Não foi criada nem renomeada organização.

- Planta versionada `imersao-hq-v1`, denominada Sede Empresarial; mantém Essencial (`office-v1`) e o layout de ensino.
- 48 postos visuais: Comercial 6, Administrativo 4, Projetos 16 (quatro grupos de quatro), Financeiro 4, Suporte técnico 4, P&D 10, Jurídico/Contábil 4.
- Recepção, sala de Samuel, sala de Gabriel, reunião com seis cadeiras visuais; P&D único junto ao maker.
- Expansão somente identificada/básica: reunião 12, seis cabines cenográficas, lounge, refeitório, maker, meditação, auditório e dois conjuntos de banheiros. Não cria novas funcionalidades nem comprova capacidade de mídia.
- Nomes na planta; números dos postos aparecem na visão próxima. Lista DOM completa de áreas, postos e estações. Enquadrar planta (M), recentralizar avatar (C), zoom +/−, WASD/setas, E e Escape.
- Modo Direto remove o Canvas e libera o renderizador; área/estação/status continuam utilizáveis. Reativação testada. Renderização suspensa em aba oculta sem desmontar o painel de chamada.
- Seleção local da planta é explicitamente visual, salva por organização no navegador. A configuração padrão para Imersão Teste é Sede Empresarial; outras organizações permanecem Essencial. Usuários que mudarem a seleção podem voltar pelo seletor Planta.

## Preservação e limites
Sem migrations, nova dependência, alteração de dados comerciais, permissões, contratação ou publicação. Nenhum catálogo Corporativo foi criado; Essencial, Corporativo e Sede Empresarial continuam a nomenclatura empresarial. P2 não iniciado.

A reunião mantém a chave `meeting`; catálogo autorizado do servidor não foi ampliado. Recepção, maker (chave XR existente) e lounge mantêm chamadas existentes, sempre explícitas. Diretorias e expansão não criam novas chamadas. Assentos visuais não alteram vagas contratadas. Nenhuma chamada foi iniciada nem câmera/microfone abertos durante a verificação de P1.

## Arquivos
**Novos**
- `src/modules/spaces/imersao-hq-v1.ts`: áreas, postos, portas, obstáculos, chegadas e mobiliário por dados.
- `src/modules/spaces/office-configuration.ts`: escolha padrão por ID autorizado pelo usuário.
- `src/components/office/layout-state.ts`: fonte única da planta e chegada DOM sem Stepper.
- `src/components/office/SceneLabels.tsx`: placas e números gerados localmente, sem rede externa.
- `src/components/office/debug.ts`: observação e simulação de desenvolvimento, sem acesso/mídia.
- `src/test/imersao-hq.test.ts`: contratos concretos de P1 e conectividade.
- `docs/p1-delivery.md`, `roadmap.md`.

**Alterados**
- `src/components/office/OfficeApp.tsx`: listas, seletor, atalhos, foco, suspensão, avisos de falha e estado de chegada.
- `src/components/office/OfficeScene.tsx`: mobiliário modular instanciado, textura local de piso, luz ambiente local, enquadramento, suspensão e proteção de desmontagem.
- `src/components/office/store.ts`, `src/modules/spaces/scene-layout.ts`, `src/scene/tokens.ts`: estado visual e contratos opcionais compatíveis.
- `src/components/office/CallPanel.tsx`: rótulos/opções da planta sem mudar tokens/permissões; mantém instância durante suspensão do 3D.
- `src/routes/_authenticated/escritorio.tsx`: cena somente cliente; `ensino.tsx` e `administracao.tsx`: metadados individuais completos, sem alterar funcionamento.
- `AGENTS.md`, `docs/implementation-plan.md`: decisões/progresso/retomada.

## Verificações reais e simulação
- Vitest: 42 testes passaram em sete arquivos, dois workers (HQ, navegação, posição, política de chamadas, papéis, ensino e rota inicial). Dez testes são específicos de P1.
- Conectividade: teste de navegação em grade 0,5 com verificação dos segmentos confirma caminho livre desde recepção até todas as chegadas de áreas/postos/estações. É simulação geométrica, não caminhada humana por todos os trajetos.
- Build/typecheck: executados automaticamente pela plataforma; registros finais sem erros. Não foi executado build manual.
- Chromium autenticado como solicitante/dono de Imersão Teste: planta padrão correta, visita a Projetos, diretorias, reunião e P&D, acesso ao posto 16, painel da recepção, Escape e retorno de foco, status, suspensão (zero Canvas) e reativação.
- WASD: tecla W capturada no navegador e deslocamento medido usando simulação fixa de desenvolvimento; não confundir com avaliação de fluidez real. Digitação no chat bloqueou movimento e limpou teclas; texto apagado, nenhuma mensagem enviada.
- Enquadrar/recentralizar confirmados pelo estado e capturas. Desktop 1280×800, tablet 834×674 e celular 390×844; capturas da planta/visão próxima/Modo Direto inspecionadas. Sem erros JavaScript ou requisições 4xx/5xx na captura da planta; sem transbordamento horizontal no celular.
- Kit utilizado: **3d-game**, preservando o kit geométrico low-poly existente. Verificação pelo harness do kit adaptado à sessão autenticada.
- Cena inteira em 834×674, qualidade Alta, Chromium/SwiftShader: 89 chamadas de desenho e 11.332 triângulos no quadro observado. Mesas/paredes/cadeiras reutilizam geometria e instâncias; números de postos são ocultados na visão geral. Essa contagem não mede fluidez nem representa hardware do cliente.

## Pendências honestas
- Fluidez, consumo de GPU/memória e qualidade visual em hardware real não homologados. Sandbox usa Chromium/SwiftShader (CPU); números locais não são promessa universal. Conferir em Preferências → Mostrar desempenho no dispositivo do piloto.
- Testes de colaboração multiusuário e LiveKit real não reexecutados nesta entrega; manutenção da chamada durante suspensão é comprovada pela estrutura de montagem, não por uma chamada ativa de múltiplas pessoas.
- Ambiente educacional mantém os contratos do motor; testes de regras passaram, mas uma aula autenticada não foi reexecutada em P1.
- Placas da planta inteira são pequenas no celular: usar lista DOM/visão próxima. Sem caminhada por clique/toque; acesso no celular pelo Modo Direto.
- Carregamento/perda real de WebGL e recuperação devem ser conferidos no equipamento do piloto; a falha de retomada reproduzida durante suspensão foi corrigida e retestada.
- Orçamento orientativo de 20 créditos não constitui limite automático; o consumo real é o mostrado na interface do usuário. Não foi inventada medição de custo.

## Roteiro individual de cinco minutos
1. **0:00–1:00** — No aplicativo, entrar e selecionar Imersão Teste em Organizações. Abrir Escritório; conferir Planta → Sede Empresarial. Usar o botão com mapa ou M para ver a sede inteira.
2. **1:00–2:00** — Na lista Áreas, ir a Projetos; C recentraliza. Caminhar com WASD/setas até uma mesa/parede: não atravessar. Usar + e −. Conferir números e quatro grupos de quatro.
3. **2:00–3:00** — Visitar Sala de Samuel, Sala de Gabriel, Reunião · 6 lugares e P&D. Conferir seis cadeiras e maker próximo. Visitar a recepção, aproximar-se do balcão e usar E; Escape fecha. Alternativa: Abrir na lista Estações.
4. **3:00–4:00** — Clicar Modo Direto · suspender 3D. Visitar áreas e abrir Postos de trabalho → posto 16 de Projetos. Alterar status. Digitar “wasd” no chat sem enviar: não deve mover. Conferir que microfone/câmera não iniciam ao visitar áreas.
5. **4:00–5:00** — Apagar rascunho, clicar Ativar 3D, depois C e M. Em Preferências, mostrar desempenho; anotar dispositivo, SO, navegador, qualidade e quadros/s. No celular, repetir visita em Modo Direto.

## Retomada
Validar P1 com este roteiro e registrar eventuais trajetos/nomes que precisem ajuste. Antes de P2, solicitar aprovação específica; não aproveitar esta autorização para avatar, catálogo, migrations, chamadas novas ou publicação. Para trocar a organização de destino, alterar somente a configuração por ID após autorização. Para rollback visual, selecionar Essencial; nenhuma migration a desfazer.