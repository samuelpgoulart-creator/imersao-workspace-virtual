import { roomDescriptions } from "@/modules/spaces/office-v1";

/** Honest station panel copy: nothing here simulates activity or AI output. */
export function stationDetails(key: string): { summary: string; detail: string; state?: string } {
  switch (key) {
    case "agent-projects":
      return {
        state: "Não conectado",
        summary: "Agente de IA para apoio a projetos e tarefas.",
        detail: "Este agente ainda não está conectado. Nenhuma tarefa é recebida e nenhuma resposta é gerada. Previsto para a etapa 4.",
      };
    case "agent-sales":
      return {
        state: "Não conectado",
        summary: "Agente de IA para apoio comercial.",
        detail: "Este agente ainda não está conectado. Nenhuma tarefa é recebida e nenhuma resposta é gerada. Ainda sem etapa definida no plano.",
      };
    case "reception-info":
      return {
        summary: roomDescriptions["reception"] ?? "",
        detail: "Áreas: Recepção, Operação, Lounge, Reunião e Laboratório XR. Use WASD ou as setas para andar, E para abrir estações, + e − para zoom e C para recentralizar.",
      };
    case "lounge-board":
      return { summary: roomDescriptions["lounge"] ?? "", detail: "Nenhum aviso publicado. Avisos da equipe chegam quando houver contas e organizações (etapa 2)." };
    case "meeting-board":
      return { summary: roomDescriptions["meeting"] ?? "", detail: "Nenhum conteúdo vinculado. Vínculos a projetos e documentos autorizados chegam na etapa 4." };
    case "xr-station":
      return { summary: roomDescriptions["xr_lab"] ?? "", detail: "Nenhum conteúdo vinculado. Vínculos a conteúdos autorizados chegam na etapa 4." };
    default:
      return { summary: "", detail: "" };
  }
}
