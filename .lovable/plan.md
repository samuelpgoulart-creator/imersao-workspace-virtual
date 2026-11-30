# Auditoria Gather × Imersão Workspace (somente leitura)

## Por que um recorte primeiro
O documento traz 190 IDs: 142 G (Gather 2.0), 32 C (Classic), 6 R (anunciados) e 10 I (requisitos próprios). Uma linha com estado, evidência, comportamento, teste e lacuna para cada um passa do que cabe numa leitura consolidada. Proponho dividir em duas fases. Nenhuma das duas altera código, banco, preços, permissões, integrações ou publicação.

## Fase 1: recorte que responde às dúvidas principais
1. Inspeção única dos módulos compartilhados: autenticação, organizações e papéis, avatar (P2), presença, cena e Modo Direto, chat, chamadas LiveKit, convites, Agente de Projetos, ensino, administração e Stripe. O resultado será uma tabela de evidências (arquivo, rota, RPC e migration) usada por todos os itens.
2. Matriz completa de I001–I010 e dos itens G com relevância "Piloto". As seções 01 a 05 e 12 (navegação, avatar, presença, áudio/vídeo, mensagens e convidados) ficam no centro.
3. Conferência da versão atual da P2: rodar de novo os testes automáticos, ler a contagem real e confirmar no código a prévia 3D e o fallback SVG. Sem login, isso não vale como validação visual nem como sincronização entre duas contas.
4. Integrações externas: dos dois lados apenas o que for observável sem expor segredos, ou seja, preço/assinatura de teste na Stripe e configuração de chaves da LiveKit. A mídia real continua pendente.
5. Fechamento: no máximo cinco bloqueios do piloto, melhorias que podem esperar e diferenças deliberadas. As diferenças incluem sala explícita versus proximidade, Modo Direto HTML versus mapa simplificado, Agente versus transcrição, link versus integração nativa e porta visual versus autorização no servidor. Cada item traz esforço relativo e dependências.

Os IDs fora do recorte ficam marcados como "não avaliado", com o ponto exato de continuação. Nenhum será classificado como ausente.

## Fase 2 (só se você pedir): restante da matriz
Itens G de Evolução, Opcional e Escolha de produto, além de todos os C e R, por categoria (06–11 e 13–20). Cada item é classificado reaproveitando a tabela de evidências da Fase 1.

## Regras de classificação
Estados permitidos: implementado e validado; implementado sem validação; parcial; ausente; bloqueado por configuração; alternativa deliberada; não aplicável; não avaliado. Botão, placeholder, nome de função, item do plano ou teste unitário não comprovam uma funcionalidade. Não haverá alegação de 48 simultâneos nem de auditório para 60, e capacidades da Gather não serão atribuídas à nossa infraestrutura.

## Detalhes técnicos
- Entregável: `docs/audit-gather-2026-11-30.md`, salvo ao aprovar o plano, porque o modo plano não grava arquivos fora do plano. A resposta no chat leva o resumo e os bloqueios.
- Verificações permitidas: leitura de código e migrations, consultas SELECT de metadados (políticas, grants e funções, sem dados privados), suíte de testes existente e navegador sem login para rotas públicas.
- Fora do escopo: testes de carga, geração de ativos, novas implementações, publicação e alteração de dados. O custo em créditos não é fixo; acompanhe o saldo na interface.
