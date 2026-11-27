# Testes negativos de segurança (etapa 2)

Executados em 27/11/2026 contra o banco do projeto, dentro de um bloco que se desfaz ao final (nenhum dado gravado), impersonando três pessoas fictícias com o papel `authenticated` e `request.jwt.claims`:

- A: owner da Org Um · B: member da Org Um (via convite) · C: owner da Org Dois

Resultado: **ALL_OK**. Casos cobertos:
1. C reutiliza convite consumido → recusado; C usa convite de outro e-mail → recusado.
2. C lê workspaces, memberships, canais, perfis e convites da Org Um → 0 linhas.
3. C obtém contexto da Org Um (`get_workspace_context`) → recusado.
4. C insere mensagem na Org Um; troca `workspace_id` (próprio id + canal da Org Um, e o inverso); usa `send_message` na Org Um → todos recusados (RLS + FK composta).
5. C forja `author_id`; se autoinsere em memberships; cria convite na Org Um; altera workspace; apaga mensagens → recusados.
6. C assina/lê/envia no tópico Realtime `ws:<org1>:office` → recusado.
7. B altera o próprio papel (UPDATE direto e `set_member_role`), cria convite, remove o owner, edita perfil alheio → recusados.
8. B envia a mesma mensagem duas vezes com o mesmo `client_id` → 1 linha; caracteres de controle removidos.
9. A lê a mensagem de B; A tenta mudar o próprio papel → recusado; A remove B → B perde leitura e acesso ao tópico.
10. 11ª mensagem em 10 s → recusada (limite de taxa).

Para reexecutar, rode o bloco de testes da etapa 2 (registrado no histórico do projeto) com a ferramenta de SQL; ele termina com uma exceção ALL_OK para desfazer tudo.


# Etapa 5A — Ensino

Executado em 27/11/2026, bloco desfeito ao final (ALL_OK). Pessoas fictícias: admin (owner), professor (member), aluno (guest), aluno de outra turma, dono de outra organização.
Cobertos: admin cria curso/turma/matrícula mas não cria aula, não vê material/entrega e não recebe token; guest não vira professor; fuso inválido recusado; professor não cria aula em turma alheia; transições inválidas (draft→live, agendar sem início, ended→live) recusadas; aluno não vê rascunho nem material não liberado, não muda estado, não libera, não se admite, não dá feedback; sala de espera → admissão → token; entrega única por atividade (reenvio substitui), bloqueada após feedback; reconexão mantém admissão; aluno de outra turma e pessoa de outra organização não leem turma/aula/material/entrega, não entregam, não entram e não obtêm token; desmatrícula remove acesso e token; aula encerrada recusa token.


# Etapa 5B — Aula ao vivo e grupos

Executado em 27/11/2026, bloco desfeito (ALL_OK). Cobertos: aluno assistindo entra no plenário sem publicar; mão levantada conta uma vez; aluno não se coloca no palco nem cria grupos; fala concedida libera mic/câmera sem tela e abaixa a mão; suspensão remove; não se concede palco a quem não é da aula; modo de chat "professores" bloqueia aluno; aluno não envia nem lê chat de outro grupo e não obtém mídia de outro grupo nem do plenário enquanto agrupado; envio idempotente; um voto por enquete e resultado oculto até encerrar; professor visita qualquer grupo; aluno de outra turma não lê chat/enquete nem obtém mídia; aluno não grava presença nem corrige; eventos duplicados ignorados; correção exige motivo e preserva o original; grupo encerrado recusa mídia e o aluno volta ao plenário.


# Etapa 6A — Clientes externos

Executado em 27/11/2026, bloco desfeito (ALL_OK). Duas organizações provisionadas por operador; convite de dono preso ao e-mail; modo desativado bloqueia Ensino; não operador não provisiona nem altera plano; dono de uma organização não exporta, não vê uso, contexto (porta de tokens de mídia), canal Realtime, plano nem documentos/execuções de IA da outra; limites de agente, turmas e membros aplicados; dono não convida outro dono; pessoa revogada perde dados e canal; exportação contém só a organização e nenhum hash de token; membro comum não exporta; suspensão corta dados, canal, mídia e IA mas mantém exportação do dono; desligamento exige nome; expurgo antes do prazo recusado e depois remove só aquela organização; restauração lógica a partir da exportação recupera documentos e turmas; nenhum bucket de arquivos; gravação de presença e worker do agente inacessíveis a usuários.
