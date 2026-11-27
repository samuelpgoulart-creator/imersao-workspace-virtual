# Agente de Projetos — Etapa 4

## Fluxo
1. Membro (não convidado) cria projeto, adiciona documentos de texto e escreve o briefing, marcando os documentos autorizados.
2. `submitProjectAgentRun` chama `enqueue_project_agent_run` como o próprio usuário: confere organização/projeto, valida que cada documento pertence ao mesmo projeto e organização, reserva cota de forma atômica (UPDATE condicional com bloqueio de linha) e é idempotente pelo `clientRequestId`.
3. O servidor processa na hora (`processAgentRun`): `claim_agent_run` com lease de 120 s, chamada ao modelo (timeout 60 s, saída `json_schema` estrita), validação Zod. Inválida → nova tentativa; até 3 tentativas. Erros de provedor: rate limit/timeout/rede repetem; crédito, permissão e configuração param.
4. Resultado salvo com `result_version`. O usuário edita e aprova; `approve_agent_run` exige a versão atual, só aceita itens que existem no resultado, valida responsáveis da organização e cria tarefas com chave única (execução + item) — reaprovar não duplica.
5. Cada tentativa grava consumo (tokens, duração, resultado) em `agent_usage`, inclusive resultados descartados.

## Onde roda
- Fila: tabela `agent_runs` no Lovable Cloud (durável).
- Worker: funções do servidor do app. Se a aba fecha no meio, o lease expira e a execução é retomada quando o painel é aberto de novo (pelo autor) ou pela rota `POST /api/public/agent-worker` (protegida pelo segredo de cron, até 3 por chamada).
- Agendamento automático da rota: **não ativado**, porque o app não está publicado (a rota só existe numa implantação). Após publicar, agendar a cada 5 min = 288 chamadas/dia (decisão do responsável).

## Limites e segurança
- Cota padrão: 30 execuções/mês por organização (`agent_quotas.runs_limit`).
- Modelo: `openai/gpt-6-astra` (lista permitida; `AGENT_PROJECTS_MODEL` escolhe dentro dela).
- Sem ferramentas: o modelo só devolve texto estruturado. Documentos entram delimitados como dados; o agente não envia mensagens nem altera sistemas.
- Sem busca vetorial (texto integral, até 10 documentos de 20 mil caracteres).
- Cancelamento interrompe a espera no app, mas não garante que o provedor parou; resultado tardio é descartado (registrado como `discarded`).
