# P0 — Diagnóstico e plano do piloto interno

## Decisão proposta
Evoluir o escritório existente, não reconstruir a plataforma. Primeiro uma planta navegável da **Sede Empresarial**; depois avatar; por último colaboração verificada com 2–3 pessoas, ampliando para 4–6 somente após aprovação dos testes.

**Nenhuma implementação autorizada neste pedido.** Inspeção e testes foram somente leitura: sem alterações no código da aplicação, dados, preços, serviços, convites ou publicação. Este plano aguarda revisão.

## 1. Diagnóstico objetivo

| Frente | Reutilização e evidência |
|---|---|
| Cena 3D | Cinco áreas, câmera isométrica, móveis por dados, estações e recuperação WebGL. Leitura de `OfficeScene.tsx`/`office-v1.ts`. Escritório autenticado e GPU real não testados agora; ainda não há sede de 48 postos. |
| Navegação | WASD/setas, delta, colisões, portas, E/Escape, zoom e recentralização; 6 testes passaram. Digitação bloqueia movimento no código. Sem caminhada por clique/toque. |
| Avatar | Nome, seis presets de duas cores, salvar na conta/cancelar. Leitura de código; faltam pele, cabelo, roupa, acessório e prévia completa. |
| Modo Direto | Áreas, estações, pessoas, chat/chamada e desligamento da cena implementados. “Ir” teleporta; “Ir até” depende do Stepper para atualizar área. Leitura, não teste autenticado. |
| Presença | Canal privado por organização, abas agrupadas, sequência, interpolação e envio até 8/s; 4 testes passaram. Identidade visual declarada pelo membro, não assinada pelo servidor. |
| Chat | Páginas de 30, texto sem HTML, envio idempotente, reenvio/reconexão. Código e migrations lidos; nenhuma mensagem real enviada agora. |
| LiveKit | Prévia/dispositivos, entrada explícita, mic/câmera desligados por padrão, tela por papel, reconexão e liberação de tracks; 5 testes de política passaram. Sessão/organização verificadas no servidor; nenhuma mídia/provedor acionado agora. |
| Organizações e convites | Seleção, contexto validado, validade/e-mail, papéis e remoção; 4 testes de papéis passaram. Nenhuma organização/convite criado. |
| Permissões | RLS/grants, identidade da sessão e relações compostas inspecionados. Testes negativos históricos documentados, não reexecutados. Varreduras disponíveis sem achados; dependências com resultado desatualizado e sem varredura profunda recente: não afirmar “100% seguro”. |

### Testes executados neste P0
- `bunx vitest run src/test/navigation.test.ts src/test/position.test.ts src/test/call-policy.test.ts src/test/roles.test.ts src/test/app-routing.test.tsx --maxWorkers=2`: **20/20 passaram**, cinco arquivos. O teste de rotas verifica apenas correspondência da página inicial; não autenticação.
- Chromium headless: tela de entrada visível em **1280×1800** e **390×844**, sem transbordamento horizontal ou erros JavaScript; abrir escritório sem sessão redirecionou à entrada. Capturas inspecionadas.
- Não executei login, fluxo autenticado, chamadas, testes de banco ou carga. Não executei build/typecheck manual nem modificações para provocá-los; não há novo build comprovado neste P0.
- Registros anteriores são históricos, não resultados novos; o roteiro LiveKit ainda tem medições em branco.

## 2. Bloqueios e cuidados
- **Acesso e vagas:** reunir contas confirmadas autorizadas, conferir acesso ao link e limite contratado. Uma vaga pode impedir o piloto: verificar, sem alterar plano/preço automaticamente. 48 postos visuais ≠ 48 membros contratados.
- **Mídia real:** homologar áudio/vídeo/tela, isolamento, reconexão e câmera liberada em redes/dispositivos identificados; configuração não prova funcionamento.
- **Revogação:** erros de ejeção LiveKit podem ser absorvidos enquanto a tela mostra “Acesso removido”. Validar saída efetiva e aviso/repetição. Troca de papel só muda mídia na próxima entrada; presença conectada pode persistir até reconexão; contexto revisto a cada 60 s.
- **Editar avatar:** substitui a tela e desmonta chamadas. P2 deve preservar chamada num painel de edição. Salvar hoje invalida perfil apenas na própria aba; falta notificação explícita aos demais.
- **Planta compartilhada:** cena aceita `SceneLayout`, mas Modo Direto, chegada/rótulos e salas usam `officeV1`. Ajuste localizado necessário, sem novo motor. Manter coordenadas entre −50/+50, limite das posições.
- **Documentação:** plano antigo ainda trata cobrança como aguardando implementação. Atualizar progresso na entrega aprovada; marcações históricas não comprovam homologação atual.

## 3. Prioridade e orçamento orientativo
Referência fornecida: aproximadamente **73 créditos**, meta de primeiro ciclo **até 50**, preservando **23** para correções. Não é promessa de custo nem limite automático da plataforma.

Distribuição sugerida do teto de planejamento: P0 5, P1 22, P2 10, P3 13. São envelopes de prioridade, não estimativas verificadas de consumo. O trabalho deste diagnóstico conta no ciclo. Conferir saldo/consumo ao encerrar cada incremento; se o gasto crescer, cortar acabamento antes de comprometer a reserva. Não executar P1–P3 em um único pedido.

## 4. P1 — Menor primeira entrega útil
**P1.1: planta básica navegável da Sede Empresarial**, nas telas já existentes, sem redesenho amplo.

### Entrega
- Um layout versionado para a Imersão, mantendo `office-v1` como referência/fallback e preservando o layout educacional. Escolha do layout por configuração explícita, nunca por coincidência do nome da organização; confirmar qual organização existente recebe a sede antes de ativá-la.
- Sete setores, **48 postos visuais identificados**, formados por módulos reutilizáveis de mesa/cadeira/monitor: Comercial 6; Administrativo 4; Projetos 16 em quatro grupos de quatro; Financeiro 4; Suporte técnico 4; P&D 10; Jurídico/Contábil 4.
- Recepção, diretoria Samuel, diretoria Gabriel e uma sala de reunião com **6 lugares visuais**. Preservar a chave da sala de reunião existente quando possível para não mudar a identidade da chamada.
- Restante apenas na planta com acabamento básico: reunião 12, seis cabines, lounge, refeitório, maker hardware/satélites, meditação 10, auditório com meta futura 60 e dois conjuntos de banheiros cenográficos. Sem equipamentos funcionais, mídia automática ou promessa de capacidade. Se esse desenho consumir a reserva do incremento, manter áreas identificadas sem mobiliário detalhado.
- Modo Direto e cena com a mesma lista de áreas e estações; pontos de chegada seguros e rotas livres desde a recepção.
- Chamada existente reutilizada; neste primeiro incremento, destacar a reunião de 6. Banheiros e áreas cenográficas não devem virar salas de chamada apenas por serem áreas da planta.

### Arquivos envolvidos — proposta sem alterações
+- Novo `src/modules/spaces/imersao-hq-v1.ts`: planta, setores, postos, obstáculos e chegadas.
+- `src/modules/spaces/scene-layout.ts` e `src/domain/types.ts`: extensão mínima de móveis/áreas/postos, sem permissões visuais.
+- `src/components/office/OfficeScene.tsx`: módulos simples de mobiliário e planta recebida, reutilizando geometrias.
+- `src/components/office/OfficeApp.tsx` e `avatar-state.ts`: planta única no Modo Direto/rótulos e chegada coerente.
+- `src/modules/media/call-policy.ts`, `src/components/office/CallPanel.tsx`, `src/lib/calls.functions.ts`: catálogo coerente cliente/servidor; preservar isolamento.
+- `src/scene/tokens.ts`: materiais de conteúdo, sem redesenhar identidade.
+- `src/test/navigation.test.ts`, novo `src/test/imersao-hq.test.ts`, `src/test/call-policy.test.ts`: contagens, circulação e salas.
+- `docs/implementation-plan.md` e documento do piloto: progresso/evidências/retomada.

**Dependências:** reutilizar React 19, Three.js, Fiber 9/Drei 10, navegação e componentes atuais; nenhuma nova dependência ou imagem/vídeo gerado. **Migrações esperadas em P1.1: nenhuma.** Caso a ativação por organização exija persistência adicional, apresentar a necessidade antes de ampliar escopo.

### Aceite e testes P1.1
1. Testes concretos: 48 postos e contagem por setor; Projetos 4×4; duas diretorias; reunião prioritária com seis lugares.
2. Chegadas/estações livres, limites válidos e caminhos desde a recepção. O teste atual verifica pontos livres, não conectividade: acrescentar esta cobertura.
3. Navegador autenticado: portas/corredores/colisões, E/Escape, zoom/recentralização e digitação sem movimento.
4. Cena desligada: visitar áreas/estações, atualizar área/status sem Stepper e manter chamadas explícitas, sem dispositivos automáticos.
5. Cena visível e enquadrada, sem sobreposição em computador/celular; ensino sem regressão. Medir FPS/memória em dispositivo identificado, sem meta universal; testes e build da plataforma sem erros.

## 5. P2 — Avatar, após aceitar P1.1
Reutilizar perfil, nome, salvar/cancelar e presença. Adicionar pele, catálogo pequeno de cabelo/roupa, cores, acessório simples e prévia leve. Aparência versionada compatível com os seis presets antigos; provável migração **aditiva**, validada e limitada ao próprio perfil, a detalhar antes de implementar. Sem Storage nem aparência concedendo privilégios.

Edição em painel preservando chamadas; cancelar descarta rascunho. Atualizar outros participantes sem confiar em identidade declarada. Aceite: salvar/cancelar/recarregar, compatibilidade antiga, atualização para outra conta e edição alheia negada. Sem catálogo extenso ou animações complexas.

## 6. P3 — Colaboração por teste
Reutilizar organizações, convites, presença, chat e LiveKit; corrigir somente problemas reproduzidos.
- **2–3 pessoas:** movimento/status e avatar atualizados, chat/reenvio, chamada explícita/tela, saída/câmera liberada, outra organização sem acesso, remoção ativa e reentrada bloqueada.
- **4–6 pessoas:** só após primeira rodada aprovada; isolamento entre duas salas, múltiplas abas, queda/retorno de rede, qualidade baixa e Modo Direto mantendo chamada.
- Contas autorizadas, sem convites automáticos. Registrar dispositivo/SO/navegador/rede, tempo de entrada, latência, falhas, FPS/memória e consumo LiveKit. Testes de regras não substituem mídia real.
- Não declarar capacidades de 6/12, meditação 10 ou auditório 60 homologadas sem evidência.

## 7. Fica para depois
Sete modelos completos; acabamento detalhado da sede; auditório operacional para 60; mobilidade por toque/clique se não essencial ao piloto; agentes adicionais/tutor; LMS; novas integrações; áudio por proximidade; gravação/transcrição; produção Stripe; lançamento público.

**Retomada:** revisar este plano e autorizar apenas P1.1. Antes de ativar a sede, identificar a organização de destino. Ao terminar cada incremento, apresentar arquivos, testes realmente executados, limitações e gasto observado antes de avançar.