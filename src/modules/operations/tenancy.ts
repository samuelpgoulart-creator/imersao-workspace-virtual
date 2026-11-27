/** Labels and pure rules for the commercial pilot (Etapa 6A). The backend enforces every limit. */
export const templateLabel: Record<string, string> = {
  work: "Trabalho (escritório + agente)",
  teaching: "Ensino (turmas e aulas)",
  hybrid: "Híbrido (trabalho + ensino)",
  custom: "Personalizado",
};

export const statusLabel: Record<string, string> = {
  active: "Ativa",
  suspended: "Suspensa",
  offboarding: "Em desligamento",
  closed: "Encerrada",
};

export const accentLabel: Record<string, string> = { coral: "Coral #FF4B3E", roxo: "Roxo #7D4096", cinza: "Cinza #888888" };

export function usageLevel(used: number, max: number): "ok" | "warn" | "full" {
  if (max <= 0 || used >= max) return "full";
  return used / max >= 0.8 ? "warn" : "ok";
}

export const PURGE_AFTER_DAYS = 30;
export const BACKUP_RETENTION_DAYS = 14;

/** Mirrors docs/operations/data-inventory.md. */
export const retentionPolicy: readonly { category: string; rule: string }[] = [
  { category: "Conta e perfil", rule: "Enquanto a conta existir; a remoção da organização não apaga a conta da pessoa." },
  { category: "Dados da organização (mensagens, projetos, turmas, entregas)", rule: `Enquanto ativa; após pedido de desligamento, ${PURGE_AFTER_DAYS} dias e então expurgo por operador.` },
  { category: "Presença em aulas e uso do agente", rule: "Com os dados da organização; correções mantêm o registro original." },
  { category: "Convites", rule: "Revogados no desligamento; expurgados junto com a organização." },
  { category: "Auditoria administrativa", rule: "Mantida após o expurgo (apenas id e nome da organização) para prestação de contas." },
  { category: "Backups diários do banco", rule: `Expiram em até cerca de ${BACKUP_RETENTION_DAYS} dias; não há exclusão seletiva dentro de um backup.` },
  { category: "Mídia (chamadas)", rule: "Não gravada; nada é armazenado pelo projeto." },
];
