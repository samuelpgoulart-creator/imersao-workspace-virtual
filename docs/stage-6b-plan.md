# Etapa 6B — Plano (cobrança, LMS, agentes adicionais)

Status: **cobrança implementada em modo de teste da Stripe** (conta própria da Imersão Virtual). LMS e agentes seguem só planejados.

## 0. Decisões e implementação (cobrança)
- Provedor: Stripe (conta própria). Produto `prod_ViZ6UUA2oQSKox`, preço `price_1Uh7ycFhxiIbTdawSc83kib2`: R$ 37,00 por membro/mês, BRL. Carência: 7 dias.
- Tabelas: `billing_subscriptions` (uma por organização) e `billing_events` (dedup por id). RPCs só service role: `billing_record_event`, `billing_finish_event`, `billing_set_customer`, `billing_apply_subscription`, `billing_enforce_grace`.
- Checkout hospedado (`startCheckout`, só owner, vagas ≥ membros), Portal do cliente (`openBillingPortal`), conferência (`reconcileBilling`, owner/admin) em `/organizacoes`.
- Webhook `POST /api/public/stripe-webhook`: assinatura + tolerância 300 s, dedup, re-leitura da assinatura na API da Stripe (resolve duplicados e fora de ordem). Eventos: checkout.session.completed, customer.subscription.*, invoice.paid/payment_failed/payment_succeeded.
- Efeitos: ativa → limite de membros = vagas; past_due/unpaid → carência de 7 dias, depois suspensão (fluxo 6A, sem apagar); pagamento reativa se a suspensão foi por cobrança; cancelada → limite congelado no nº atual de membros.
- `POST /api/public/billing-reconcile` (segredo de cron) aplica fim de carência; agendamento ainda não criado.
- Pendente: segredo `STRIPE_WEBHOOK_SECRET` e endpoint na Stripe; ativar Portal do cliente na Stripe; testes de aceite 1–8 em sandbox com eventos reais; estágio intermediário "somente leitura" (hoje vai direto para suspensão após a carência); Pix em assinaturas depende da Stripe Brasil; modo live após publicação e verificação da conta.

## 1. Cobrança — requisitos

Funcionais
- Planos já existentes da 6A (limites validados no backend) passam a ter preço e periodicidade (mensal/anual).
- Checkout **hospedado** pelo provedor (sem dados de cartão no app).
- Assinatura por organização; somente owner (ou platform_admin) inicia checkout, troca de plano ou cancelamento.
- Portal/fluxo de cancelamento: ao fim do período (padrão) ou imediato (operador).
- Política de inadimplência: `past_due` → período de carência (proposta: 7 dias, a confirmar) com aviso → `restricted` (somente leitura/exportação) → suspensão via fluxo 6A. Nunca expurgo automático por inadimplência.
- Cobrança manual da 6A continua disponível para pilotos (flag por organização).
- Brasil: aceitar BRL; avaliar Pix e boleto; emissão de NFS-e (obrigação do vendedor, normalmente fora do gateway).

Não funcionais
- Plano local muda **somente** por evento verificado do servidor (webhook assinado ou reconciliação que consulta a API do provedor). A URL de retorno do checkout apenas exibe "processando".
- Webhook: verificação HMAC sobre corpo bruto, comparação em tempo constante, janela de timestamp, deduplicação por event id, processamento idempotente.
- Fora de ordem: cada assinatura guarda `provider_updated_at`/versão; evento mais antigo que o estado aplicado é registrado e ignorado.
- Reconciliação periódica (proposta: 1×/dia) e manual pelo painel: compara gateway × local, corrige a partir do gateway e audita a divergência.
- Segredos só no servidor; logs sem dados de pagamento.

## 2. Provedores — preços a verificar (não confirmados aqui)

Valores abaixo são referências a conferir nas páginas oficiais na data da contratação.

| Provedor | Modelo | Referência a verificar | Observações |
|---|---|---|---|
| Stripe (integrado ao Lovable) | Processador; opcionalmente cuida de impostos | Base EUA ~2,9% + US$0,30; cartão internacional maior; +0,5% cálculo de imposto; +3,5% "conformidade completa" | Conformidade completa só em ~36 países de vendedor — **verificar se Brasil está incluído** (provavelmente não). Verificar tarifas Brasil, Pix e boleto. |
| Paddle (integrado ao Lovable) | Merchant of record (é o vendedor legal) | ~5% + US$0,50 por transação | Cuida de impostos/estornos globalmente; verificar BRL, Pix, repasse e aceitação do produto (plataforma educacional/SaaS). Extrato do cliente mostra Paddle. |
| Mercado Pago / Pagar.me / Asaas / Iugu | Gateways brasileiros | Verificar MDR cartão, Pix, boleto, antecipação, mensalidade | Bons para Pix/boleto e público BR; exigem integração própria (chave do usuário), sem automação de impostos internacionais; NFS-e pode estar disponível (Asaas/Iugu — verificar). |

Recomendação preliminar (a decidir pelo cliente): clientes majoritariamente brasileiros, B2B → gateway BR ou Stripe Brasil; venda internacional com mínimo esforço fiscal → Paddle.

Itens a confirmar com contabilidade: regime tributário, NFS-e por município, ISS, retenções em B2B, câmbio.

## 3. Impactos no backend (para quando autorizado)

Novas tabelas (todas com RLS; leitura apenas owner/admin da própria organização e platform_admin; escrita só service role):
- `billing_customers` (workspace_id, provider, provider_customer_id, environment sandbox/live).
- `billing_subscriptions` (workspace_id, provider_subscription_id, plan_key, status, current_period_end, cancel_at_period_end, provider_updated_at).
- `billing_events` (provider_event_id **único**, type, received_at, processed_at, outcome, payload mínimo sem dados de cartão).
- `billing_reconciliations` (execução, divergências encontradas, correções).

RPCs SECURITY DEFINER (service role): `apply_billing_event`, `set_plan_from_billing` (reutiliza a validação de plano/limites da 6A), `mark_delinquent`, `restore_after_payment`.

Rotas:
- Server function autenticada `createCheckoutSession` (valida owner via `get_workspace_context`; workspace_id vem do contexto validado e vai nos metadados do provedor).
- `POST /api/public/billing-webhook` (assinatura verificada antes de tudo).
- `POST /api/public/billing-reconcile` (cron autenticado por segredo) + botão no `/administracao`.

Downgrade: se uso excede o novo limite, não apagar dados — bloquear novas criações até adequação (a regra de bloqueio já existe nas RPCs da 6A).

Ambientes: sandbox no preview; live só após publicação e verificação/claim de conta. Como preview e publicado compartilham o banco, a coluna `environment` separa registros.

## 4. Testes de aceite (sandbox, quando implementado)
1. Evento duplicado → um único efeito; segundo marcado `duplicate`.
2. Fora de ordem (`updated` antigo após `canceled`) → estado final cancelado.
3. Assinatura inválida/ausente/timestamp velho → 400/401, nada gravado além de log.
4. Cancelamento ao fim do período e imediato.
5. Divergência forçada (plano local alterado) → reconciliação corrige e audita.
6. Retorno do checkout com parâmetros forjados → plano não muda.
7. Owner de outra organização tenta checkout/cancelar → negado.
8. Inadimplência: past_due → carência → restrição → pagamento restaura.

## 5. Pendente antes da operação real
Escolha do provedor; conta verificada/claim; país do vendedor e CNPJ; preços finais; política de carência confirmada; termos de uso/cancelamento/reembolso revisados juridicamente; NFS-e; publicação; homologação isolada (projeto separado — pendência da 6A); alerta para webhook falhando; runbook de estorno/disputa.

## 6. Integração LMS (entrega separada)
Pré-requisito: instituição e plataforma concretas (ex.: Moodle, Canvas, Blackboard, D2L) e a versão.
- Avaliar LTI 1.3 Core (launch OIDC + JWT, chaves por plataforma registrada por organização).
- Somente serviços necessários: NRPS (lista de participantes) se houver matrícula automática; AGS (notas) se houver devolução de notas; Deep Linking só se o professor escolher aulas pelo LMS.
- Cada registro LTI vinculado a uma única organização; `deployment_id`/`issuer` nunca mapeiam outra.
- Não declarar compatibilidade nem certificação IMS sem implementação e validação com a plataforma real.

## 7. Agentes adicionais e tutor IA (incrementos separados)
Cada um exige, antes de implementar, uma ficha com:
- Objetivo e não-objetivos.
- Fontes autorizadas (escopo organização + recurso; conteúdo recuperado não concede ferramentas).
- Ferramentas permitidas (padrão: nenhuma; nenhuma ação externa sem aprovação humana).
- Consumo: quota por organização, limite por execução, registro (padrão da 6A/etapa 4).
- Critérios de avaliação (conjunto de casos, taxa de acerto aceitável, testes de injeção).
- Política de revisão humana (o que exige aprovação, quem aprova, versão vinculada).
- Tutor IA: identificado como IA, sem notas oficiais automáticas, professor pode desativar por turma, menores de idade exigem avaliação adicional.

Nenhuma integração pode ampliar acesso a outra organização.

## Decisões necessárias do cliente
1. Provedor de cobrança. 2. Moeda e meios (cartão/Pix/boleto). 3. Preços e periodicidade. 4. Carência de inadimplência. 5. Instituição/plataforma LMS (se houver). 6. Qual agente/tutor priorizar.
