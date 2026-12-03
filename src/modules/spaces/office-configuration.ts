/** Visual configuration only; get_workspace_context still validates access. */
export const HQ_WORKSPACE_ID = "708a4c04-fcf8-445e-946a-3fb9f86e177d";
export type OfficeLayoutKey = "office-v1" | "imersao-hq-v1" | "compact-office-v1";

export function isOfficeLayoutKey(value: unknown): value is OfficeLayoutKey {
  return value === "office-v1" || value === "imersao-hq-v1" || value === "compact-office-v1";
}

export function defaultOfficeLayoutKey(workspaceId: string, defaultLayout?: string | null): OfficeLayoutKey {
  if (workspaceId === HQ_WORKSPACE_ID) return "imersao-hq-v1";
  return defaultLayout === "compact-office-v1" ? defaultLayout : "office-v1";
}

export function resolveOfficeLayoutKey(workspaceId: string, defaultLayout: string | null, preference: string | null): OfficeLayoutKey {
  return isOfficeLayoutKey(preference) ? preference : defaultOfficeLayoutKey(workspaceId, defaultLayout);
}
