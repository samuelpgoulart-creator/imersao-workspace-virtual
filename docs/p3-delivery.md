# P3 — Colaboração confiável para piloto controlado

Data: 30/11/2026. **Implementação entregue; homologação com várias pessoas pendente.** Somente P3. Sem publicação, gravação, convites reais enviados, reservas, agenda, ampliação de IA/ensino ou cobrança real.

## Escopo e correções
- Chamadas da Sede Empresarial: reunião para 6, salas de Samuel/Gabriel e cabine 1. As cinco outras cabines e auditório continuam fora do piloto. Lugares visuais não comprovam capacidade de mídia.
- Câmera/microfone começam desligados; preparar chamada enumera dispositivos sem pedir abertura automática. Ligar câmera/microfone e entrar são ações explícitas. Cancelar prévia interrompe a câmera; saída/desmontagem desconecta e solicita liberação das tracks.
- Cancelamento durante conexão agora funciona; tentativas atrasadas não repõem a chamada nem abrem câmera depois de sair. Espera de entrada limitada a 25 segundos, com limites de sinalização/conexão de 10 segundos.
- Ocupação atual da cabine no servidor: um ocupante **da chamada do escritório** por aba/sessão; renovação a cada 15 segundos e validade de 45 segundos. Outro ocupante recebe bloqueio; convidados externos autorizados podem entrar com o ocupante presente. Sem reserva futura. A posição do avatar não é autoridade, e a planta continua navegável: não se trata de bloqueio físico da cabine.
- Convites existentes ganharam destino opcional. Em Organizações, escolher **Somente chamada** gera convite preso ao e-mail, sala, organização e validade. Seu aceite não cria membership e não libera escritório, chat, documentos, presença, IA ou ensino. A página do próprio convite mostra somente aquela chamada. Links são gerados apenas por ação manual, nunca enviados automaticamente.
- Dono/admin pode revogar também convite de chamada já utilizado. A ação tenta ejetar a pessoa da sala no LiveKit; novos pedidos de acesso são bloqueados no servidor.
- **Falha real corrigida:** a antiga revogação permitia pessoa sem papel na organização devido à comparação com valor nulo. Teste negativo reproduziu a falha; após guarda explícita, o mesmo caso foi recusado.
- Compatibilidade dos convites antigos de organização preservada: após aceite, o destino é confirmado e o escritório continua sendo o destino.
- Chamadas do escritório reconfirmam permissão a cada 15 segundos. Sem confirmação por 45 segundos, o aplicativo encerra a chamada. Falha de autorização também solicita ejeção pelo servidor. Isso é proteção adicional, não garantia absoluta contra clientes adulterados ou falha do provedor.
- Presença visual renovada a cada 15 segundos, filtrada por idade de 45 segundos e podada a cada 5 segundos; conexão perdida limpa a lista local. Metadados antigos sem horário têm janela de compatibilidade de 45 segundos. O horário do cliente só afeta apresentação, nunca autorização.
- Operações de ejeção/fechamento reutilizadas executam em lotes de até seis requisições para respeitar o ambiente publicado.

## Dependências e migrations
Reutilizados LiveKit, chat, Presence, organizações, Auth e convites. Nenhum SDK, serviço ou contratação novo.
- `0012_p3_room_invites_and_booth_lease.sql`: duas colunas em convites, uma tabela de ocupação atual, grants/RLS e funções autorizadas.
- `0013_p3_invitation_revocation_null_guard.sql`: correção da autorização de revogação.
- `0014_p3_keep_organization_invite_destination.sql`: compatibilidade do destino após aceite de convite antigo.
Aplicadas no banco e confirmadas por leitura posterior; tipos gerados atualizados pela ferramenta. Nenhuma migração destrutiva. A ocupação expirada não bloqueia entrada, mesmo se a linha ainda existir; não foi criado cron.

## Verificações efetivamente executadas
1. **67 testes automáticos / 12 arquivos: todos passaram.** Incluem navegação P1, avatar P2, chamada/piloto, posição, papéis, tempo, IA/parser/aprovação, ensino e preços/limites Stripe. Um teste histórico P1 foi atualizado para as novas autorizações explícitas de P3; expansão segue recusada.
2. **Banco real, identidades JWT sintéticas e transação desfeita:** duas organizações, proprietário/membro/convidado sem membership; sala inválida; contexto/mídia cruzados; um ocupante por cabine e bloqueio de segunda sessão; ausência do ocupante; prazo de ocupação; convite preso ao e-mail/destino; aceite idempotente; expiração/revogação; falta de acesso ao chat/membros/contexto/tópico de escritório; escrita direta de ocupação/papel recusada; remoção de membro; suspensão; envio de chat idempotente e isolamento. Resultado `P3_ALL_OK`.
3. **Teste adicional real do banco:** aceite de convite antigo retorna destino de organização e pessoa externa não revoga convite: `ORDINARY_INVITE_AND_REVOCATION_OK`.
4. **Navegador autenticado do solicitante, Chromium headless/Linux:** Organizações e assinatura sandbox ativa; destinos manuais de convite; escritório com salas do piloto; prévia com câmera/microfone desligados; Cancelar durante conexão e manutenção do estado parado após resposta atrasada; tempo limite e retorno utilizável; Ensino abre sem erro, mas sem turma dessa conta.
5. **Modo Direto comprovado com zero Canvas**, prévia utilizável; telas 834×674 e 390×844 sem overflow horizontal; captura final móvel inspecionada. Nenhum erro JavaScript observado nessas verificações. Primeira captura de teste não havia suspendido o 3D por corrida na ação: repetido com espera explícita e confirmado zero Canvas.
6. **Tentativas reais de conexão LiveKit** em reunião/cabine, sem dispositivos ligados: não completaram neste sandbox; após correção, Cancelar e tempo limite recuperaram a tela. Não houve chamada de áudio/vídeo bem-sucedida, portanto não há latência/qualidade de mídia homologada.
7. Estado do banco: nenhuma organização sintética remanescente e nenhuma ocupação temporária remanescente; assinatura continua `sandbox`, ativa, uma vaga. Nenhum checkout, cancelamento de assinatura ou cobrança executado.
8. Validação automática mais recente: `build OK`; sem execução manual de build/typecheck. `git diff --check` passou. Todas as rotas de conteúdo mantêm título/descrição/OG próprios.

## Limitações e correções prioritárias
**Prioridade 1 — homologar mídia real:** duas/três pessoas, redes e dispositivos usuais. Capturar erro se sinalização/WebRTC falhar, verificar configuração e rede do LiveKit. Não trocar credenciais nem serviços sem diagnóstico. Este sandbox não permite afirmar que a chamada é confiável em produção.

**Prioridade 2 — revogação ativa:** comprovar ejeção e recusa de reentrada nas salas de organizações distintas. Remoção pela tela e revogação de convite tentam ejeção ativa; falhas do provedor não são garantia de ejeção. Tokens já emitidos ainda têm TTL de 10 minutos; não foi implementado um revogador independente de tokens. Cliente oficial fecha por falta de confirmação, mas isso não substitui autorização do provedor contra cliente alterado. Mudança de papel mantém as regras anteriores até novo token; não homologar downgrade ativo nesta entrega.

**Prioridade 3 — quedas e múltiplas abas:** confirmar reconexão, saída de ocupante da cabine, perda brusca da aba e liberação da câmera em hardware real. Heartbeats sofrem suspensão/timer throttling do navegador: usuário em segundo plano pode precisar entrar novamente. Um socket Realtime previamente autorizado pode continuar recebendo dados visuais até reconectar; RLS bloqueia dados persistentes, e o aplicativo oficial revalida workspace. Revogação imediata do socket hostil não foi implementada.

**Prioridade 4 — regressões ao vivo:** testes de regras passaram, porém nova execução real de IA, aula com professor/alunos, webhook LiveKit e compra/webhook Stripe não foram repetidos nesta entrega. Não houve segundo membro autorizado nesta organização; duas abas da mesma conta não substituem duas pessoas. Concorrência simultânea real da cabine e múltiplos sockets/canais também aguardam piloto.

Não prometer 48 usuários, reunião com 12 ou auditório para 60. Arquivos/Storage não usados; não há nova homologação de arquivos.

## Roteiro: primeiro 2–3 pessoas
Pré-requisitos: contas confirmadas, acesso Lovable ao preview quando necessário, duas organizações de teste e pessoas autorizadas. Limites contratados atuais não foram ampliados: Imersão Teste tem uma vaga; usar convidado **somente chamada** para mídia externa, ou organização de teste já autorizada com vagas suficientes para testar escritório/chat. Não convidar pessoa real automaticamente.

1. Dono abre Organizações → escolhe organização → Entrar no escritório. Segunda pessoa entra como membro previamente autorizado; confirma nome/avatar/status e envia duas mensagens. Digitar não move o avatar. Se não houver segundo membro, deixar esse passo pendente, não ampliar plano implicitamente.
2. Ambos escolhem Reunião · 6 → Preparar chamada. Confirmam dispositivos desligados. Entram; só então ligam microfone/câmera individualmente. Uma pessoa compartilha tela, a outra confirma recebimento.
3. Uma pessoa sai; verifica indicador do navegador e ausência das tracks. Reentra com dispositivos desligados. Modo Direto suspende 3D sem sair da chamada.
4. Dono gera manualmente convite **Somente chamada → Cabine 1** para terceiro e-mail, validade 1 dia. Pessoa convidada aceita usando o mesmo e-mail; antes do ocupante entrar deve aguardar. Ocupante entra; convidado entra na cabine. Outro membro tentando ocupar recebe bloqueio. Convidado não acessa chat/escritório nem outra sala.
5. Testar convite com e-mail diferente, expirado/revogado e destino alterado: todos recusados. Dono revoga convite utilizado e confirma ejeção/recusa de reentrada. Também remover um membro de teste ativo quando autorizado, sem remover o dono.
6. Segunda organização: confirmar que seus membros não recebem chat/presença/tracks nem tokens da primeira. Uma pessoa na diretoria, outra na reunião: tracks não atravessam as salas.
7. Desligar rede por 10 segundos e retornar; depois por mais de 45 segundos. Confirmar aviso/reconexão ou saída segura. Fechar aba do ocupante da cabine: após expiração, outro autorizado consegue entrar. Presença remota deve desaparecer, não ficar indefinidamente.

## Depois: 4–6 pessoas, somente se a primeira rodada estiver estável
Repetir reunião/diretoria/cabine e isolamento, duas abas de um membro, troca de dispositivo e Wi-Fi, qualidade baixa e Modo Direto. Se houver falha de segurança, áudio cruzado, dispositivo preso ou ocupação bloqueada além do prazo, interromper e corrigir antes de ampliar.

Registrar por rodada: participante pseudonimizado, dispositivo, SO, navegador/versão, rede, organização/sala, tempo de entrada, reconexão, RTT/jitter/perdas quando disponíveis, CPU/memória/FPS apenas no equipamento medido, minutos/consumo LiveKit, falhas e resultado de ejeção/liberação. **Não há valores de latência ou capacidade reais preenchidos nesta entrega.** Sem gravação/transcrição.

## Arquivos alterados
- Chamadas: `src/modules/media/pilot.ts`, `call-policy.ts`, `src/lib/calls.functions.ts`, `calls.server.ts`, `src/components/office/CallPanel.tsx`.
- Escritório/presença: `OfficeApp.tsx`, `use-office-realtime.ts`, `src/modules/presence/position.ts`, `src/modules/spaces/imersao-hq-v1.ts`.
- Convites: `src/routes/_authenticated/organizacoes.tsx`, `src/routes/convite.$token.tsx`, `src/modules/organizations/workspaces.ts`.
- Testes: `src/test/pilot-collaboration.test.ts`, `src/test/imersao-hq.test.ts`, `tests/sql/p3-collaboration.sql` (script reexecutável pela ferramenta de escrita SQL; sempre desfaz fixtures).
- Banco gerado: migrations 0012–0014, respectivos snapshots/journal e `src/integrations/supabase/types.ts`.
- Progresso: `AGENTS.md`, `roadmap.md`, `docs/implementation-plan.md`, este documento.

## Créditos e retomada
Alocação orientativa: 15 créditos; não é orçamento garantido. Consulta parcial durante a entrega: **12,40 créditos**, valor ainda não final e sem consumo operacional de Cloud/LiveKit/IA. Conferir custo final na interface após a resposta. A reserva de 23 não foi usada como autorização para novas tarefas.

Retomar pela rodada 2–3 pessoas acima, preenchendo evidências reais. Corrigir apenas falhas reproduzidas dentro de P3; nenhuma publicação ou etapa seguinte automática.