/** Maps backend error codes/messages to pt-BR text. Never shows raw provider details. */
const MAP: Record<string, string> = {
  not_a_member: "Você não tem acesso a esta organização.",
  forbidden: "Você não tem permissão para esta ação.",
  role_not_allowed: "Seu papel não permite conceder este papel.",
  invalid_invitation: "Convite inválido, expirado, revogado ou já utilizado.",
  email_mismatch: "Este convite foi enviado para outro e-mail.",
  rate_limited: "Muitas ações em pouco tempo. Aguarde alguns segundos.",
  workspace_limit: "Limite de organizações criadas atingido.",
  owner_cannot_leave: "O dono não pode sair da própria organização.",
  empty_message: "A mensagem está vazia.",
  invalid_ttl: "Validade do convite inválida.",
  invalid_transition: "Esta mudança de estado da aula não é permitida.",
  invalid_schedule: "Defina um horário de início válido (término depois do início).",
  lesson_not_open: "A aula não está aberta para entrada ou entregas.",
  late_entry_closed: "A entrada após o início foi fechada pelo professor.",
  already_reviewed: "Esta resposta já recebeu feedback e não pode ser alterada.",
  not_enrolled: "Esta pessoa não está matriculada como aluno na turma.",
  invalid_time_zone: "Fuso horário inválido.",
  lesson_ended: "A aula já foi encerrada.",
  lesson_not_live: "A aula não está ao vivo.",
  not_admitted: "A pessoa ainda não foi admitida na aula.",
  chat_closed: "O chat está fechado para alunos.",
  poll_closed: "A enquete já foi encerrada.",
  invalid_option: "Opção inválida.",
  groups_active: "Os grupos já estão em andamento.",
  groups_inactive: "Não há grupos em andamento.",
  invalid_groups: "Escolha de 1 a 12 grupos.",
  reason_required: "Informe o motivo da correção.",
  plan_limit_members: "Limite de membros do plano atingido.",
  plan_limit_classes: "Limite de turmas do plano atingido.",
  mode_disabled: "Este modo não está ativo no plano da organização.",
  workspace_inactive: "A organização está suspensa ou em desligamento.",
  quota_exceeded: "Cota mensal do agente atingida.",
  confirm_mismatch: "O nome digitado não confere.",
  retention_not_elapsed: "O prazo de retenção ainda não terminou.",
  invalid_template: "Modelo inválido.",
  "Invalid login credentials": "E-mail ou senha incorretos.",
  "Email not confirmed": "Confirme seu e-mail antes de entrar.",
  "User already registered": "Este e-mail já tem conta. Entre com sua senha.",
};

export function friendlyError(err: unknown): string {
  const msg = err && typeof err === "object" && "message" in err ? String((err as { message: unknown }).message) : "";
  for (const [k, v] of Object.entries(MAP)) if (msg.includes(k)) return v;
  if (msg.toLowerCase().includes("password")) return "A senha precisa ter pelo menos 8 caracteres.";
  return "Não foi possível concluir. Verifique a conexão e tente novamente.";
}
