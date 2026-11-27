import type { AgentConnectionState, PresenceStatus, WorkspaceMode } from "./types";

/** pt-BR labels: every state is shown with text, never by color alone. */
export const presenceStatusLabel: Record<PresenceStatus, string> = {
  available: "Disponível",
  focused: "Focado",
  away: "Ausente",
};

export const agentConnectionLabel: Record<AgentConnectionState, string> = {
  not_connected: "Não conectado",
  idle: "Ocioso",
  running: "Executando",
  awaiting_approval: "Aguardando aprovação",
  error: "Erro",
};

export const workspaceModeLabel: Record<WorkspaceMode, string> = {
  work: "Trabalho",
  teaching: "Ensino",
};
