/** Visual configuration only; get_workspace_context still validates access. */
export const HQ_WORKSPACE_ID = "708a4c04-fcf8-445e-946a-3fb9f86e177d";
export function defaultOfficeLayoutKey(workspaceId: string): "office-v1" | "imersao-hq-v1" {
  return workspaceId === HQ_WORKSPACE_ID ? "imersao-hq-v1" : "office-v1";
}