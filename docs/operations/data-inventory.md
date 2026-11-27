# Inventário de dados e fornecedores

## Dados tratados
| Categoria | Exemplos | Titular | Escopo | Retenção |
|---|---|---|---|---|
| Conta | e-mail, senha (hash), provedor de login | Pessoa | Global | Enquanto a conta existir |
| Perfil | nome de exibição, aparência | Pessoa | Visível a colegas de organização | Enquanto a conta existir |
| Organização | nome, fuso, modos, plano, personalização | Cliente | Organização | Até expurgo |
| Participação | papel, convites (sem token em claro) | Pessoa/Cliente | Organização | Até expurgo |
| Comunicação | mensagens do escritório, da aula e de grupos | Pessoa | Organização / turma / grupo | Até expurgo |
| Trabalho | projetos, documentos de texto, tarefas | Cliente | Organização | Até expurgo |
| IA | briefings, resultado, tokens consumidos | Cliente | Organização | Até expurgo |
| Ensino | cursos, turmas, aulas, materiais, respostas, feedback, enquetes | Cliente/aluno | Turma | Até expurgo |
| Presença | intervalos de conexão a aulas, correções com motivo | Aluno | Turma (professores) | Até expurgo |
| Posição no escritório | coordenadas efêmeras | Pessoa | Canal privado | Não armazenada |
| Mídia | áudio/vídeo/tela | Pessoa | Sala | Não gravada |
| Auditoria | ações administrativas | Operadores/donos | Plataforma | Mantida após expurgo (mínimo) |

## Fornecedores (suboperadores)
| Fornecedor | Função | Dados | Observação para contrato |
|---|---|---|---|
| Lovable (Lovable Cloud) | Hospedagem do app, banco, autenticação, funções | Todos os dados armazenados | Backups diários ~14 dias; região a confirmar no contrato |
| Supabase (infraestrutura do Lovable Cloud) | Banco Postgres e autenticação | Idem | Subcontratado pela Lovable |
| LiveKit Cloud | Chamadas em tempo real | Mídia em trânsito, nome de exibição, ids | Sem gravação; webhooks de presença |
| Gateway de IA da Lovable + provedor do modelo (OpenAI) | Agente de Projetos | Briefing e documentos selecionados | Somente quando a pessoa aciona o agente |
| Google (opcional) | Login social | E-mail e nome | Só se a pessoa escolher |

Itens a confirmar antes da contratação: regiões de armazenamento, cláusulas de transferência internacional e políticas de retenção de cada fornecedor.
